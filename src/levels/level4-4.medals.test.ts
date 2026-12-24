import { describe, expect, it } from 'vitest'
import { medalFor } from '../game/medals.ts'
import { LEVEL_4_4_AUTOPILOT_FRAMES, LEVEL_4_4_MEDAL_TIMES } from './level4-4.times.ts'
import { runLevel44FastRoute } from './level4-4.route.ts'

describe('4-4 medal thresholds', () => {
  it('stores the four thresholds derived from the route base and the measured factor', () => {
    // 2602 f × 1.889 × {0.6, 0.8, 1.0, 1.2} = {2948.9, 3931.9, 4914.9, 5897.9} → rounded.
    expect(LEVEL_4_4_MEDAL_TIMES).toEqual({ author: 2949, gold: 3932, silver: 4915, bronze: 5898 })
    expect(LEVEL_4_4_AUTOPILOT_FRAMES).toBe(2602)
  })

  it('is strictly ordered author < gold < silver < bronze', () => {
    const m = LEVEL_4_4_MEDAL_TIMES
    expect(m.author).toBeLessThan(m.gold)
    expect(m.gold).toBeLessThan(m.silver)
    expect(m.silver).toBeLessThan(m.bronze)
  })

  it('the fast route, which really runs, earns the author medal: it is another run than the base, so a table that is too tight fails here', () => {
    const run = runLevel44FastRoute()
    expect(run.won).toBe(true)
    expect(run.frames).toBeLessThanOrEqual(LEVEL_4_4_MEDAL_TIMES.author)
  })

  it('maps the stored thresholds onto the medals they name', () => {
    expect(medalFor(LEVEL_4_4_MEDAL_TIMES.author, LEVEL_4_4_MEDAL_TIMES)).toBe('author')
    expect(medalFor(LEVEL_4_4_MEDAL_TIMES.gold, LEVEL_4_4_MEDAL_TIMES)).toBe('gold')
    expect(medalFor(LEVEL_4_4_MEDAL_TIMES.silver, LEVEL_4_4_MEDAL_TIMES)).toBe('silver')
    expect(medalFor(LEVEL_4_4_MEDAL_TIMES.bronze, LEVEL_4_4_MEDAL_TIMES)).toBe('bronze')
  })
})
