import { describe, expect, it } from 'vitest'
import { LEVEL_4_2_AUTOPILOT_FRAMES } from './level4-2.times.ts'
import { level42RouteInputs, runLevel42Route } from './level4-2.route.ts'

/**
 * 4-2's automatic clear. The general autopilot only runs to the right, and this way leaves Echoes in the
 * water, jumps back off them and waits for an eel and a fan; the level's own careful route is the reference the medal base is read from.
 */
describe('level 4-2 route reference', () => {
  it('clears without a death, on five Echoes, and matches the recorded frame count', () => {
    const run = runLevel42Route()

    expect(run.won).toBe(true)
    expect(run.died).toBe(false)
    expect(run.deaths).toBe(0)
    // The first stream, the pool, the grating, the pit and the last stream.
    expect(run.echoesPlaced).toBe(5)
    expect(run.frames).toBe(LEVEL_4_2_AUTOPILOT_FRAMES)
    const inputs = level42RouteInputs()
    expect(inputs.filter((input) => input.echoPressed)).toHaveLength(5)
    expect(inputs.filter((input) => input.sprint)).toHaveLength(0)
  })
})
