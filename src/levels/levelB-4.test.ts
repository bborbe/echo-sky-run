/**
 * Level B-4 "The Thirteenth Hour": what makes the accepted room `?level=test-b-4` a real level of
 * the set BONUS WORLD. The room's own proofs stand in `test/test-b-4*.test.ts` and play the same map.
 */
import { describe, expect, it } from 'vitest'
import { medalTimes } from '../game/medals.ts'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { bestTimeFor, freshSave, hasClearTime, recordLevelBest, type Save } from '../save/save.ts'
import { openBehindFinished } from './open-finished.ts'
import { findLevel } from './catalogue.ts'
import { LEVEL_META, LEVEL_B_4_HERO, LEVEL_B_4_SECTION_BOUNDS, LEVEL_ROWS } from './levelB-4.level.ts'
import { LEVEL_B_4_AUTOPILOT_FRAMES, LEVEL_B_4_MEDAL_TIMES } from './levelB-4.times.ts'
import { medalTimesFor } from './medal-times.ts'
import { BONUS_PATH, BONUS_WORLD_SET } from './map.ts'
import { resolveLevel } from './resolve.ts'
import { simRulesFor } from './sim-rules.ts'
import { findTestRoom } from './test-rooms.ts'
import { TEST_B_4_MEDAL_TIMES } from './test/test-b-4.times.ts'

describe('level B-4 is the accepted room as a real level', () => {
  it('takes the room’s own rows, rules and look, in the set BONUS WORLD', () => {
    const level = findLevel('B-4')!
    const room = findTestRoom('test-b-4')!
    expect(level.rows).toBe(room.rows)
    expect(LEVEL_ROWS).toBe(room.rows)
    expect(simRulesFor('B-4')).toEqual(simRulesFor('test-b-4'))
    expect(level.artKit?.name).toBe('thirteenth-hour')
    expect(level.music).toBe('thirteenth-hour')
    expect([level.set, level.name, level.role]).toEqual([BONUS_WORLD_SET, 'THE THIRTEENTH HOUR', 'exam'])
    expect(BONUS_PATH[3]).toBe('B-4')
  })

  it('frames its thumbnail inside its own map, with its sections ending at the five flags', () => {
    const map = parseLevel(LEVEL_ROWS)
    expect(LEVEL_B_4_HERO.x).toBeGreaterThan(0)
    expect(LEVEL_B_4_HERO.x).toBeLessThan(map.cols * TILE)
    expect(LEVEL_B_4_HERO.y).toBeGreaterThan(0)
    expect(LEVEL_B_4_HERO.y).toBeLessThanOrEqual(map.rows * TILE)
    expect(LEVEL_META.hero).toEqual(LEVEL_B_4_HERO)
    expect(LEVEL_B_4_SECTION_BOUNDS).toEqual([43, 68, 85, 105, 134].map((col) => col * TILE))
  })

  it('shares the room’s medal table, derived from its designer run, and the results screen reads it', () => {
    expect(LEVEL_B_4_AUTOPILOT_FRAMES).toBe(2376)
    expect(LEVEL_B_4_MEDAL_TIMES).toBe(TEST_B_4_MEDAL_TIMES)
    expect(LEVEL_B_4_MEDAL_TIMES).toEqual(medalTimes(2376))
    expect(medalTimesFor('B-4')).toBe(LEVEL_B_4_MEDAL_TIMES)
    expect(medalTimesFor('test-b-4')).toBe(TEST_B_4_MEDAL_TIMES)
    expect(LEVEL_B_4_MEDAL_TIMES.silver / 60).toBeGreaterThanOrEqual(60)
  })

  it('keeps the room’s own link, and the level has its own', () => {
    expect(resolveLevel('test-b-4').kind).toBe('test')
    const level = resolveLevel('B-4')
    expect(level.kind).toBe('level')
    if (level.kind === 'unknown') throw new Error('B-4 did not resolve')
    expect(level.rows).toBe(LEVEL_ROWS)
  })

  it('shows the better of its own best time and the room’s old one, read only', () => {
    const old: Save = { ...freshSave(), bestTimes: { 'test-b-4': 52.5 } }
    expect(bestTimeFor(old, 'B-4')).toBe(52.5)
    expect(old.bestTimes).toEqual({ 'test-b-4': 52.5 })
    expect(bestTimeFor(recordLevelBest(old, 'B-4', 48.4), 'B-4')).toBe(48.4)
    expect(bestTimeFor(recordLevelBest(old, 'B-4', 60), 'B-4')).toBe(52.5)
    // Shown only: not a clear of the level, and the boot pass opens nothing from it.
    expect(hasClearTime(old, 'B-4')).toBe(false)
    expect(openBehindFinished(old).unlockedLevels).toEqual(old.unlockedLevels)
  })
})
