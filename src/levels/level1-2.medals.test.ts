import { describe, expect, it } from 'vitest'
import { medalFor } from '../game/medals.ts'
import { LEVEL_1_2_MEDAL_TIMES } from './level1-2.times.ts'
import { runLevel12FastRoute } from './level1-2.route.ts'

describe('1-2 medal thresholds', () => {
  it('stores the four thresholds derived from the autopilot base and the measured factor', () => {
    // 2051 f × 1.889 × {0.6, 0.8, 1.0, 1.2} = {2324.5, 3099.3, 3874.1, 4648.9} → rounded.
    expect(LEVEL_1_2_MEDAL_TIMES).toEqual({ author: 2324, gold: 3099, silver: 3874, bronze: 4649 })
  })

  it('is strictly ordered author < gold < silver < bronze', () => {
    const m = LEVEL_1_2_MEDAL_TIMES
    expect(m.author).toBeLessThan(m.gold)
    expect(m.gold).toBeLessThan(m.silver)
    expect(m.silver).toBeLessThan(m.bronze)
  })

  it('the fast-route clear earns the author medal, so the route and the medal table agree', () => {
    const run = runLevel12FastRoute()
    expect(run.won).toBe(true)
    expect(run.frames).toBeLessThanOrEqual(LEVEL_1_2_MEDAL_TIMES.author)
  })

  it('maps the stored thresholds onto the medals they name', () => {
    expect(medalFor(LEVEL_1_2_MEDAL_TIMES.author, LEVEL_1_2_MEDAL_TIMES)).toBe('author')
    expect(medalFor(LEVEL_1_2_MEDAL_TIMES.gold, LEVEL_1_2_MEDAL_TIMES)).toBe('gold')
    expect(medalFor(LEVEL_1_2_MEDAL_TIMES.silver, LEVEL_1_2_MEDAL_TIMES)).toBe('silver')
    expect(medalFor(LEVEL_1_2_MEDAL_TIMES.bronze, LEVEL_1_2_MEDAL_TIMES)).toBe('bronze')
  })
})
