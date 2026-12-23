import { describe, expect, it } from 'vitest'
import { LEVEL_3_3_AUTOPILOT_FRAMES } from './level3-3.times.ts'
import { level33RouteInputs, runLevel33Route } from './level3-3.route.ts'

/**
 * 3-3's automatic clear. The general autopilot only walks right, and the level warps back to ghosts, so
 * the level's own careful route is the reference the medal base is read from.
 */
describe('level 3-3 route reference', () => {
  it('clears without a death, on four Echoes, and matches the recorded frame count', () => {
    const run = runLevel33Route()
    expect(run.won).toBe(true)
    expect(run.died).toBe(false)
    expect(run.deaths).toBe(0)
    expect(run.echoesPlaced).toBe(4)
    expect(run.frames).toBe(LEVEL_3_3_AUTOPILOT_FRAMES)
    const inputs = level33RouteInputs()
    // Four Echoes are placed and the Echo key is pressed once more to start each of the three warps.
    expect(inputs.filter((input) => input.echoPressed)).toHaveLength(7)
    expect(inputs.filter((input) => input.sprint)).toHaveLength(0)
  })
})
