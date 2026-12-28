import { describe, expect, it } from 'vitest'
import { LEVEL_4_1_AUTOPILOT_FRAMES } from './level4-1.times.ts'
import { level41RouteInputs, runLevel41Route } from './level4-1.route.ts'

/**
 * 4-1's automatic clear. The general autopilot only runs to the right, and this way goes back twice and waits for a
 * fan; the level's own careful route is the reference the medal base is read from.
 */
describe('level 4-1 route reference', () => {
  it('clears without a death, on seven Echoes, and matches the recorded frame count', () => {
    const run = runLevel41Route()

    expect(run.won).toBe(true)
    expect(run.died).toBe(false)
    expect(run.deaths).toBe(0)
    // The first ride, two in the tower, the hanging wind, the hall, the pit and the tall shaft.
    expect(run.echoesPlaced).toBe(7)
    expect(run.frames).toBe(LEVEL_4_1_AUTOPILOT_FRAMES)
    const inputs = level41RouteInputs()
    expect(inputs.filter((input) => input.echoPressed)).toHaveLength(7)
    expect(inputs.filter((input) => input.sprint)).toHaveLength(0)
  })
})
