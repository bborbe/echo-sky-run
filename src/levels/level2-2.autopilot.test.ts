import { describe, expect, it } from 'vitest'
import { LEVEL_2_2_AUTOPILOT_FRAMES } from './level2-2.times.ts'
import { level22RouteInputs, runLevel22Route } from './level2-2.route.ts'

/**
 * 2-2's automatic clear. The general autopilot jumps off a moving Echo as soon as it stands on it, so it
 * cannot play the level; the level's own careful route is the reference the medal base is read from.
 */
describe('level 2-2 route reference', () => {
  it('clears without a death, on three Echoes, and matches the recorded frame count', () => {
    const run = runLevel22Route()

    expect(run.won).toBe(true)
    expect(run.died).toBe(false)
    expect(run.deaths).toBe(0)
    expect(run.echoesPlaced).toBe(3)
    expect(run.frames).toBe(LEVEL_2_2_AUTOPILOT_FRAMES)
    const inputs = level22RouteInputs()
    // The switch, the practice ride and the moment: all three Echoes are left without the run key.
    expect(inputs.filter((input) => input.echoPressed)).toHaveLength(3)
    expect(inputs.filter((input) => input.echoPressed && input.sprint)).toHaveLength(0)
    // The run key is held for the jumps that need it, and not for the Echoes.
    expect(inputs.filter((input) => input.sprint).length).toBeGreaterThan(0)
  })
})
