// The frame-time rule on the operator's laptop (`make frame-check`): in play, in play with sound, in
// the pause menu and in the tile view, both the game's own work per frame and the time between two
// frames stay under the limit. GitHub's browser job judges the work alone (scripts/e2e.mjs).
//
// A pass counts at any load: a busy machine can only make a frame later. A failure on a busy machine
// may come from the other programs, so it is no result and has to be repeated: the script then ends
// with exit code 2. Busy means a one-minute load above the number of cores, just before or just after
// the measurement.
//
//   E2E_URL   page to measure (default: the local `vite preview` build)
//   LEVEL     level to play, at its start (default: 1-1)

import { cpus, loadavg } from 'node:os'
import { chromium } from 'playwright'
import { holdsLimit, MENU_FRAME_LIMIT, PLAY_FRAME_LIMIT } from '../src/game/frame-budget.ts'
import { describeFrames, measureFrames } from './frame-window.mjs'

const URL = process.env.E2E_URL || 'http://localhost:4173/echo-sky-run/'
const LEVEL = process.env.LEVEL || '1-1'
const SETTLE_MS = 800

const cores = cpus().length
function readLoad(when) {
  const load = loadavg()[0]
  console.log(`load ${when}: ${load.toFixed(1)} on ${cores} cores`)
  return load
}

const loadBefore = readLoad('before')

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
  const judge = async (label, limit) => {
    await page.waitForTimeout(SETTLE_MS)
    const timings = await measureFrames(page)
    const ok = holdsLimit(timings.work, limit) && holdsLimit(timings, limit)
    if (!ok) failed = true
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}, ${limit.label}: ${describeFrames(timings)}`)
  }

  await open()
  await play()
  await judge(`play ${LEVEL}`, PLAY_FRAME_LIMIT)
  await page.evaluate(() => window.__echoSkyRun.pause())
  await judge('pause menu', MENU_FRAME_LIMIT)
  await page.evaluate(() => window.__echoSkyRun.openScreen('tiles'))
  await judge('tile view', MENU_FRAME_LIMIT)

  // A real key unlocks the sound, on a fresh page.
  await open()
  await page.keyboard.press('Space')
  await page.waitForFunction(() => window.__echoSkyRun.audio().ready, null, { timeout: 10000 })
  await play()
  await judge(`play ${LEVEL} with music`, PLAY_FRAME_LIMIT)
} finally {
  await browser.close()
}

const busy = Math.max(loadBefore, readLoad('after')) > cores
if (!failed) {
  console.log('RESULT  pass')
  process.exit(0)
}
if (busy) {
  console.log('NO RESULT  a frame was late, but the machine is busy. Repeat the run when it is quiet.')
  process.exit(2)
}
console.log('RESULT  fail')
process.exit(1)
