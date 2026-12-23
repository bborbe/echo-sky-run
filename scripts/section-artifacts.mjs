// Writes the per-section artifacts every browser-enabled build produces: one autopilot screenshot
// strip (PNG) per section, and that section's dead-time timeline.
//
//   SECTION_PLAN  the plan `src/toolkit/section-artifacts-cli.ts` wrote (default:
//                 artifacts/sections/plan.json)
//   SECTION_DIR   where to write the PNGs and timelines (default: artifacts/sections)
//
// The plan carries the casual run's own input stream and the section windows `measureFun` measured,
// so this script replays exactly the run the fun table was printed from — it never records a second
// one. A second run would drift, and the strip's frames would stop being the frames `noDecision` was
// measured on.
//
// **It skips, loudly, when there is no browser.** `npm run build` runs in several CI jobs; only
// `e2e-part` installs Playwright. A launch failure is the normal case in the others, so it is a skip, not a
// build failure — the artifacts are a review input, never a gate on shipping.
//
// The browser is launched muted and closed as soon as its shots are taken (AGENTS.md § Rules).

import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { spawn } from 'node:child_process'
import { chromium } from 'playwright'

const PLAN = process.env.SECTION_PLAN || 'artifacts/sections/plan.json'
const OUT_DIR = process.env.SECTION_DIR || 'artifacts/sections'
/** Frames sampled per strip, and so the strip's width in screens. */
const SAMPLES = 6


/**
 * Refuse to replay against a stale build. This script serves `dist/`, so a `dist/` older than `src/`
 * plays the level as it was before the last edit: the recorded input stream then belongs to a
 * different level and the strips show a run that never happened — measured 2026-12-11, when a build
 * from 00:53 replayed a run recorded against sources edited at 01:39 and the player died twice in the
 * browser while the node run cleared the level. A loud refusal beats a plausible wrong strip.
 */
function assertFreshBuild() {
  let dist
  try {
    dist = statSync('dist/index.html').mtimeMs
  } catch {
    throw new Error('dist/index.html is missing — run `make build` before the section artifacts')
  }
  const walk = (dir) => {
    let newest = 0
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = `${dir}/${entry.name}`
      newest = Math.max(newest, entry.isDirectory() ? walk(path) : statSync(path).mtimeMs)
    }
    return newest
  }
  const src = walk('src')
  if (src > dist) {
    const age = Math.round((src - dist) / 1000)
    throw new Error(`dist/ is ${age}s older than src/ — run \`make build\` before the section artifacts`)
  }
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer()
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address()
      server.close(() => resolve(port))
    })
  })
}

async function waitForServer(url) {
  for (let i = 0; i < 30; i++) {
    try {
      const response = await fetch(url)
      if (response.ok) return
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 1000))
  }
  throw new Error(`the preview server never answered at ${url}`)
}

/** Replays the plan's run in the page and returns one composited strip per section. */
async function capture(page, level) {
  return page.evaluate(
    async ({ sections, inputs, samples }) => {
      const api = window.__echoSkyRun
      const sky = document.querySelector('#sky')
      const game = document.querySelector('#game')
      const W = window.innerWidth
      const H = window.innerHeight
      const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      const out = []
      // One cursor across the whole level: sections are in frame order, so every step is applied once.
      let cursor = 0
      for (const section of sections) {
        const span = section.f1 - section.f0
        if (span <= 0) {
          out.push({ index: section.index, frames: [], png: null })
          continue
        }
        const count = Math.min(samples, span)
        const strip = document.createElement('canvas')
        strip.width = W * count
        strip.height = H
        const context = strip.getContext('2d')
        const frames = []
        const pips = []
        for (let k = 0; k < count; k++) {
          const target = section.f0 + Math.floor((span * k) / count)
          while (cursor <= target && cursor < inputs.length) {
            api.step(inputs[cursor])
            cursor += 1
          }
          await nextFrame()
          // Each frame lands in its own slot of the `W*count` strip. A hardcoded `(0, 0)` paints
          // every frame over slot 0 and leaves the rest transparent — which the whole-PNG non-blank
          // check cannot see, because frame 0 alone satisfies it.
          context.drawImage(sky, k * W, 0, W, H)
          context.drawImage(game, k * W, 0, W, H)
          frames.push(target)
          // Where the page thinks Pip is on this sampled frame. The strips and the node sim have
          // disagreed before; this is the measurement that says which account is true.
          const pip = api.elements().find((e) => e.name === 'pip')
          pips.push({ t: target, x: pip ? Math.round(pip.x) : null, y: pip ? Math.round(pip.y) : null, camX: Math.round(api.cameraX()) })
        }
        out.push({ index: section.index, frames, pips, png: strip.toDataURL('image/png') })
      }
      return out
    },
    { sections: level.sections, inputs: level.inputs, samples: SAMPLES },
  )
}

const plan = JSON.parse(readFileSync(PLAN, 'utf8'))
mkdirSync(OUT_DIR, { recursive: true })

// A stale build plays a different level from the one the plan's inputs were recorded against.
assertFreshBuild()

let browser
try {
  browser = await chromium.launch({ args: ['--mute-audio'] })
} catch (err) {
  console.log(`section artifacts: skipped — no browser (${String(err).split('\n')[0]})`)
  process.exit(0)
}

const port = await freePort()
const server = spawn('npx', ['vite', 'preview', '--port', String(port), '--strictPort'], { stdio: 'ignore' })
const base = `http://localhost:${port}/echo-sky-run/`

let failed = false
try {
  await waitForServer(base)
  for (const level of plan.levels) {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
    const errors = []
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text())
    })
    page.on('pageerror', (err) => errors.push(String(err)))
    try {
      // `freeze=1` holds the frame loop's own fixed step, so this script's steps are the only ones
      // that advance the simulation — the replay is the plan's run, not a run plus whatever the page
      // did on its own.
      const response = await page.goto(`${base}?level=${level.id}&freeze=1&vol=0&debug=0`, { waitUntil: 'load' })
      if (response?.status() !== 200) throw new Error(`page returned ${response?.status()}`)
      await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
      await page.evaluate(() => window.__echoSkyRun.hideControls())

      const strips = await capture(page, level)
      if (process.env.SECTION_DEBUG === '1') {
        for (const s of strips) {
          console.log(`PIPS ${level.id} S${s.index} ` + (s.pips ?? []).map((q) => `f${q.t}@${q.x},${q.y} cam${q.camX}`).join(' | '))
        }
      }
      const written = []
      const sections = level.sections.map((section) => {
        const strip = strips.find((s) => s.index === section.index)
        const reached = section.f1 > section.f0
        let file = null
        if (reached && strip?.png) {
          file = `${level.id}-S${section.index}-strip.png`
          writeFileSync(`${OUT_DIR}/${file}`, Buffer.from(strip.png.split(',')[1], 'base64'))
          written.push(`${file} ${strip.frames.length}f`)
        }
        return { ...section, reached, strip: file, sampleFrames: strip?.frames ?? [] }
      })
      writeFileSync(
        `${OUT_DIR}/${level.id}-timeline.json`,
        `${JSON.stringify({ level: level.id, sections }, null, 2)}\n`,
      )
      const longest = (s) => (s.rows.length === 0 ? 0 : Math.max(...s.rows.map((r) => r.seconds)))
      const agreement = sections.every((s) => !s.reached || Math.abs(longest(s) - s.noDecision) < 1e-9)
      const unreached = sections.filter((s) => !s.reached).length
      console.log(
        `section artifacts: ${level.id} ${written.length}/${sections.length} strips` +
          (unreached === 0 ? '' : ` (${unreached} section(s) the run never reached)`) +
          ` · timeline longest==noDecision ${agreement ? 'ok' : 'MISMATCH'}`,
      )
      if (!agreement) failed = true
      if (errors.length > 0) throw new Error(`console errors: ${errors.slice(0, 3).join(' | ')}`)
    } catch (err) {
      failed = true
      console.log(`FAIL  ${level.id} — ${err}`)
    } finally {
      await page.close()
    }
  }
} finally {
  server.kill()
  await browser.close()
}

process.exit(failed ? 1 : 0)
