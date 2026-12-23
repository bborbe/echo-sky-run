import { describe, expect, it } from 'vitest'
import { medalFor } from '../game/medals.ts'
import { LEVEL_3_2_AUTOPILOT_FRAMES, LEVEL_3_2_MEDAL_TIMES } from './level3-2.times.ts'
import { runLevel32FastRoute } from './level3-2.route.ts'

describe('3-2 medal thresholds', () => {
  it('stores the four thresholds derived from the route base and the measured factor', () => {
    // 2140 f × 1.889 × {0.6, 0.8, 1.0, 1.2} = {2425.3, 3233.8, 4042.2, 4850.7} → rounded.
    expect(LEVEL_3_2_MEDAL_TIMES).toEqual({ author: 2425, gold: 3234, silver: 4042, bronze: 4851 })
    expect(LEVEL_3_2_AUTOPILOT_FRAMES).toBe(2140)
  })

  it('is strictly ordered author < gold < silver < bronze', () => {
    const m = LEVEL_3_2_MEDAL_TIMES
    expect(m.author).toBeLessThan(m.gold)
    expect(m.gold).toBeLessThan(m.silver)
    expect(m.silver).toBeLessThan(m.bronze)
  })

  it('the fast route earns the author medal: it is another run than the base, so a table that is too tight fails here', () => {
    const run = runLevel32FastRoute()
    expect(run.won).toBe(true)
    expect(run.frames).toBeLessThanOrEqual(LEVEL_3_2_MEDAL_TIMES.author)
  })

  it('maps the stored thresholds onto the medals they name', () => {
    expect(medalFor(LEVEL_3_2_MEDAL_TIMES.author, LEVEL_3_2_MEDAL_TIMES)).toBe('author')
    expect(medalFor(LEVEL_3_2_MEDAL_TIMES.gold, LEVEL_3_2_MEDAL_TIMES)).toBe('gold')
    expect(medalFor(LEVEL_3_2_MEDAL_TIMES.silver, LEVEL_3_2_MEDAL_TIMES)).toBe('silver')
    expect(medalFor(LEVEL_3_2_MEDAL_TIMES.bronze, LEVEL_3_2_MEDAL_TIMES)).toBe('bronze')
  })
})
