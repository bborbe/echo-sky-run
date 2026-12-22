import { describe, expect, it } from 'vitest'
import { runAutopilot } from '../../toolkit/autopilot.ts'
import { TILE } from '../../physics/constants.ts'
import { OLD_LEVEL_1_4_AUTOPILOT_FRAMES } from './old-level1-4.times.ts'
import {
  OLD_LEVEL_1_4_CASUAL_SPRINT_UNTIL_TILE,
  OLD_LEVEL_1_4_PROFILE as LEVEL,
  oldLevel14CasualSprintAt,
  runOldLevel14Casual,
} from './old-level1-4.route.ts'

/**
 * The autopilot's casual clear. 1-4 has no no-sprint clear — a walker is squashed by the second intro
 * piston — so the casual baseline is the slowest surviving walking-pace plan: sprint the lead-in,
 * release before that piston, walk the rest at `RUN_MAX`. It is the base the medal table multiplies by
 * `MEDAL_FACTOR` and the baseline the fast route has to beat.
 */
describe('the old level 1-4 autopilot reference', () => {
  it('clears on the walking-pace casual plan, spending the Echo as the decoy', () => {
    const run = runOldLevel14Casual()

    expect(run.won).toBe(true)
    expect(run.died).toBe(false)
    expect(run.deaths).toBe(0)
    expect(run.echoesPlaced).toBeGreaterThanOrEqual(1)
    expect(run.frames).toBe(OLD_LEVEL_1_4_AUTOPILOT_FRAMES)
  })

  it('releases the sprint before the second intro piston, so the plan is a window and not a held key', () => {
    expect(oldLevel14CasualSprintAt(0)).toBe(true)
    expect(oldLevel14CasualSprintAt((OLD_LEVEL_1_4_CASUAL_SPRINT_UNTIL_TILE - 1) * TILE)).toBe(true)
    expect(oldLevel14CasualSprintAt(OLD_LEVEL_1_4_CASUAL_SPRINT_UNTIL_TILE * TILE)).toBe(false)
    // A held sprint is the toolkit's own clear, and it is much faster than the casual pace.
    expect(runAutopilot(LEVEL, { sprint: true }).frames).toBeLessThan(OLD_LEVEL_1_4_AUTOPILOT_FRAMES)
  })
})
