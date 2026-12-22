import { describe, expect, it } from 'vitest'
import { LEVEL_1_2_ROWS, LEVEL_META } from './level1-2.level.ts'
import { profileRules } from './level-rules.ts'
import { LEVEL_1_2_AUTOPILOT_FRAMES } from './level1-2.times.ts'
import { runAutopilot } from '../toolkit/autopilot.ts'
import type { LevelToolkitProfile } from '../toolkit/level.ts'

const LEVEL: LevelToolkitProfile = {
  id: '1-2',
  rows: LEVEL_1_2_ROWS,
  echoAtX: null,
  rules: profileRules(LEVEL_META),
}

/**
 * The autopilot's no-sprint clear — the reference the medal table multiplies by `MEDAL_FACTOR` and the
 * baseline the fast route has to beat. The sprint boost is never engaged, so the top speed is
 * `RUN_MAX`; the P-meter still fills from running at `RUN_MAX`, but nothing unlocks `SPRINT_MAX`
 * without the key.
 */
describe('level 1-2 autopilot reference', () => {
  it('clears with no deaths and matches the recorded frame count', () => {
    const run = runAutopilot(LEVEL, { sprint: false })

    expect(run.won).toBe(true)
    expect(run.died).toBe(false)
    expect(run.deaths).toBe(0)
    expect(run.echoesPlaced).toBe(0)
    expect(run.frames).toBe(LEVEL_1_2_AUTOPILOT_FRAMES)
  })
})
