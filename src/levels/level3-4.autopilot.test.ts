import { describe, expect, it } from 'vitest'
import { LEVEL_3_4_AUTOPILOT_FRAMES } from './level3-4.times.ts'
import { level34RouteInputs, runLevel34Route } from './level3-4.route.ts'

/**
 * 3-4's automatic clear. The general autopilot only walks right, and the level warps back to ghosts,
 * so the level's own careful route is the reference the medal base is read from.
 */
describe('level 3-4 route reference', () => {
  it('clears without a death, on three Echoes, and matches the recorded frame count', () => {
    const run = runLevel34Route()
    expect(run.won).toBe(true)
    expect(run.died).toBe(false)
    expect(run.deaths).toBe(0)
    expect(run.echoesPlaced).toBe(3)
    expect(run.frames).toBe(LEVEL_3_4_AUTOPILOT_FRAMES)
    const inputs = level34RouteInputs()
    // Three Echoes are placed and the Echo key is pressed once more to start each of the two warps.
    expect(inputs.filter((input) => input.echoPressed)).toHaveLength(5)
    expect(inputs.filter((input) => input.sprint)).toHaveLength(0)
  })
})
