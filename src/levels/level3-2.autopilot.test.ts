import { describe, expect, it } from 'vitest'
import { LEVEL_3_2_AUTOPILOT_FRAMES } from './level3-2.times.ts'
import { level32RouteInputs, runLevel32Route } from './level3-2.route.ts'

/**
 * 3-2's automatic clear. The general autopilot only walks right, and the level warps back to ghosts, so
 * the level's own careful route is the reference the medal base is read from.
 */
describe('level 3-2 route reference', () => {
  it('clears without a death, on five Echoes, and matches the recorded frame count', () => {
    const run = runLevel32Route()
    expect(run.won).toBe(true)
    expect(run.died).toBe(false)
    expect(run.deaths).toBe(0)
    expect(run.echoesPlaced).toBe(5)
    expect(run.frames).toBe(LEVEL_3_2_AUTOPILOT_FRAMES)
    const inputs = level32RouteInputs()
    // Five Echoes are placed and the Echo key is pressed once more to start each of the three warps.
    expect(inputs.filter((input) => input.echoPressed)).toHaveLength(8)
    expect(inputs.filter((input) => input.sprint)).toHaveLength(0)
  })
})
