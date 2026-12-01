import { describe, expect, it } from 'vitest'
import { LEVEL_1_3_ECHO_X, LEVEL_ROWS } from './level1-3.level.ts'
import { LEVEL_1_3_AUTOPILOT_FRAMES } from './level1-3.times.ts'
import { runAutopilot } from '../toolkit/autopilot.ts'
import type { LevelToolkitProfile } from '../toolkit/level.ts'

const LEVEL: LevelToolkitProfile = {
  id: '1-3',
  rows: LEVEL_ROWS,
  echoAtX: LEVEL_1_3_ECHO_X,
}

/**
 * The autopilot's no-sprint clear — the reference the medal table multiplies by `MEDAL_FACTOR` and the
 * baseline the fast route has to beat. The sprint boost is never engaged, so the top speed is
 * `RUN_MAX`; the P-meter still fills from running at `RUN_MAX`, but nothing unlocks `SPRINT_MAX`
 * without the key.
 */
describe('level 1-3 autopilot reference', () => {
  it('clears with no deaths and matches the recorded frame count', () => {
    const run = runAutopilot(LEVEL, { sprint: false })

    expect(run.won).toBe(true)
    expect(run.died).toBe(false)
    expect(run.deaths).toBe(0)
    expect(run.echoesPlaced).toBe(0)
    expect(run.frames).toBe(LEVEL_1_3_AUTOPILOT_FRAMES)
  })
})
