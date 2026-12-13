import { describe, expect, it } from 'vitest'
import { medalFor, medalTimes } from '../game/medals.ts'
import { LEVEL_2_S_AUTOPILOT_FRAMES, LEVEL_2_S_MEDAL_TIMES } from './level2-S.times.ts'
import { LEVEL_2_S_FAST_FRAMES } from './level2-S.route.ts'

// 2-S's medal thresholds, derived from its own casual clear by the game-wide factor — no threshold is
// picked by hand. The numbers are recomputed here from the formula rather than copied from the module,
// so a change to `MEDAL_FACTOR` or to the base fails this test instead of silently re-deriving.

describe('2-S medal thresholds', () => {
  it('stores thresholds derived from the autopilot base', () => {
    // 906 f × (1020/540) × {0.6, 0.8, 1.0, 1.2} = {1026.8, 1369.1, 1711.3, 2053.6} → rounded.
    expect(LEVEL_2_S_MEDAL_TIMES).toEqual({ author: 1027, gold: 1369, silver: 1711, bronze: 2054 })
    expect(LEVEL_2_S_MEDAL_TIMES).toEqual(medalTimes(LEVEL_2_S_AUTOPILOT_FRAMES))
  })

  it('is strictly ordered author < gold < silver < bronze', () => {
    const m = LEVEL_2_S_MEDAL_TIMES
    expect(m.author).toBeLessThan(m.gold)
    expect(m.gold).toBeLessThan(m.silver)
    expect(m.silver).toBeLessThan(m.bronze)
  })

  it('the autopilot base is faster than every threshold, by construction', () => {
    // The base is an autopilot, not a human: author = base × factor × 0.6 = base × 1.133, so the bot
    // always clears inside the author time. Asserting "silver" here would be asserting the opposite of
    // what the factor means.
    expect(medalFor(LEVEL_2_S_AUTOPILOT_FRAMES, LEVEL_2_S_MEDAL_TIMES)).toBe('author')
  })

  it('a human-paced clear at the factor earns silver, and one frame past bronze earns nothing', () => {
    const human = Math.round(LEVEL_2_S_AUTOPILOT_FRAMES * (1020 / 540))
    expect(medalFor(human, LEVEL_2_S_MEDAL_TIMES)).toBe('silver')
    expect(medalFor(LEVEL_2_S_MEDAL_TIMES.bronze + 1, LEVEL_2_S_MEDAL_TIMES)).toBeNull()
  })

  it('the fast route is faster than the casual clear and inside the author time', () => {
    expect(LEVEL_2_S_FAST_FRAMES).toBeLessThan(LEVEL_2_S_AUTOPILOT_FRAMES)
    expect(medalFor(LEVEL_2_S_FAST_FRAMES, LEVEL_2_S_MEDAL_TIMES)).toBe('author')
  })
})
