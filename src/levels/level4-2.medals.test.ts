import { describe, expect, it } from 'vitest'
import { medalFor } from '../game/medals.ts'
import { LEVEL_4_2_AUTOPILOT_FRAMES, LEVEL_4_2_MEDAL_TIMES } from './level4-2.times.ts'
import { runLevel42FastRoute } from './level4-2.route.ts'

describe('4-2 medal thresholds', () => {
  it('stores the four thresholds derived from the route base and the measured factor', () => {
    // 2164 f × 1.889 × {0.6, 0.8, 1.0, 1.2} = {2452.7, 3270.2, 4087.8, 4905.4} → rounded. The thresholds stay as stored
    // when the whole-ghost press makes the route 26 frames faster (the base is now 2138 f).
    expect(LEVEL_4_2_MEDAL_TIMES).toEqual({ author: 2453, gold: 3270, silver: 4088, bronze: 4905 })
    expect(LEVEL_4_2_AUTOPILOT_FRAMES).toBe(2138)
  })

  it('is strictly ordered author < gold < silver < bronze', () => {
    const m = LEVEL_4_2_MEDAL_TIMES
    expect(m.author).toBeLessThan(m.gold)
    expect(m.gold).toBeLessThan(m.silver)
    expect(m.silver).toBeLessThan(m.bronze)
  })

  it('the fast route earns the author medal: it is another run than the base, so a table that is too tight fails here', () => {
    const run = runLevel42FastRoute()
    expect(run.won).toBe(true)
    expect(run.frames).toBeLessThanOrEqual(LEVEL_4_2_MEDAL_TIMES.author)
  })

  it('maps the stored thresholds onto the medals they name', () => {
    expect(medalFor(LEVEL_4_2_MEDAL_TIMES.author, LEVEL_4_2_MEDAL_TIMES)).toBe('author')
    expect(medalFor(LEVEL_4_2_MEDAL_TIMES.gold, LEVEL_4_2_MEDAL_TIMES)).toBe('gold')
    expect(medalFor(LEVEL_4_2_MEDAL_TIMES.silver, LEVEL_4_2_MEDAL_TIMES)).toBe('silver')
    expect(medalFor(LEVEL_4_2_MEDAL_TIMES.bronze, LEVEL_4_2_MEDAL_TIMES)).toBe('bronze')
  })
})
