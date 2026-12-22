import { describe, expect, it } from 'vitest'
import { medalFor } from '../game/medals.ts'
import { LEVEL_1_4_AUTOPILOT_FRAMES, LEVEL_1_4_CASUAL_FRAMES, LEVEL_1_4_MEDAL_TIMES } from './level1-4.times.ts'
import { runLevel14FastRoute } from './level1-4.route.ts'

describe('1-4 medal thresholds', () => {
  it('stores the four thresholds derived from the route base and the measured factor', () => {
    // 1453 f × 1.889 × {0.6, 0.8, 1.0, 1.2} = {1646.7, 2195.6, 2744.6, 3293.5} → rounded.
    expect(LEVEL_1_4_MEDAL_TIMES).toEqual({ author: 1647, gold: 2196, silver: 2745, bronze: 3293 })
    expect(LEVEL_1_4_AUTOPILOT_FRAMES).toBe(1453)
  })

  it('is strictly ordered author < gold < silver < bronze', () => {
    const m = LEVEL_1_4_MEDAL_TIMES
    expect(m.author).toBeLessThan(m.gold)
    expect(m.gold).toBeLessThan(m.silver)
    expect(m.silver).toBeLessThan(m.bronze)
  })

  it('the fast route earns the author medal: it is another run than the base, so a table that is too tight fails here', () => {
    const run = runLevel14FastRoute()
    expect(run.won).toBe(true)
    expect(run.frames).toBeLessThanOrEqual(LEVEL_1_4_MEDAL_TIMES.author)
  })

  it('gives the recorded casual run gold: the author time asks for more than a careful clear', () => {
    expect(medalFor(LEVEL_1_4_CASUAL_FRAMES, LEVEL_1_4_MEDAL_TIMES)).toBe('gold')
  })

  it('maps the stored thresholds onto the medals they name', () => {
    expect(medalFor(LEVEL_1_4_MEDAL_TIMES.author, LEVEL_1_4_MEDAL_TIMES)).toBe('author')
    expect(medalFor(LEVEL_1_4_MEDAL_TIMES.gold, LEVEL_1_4_MEDAL_TIMES)).toBe('gold')
    expect(medalFor(LEVEL_1_4_MEDAL_TIMES.silver, LEVEL_1_4_MEDAL_TIMES)).toBe('silver')
    expect(medalFor(LEVEL_1_4_MEDAL_TIMES.bronze, LEVEL_1_4_MEDAL_TIMES)).toBe('bronze')
  })
})
