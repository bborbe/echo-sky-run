// Records the learned agent clearing level 1-1 in a real browser through the `?agent=1` playback
// path — the same page a player loads, the same fixed-step simulation, the same driver the scripted
// autopilot's `?autopilot=1` uses. The video is the SC3 artefact: "the trained policy plays in a
// browser via the playback URL".
//
//   AGENT_URL  page to drive (default: the local `vite preview` build)
//   AGENT_VIDEO where to write the recording (default: artifacts/agent-level1-1.webm)
//
// The browser is launched muted: audio on the operator's speakers is a defect, not noise.

import { chromium } from 'playwright'
import { mkdirSync, rmSync } from 'node:fs'
import { dirname } from 'node:path'

const URL = process.env.AGENT_URL || 'http://localhost:4187/echo-sky-run/?agent=1&level=test-old-1-1&vol=0&debug=0'
const OUT = process.env.AGENT_VIDEO || 'artifacts/agent-level1-1.webm'
const VIDEO_DIR = 'artifacts/.video-tmp'
const MAX_MS = 60_000

mkdirSync(dirname(OUT), { recursive: true })
rmSync(VIDEO_DIR, { recursive: true, force: true })
mkdirSync(VIDEO_DIR, { recursive: true })

const browser = await chromium.launch({ args: ['--mute-audio'] })
const context = await browser.newContext({
  viewport: { width: 960, height: 540 },
  recordVideo: { dir: VIDEO_DIR, size: { width: 960, height: 540 } },
})
const page = await context.newPage()
const errors = []
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text())
})
page.on('pageerror', (err) => errors.push(String(err)))

await page.goto(URL)

const started = Date.now()
let state = null
let reached = false
while (Date.now() - started < MAX_MS) {
  state = await page.evaluate(() => (window.__echoSkyRun ? window.__echoSkyRun.state() : null))
  if (state && state.goalReached) {
    reached = true
    break
  }
  await page.waitForTimeout(250)
}
// Hold the results screen a moment so the recording ends on the clear, not mid-frame.
await page.waitForTimeout(800)

const video = page.video()
// Finalize the recording by closing the context, then save it before the browser goes away.
await context.close()
if (video) await video.saveAs(OUT)
await browser.close()
rmSync(VIDEO_DIR, { recursive: true, force: true })

const seconds = state ? (state.frames / 60).toFixed(1) : '?'
console.log(`${reached ? 'PASS' : 'FAIL'}  agent cleared 1-1 in the browser — ${state ? `frames=${state.frames} (${seconds}s) finalX=${state.x.toFixed(0)}` : 'no state'}`)
console.log(`video: ${OUT}`)
if (errors.length > 0) {
  console.log(`console errors: ${errors.length}`)
  for (const e of errors) console.log(`  ${e}`)
}
if (!reached) process.exitCode = 1
