/**
 * Level B-1 "The Bell Stair": what makes the accepted room `?level=test-b-1` a real level of the set
 * BONUS WORLD. The room's own proofs stand in `test/test-b-1*.test.ts` and play the same map.
 */
import { describe, expect, it } from 'vitest'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { bestTimeFor, freshSave, hasClearTime, recordLevelBest, type Save } from '../save/save.ts'
import { openBehindFinished } from './open-finished.ts'
import { findLevel } from './catalogue.ts'
import { LEVEL_META, LEVEL_B_1_HERO, LEVEL_B_1_SECTION_BOUNDS, LEVEL_ROWS } from './levelB-1.level.ts'
import { LEVEL_B_1_MEDAL_TIMES } from './levelB-1.times.ts'
import { medalTimesFor } from './medal-times.ts'
import { BONUS_PATH, BONUS_WORLD_SET } from './map.ts'
import { resolveLevel } from './resolve.ts'
import { simRulesFor } from './sim-rules.ts'
import { findTestRoom } from './test-rooms.ts'
import { TEST_B_1_MEDAL_TIMES } from './test/test-b-1.times.ts'

describe('level B-1 is the accepted room as a real level', () => {
  it('takes the room’s own rows, rules and look, in the set BONUS WORLD', () => {
    const level = findLevel('B-1')!
    const room = findTestRoom('test-b-1')!
    expect(level.rows).toBe(room.rows)
    expect(LEVEL_ROWS).toBe(room.rows)
    expect(simRulesFor('B-1')).toEqual(simRulesFor('test-b-1'))
    expect(level.artKit?.name).toBe('thirteenth-hour')
    expect(level.music).toBe('thirteenth-hour')
    expect([level.set, level.name, level.role]).toEqual([BONUS_WORLD_SET, 'THE BELL STAIR', 'intro'])
    expect(BONUS_PATH[0]).toBe('B-1')
  })

  it('frames its thumbnail inside its own map, with its sections ending at the six flags', () => {
    const map = parseLevel(LEVEL_ROWS)
    expect(LEVEL_B_1_HERO.x).toBeGreaterThan(0)
    expect(LEVEL_B_1_HERO.x).toBeLessThan(map.cols * TILE)
    expect(LEVEL_B_1_HERO.y).toBeGreaterThan(0)
    expect(LEVEL_B_1_HERO.y).toBeLessThanOrEqual(map.rows * TILE)
    expect(LEVEL_META.hero).toEqual(LEVEL_B_1_HERO)
    expect(LEVEL_B_1_SECTION_BOUNDS).toEqual([28, 50, 75, 102, 128, 161].map((col) => col * TILE))
  })

  it('shares the room’s medal table, and the results screen reads it for B-1', () => {
    expect(LEVEL_B_1_MEDAL_TIMES).toBe(TEST_B_1_MEDAL_TIMES)
    expect(medalTimesFor('B-1')).toBe(LEVEL_B_1_MEDAL_TIMES)
    // The room keeps its own table too.
    expect(medalTimesFor('test-b-1')).toBe(TEST_B_1_MEDAL_TIMES)
  })

  it('keeps the room’s own link, and the level has its own', () => {
    expect(resolveLevel('test-b-1').kind).toBe('test')
    const level = resolveLevel('B-1')
    expect(level.kind).toBe('level')
    if (level.kind === 'unknown') throw new Error('B-1 did not resolve')
    expect(level.rows).toBe(LEVEL_ROWS)
  })

  it('shows the better of its own best time and the room’s old one, read only', () => {
    // An old save holding only the room's key: the level shows that time and the key stays as it was.
    const old: Save = { ...freshSave(), bestTimes: { 'test-b-1': 44.2 } }
    expect(bestTimeFor(old, 'B-1')).toBe(44.2)
    expect(old.bestTimes).toEqual({ 'test-b-1': 44.2 })
    // Its own time, faster: that one shows. Slower: the old room time still shows.
    expect(bestTimeFor(recordLevelBest(old, 'B-1', 40.1), 'B-1')).toBe(40.1)
    const slower = recordLevelBest(old, 'B-1', 50)
    expect(bestTimeFor(slower, 'B-1')).toBe(44.2)
    expect(slower.bestTimes?.['test-b-1']).toBe(44.2)
    // A level with no old room key is unchanged: its own time alone.
    expect(bestTimeFor({ ...freshSave(), bestTimes: { 'test-b-1': 44.2 } }, '1-1')).toBeNull()
  })

  it('shows the old room time as a best time only: it is not a clear and opens nothing', () => {
    const old: Save = { ...freshSave(), bestTimes: { 'test-b-1': 44.2 } }
    expect(bestTimeFor(old, 'B-1')).toBe(44.2)
    expect(hasClearTime(old, 'B-1')).toBe(false)
    // The boot pass that opens what a finished level opens writes no unlock from the old key.
    const after = openBehindFinished(old)
    expect(after.unlockedLevels).toEqual(old.unlockedLevels)
    expect(after.unlockedLevels?.includes('B-2')).toBe(false)
  })
})
