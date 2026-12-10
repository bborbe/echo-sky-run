import { describe, expect, it } from 'vitest'
import { medalFor } from '../game/medals.ts'
import { LEVEL_1_4_MEDAL_TIMES } from './level1-4.times.ts'
import { LEVEL_1_4_FAST_FRAMES, runLevel14FastRoute } from './level1-4.route.ts'

describe('1-4 medal thresholds', () => {
  it('stores the four thresholds derived from the autopilot base and the measured factor', () => {
    // 2130 f × 1.889 × {0.6, 0.8, 1.0, 1.2} → {2414, 3219, 4023, 4828}.
    expect(LEVEL_1_4_MEDAL_TIMES).toEqual({ author: 2414, gold: 3219, silver: 4023, bronze: 4828 })
  })

  it('is strictly ordered author < gold < silver < bronze', () => {
    const m = LEVEL_1_4_MEDAL_TIMES
    expect(m.author).toBeLessThan(m.gold)
    expect(m.gold).toBeLessThan(m.silver)
    expect(m.silver).toBeLessThan(m.bronze)
  })

  it('the fast-route clear earns at least gold, so the route and the medal table agree', () => {
    const run = runLevel14FastRoute()
    expect(run.won).toBe(true)
    expect(run.frames).toBe(LEVEL_1_4_FAST_FRAMES)
    // At least gold is the bar; the route actually beats the author time, as 1-2's and 1-3's do.
    expect(run.frames).toBeLessThanOrEqual(LEVEL_1_4_MEDAL_TIMES.gold)
    expect(run.frames).toBeLessThanOrEqual(LEVEL_1_4_MEDAL_TIMES.author)
    expect(medalFor(run.frames, LEVEL_1_4_MEDAL_TIMES)).toBe('author')
  })

  it('maps the stored thresholds onto the medals they name', () => {
    expect(medalFor(LEVEL_1_4_MEDAL_TIMES.author, LEVEL_1_4_MEDAL_TIMES)).toBe('author')
    expect(medalFor(LEVEL_1_4_MEDAL_TIMES.gold, LEVEL_1_4_MEDAL_TIMES)).toBe('gold')
    expect(medalFor(LEVEL_1_4_MEDAL_TIMES.silver, LEVEL_1_4_MEDAL_TIMES)).toBe('silver')
    expect(medalFor(LEVEL_1_4_MEDAL_TIMES.bronze, LEVEL_1_4_MEDAL_TIMES)).toBe('bronze')
  })
})
