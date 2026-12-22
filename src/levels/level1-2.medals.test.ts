import { describe, expect, it } from 'vitest'
import { medalFor } from '../game/medals.ts'
import { LEVEL_1_2_AUTOPILOT_FRAMES, LEVEL_1_2_CASUAL_FRAMES, LEVEL_1_2_MEDAL_TIMES } from './level1-2.times.ts'
import { runLevel12FastRoute } from './level1-2.route.ts'

describe('1-2 medal thresholds', () => {
  it('stores the four thresholds derived from the route base and the measured factor', () => {
    // 1396 f × 1.889 × {0.6, 0.8, 1.0, 1.2} = {1582.1, 2109.5, 2636.9, 3164.3} → rounded.
    expect(LEVEL_1_2_MEDAL_TIMES).toEqual({ author: 1582, gold: 2110, silver: 2637, bronze: 3164 })
    expect(LEVEL_1_2_AUTOPILOT_FRAMES).toBe(1396)
  })

  it('is strictly ordered author < gold < silver < bronze', () => {
    const m = LEVEL_1_2_MEDAL_TIMES
    expect(m.author).toBeLessThan(m.gold)
    expect(m.gold).toBeLessThan(m.silver)
    expect(m.silver).toBeLessThan(m.bronze)
  })

  it('the fast-route clear earns the author medal, so the route and the medal table agree', () => {
    const run = runLevel12FastRoute()
    expect(run.won).toBe(true)
    expect(run.frames).toBeLessThanOrEqual(LEVEL_1_2_MEDAL_TIMES.author)
  })

  it('gives the recorded casual run gold: the author time asks for more than a careful clear', () => {
    expect(medalFor(LEVEL_1_2_CASUAL_FRAMES, LEVEL_1_2_MEDAL_TIMES)).toBe('gold')
  })

  it('maps the stored thresholds onto the medals they name', () => {
    expect(medalFor(LEVEL_1_2_MEDAL_TIMES.author, LEVEL_1_2_MEDAL_TIMES)).toBe('author')
    expect(medalFor(LEVEL_1_2_MEDAL_TIMES.gold, LEVEL_1_2_MEDAL_TIMES)).toBe('gold')
    expect(medalFor(LEVEL_1_2_MEDAL_TIMES.silver, LEVEL_1_2_MEDAL_TIMES)).toBe('silver')
    expect(medalFor(LEVEL_1_2_MEDAL_TIMES.bronze, LEVEL_1_2_MEDAL_TIMES)).toBe('bronze')
  })
})
