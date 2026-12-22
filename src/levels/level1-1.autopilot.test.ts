import { describe, expect, it } from 'vitest'
import { LEVEL_1_1_ROWS } from './level1-1.level.ts'
import { LEVEL_1_1_AUTOPILOT_FRAMES } from './level1-1.times.ts'
import { runLevel11Route } from './level1-1.route.ts'

/**
 * 1-1's automatic clear. First Flight goes out to the mill and comes back over the roofs, so the
 * general rightward autopilot cannot play it; the level's own scripted route is the reference the
 * medal base is read from.
 */
describe('level 1-1 route reference', () => {
  it('clears with no deaths and matches the recorded frame count', () => {
    const run = runLevel11Route({ rows: LEVEL_1_1_ROWS })

    expect(run.won).toBe(true)
    expect(run.died).toBe(false)
    expect(run.deaths).toBe(0)
    expect(run.echoesPlaced).toBe(3)
    expect(run.frames).toBe(LEVEL_1_1_AUTOPILOT_FRAMES)
  })
})
