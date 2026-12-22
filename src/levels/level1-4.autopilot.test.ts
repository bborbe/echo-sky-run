import { describe, expect, it } from 'vitest'
import { LEVEL_1_4_AUTOPILOT_FRAMES } from './level1-4.times.ts'
import { level14RouteInputs, runLevel14Route } from './level1-4.route.ts'

/**
 * 1-4's automatic clear. The way climbs to and fro through the mill, so the general rightward autopilot cannot
 * play it; the level's own careful route is the reference the medal base is read from.
 */
describe('level 1-4 route reference', () => {
  it('clears without a sprint, a death or a hit, on three Echoes, and matches the recorded frame count', () => {
    const run = runLevel14Route()

    expect(run.won).toBe(true)
    expect(run.died).toBe(false)
    expect(run.deaths).toBe(0)
    expect(run.echoesPlaced).toBe(3)
    expect(run.frames).toBe(LEVEL_1_4_AUTOPILOT_FRAMES)
    expect(level14RouteInputs().some((input) => input.sprint)).toBe(false)
  })
})
