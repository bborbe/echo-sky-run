import { describe, expect, it } from 'vitest'
import { LEVEL_1_2_ROWS } from './level1-2.level.ts'
import { LEVEL_1_2_AUTOPILOT_FRAMES } from './level1-2.times.ts'
import { runLevel12Route } from './level1-2.route.ts'

/**
 * 1-2's automatic clear. The Millrace turns round three times, so the general rightward autopilot cannot
 * play it; the level's own scripted route is the reference the medal base is read from.
 */
describe('level 1-2 route reference', () => {
  it('clears with no deaths and matches the recorded frame count', () => {
    const run = runLevel12Route({ rows: LEVEL_1_2_ROWS })

    expect(run.won).toBe(true)
    expect(run.died).toBe(false)
    expect(run.deaths).toBe(0)
    expect(run.echoesPlaced).toBe(4)
    expect(run.frames).toBe(LEVEL_1_2_AUTOPILOT_FRAMES)
  })
})
