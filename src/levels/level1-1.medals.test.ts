import { describe, expect, it } from 'vitest'
import { medalFor, medalTimes } from '../game/medals.ts'
import { LEVEL_1_1_MEDAL_TIMES, LEVEL_1_1_CASUAL_FRAMES, LEVEL_1_1_AUTOPILOT_FRAMES } from './level1-1.times.ts'

describe('medal thresholds', () => {
  it('derives the four thresholds from a base by the recorded formula (golden values)', () => {
    // A synthetic base, not the real one: the stored 1-1 thresholds have their own test below.
    // Recompute these literals from the formula whenever MEDAL_FACTOR changes — never copy whatever
    // the code emits.
    //   1000 × 1.889 × {0.6, 0.8, 1.0, 1.2} = {1133.3, 1511.1, 1888.9, 2266.7} → rounded
    expect(medalTimes(1000)).toEqual({ author: 1133, gold: 1511, silver: 1889, bronze: 2267 })
  })

  it('is strictly ordered author < gold < silver < bronze for any realistic base', () => {
    // Realistic clear lengths (a level is hundreds of frames). Tiny bases collapse under rounding.
    for (const base of [200, 540, 1000, 3000]) {
      const m = medalTimes(base)
      expect(m.author).toBeLessThan(m.gold)
      expect(m.gold).toBeLessThan(m.silver)
      expect(m.silver).toBeLessThan(m.bronze)
    }
  })

  it('stores 1-1 thresholds from the scripted route base and the measured factor', () => {
    // 1548 f × 1.889 × {0.6, 0.8, 1.0, 1.2} = {1754.4, 2339.2, 2924.0, 3508.8} f
    // (29.2, 39.0, 48.7, 58.5 s at 60 Hz).
    expect(LEVEL_1_1_MEDAL_TIMES).toEqual({ author: 1754, gold: 2339, silver: 2924, bronze: 3509 })
    expect(LEVEL_1_1_AUTOPILOT_FRAMES).toBe(1548)
  })

  it('the recorded First Flight run (1792 f) earns gold, just past the author threshold', () => {
    // The recorded casual run is 1792 f: 38 frames over the author threshold (1754), inside gold.
    expect(LEVEL_1_1_CASUAL_FRAMES).toBe(1792)
    expect(LEVEL_1_1_MEDAL_TIMES.author).toBeLessThan(LEVEL_1_1_CASUAL_FRAMES)
    expect(LEVEL_1_1_CASUAL_FRAMES).toBeLessThanOrEqual(LEVEL_1_1_MEDAL_TIMES.gold)
  })
})

describe('the medal a clear earns', () => {
  const times = { author: 1595, gold: 2126, silver: 2658, bronze: 3189 }

  it('awards the fastest threshold the clear reaches, with the threshold inclusive', () => {
    expect(medalFor(1595, times)).toBe('author')
    expect(medalFor(1596, times)).toBe('gold')
    expect(medalFor(2126, times)).toBe('gold')
    expect(medalFor(2127, times)).toBe('silver')
    expect(medalFor(2658, times)).toBe('silver')
    expect(medalFor(2659, times)).toBe('bronze')
    expect(medalFor(3189, times)).toBe('bronze')
  })

  it('awards nothing past bronze', () => {
    expect(medalFor(3190, times)).toBeNull()
    expect(medalFor(6000, times)).toBeNull()
  })

  it('maps the stored 1-1 thresholds onto the medals they name', () => {
    expect(medalFor(LEVEL_1_1_MEDAL_TIMES.author, LEVEL_1_1_MEDAL_TIMES)).toBe('author')
    expect(medalFor(LEVEL_1_1_MEDAL_TIMES.gold, LEVEL_1_1_MEDAL_TIMES)).toBe('gold')
    expect(medalFor(LEVEL_1_1_MEDAL_TIMES.silver, LEVEL_1_1_MEDAL_TIMES)).toBe('silver')
    expect(medalFor(LEVEL_1_1_MEDAL_TIMES.bronze, LEVEL_1_1_MEDAL_TIMES)).toBe('bronze')
  })
})
