import { describe, expect, it } from 'vitest'
import { medalFor } from '../game/medals.ts'
import { LEVEL_4_3_AUTOPILOT_FRAMES, LEVEL_4_3_MEDAL_TIMES } from './level4-3.times.ts'
import { runLevel43FastRoute } from './level4-3.route.ts'

describe('4-3 medal thresholds', () => {
  it('stores the four thresholds derived from the route base and the measured factor', () => {
    // 1761 f × 1.889 × {0.6, 0.8, 1.0, 1.2} = {1995.8, 2661.1, 3326.3, 3991.6} → rounded.
    expect(LEVEL_4_3_MEDAL_TIMES).toEqual({ author: 1996, gold: 2661, silver: 3326, bronze: 3992 })
    expect(LEVEL_4_3_AUTOPILOT_FRAMES).toBe(1761)
  })

  it('is strictly ordered author < gold < silver < bronze', () => {
    const m = LEVEL_4_3_MEDAL_TIMES
    expect(m.author).toBeLessThan(m.gold)
    expect(m.gold).toBeLessThan(m.silver)
    expect(m.silver).toBeLessThan(m.bronze)
  })

  it('the fast route earns the author medal: it is another run than the base, so a table that is too tight fails here', () => {
    const run = runLevel43FastRoute()
    expect(run.won).toBe(true)
    expect(run.frames).toBeLessThanOrEqual(LEVEL_4_3_MEDAL_TIMES.author)
  })

  it('maps the stored thresholds onto the medals they name', () => {
    expect(medalFor(LEVEL_4_3_MEDAL_TIMES.author, LEVEL_4_3_MEDAL_TIMES)).toBe('author')
    expect(medalFor(LEVEL_4_3_MEDAL_TIMES.gold, LEVEL_4_3_MEDAL_TIMES)).toBe('gold')
    expect(medalFor(LEVEL_4_3_MEDAL_TIMES.silver, LEVEL_4_3_MEDAL_TIMES)).toBe('silver')
    expect(medalFor(LEVEL_4_3_MEDAL_TIMES.bronze, LEVEL_4_3_MEDAL_TIMES)).toBe('bronze')
  })
})
