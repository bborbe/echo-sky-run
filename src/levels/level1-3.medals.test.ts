import { describe, expect, it } from 'vitest'
import { medalFor } from '../game/medals.ts'
import { LEVEL_1_3_AUTOPILOT_FRAMES, LEVEL_1_3_CASUAL_FRAMES, LEVEL_1_3_MEDAL_TIMES } from './level1-3.times.ts'
import { runLevel13FastRoute } from './level1-3.route.ts'

describe('1-3 medal thresholds', () => {
  it('stores the four thresholds derived from the route base and the measured factor', () => {
    // 1240 f × 1.889 × {0.6, 0.8, 1.0, 1.2} = {1405.3, 1873.8, 2342.2, 2810.7} → rounded.
    expect(LEVEL_1_3_MEDAL_TIMES).toEqual({ author: 1405, gold: 1874, silver: 2342, bronze: 2811 })
    expect(LEVEL_1_3_AUTOPILOT_FRAMES).toBe(1240)
  })

  it('is strictly ordered author < gold < silver < bronze', () => {
    const m = LEVEL_1_3_MEDAL_TIMES
    expect(m.author).toBeLessThan(m.gold)
    expect(m.gold).toBeLessThan(m.silver)
    expect(m.silver).toBeLessThan(m.bronze)
  })

  it('the fast route earns the author medal: it is another run than the base, so a table that is too tight fails here', () => {
    const run = runLevel13FastRoute()
    expect(run.won).toBe(true)
    expect(run.frames).toBeLessThanOrEqual(LEVEL_1_3_MEDAL_TIMES.author)
  })

  it('gives the recorded casual run gold: the author time asks for more than a careful clear', () => {
    expect(medalFor(LEVEL_1_3_CASUAL_FRAMES, LEVEL_1_3_MEDAL_TIMES)).toBe('gold')
  })

  it('maps the stored thresholds onto the medals they name', () => {
    expect(medalFor(LEVEL_1_3_MEDAL_TIMES.author, LEVEL_1_3_MEDAL_TIMES)).toBe('author')
    expect(medalFor(LEVEL_1_3_MEDAL_TIMES.gold, LEVEL_1_3_MEDAL_TIMES)).toBe('gold')
    expect(medalFor(LEVEL_1_3_MEDAL_TIMES.silver, LEVEL_1_3_MEDAL_TIMES)).toBe('silver')
    expect(medalFor(LEVEL_1_3_MEDAL_TIMES.bronze, LEVEL_1_3_MEDAL_TIMES)).toBe('bronze')
  })
})
