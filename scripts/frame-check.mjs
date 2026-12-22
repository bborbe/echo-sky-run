// The frame-time rule on the operator's laptop (`make frame-check`): in play, in play with sound, in
// the pause menu and in the tile view, both the game's own work per frame and the time between two
// frames stay under the limit. GitHub's browser job judges the work alone (scripts/e2e.mjs).
//
// A run on a busy machine measures the other programs, so it does not count: the script stops with
// exit code 2 when the load is above the number of cores, before or after the measurement.
//
//   E2E_URL   page to measure (default: the local `vite preview` build)
//   LEVEL     level to play, at its start (default: 1-1)

import { cpus, loadavg } from 'node:os'
import { chromium } from 'playwright'
import { holdsLimit, MENU_FRAME_LIMIT_MS, PLAY_FRAME_LIMIT_MS } from '../src/game/frame-budget.ts'
import { describeFrames, measureFrames } from './frame-window.mjs'

const URL = process.env.E2E_URL || 'http://localhost:4173/echo-sky-run/'
const LEVEL = process.env.LEVEL || '1-1'
const SETTLE_MS = 800

function stopWhenBusy(when) {
  const load = loadavg()[0]
  const cores = cpus().length
  console.log(`load ${when}: ${load.toFixed(1)} on ${cores} cores`)
  if (load <= cores) return
  console.log('NO RESULT  the machine is too busy, so this run does not count. Try again when it is quiet.')
  process.exit(2)
}

stopWhenBusy('before')

let failed = false
const browser = await chromium.launch({ args: ['--mute-audio'] })
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
  const open = async () => {
    await page.goto(`${URL}?level=${encodeURIComponent(LEVEL)}`, { waitUntil: 'load' })
    await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
    const level = await page.evaluate(() => window.__echoSkyRun.debug().fields.level)
    if (level !== LEVEL) throw new Error(`the page opened level ${level}, not ${LEVEL}`)
  }
  const play = () =>
    page.evaluate(() => {
      window.__echoSkyRun.hideControls()
      window.__echoSkyRun.reset()
      window.__echoSkyRun.resume()
    })
  const judge = async (label, limitMs) => {
    await page.waitForTimeout(SETTLE_MS)
    const timings = await measureFrames(page)
    const ok = holdsLimit(timings.work, limitMs) && holdsLimit(timings, limitMs)
    if (!ok) failed = true
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}, limit ${limitMs} ms: ${describeFrames(timings)}`)
  }

  await open()
  await play()
  await judge(`play ${LEVEL}`, PLAY_FRAME_LIMIT_MS)
  await page.evaluate(() => window.__echoSkyRun.pause())
  await judge('pause menu', MENU_FRAME_LIMIT_MS)
  await page.evaluate(() => window.__echoSkyRun.openScreen('tiles'))
  await judge('tile view', MENU_FRAME_LIMIT_MS)

  // A real key unlocks the sound, on a fresh page.
  await open()
  await page.keyboard.press('Space')
  await page.waitForFunction(() => window.__echoSkyRun.audio().ready, null, { timeout: 10000 })
  await play()
  await judge(`play ${LEVEL} with music`, PLAY_FRAME_LIMIT_MS)
} finally {
  await browser.close()
}

if (failed) stopWhenBusy('after')
process.exit(failed ? 1 : 0)
