import { describe, expect, it } from 'vitest'
import { medalFor } from '../game/medals.ts'
import { LEVEL_1_3_MEDAL_TIMES } from './level1-3.times.ts'
import { runLevel13FastRoute } from './level1-3.route.ts'

describe('1-3 medal thresholds', () => {
  it('stores the four thresholds derived from the autopilot base and the measured factor', () => {
    // 2323 f × 1.889 × {0.6, 0.8, 1.0, 1.2} = {2632.7, 3510.3, 4387.9, 5265.5} → rounded.
    expect(LEVEL_1_3_MEDAL_TIMES).toEqual({ author: 2633, gold: 3510, silver: 4388, bronze: 5265 })
  })

  it('is strictly ordered author < gold < silver < bronze', () => {
    const m = LEVEL_1_3_MEDAL_TIMES
    expect(m.author).toBeLessThan(m.gold)
    expect(m.gold).toBeLessThan(m.silver)
    expect(m.silver).toBeLessThan(m.bronze)
  })

  it('the fast-route clear earns the author medal, so the route and the medal table agree', () => {
    const run = runLevel13FastRoute()
    expect(run.won).toBe(true)
    expect(run.frames).toBeLessThanOrEqual(LEVEL_1_3_MEDAL_TIMES.author)
  })

  it('maps the stored thresholds onto the medals they name', () => {
    expect(medalFor(LEVEL_1_3_MEDAL_TIMES.author, LEVEL_1_3_MEDAL_TIMES)).toBe('author')
    expect(medalFor(LEVEL_1_3_MEDAL_TIMES.gold, LEVEL_1_3_MEDAL_TIMES)).toBe('gold')
    expect(medalFor(LEVEL_1_3_MEDAL_TIMES.silver, LEVEL_1_3_MEDAL_TIMES)).toBe('silver')
    expect(medalFor(LEVEL_1_3_MEDAL_TIMES.bronze, LEVEL_1_3_MEDAL_TIMES)).toBe('bronze')
  })
})
