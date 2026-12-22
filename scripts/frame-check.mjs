// The frame-time rule on the operator's laptop (`make frame-check`): in play, in the pause menu, in the
// tile view and in play with sound, both the game's own work per frame and the time between two frames
// stay under the limit. GitHub's browser job judges the work alone (scripts/e2e.mjs).
//
// It measures what the player sees, so it uses the browser with the machine's graphics card. The
// browser of the GitHub checks draws without one, where a turned picture costs many times more.
//
// Every scene has its own result. A pass counts at any load: a busy machine can only make a frame
// later. A late frame on a busy machine may come from the other programs, so it is no result, and that
// scene is repeated. Busy means a one-minute load above the number of cores, just before or just after
// the scene. Exit code: 0 all scenes pass, 1 one failed, 2 none failed but one has no
// result, or the browser fell back to drawing without the graphics card.
//
//   E2E_URL   page to measure (default: the local `vite preview` build)
//   LEVEL     level to play, at its start (default: 1-1)
//   SCENES    the scenes to measure, separated by commas (default: play,pause,tiles,music)

import { cpus, loadavg } from 'node:os'
import { chromium } from 'playwright'
import { holdsLimit, MENU_FRAME_LIMIT, PLAY_FRAME_LIMIT } from '../src/game/frame-budget.ts'
import { describeFrames, measureFrames } from './frame-window.mjs'

const URL = process.env.E2E_URL || 'http://localhost:4173/echo-sky-run/'
const LEVEL = process.env.LEVEL || '1-1'
const SETTLE_MS = 800
const CORES = cpus().length

const play = (page) =>
  page.evaluate(() => {
    window.__echoSkyRun.hideControls()
    window.__echoSkyRun.reset()
    window.__echoSkyRun.resume()
  })

/** Each scene starts from a freshly opened page, so it can be measured alone. */
const SCENES = {
  play: { limit: PLAY_FRAME_LIMIT, enter: play },
  pause: {
    limit: MENU_FRAME_LIMIT,
    enter: async (page) => {
      await play(page)
      await page.evaluate(() => window.__echoSkyRun.pause())
    },
  },
  tiles: {
    limit: MENU_FRAME_LIMIT,
    enter: async (page) => {
      await play(page)
      await page.evaluate(() => window.__echoSkyRun.openScreen('tiles'))
    },
  },
  music: {
    limit: PLAY_FRAME_LIMIT,
    enter: async (page) => {
      // A real key unlocks the sound.
      await page.keyboard.press('Space')
      await page.waitForFunction(() => window.__echoSkyRun.audio().ready, null, { timeout: 10000 })
      await play(page)
    },
  },
}

const names = (process.env.SCENES || Object.keys(SCENES).join(',')).split(',')
for (const name of names) {
  if (!Object.hasOwn(SCENES, name)) throw new Error(`no scene ${name}; known: ${Object.keys(SCENES).join(', ')}`)
}

const browser = await chromium.launch({
  // The full browser: the default headless one never uses the graphics card.
  channel: 'chromium',
  args: ['--mute-audio', '--enable-gpu', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])],
})
const results = []
try {
  const page = await browser.newPage({ viewport: { width: 1512, height: 860 }, deviceScaleFactor: 2 })
  const graphics = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl')
    const info = gl?.getExtension('WEBGL_debug_renderer_info')
    return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'none'
  })
  console.log(`graphics: ${graphics}`)
  if (/^none$|swiftshader|llvmpipe|software/i.test(graphics)) {
    console.log('NO RESULT  the browser draws without a graphics card, so this is not what the player sees')
    await browser.close()
    process.exit(2)
  }

  for (const name of names) {
    const { limit, enter } = SCENES[name]
    await page.goto(`${URL}?level=${encodeURIComponent(LEVEL)}`, { waitUntil: 'load' })
    await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
    const level = await page.evaluate(() => window.__echoSkyRun.debug().fields.level)
    if (level !== LEVEL) throw new Error(`the page opened level ${level}, not ${LEVEL}`)
    await enter(page)
    await page.waitForTimeout(SETTLE_MS)

    const before = loadavg()[0]
    const timings = await measureFrames(page)
    const load = Math.max(before, loadavg()[0])
    const holds = holdsLimit(timings.work, limit) && holdsLimit(timings, limit)
    const result = holds ? 'PASS' : load > CORES ? 'NO RESULT' : 'FAIL'
    results.push(result)
    console.log(
      `${result}  ${name} (${LEVEL}), ${limit.label}: ${describeFrames(timings)}, load ${load.toFixed(1)} on ${CORES} cores`,
    )
  }
} finally {
  await browser.close()
}

if (results.includes('NO RESULT')) {
  console.log(`Repeat on a quieter machine: SCENES=${names.filter((_, i) => results[i] === 'NO RESULT').join(',')}`)
}
process.exit(results.includes('FAIL') ? 1 : results.includes('NO RESULT') ? 2 : 0)
