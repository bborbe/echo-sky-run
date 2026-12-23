import { describe, expect, it } from 'vitest'
import { medalFor } from '../game/medals.ts'
import { LEVEL_2_4_AUTOPILOT_FRAMES, LEVEL_2_4_MEDAL_TIMES } from './level2-4.times.ts'
import { runLevel24FastRoute } from './level2-4.route.ts'

describe('2-4 medal thresholds', () => {
  it('stores the four thresholds derived from the route base and the measured factor', () => {
    // 3203 f × 1.889 × {0.6, 0.8, 1.0, 1.2} = {3629.7, 4839.6, 6049.5, 7259.4} → rounded.
    expect(LEVEL_2_4_MEDAL_TIMES).toEqual({ author: 3630, gold: 4840, silver: 6050, bronze: 7260 })
    expect(LEVEL_2_4_AUTOPILOT_FRAMES).toBe(3203)
  })

  it('is strictly ordered author < gold < silver < bronze', () => {
    const m = LEVEL_2_4_MEDAL_TIMES
    expect(m.author).toBeLessThan(m.gold)
    expect(m.gold).toBeLessThan(m.silver)
    expect(m.silver).toBeLessThan(m.bronze)
  })

  it('the fast route earns the author medal: it is another run than the base, so a table that is too tight fails here', () => {
    const run = runLevel24FastRoute()
    expect(run.won).toBe(true)
    expect(run.frames).toBeLessThanOrEqual(LEVEL_2_4_MEDAL_TIMES.author)
  })

  it('maps the stored thresholds onto the medals they name', () => {
    expect(medalFor(LEVEL_2_4_MEDAL_TIMES.author, LEVEL_2_4_MEDAL_TIMES)).toBe('author')
    expect(medalFor(LEVEL_2_4_MEDAL_TIMES.gold, LEVEL_2_4_MEDAL_TIMES)).toBe('gold')
    expect(medalFor(LEVEL_2_4_MEDAL_TIMES.silver, LEVEL_2_4_MEDAL_TIMES)).toBe('silver')
    expect(medalFor(LEVEL_2_4_MEDAL_TIMES.bronze, LEVEL_2_4_MEDAL_TIMES)).toBe('bronze')
  })
})
