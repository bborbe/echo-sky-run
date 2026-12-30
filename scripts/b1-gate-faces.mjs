// B-1's gate faces at the two gates, at 960x540 and 640x480: the pictures SC1 and SC2 name.
//
//   SHOTS_URL=http://localhost:4189/echo-sky-run/ node --experimental-strip-types scripts/b1-gate-faces.mjs
//
// The inputs are the same moves the tests play, recorded in Node on the same simulation the page
// runs; the page is stepped through its own seam and the lamp state it reports is checked against the
// expected one before the picture is taken.

import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
import { createSim, stepSim } from '../src/game/sim.ts'
import { NO_ASSISTS } from '../src/game/assists.ts'
import { parseLevel } from '../src/physics/tilemap.ts'
import { TILE } from '../src/physics/constants.ts'
import { LEVEL_ROWS } from '../src/levels/test/test-b-1.level.ts'
import {
  go,
  hop,
  key,
  settle,
  testB1Follow,
  testB1Step5Moves,
  testB1StepsInputs,
  TEST_B_1_PROFILE,
  wait,
  waitFor,
} from '../src/levels/test/test-b-1.route.ts'

const URL_BASE = process.env.SHOTS_URL || 'http://localhost:4189/echo-sky-run/'
const OUT_DIR = process.env.SHOTS_DIR || 'shots'
const SIZES = [
  [960, 540],
  [640, 480],
]
const map = parseLevel(LEVEL_ROWS)
const T = TILE

/** Step 4's designer moves up to the shelf's lamp, then back down to lamp 106 (the dark lamp takes the ghost back). */
function step4ToCarriedBoth() {
  return [
    wait(0),
    go(1, 106.4, false),
    settle(108.8),
    wait(0),
    hop(0, { c: 28, sprint: false }),
    (_s, f) => (f < 4 ? key(0) : null),
    hop((s) => (s.player.y + s.player.h < 8 * T + 2 || s.player.x < 109.9 * T ? 1 : 0), { sprint: false }),
    go(1, 113.2, false),
    settle(113.6),
    go(-1, 106.4, false),
    waitFor((s) => s.player.grounded, 120),
  ]
}

/** Step 5's designer moves with the last run to the flag dropped: Pip stays in room 5 past the gate. */
function step5Stay(runTo = 138.9, standAtFarLamp = 0, firstPressF = 6) {
  return [...testB1Step5Moves(runTo, standAtFarLamp, firstPressF).slice(0, -1), wait(400)]
}

/** The life of the longest-living Echo in the sim (0 when none lives). */
const longestLife = (s) => s.field.echoes.reduce((m, e) => Math.max(m, e.life), 0)

/** The inputs from the level start to the first frame `stop` holds, in the same sim the page runs. */
function inputsUntil(steps, plan, stop) {
  const prefix = testB1StepsInputs(steps)
  const sim = createSim(map, NO_ASSISTS, TEST_B_1_PROFILE.rules)
  for (const input of prefix) stepSim(sim, input)
  const inputs = [...prefix]
  for (const input of testB1Follow(sim, plan())) {
    inputs.push(input)
    stepSim(sim, input)
    if (stop(sim)) return { inputs, sim }
  }
  throw new Error('the state was never reached')
}

const STATES = [
  {
    name: 'b1-gate123-ledge-out-carried',
    expect: 'out,carried',
    build: () => inputsUntil(4, () => step4ToCarriedBoth().slice(0, 9), (s) => s.lampGhosts.join(',') === 'out,carried'),
  },
  {
    name: 'b1-gate123-ledge116-out-carried',
    expect: 'out,carried',
    build: () =>
      inputsUntil(
        4,
        () => [...step4ToCarriedBoth().slice(0, 9), go(1, 116, false)],
        (s) => s.lampGhosts.join(',') === 'out,carried' && s.player.x >= 115.9 * T,
      ),
  },
  {
    name: 'b1-gate123-carried-carried',
    expect: 'carried,carried',
    build: () =>
      inputsUntil(
        4,
        () => [...step4ToCarriedBoth(), go(1, 116, false)],
        (s) => s.lampGhosts.join(',') === 'carried,carried' && s.player.x >= 115.9 * T,
      ),
  },
  {
    name: 'b1-gate157-out-carried',
    expect: 'out,carried',
    build: () => inputsUntil(5, () => testB1Step5Moves(135.1, 69, 7), (s) => s.lampGhosts.join(',') === 'out,carried'),
  },
  {
    name: 'b1-gate157-out-out',
    expect: 'out,out',
    build: () => inputsUntil(5, () => testB1Step5Moves(135.1, 69, 7), (s) => s.lampGhosts.join(',') === 'out,out'),
  },
  {
    name: 'b1-gate157-home-out',
    expect: 'home,out',
    build: () => inputsUntil(5, () => testB1Step5Moves(135.1, 130, 7), (s) => s.lampGhosts.join(',') === 'home,out'),
  },
  {
    // Both lamps out, the first ghost faded (its Echo gone, life 0), the second still out, gate still open.
    name: 'b1-gate157-out-out-first-faded',
    expect: 'out,out',
    build: () =>
      inputsUntil(
        5,
        () => step5Stay(135.1, 69, 7),
        (s) => {
          const e = s.lampEchoes[0]
          return (
            s.lampGhosts.join(',') === 'out,out' &&
            s.field.echoes.length === 1 &&
            e != null &&
            e.life <= 0 &&
            s.switches.doors.find((d) => d.x === 157 * T)?.open === true
          )
        },
      ),
  },
  {
    // Both lamps out: both faces blink together in the last second of the longest-living ghost.
    name: 'b1-gate157-blink-on',
    expect: 'out,out',
    build: () =>
      inputsUntil(
        5,
        () => step5Stay(),
        (s) => {
          const longest = longestLife(s)
          return s.lampGhosts.join(',') === 'out,out' && longest > 0 && longest <= 60 && Math.floor(longest / 4) % 2 === 1
        },
      ),
  },
  {
    name: 'b1-gate157-blink-off',
    expect: 'out,out',
    build: () =>
      inputsUntil(
        5,
        () => step5Stay(),
        (s) => {
          const longest = longestLife(s)
          return s.lampGhosts.join(',') === 'out,out' && longest > 0 && longest <= 60 && Math.floor(longest / 4) % 2 === 0
        },
      ),
  },
  {
    // One ghost out and one carried: the face blinks with its own ghost in its last second.
    name: 'b1-gate157-out-carried-blink',
    expect: 'out,carried',
    build: () =>
      inputsUntil(
        5,
        () => step5Stay(135.1, 130, 7),
        (s) => {
          const e = s.lampEchoes[0]
          return s.lampGhosts.join(',') === 'out,carried' && e != null && e.life > 0 && e.life <= 60 && Math.floor(e.life / 4) % 2 === 0
        },
      ),
  },
]

mkdirSync(OUT_DIR, { recursive: true })
const browser = await chromium.launch({ args: ['--mute-audio'] })
let failed = false
try {
  for (const [width, height] of SIZES) {
    for (const state of STATES) {
      const page = await browser.newPage({ viewport: { width, height } })
      try {
        const { inputs, sim } = state.build()
        const response = await page.goto(`${URL_BASE}?level=B-1&freeze=1`, { waitUntil: 'load' })
        if (response?.status() !== 200) throw new Error(`page returned ${response?.status()}`)
        await page.waitForFunction(() => Boolean(window.__echoSkyRun), null, { timeout: 15000 })
        await page.evaluate(() => window.__echoSkyRun.hideControls())
        const got = await page.evaluate((inputs) => {
          const g = window.__echoSkyRun
          let last = g.state()
          for (const input of inputs) last = g.step(input)
          g.hold()
          return { lamps: last.lampGhosts.join(','), x: last.x, room: last.echoRoom }
        }, inputs)
        if (got.lamps !== state.expect) throw new Error(`state mismatch: page ${got.lamps} vs ${state.expect} (x ${got.x})`)
        if (Math.abs(got.x - sim.player.x) > 0.01) throw new Error(`player x mismatch: page ${got.x} vs node ${sim.player.x}`)
        await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
        const base = `${OUT_DIR}/${state.name}-${width}x${height}`
        await page.screenshot({ path: `${base}.png` })
        console.log(`shot: ${base}.png  lamps=${got.lamps} x=${got.x.toFixed(1)} room=${got.room}`)
      } catch (err) {
        failed = true
        console.log(`FAIL  ${state.name} ${width}x${height} — ${err}`)
      } finally {
        await page.close()
      }
    }
  }
} finally {
  await browser.close()
}
process.exit(failed ? 1 : 0)
