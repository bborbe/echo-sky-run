import { describe, expect, it } from 'vitest'
import { LEVEL_2_1_AUTOPILOT_FRAMES } from './level2-1.times.ts'
import { level21RouteInputs, runLevel21Route } from './level2-1.route.ts'

/**
 * 2-1's automatic clear. The general autopilot jumps off a moving Echo as soon as it stands on it, so it cannot
 * play the level; the level's own careful route is the reference the medal base is read from.
 */
describe('level 2-1 route reference', () => {
  it('clears without a death, on four Echoes, holds the run key for the moment alone, and matches the recorded frame count', () => {
    const run = runLevel21Route()

    expect(run.won).toBe(true)
    expect(run.died).toBe(false)
    expect(run.deaths).toBe(0)
    expect(run.echoesPlaced).toBe(4)
    expect(run.frames).toBe(LEVEL_2_1_AUTOPILOT_FRAMES)
    const inputs = level21RouteInputs()
    const first = inputs.findIndex((input) => input.sprint)
    // The three slow Echoes are left before he first touches the run key.
    expect(inputs.slice(0, first).filter((input) => input.echoPressed)).toHaveLength(3)
    expect(inputs.filter((input) => input.echoPressed && input.sprint)).toHaveLength(1)
  })
})
