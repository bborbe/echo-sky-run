import { describe, expect, it } from 'vitest'
import { LEVEL_3_1_AUTOPILOT_FRAMES } from './level3-1.times.ts'
import { level31RouteInputs, runLevel31Route } from './level3-1.route.ts'

/**
 * 3-1's automatic clear. The general autopilot only walks right, and the level turns round in every well,
 * so the level's own careful route is the reference the medal base is read from.
 */
describe('level 3-1 route reference', () => {
  it('clears without a death, on six Echoes, and matches the recorded frame count', () => {
    const run = runLevel31Route()
    expect(run.won).toBe(true)
    expect(run.died).toBe(false)
    expect(run.deaths).toBe(0)
    expect(run.echoesPlaced).toBe(6)
    expect(run.frames).toBe(LEVEL_3_1_AUTOPILOT_FRAMES)
    const inputs = level31RouteInputs()
    // Six Echoes are placed, and the Echo key is pressed once more to start each of the four warps.
    expect(inputs.filter((input) => input.echoPressed)).toHaveLength(10)
    // The route never sprints.
    expect(inputs.filter((input) => input.sprint)).toHaveLength(0)
  })
})
