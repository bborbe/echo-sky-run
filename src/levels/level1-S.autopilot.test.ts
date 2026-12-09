import { describe, expect, it } from 'vitest'
import { LEVEL_1_S_AUTOPILOT_FRAMES } from './level1-S.times.ts'
import { LEVEL_1_S_FAST_FRAMES, runLevel1SCasual, runLevel1SFastRoute } from './level1-S.route.ts'

/**
 * 1-S's autopilot reference runs. The casual baseline is the no-sprint clear the medal table multiplies;
 * the fast route is the held-sprint clear. Both cross the two Echo gaps with one placement each.
 */
describe('level 1-S autopilot reference', () => {
  it('clears on the casual (no-sprint) plan, placing one Echo per gap', () => {
    const run = runLevel1SCasual()

    expect(run.won).toBe(true)
    expect(run.died).toBe(false)
    expect(run.deaths).toBe(0)
    expect(run.echoesPlaced).toBe(2)
    expect(run.frames).toBe(LEVEL_1_S_AUTOPILOT_FRAMES)
  })

  it('the held-sprint fast route clears and is faster than the casual baseline', () => {
    const run = runLevel1SFastRoute()

    expect(run.won).toBe(true)
    expect(run.deaths).toBe(0)
    expect(run.frames).toBe(LEVEL_1_S_FAST_FRAMES)
    expect(run.frames).toBeLessThan(LEVEL_1_S_AUTOPILOT_FRAMES)
  })
})
