// The whole-level map: one annotated PNG per level at native scale (16 px per tile), plus overlapping
// section crops, written under `artifacts/level-map/<renderer-sha>/<level-rev>/<level>/`.
//
//   LEVEL_MAP_LEVELS  comma-separated level ids (default: 1-4) — `test-` gym rooms included
//   LEVEL_MAP_DIR     where to write the PNGs (default: artifacts/level-map)
//   LEVEL_REV         the revision the geometry is read from (default: HEAD). A pre-rebuild render
//                     passes the old SHA here: the driver checks that revision's level file out,
//                     rebuilds, renders, and restores HEAD's file. The renderer stays at HEAD — which
//                     is why the map stamps two SHAs and not one.
//
// The drawing lives in `src/render/level-map.ts` and is reached through `window.__echoSkyRun.levelMap`,
// so the map uses the same `WorldPainter` the game draws with. This script only drives the browser,
// pins the geometry revision and writes the files.
//
// **Reproducible by construction.** `previewSourceForRows` builds an unstepped sim, so props sit at
// their cycle's frame 0 and two runs of one build produce byte-identical PNGs. The run prints each
// file's sha256 so two runs can be compared without a second tool.
//
// The browser is launched muted and closed as soon as the maps are written (AGENTS.md § Rules).

import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { createServer } from 'node:net'
import { spawn } from 'node:child_process'
import { chromium } from 'playwright'

const LEVELS = (process.env.LEVEL_MAP_LEVELS || '1-4').split(',').map((s) => s.trim()).filter(Boolean)
const OUT_ROOT = process.env.LEVEL_MAP_DIR || 'artifacts/level-map'
const LEVEL_REV = process.env.LEVEL_REV || 'HEAD'
/** `all` (default), `none`, or a comma list of `sections,checkpoints,path,echoes,deaths,human`. */
const OVERLAY_SPEC = (process.env.LEVEL_MAP_OVERLAYS || 'all').trim()
/** `1` captures a real death recording from the level's own recorder before drawing the map. */
const RECORD_DEATHS = process.env.LEVEL_MAP_RECORD_DEATHS === '1'

/**
 * The overlay flags to render with. `all` leaves every key undefined, which the renderer reads as
 * "draw it"; a named list turns on only those. Rendering `none` and `all` and comparing digests is
 * what proves each overlay actually reaches the PNG rather than only the legend.
 */
function overlayOptions(spec) {
  if (spec === 'all') return undefined
  const names = spec === 'none' ? [] : spec.split(',').map((s) => s.trim()).filter(Boolean)
  const keys = ['sections', 'checkpoints', 'path', 'echoes', 'deaths', 'human']
  const options = {}
  for (const key of keys) options[key] = names.includes(key)
  return options
}

const OVERLAYS = overlayOptions(OVERLAY_SPEC)

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8' }).trim()
}

/** The short SHA the map stamps. */
function shortSha(rev) {
  return git(['rev-parse', '--short=7', rev])
}

function shasum(buffer) {
  return createHash('sha256').update(buffer).digest('hex')
}

/**
 * The level module that declares `id`. The id→filename mapping is not derivable (`1-S` is
 * `level1-s.level.ts`), so ask git which file carries the declaration rather than guessing a path.
 */
function findLevelFile(id) {
  const out = git([
    'grep',
    '-l',
    `id: '${id}'`,
    '--',
    'src/levels/*.level.ts',
    'src/levels/test/*.level.ts',
  ])
  const first = out.split('\n').filter(Boolean)[0]
  if (first === undefined) throw new Error(`no level module declares id '${id}'`)
  return first
}

function rebuild() {
  execFileSync('npx', ['vite', 'build'], { stdio: 'ignore' })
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

const headSha = git(['rev-parse', 'HEAD'])
const levelRevSha = git(['rev-parse', LEVEL_REV])
const pinned = levelRevSha !== headSha
const rendererSha = shortSha(headSha)
const levelRev = shortSha(levelRevSha)
const outDir = `${OUT_ROOT}/${rendererSha}/${levelRev}`
mkdirSync(outDir, { recursive: true })

if (pinned) {
  console.log(`level-map: geometry pinned to ${levelRev} (renderer stays at ${rendererSha})`)
}

const browser = await chromium.launch({ args: ['--mute-audio'] })
const port = await freePort()
const server = spawn('npx', ['vite', 'preview', '--port', String(port), '--strictPort'], { stdio: 'ignore' })
const base = `http://localhost:${port}/echo-sky-run/`

let failed = false
try {
  await waitForServer(base)
  for (const id of LEVELS) {
    const file = findLevelFile(id)
    const dir = `${outDir}/${id}`
    let restored = false
    try {
      if (pinned) {
        // The renderer is HEAD's; only the geometry moves. Restored in `finally`, so a failed render
        // never leaves an old level file in the tree.
        git(['checkout', levelRevSha, '--', file])
        rebuild()
      }

      const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
      const errors = []
      page.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(msg.text())
      })
      page.on('pageerror', (err) => errors.push(String(err)))
      try {
        // The page is only the host for `levelMap`; the map is built from tile rows, not from this level.
        const response = await page.goto(`${base}?level=1-1&freeze=1&vol=0&debug=0`, { waitUntil: 'load' })
        if (response?.status() !== 200) throw new Error(`page returned ${response?.status()}`)
        await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })

        // A real death recording, when asked for: load the level with `?record=1`, walk Pip into the
        // first hazard, and take the recorder's own events. No synthetic point is ever drawn.
        let deaths
        if (RECORD_DEATHS) {
          const recorderPage = await browser.newPage({ viewport: { width: 960, height: 540 } })
          try {
            await recorderPage.goto(`${base}?level=${id}&record=1&freeze=1&vol=0&debug=0`, { waitUntil: 'load' })
            await recorderPage.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
            deaths = await recorderPage.evaluate(() => {
              const api = window.__echoSkyRun
              // The spawn pocket has a one-tile wall, so a plain walk is blocked; hold right and jump
              // on a cadence. The goal is a real death, not a clean run.
              for (let i = 0; i < 1200; i++) {
                api.step({ right: true, jump: i % 24 < 3, jumpPressed: i % 24 === 0 })
                const recorded = api.deaths()
                if (recorded !== null && recorded.length > 0) return recorded
              }
              return api.deaths() ?? []
            })
          } finally {
            await recorderPage.close()
          }
          console.log(`map: ${id} death recording — ${deaths.length} event(s)`)
        }

        const map = await page.evaluate(
          ({ levelId, renderer, rev, overlays, deaths }) =>
            window.__echoSkyRun.levelMap(levelId, renderer, rev, overlays, deaths),
          { levelId: id, renderer: rendererSha, rev: levelRev, overlays: OVERLAYS, deaths },
        )
        if (map === null) throw new Error(`${id} is not a shipped level or a test room`)

        mkdirSync(dir, { recursive: true })
        const overview = Buffer.from(map.overview.split(',')[1], 'base64')
        writeFileSync(`${dir}/overview.png`, overview)
        console.log(`map: ${dir}/overview.png  ${map.cols}x${map.rows} cols  sha256 ${shasum(overview).slice(0, 16)}`)

        const crops = []
        for (const crop of map.crops) {
          const png = Buffer.from(crop.png.split(',')[1], 'base64')
          const name = `S${crop.index}-cols${crop.fromCol}-${crop.toCol}.png`
          writeFileSync(`${dir}/${name}`, png)
          crops.push({ index: crop.index, fromCol: crop.fromCol, toCol: crop.toCol, file: name, sha256: shasum(png) })
          console.log(`map: ${dir}/${name}  sha256 ${shasum(png).slice(0, 16)}`)
        }

        writeFileSync(
          `${dir}/map.json`,
          `${JSON.stringify(
            {
              level: id,
              rendererSha,
              levelRev,
              overlays: OVERLAY_SPEC,
              cols: map.cols,
              rows: map.rows,
              tilePx: 16,
              overview: { file: 'overview.png', sha256: shasum(overview) },
              crops,
            },
            null,
            2,
          )}\n`,
        )

        if (errors.length > 0) throw new Error(`console errors: ${errors.slice(0, 3).join(' | ')}`)
      } finally {
        await page.close()
      }
    } catch (err) {
      failed = true
      console.log(`FAIL  ${id} — ${err}`)
    } finally {
      if (pinned) {
        git(['checkout', headSha, '--', file])
        rebuild()
        restored = true
      }
      if (pinned && !restored) console.log(`WARN  ${file} was not restored to ${rendererSha}`)
    }
  }
} finally {
  server.kill()
  await browser.close()
}

process.exit(failed ? 1 : 0)
