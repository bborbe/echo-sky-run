import { describe, expect, it } from 'vitest'
import { LEVEL_2_3_AUTOPILOT_FRAMES } from './level2-3.times.ts'
import { level23RouteInputs, runLevel23Route } from './level2-3.route.ts'

/**
 * 2-3's automatic clear. The general autopilot presses no Up key, so it cannot climb the level's nets; the level's own careful route is the reference the medal base is read from.
 */
describe('level 2-3 route reference', () => {
  it('clears without a death, on three Echoes, and matches the recorded frame count', () => {
    const run = runLevel23Route()

    expect(run.won).toBe(true)
    expect(run.died).toBe(false)
    expect(run.deaths).toBe(0)
    expect(run.echoesPlaced).toBe(3)
    expect(run.frames).toBe(LEVEL_2_3_AUTOPILOT_FRAMES)
    const inputs = level23RouteInputs()
    // The hatch, the bot and the moment: all three Echoes are left without the run key.
    expect(inputs.filter((input) => input.echoPressed)).toHaveLength(3)
    expect(inputs.filter((input) => input.echoPressed && input.sprint)).toHaveLength(0)
    // He never needs it, and he climbs.
    expect(inputs.filter((input) => input.sprint)).toHaveLength(0)
    expect(inputs.filter((input) => input.up === true).length).toBeGreaterThan(300)
  })
})
