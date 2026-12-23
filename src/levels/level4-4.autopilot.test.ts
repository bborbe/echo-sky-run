import { describe, expect, it } from 'vitest'
import { LEVEL_4_4_AUTOPILOT_FRAMES } from './level4-4.times.ts'
import { level44RouteInputs, runLevel44Route } from './level4-4.route.ts'

/**
 * 4-4's automatic clear. The general autopilot only walks right, and the level hands one Echo from force to
 * force, waits for a saw, a door, a fan and an eels, so the level's own careful route is the reference the medal
 * base is read from.
 */
describe('level 4-4 route reference', () => {
  it('clears without a death, on five Echoes, and matches the recorded frame count', () => {
    const run = runLevel44Route()

    expect(run.won).toBe(true)
    expect(run.died).toBe(false)
    expect(run.deaths).toBe(0)
    // The shaft, the chimney, the stream under the wall, the stream to the switch and the flood.
    expect(run.echoesPlaced).toBe(5)
    expect(run.frames).toBe(LEVEL_4_4_AUTOPILOT_FRAMES)
    const inputs = level44RouteInputs()
    expect(inputs.filter((input) => input.echoPressed)).toHaveLength(5)
    expect(inputs.filter((input) => input.sprint)).toHaveLength(0)
  })
})
