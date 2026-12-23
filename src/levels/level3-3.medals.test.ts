import { describe, expect, it } from 'vitest'
import { medalFor } from '../game/medals.ts'
import { LEVEL_3_3_AUTOPILOT_FRAMES, LEVEL_3_3_MEDAL_TIMES } from './level3-3.times.ts'
import { runLevel33FastRoute } from './level3-3.route.ts'

describe('3-3 medal thresholds', () => {
  it('stores the four thresholds derived from the route base and the measured factor', () => {
    // 2449 f × 1.889 × {0.6, 0.8, 1.0, 1.2} = {2775.5, 3700.7, 4625.9, 5551.1} → rounded.
    expect(LEVEL_3_3_MEDAL_TIMES).toEqual({ author: 2776, gold: 3701, silver: 4626, bronze: 5551 })
    expect(LEVEL_3_3_AUTOPILOT_FRAMES).toBe(2449)
  })

  it('is strictly ordered author < gold < silver < bronze', () => {
    const m = LEVEL_3_3_MEDAL_TIMES
    expect(m.author).toBeLessThan(m.gold)
    expect(m.gold).toBeLessThan(m.silver)
    expect(m.silver).toBeLessThan(m.bronze)
  })

  it('the fast route earns the author medal: it is another run than the base, so a table that is too tight fails here', () => {
    const run = runLevel33FastRoute()
    expect(run.won).toBe(true)
    expect(run.frames).toBeLessThanOrEqual(LEVEL_3_3_MEDAL_TIMES.author)
  })

  it('maps the stored thresholds onto the medals they name', () => {
    expect(medalFor(LEVEL_3_3_MEDAL_TIMES.author, LEVEL_3_3_MEDAL_TIMES)).toBe('author')
    expect(medalFor(LEVEL_3_3_MEDAL_TIMES.gold, LEVEL_3_3_MEDAL_TIMES)).toBe('gold')
    expect(medalFor(LEVEL_3_3_MEDAL_TIMES.silver, LEVEL_3_3_MEDAL_TIMES)).toBe('silver')
    expect(medalFor(LEVEL_3_3_MEDAL_TIMES.bronze, LEVEL_3_3_MEDAL_TIMES)).toBe('bronze')
  })
})
