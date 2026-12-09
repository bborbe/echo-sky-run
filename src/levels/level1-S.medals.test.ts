import { describe, expect, it } from 'vitest'
import { medalFor } from '../game/medals.ts'
import { LEVEL_1_S_MEDAL_TIMES } from './level1-S.times.ts'
import { LEVEL_1_S_FAST_FRAMES, runLevel1SFastRoute } from './level1-S.route.ts'

describe('1-S medal thresholds', () => {
  it('stores the four thresholds derived from the autopilot base and the measured factor', () => {
    // 2403 f × 1.889 × {0.6, 0.8, 1.0, 1.2} → {2723, 3631, 4539, 5447}.
    expect(LEVEL_1_S_MEDAL_TIMES).toEqual({ author: 2723, gold: 3631, silver: 4539, bronze: 5447 })
  })

  it('is strictly ordered author < gold < silver < bronze', () => {
    const m = LEVEL_1_S_MEDAL_TIMES
    expect(m.author).toBeLessThan(m.gold)
    expect(m.gold).toBeLessThan(m.silver)
    expect(m.silver).toBeLessThan(m.bronze)
  })

  it('the fast-route clear earns the author medal, so the route and the medal table agree', () => {
    const run = runLevel1SFastRoute()
    expect(run.won).toBe(true)
    expect(run.frames).toBe(LEVEL_1_S_FAST_FRAMES)
    expect(run.frames).toBeLessThanOrEqual(LEVEL_1_S_MEDAL_TIMES.gold)
    expect(run.frames).toBeLessThanOrEqual(LEVEL_1_S_MEDAL_TIMES.author)
    expect(medalFor(run.frames, LEVEL_1_S_MEDAL_TIMES)).toBe('author')
  })

  it('maps the stored thresholds onto the medals they name', () => {
    expect(medalFor(LEVEL_1_S_MEDAL_TIMES.author, LEVEL_1_S_MEDAL_TIMES)).toBe('author')
    expect(medalFor(LEVEL_1_S_MEDAL_TIMES.gold, LEVEL_1_S_MEDAL_TIMES)).toBe('gold')
    expect(medalFor(LEVEL_1_S_MEDAL_TIMES.silver, LEVEL_1_S_MEDAL_TIMES)).toBe('silver')
    expect(medalFor(LEVEL_1_S_MEDAL_TIMES.bronze, LEVEL_1_S_MEDAL_TIMES)).toBe('bronze')
  })
})
