/**
 * Level B-3 "The Clockmaker's Yard": what makes the accepted room `?level=test-b-3` a real level of
 * the set BONUS WORLD. The room's own proofs stand in `test/test-b-3*.test.ts` and play the same map.
 */
import { describe, expect, it } from 'vitest'
import { medalTimes } from '../game/medals.ts'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { bestTimeFor, freshSave, hasClearTime, recordLevelBest, type Save } from '../save/save.ts'
import { openBehindFinished } from './open-finished.ts'
import { findLevel } from './catalogue.ts'
import { LEVEL_META, LEVEL_B_3_HERO, LEVEL_B_3_SECTION_BOUNDS, LEVEL_ROWS } from './levelB-3.level.ts'
import { LEVEL_B_3_AUTOPILOT_FRAMES, LEVEL_B_3_MEDAL_TIMES } from './levelB-3.times.ts'
import { medalTimesFor } from './medal-times.ts'
import { BONUS_PATH, BONUS_WORLD_SET } from './map.ts'
import { resolveLevel } from './resolve.ts'
import { simRulesFor } from './sim-rules.ts'
import { findTestRoom } from './test-rooms.ts'
import { TEST_B_3_MEDAL_TIMES } from './test/test-b-3.times.ts'

describe('level B-3 is the accepted room as a real level', () => {
  it('takes the room’s own rows, rules and look, in the set BONUS WORLD', () => {
    const level = findLevel('B-3')!
    const room = findTestRoom('test-b-3')!
    expect(level.rows).toBe(room.rows)
    expect(LEVEL_ROWS).toBe(room.rows)
    expect(simRulesFor('B-3')).toEqual(simRulesFor('test-b-3'))
    expect(level.artKit?.name).toBe('thirteenth-hour')
    expect(level.music).toBe('thirteenth-hour')
    expect([level.set, level.name, level.role]).toEqual([BONUS_WORLD_SET, "THE CLOCKMAKER'S YARD", 'develop'])
    expect(BONUS_PATH[2]).toBe('B-3')
  })

  it('frames its thumbnail inside its own map, with its sections ending at the five flags', () => {
    const map = parseLevel(LEVEL_ROWS)
    expect(LEVEL_B_3_HERO.x).toBeGreaterThan(0)
    expect(LEVEL_B_3_HERO.x).toBeLessThan(map.cols * TILE)
    expect(LEVEL_B_3_HERO.y).toBeGreaterThan(0)
    expect(LEVEL_B_3_HERO.y).toBeLessThanOrEqual(map.rows * TILE)
    expect(LEVEL_META.hero).toEqual(LEVEL_B_3_HERO)
    expect(LEVEL_B_3_SECTION_BOUNDS).toEqual([28, 55, 81, 107, 128].map((col) => col * TILE))
  })

  it('shares the room’s medal table, derived from its designer run, and the results screen reads it', () => {
    expect(LEVEL_B_3_AUTOPILOT_FRAMES).toBe(2120)
    expect(LEVEL_B_3_MEDAL_TIMES).toBe(TEST_B_3_MEDAL_TIMES)
    expect(LEVEL_B_3_MEDAL_TIMES).toEqual(medalTimes(2120))
    expect(medalTimesFor('B-3')).toBe(LEVEL_B_3_MEDAL_TIMES)
    expect(medalTimesFor('test-b-3')).toBe(TEST_B_3_MEDAL_TIMES)
    expect(LEVEL_B_3_MEDAL_TIMES.silver / 60).toBeGreaterThanOrEqual(60)
  })

  it('keeps the room’s own link, and the level has its own', () => {
    expect(resolveLevel('test-b-3').kind).toBe('test')
    const level = resolveLevel('B-3')
    expect(level.kind).toBe('level')
    if (level.kind === 'unknown') throw new Error('B-3 did not resolve')
    expect(level.rows).toBe(LEVEL_ROWS)
  })

  it('shows the better of its own best time and the room’s old one, read only', () => {
    const old: Save = { ...freshSave(), bestTimes: { 'test-b-3': 52.5 } }
    expect(bestTimeFor(old, 'B-3')).toBe(52.5)
    expect(old.bestTimes).toEqual({ 'test-b-3': 52.5 })
    expect(bestTimeFor(recordLevelBest(old, 'B-3', 48.4), 'B-3')).toBe(48.4)
    expect(bestTimeFor(recordLevelBest(old, 'B-3', 60), 'B-3')).toBe(52.5)
    // Shown only: not a clear of the level, and the boot pass opens nothing from it.
    expect(hasClearTime(old, 'B-3')).toBe(false)
    expect(openBehindFinished(old).unlockedLevels).toEqual(old.unlockedLevels)
  })
})
