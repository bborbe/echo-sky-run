import { describe, expect, it } from 'vitest'
import { NO_ASSISTS, type Assists } from '../game/assists.ts'
import { createSim, stepSim } from '../game/sim.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { runAutopilot } from '../toolkit/autopilot.ts'
import type { LevelToolkitProfile } from '../toolkit/level.ts'
import { ECHO_LIFE_ASSIST_F, ECHO_LIFE_F } from '../echo/echo.ts'
import { levelRouteFor } from './autopilot-routes.ts'
import { LEVEL_1_1_ROWS } from './level1-1.level.ts'
import { LEVEL_1_2_ROWS } from './level1-2.level.ts'
import { OLD_LEVEL_1_1_ECHO_AT_X, OLD_LEVEL_1_1_ROWS } from './fixtures/old-level1-1.ts'
import { OLD_LEVEL_1_2_ROWS } from './fixtures/old-level1-2.ts'
import { OLD_LEVEL_1_3_PROFILE } from './fixtures/old-level1-3.route.ts'
import { LEVEL_1_3_ROWS } from './level1-3.level.ts'
import { runLevel13Route } from './level1-3.route.ts'
import { LEVEL_1_3_AUTOPILOT_FRAMES } from './level1-3.times.ts'
import { LEVEL_1_4_ROWS } from './level1-4.level.ts'
import { runLevel14Route } from './level1-4.route.ts'
import { LEVEL_1_4_AUTOPILOT_FRAMES } from './level1-4.times.ts'
import { completeLevel, MAP_NODE_IDS } from './map.ts'
import { worldCleared } from './completion.ts'
import { freshSave, markSkipped } from '../save/save.ts'

/** Every assist on at once — the state a player who needs help actually plays in. */
const ALL_ASSISTS: Assists = { invincible: true, longEcho: true, recharge: true, skip: true }

/** The old layouts, which the rightward autopilot can play, under the names of their debug rooms.
 *  The levels 1-1 to 1-4 that ship turn round; their own routes play them below. */
const LEVELS: readonly LevelToolkitProfile[] = [
  { id: 'test-old-1-1', rows: OLD_LEVEL_1_1_ROWS, echoAtX: OLD_LEVEL_1_1_ECHO_AT_X, rules: {} },
  { id: 'test-old-1-2', rows: OLD_LEVEL_1_2_ROWS, echoAtX: null, rules: {} },
  { ...OLD_LEVEL_1_3_PROFILE, id: 'test-old-1-3' },
]

/** The levels 1-1 to 1-4 that ship: each turns round, so its own scripted route plays it, on the populated level. */
const TURNING = [
  { id: '1-1', rows: LEVEL_1_1_ROWS },
  { id: '1-2', rows: LEVEL_1_2_ROWS },
  { id: '1-3', rows: LEVEL_1_3_ROWS },
  { id: '1-4', rows: LEVEL_1_4_ROWS },
] as const

/** Play a shipped level's route with these assists: how it ended, the hits he took, the longest-lived Echo. */
function playRoute(level: (typeof TURNING)[number], assists: Assists) {
  const sim = createSim(parseLevel(level.rows), assists)
  const driver = levelRouteFor(level.id)!.driver()
  let echoLife = 0
  let hits = 0
  let power = sim.power
  for (let f = 0; f < 4000 && !sim.goalReached && sim.deaths === 0; f++) {
    stepSim(sim, driver.input(sim))
    for (const echo of sim.field.echoes) echoLife = Math.max(echoLife, echo.life)
    if (power === 'super' && sim.power === 'small') hits += 1
    power = sim.power
  }
  return { won: sim.goalReached, deaths: sim.deaths, hits, echoLife }
}

describe('assists never block completion', () => {
  for (const level of TURNING) {
    it(`clears the shipped level ${level.id} with every assist on, and the long Echo${level.id === '1-1' ? ' and the shield are' : ' is'} at work`, () => {
      const helped = playRoute(level, ALL_ASSISTS)
      expect(helped).toMatchObject({ won: true, deaths: 0, hits: 0 })
      expect(helped.echoLife).toBeGreaterThan(ECHO_LIFE_F)
      expect(helped.echoLife).toBeLessThanOrEqual(ECHO_LIFE_ASSIST_F)
      // The control: the same route without them. On 1-1 a goomba on the way home costs it Super.
      const plain = playRoute(level, NO_ASSISTS)
      expect(plain).toMatchObject({ won: true, deaths: 0, hits: level.id === '1-1' ? 1 : 0 })
      expect(plain.echoLife).toBeLessThanOrEqual(ECHO_LIFE_F)
    })
  }

  for (const level of LEVELS) {
    it(`clears level ${level.id} with every assist on`, () => {
      // The same autopilot, the same route — only the assist value differs from the control below.
      const run = runAutopilot(level, { sprint: false, assists: ALL_ASSISTS })
      expect(run.won).toBe(true)
    })
  }

  it('clears the 1-3 that ships with every assist on, on its own route', () => {
    // The bot stands at an Echo that lasts half as long again, and Pip gets through all the same.
    const run = runLevel13Route({ assists: ALL_ASSISTS })
    expect({ won: run.won, deaths: run.deaths, echoes: run.echoesPlaced }).toEqual({ won: true, deaths: 0, echoes: 2 })
    expect(runLevel13Route().frames).toBe(LEVEL_1_3_AUTOPILOT_FRAMES)
  })

  it('clears the 1-4 that ships with every assist on, on its own route', () => {
    // An Echo that lasts half as long again holds the gate longer, and hangs over the second lift longer.
    const run = runLevel14Route({ assists: ALL_ASSISTS })
    expect({ won: run.won, deaths: run.deaths, echoes: run.echoesPlaced }).toEqual({ won: true, deaths: 0, echoes: 3 })
    expect(runLevel14Route().frames).toBe(LEVEL_1_4_AUTOPILOT_FRAMES)
  })

  it('clears the same levels with the assists off, so the assertion above can distinguish', () => {
    for (const level of LEVELS) {
      expect(runAutopilot(level, { sprint: false }).won).toBe(true)
    }
  })
})

describe('the 100 % marker is reachable with every assist on', () => {
  it('appears when the world is cleared with all assists on and one level skipped', () => {
    // The full-assist runs prove the assists do not block completion...
    for (const level of LEVELS) {
      expect(runAutopilot(level, { sprint: false, assists: ALL_ASSISTS }).won, level.id).toBe(true)
    }
    for (const level of TURNING) expect(playRoute(level, ALL_ASSISTS).won, level.id).toBe(true)
    // ...and the marker reads the cleared set, where a skip counts as cleared (operator decision).
    let save = freshSave()
    for (const id of MAP_NODE_IDS) {
      save = id === '1-3' ? markSkipped(save, id) : completeLevel(save, id, 10)
    }
    expect(worldCleared(save)).toBe(true)

    // A build where the skip leaves the marker off fails: without the skip, the marker is off.
    const noSkip = MAP_NODE_IDS.filter((id) => id !== '1-3').reduce(
      (s, id) => completeLevel(s, id, 10),
      freshSave(),
    )
    expect(worldCleared(noSkip)).toBe(false)
  })
})
