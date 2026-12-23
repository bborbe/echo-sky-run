import { describe, expect, it } from 'vitest'
import { LEVEL_2_4_AUTOPILOT_FRAMES } from './level2-4.times.ts'
import { level24RouteInputs, runLevel24Route } from './level2-4.route.ts'

/**
 * 2-4's automatic clear. The general autopilot knows nothing of a lift, a called container or a ship, so the level's own careful route is the reference the medal base is read from.
 */
describe('level 2-4 route reference', () => {
  it('clears without a death, on five Echoes, and matches the recorded frame count', () => {
    const run = runLevel24Route()

    expect(run.won).toBe(true)
    expect(run.died).toBe(false)
    expect(run.deaths).toBe(0)
    expect(run.echoesPlaced).toBe(5)
    expect(run.frames).toBe(LEVEL_2_4_AUTOPILOT_FRAMES)
    const inputs = level24RouteInputs()
    // The ferry, the messenger, the tender, the way out and the last departure: five Echoes.
    expect(inputs.filter((input) => input.echoPressed)).toHaveLength(5)
    // The run key only at the three launches whose Echo must be fast: the tender, the way out and the ship.
    expect(inputs.filter((input) => input.echoPressed && input.sprint)).toHaveLength(3)
    expect(inputs.filter((input) => input.sprint).length).toBeLessThan(LEVEL_2_4_AUTOPILOT_FRAMES * 0.2)
    // He climbs the net.
    expect(inputs.filter((input) => input.up === true).length).toBeGreaterThan(60)
  })
})
