import { describe, expect, it } from 'vitest'
import { LEVEL_4_3_AUTOPILOT_FRAMES } from './level4-3.times.ts'
import { level43RouteInputs, runLevel43Route } from './level4-3.route.ts'

/**
 * 4-3's automatic clear. The general autopilot only runs to the right, and this way leaves Echoes over belts,
 * rides them and waits for saws and a lift; the level's own careful route is the reference the medal base is read from.
 */
describe('level 4-3 route reference', () => {
  it('clears without a death, on five Echoes, and matches the recorded frame count', () => {
    const run = runLevel43Route()

    expect(run.won).toBe(true)
    expect(run.died).toBe(false)
    expect(run.deaths).toBe(0)
    // Over the first belt, over the lift, over the belt that feeds the draft, before the slit and over the pit.
    expect(run.echoesPlaced).toBe(5)
    expect(run.frames).toBe(LEVEL_4_3_AUTOPILOT_FRAMES)
    const inputs = level43RouteInputs()
    expect(inputs.filter((input) => input.echoPressed)).toHaveLength(5)
    expect(inputs.filter((input) => input.sprint)).toHaveLength(0)
  })
})
