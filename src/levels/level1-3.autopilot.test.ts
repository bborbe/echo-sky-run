import { describe, expect, it } from 'vitest'
import { LEVEL_1_3_AUTOPILOT_FRAMES } from './level1-3.times.ts'
import { level13RouteInputs, runLevel13Route } from './level1-3.route.ts'

/**
 * 1-3's automatic clear. The way goes past the hatch and back, so the general rightward autopilot cannot
 * play it; the level's own careful route is the reference the medal base is read from.
 */
describe('level 1-3 route reference', () => {
  it('clears without a sprint, a death or a hit, on three Echoes, and matches the recorded frame count', () => {
    const run = runLevel13Route()

    expect(run.won).toBe(true)
    expect(run.died).toBe(false)
    expect(run.deaths).toBe(0)
    expect(run.echoesPlaced).toBe(3)
    expect(run.frames).toBe(LEVEL_1_3_AUTOPILOT_FRAMES)
    expect(level13RouteInputs().some((input) => input.sprint)).toBe(false)
  })
})
