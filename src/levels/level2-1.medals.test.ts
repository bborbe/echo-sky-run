import { describe, expect, it } from 'vitest'
import { medalFor } from '../game/medals.ts'
import { LEVEL_2_1_AUTOPILOT_FRAMES, LEVEL_2_1_MEDAL_TIMES } from './level2-1.times.ts'
import { runLevel21FastRoute } from './level2-1.route.ts'

describe('2-1 medal thresholds', () => {
  it('stores the four thresholds derived from the route base and the measured factor', () => {
    // 1733 f × 1.889 × {0.6, 0.8, 1.0, 1.2} = {1964.1, 2618.8, 3273.4, 3928.1} → rounded.
    expect(LEVEL_2_1_MEDAL_TIMES).toEqual({ author: 1964, gold: 2619, silver: 3273, bronze: 3928 })
    expect(LEVEL_2_1_AUTOPILOT_FRAMES).toBe(1733)
  })

  it('is strictly ordered author < gold < silver < bronze', () => {
    const m = LEVEL_2_1_MEDAL_TIMES
    expect(m.author).toBeLessThan(m.gold)
    expect(m.gold).toBeLessThan(m.silver)
    expect(m.silver).toBeLessThan(m.bronze)
  })

  it('the fast route earns the author medal: it is another run than the base, so a table that is too tight fails here', () => {
    const run = runLevel21FastRoute()
    expect(run.won).toBe(true)
    expect(run.frames).toBeLessThanOrEqual(LEVEL_2_1_MEDAL_TIMES.author)
  })

  it('maps the stored thresholds onto the medals they name', () => {
    expect(medalFor(LEVEL_2_1_MEDAL_TIMES.author, LEVEL_2_1_MEDAL_TIMES)).toBe('author')
    expect(medalFor(LEVEL_2_1_MEDAL_TIMES.gold, LEVEL_2_1_MEDAL_TIMES)).toBe('gold')
    expect(medalFor(LEVEL_2_1_MEDAL_TIMES.silver, LEVEL_2_1_MEDAL_TIMES)).toBe('silver')
    expect(medalFor(LEVEL_2_1_MEDAL_TIMES.bronze, LEVEL_2_1_MEDAL_TIMES)).toBe('bronze')
  })
})
