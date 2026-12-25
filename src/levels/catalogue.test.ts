import { describe, expect, it } from 'vitest'
import { LEVEL_1_1_HERO, MILL } from './level1-1.level.ts'
import { GATE, LEVEL_1_2_HERO } from './level1-2.level.ts'
import { COURT, HATCH, LEVEL_1_3_HERO } from './level1-3.level.ts'
import { GATE as MILL_GATE, LEVEL_1_4_HERO, LIFTS, SWITCH } from './level1-4.level.ts'
import {
  CLOCKMAKER_LEVEL_ID,
  LEVEL_CATALOGUE,
  LEVEL_ROLES,
  findLevel,
  groupBySet,
  clearOutcome,
  isLastLevelOfWorld,
  levelSet,
  newestOpenTileIndex,
  testTileGroups,
  tileIndexFor,
  tileItems,
  tileGroups,
  type LevelEntry,
} from './catalogue.ts'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'

/** Three levels over two sets — the two-entry shape the task's criterion asks for, plus a second set. */
const FIXTURE: readonly LevelEntry[] = [
  { id: '1-1', name: 'MEADOW LEDGE', set: 'WORLD 1', role: 'intro', hero: { x: 8, y: 16 }, rows: ['#S#'] },
  { id: '1-2', name: 'SECOND LEDGE', set: 'WORLD 1', role: 'develop', hero: { x: 8, y: 16 }, rows: ['#S#'] },
  { id: '2-1', name: 'THIRD LEDGE', set: 'WORLD 2', role: 'develop', hero: { x: 8, y: 16 }, rows: ['#S#'] },
]

/** World 1 with 1-4 built — the catalogue the world clear must move onto the moment it exists. */
const FIXTURE_WITH_1_4: readonly LevelEntry[] = [
  FIXTURE[0],
  FIXTURE[1],
  { id: '1-3', name: 'THIRD LEDGE', set: 'WORLD 1', role: 'twist', hero: { x: 8, y: 16 }, rows: ['#S#'] },
  { id: '1-4', name: 'FOURTH LEDGE', set: 'WORLD 1', role: 'exam', hero: { x: 8, y: 16 }, rows: ['#S#'] },
]

describe('the level catalogue', () => {
  it('lists every shipped level exactly once, derived from its module', () => {
    const ids = LEVEL_CATALOGUE.map((level) => level.id)
    expect(ids).toEqual([...new Set(ids)])
    expect(ids).toContain('1-1')
  })

  it('carries the id, display name, set and rows the tile view needs', () => {
    for (const level of LEVEL_CATALOGUE) {
      expect(level.id).not.toBe('')
      expect(level.name).not.toBe('')
      expect(level.set).not.toBe('')
      expect(level.rows.length).toBeGreaterThan(0)
    }
  })

  // The rating guide's criterion 1 keys on the declared role and fails on a missing or unknown one,
  // so every shipped level must declare a role from the allowed set. This is the runtime half of the
  // `LevelMeta.role` type: TypeScript checks the literal, this catches an omitted or stray string.
  it('declares a role from the allowed set on every shipped level', () => {
    for (const level of LEVEL_CATALOGUE) {
      expect(LEVEL_ROLES, `level ${level.id} role must be one of ${LEVEL_ROLES.join('|')}`).toContain(
        level.role,
      )
    }
  })

  // The secret level is a real catalogue entry: the map and the level loader both read it from the
  // same `import.meta.glob` sweep, so a 1-S module that exists but is not catalogued would ship a map
  // node with nothing behind it.
  it('catalogues the secret level 1-S with the secret role', () => {
    const secret = findLevel('1-S')
    expect(secret).toBeDefined()
    expect(secret?.role).toBe('secret')
    expect(secret?.rows.length).toBeGreaterThan(0)
  })

  // The Baron's Clocktower is the world's last linear level: clearing it is what finishes World 1, so
  // the results screen's world-clear heading moves off 1-4 and onto the arena.
  it("catalogues the Baron arena as World 1's last linear level", () => {
    const arena = findLevel('1-B')
    expect(arena).toBeDefined()
    expect(arena?.role).toBe('exam')
    expect(arena?.rows.length).toBeGreaterThan(0)
    expect(isLastLevelOfWorld('1-B')).toBe(true)
    expect(isLastLevelOfWorld('1-4')).toBe(false)
    // World 2's set piece sorts after its boss, so an id-order read would make `2-S` the finish and
    // the exam a mid-world level. The exam is the last level whatever its id.
    expect(isLastLevelOfWorld('2-B')).toBe(true)
    expect(isLastLevelOfWorld('2-S')).toBe(false)
  })

  it('maps one tile per level, labelled by id', () => {
    expect(tileItems(FIXTURE).map((item) => item.label)).toEqual(['1-1', '1-2', '2-1'])
    expect(tileItems(FIXTURE).every((item) => item.id === 'level')).toBe(true)
  })

  it('leaves every tile startable when the caller has no unlock state', () => {
    expect(tileItems(FIXTURE).every((item) => item.locked !== true)).toBe(true)
  })

  it('marks exactly the levels its unlock predicate rejects', () => {
    const items = tileItems(FIXTURE, (id) => id === '1-1')
    expect(items.map((item) => item.locked === true)).toEqual([false, true, true])
  })

  it('groups levels by set in first-seen order', () => {
    expect(groupBySet(FIXTURE).map((group) => group.set)).toEqual(['WORLD 1', 'WORLD 2'])
    expect(groupBySet(FIXTURE)[0].levels.map((level) => level.id)).toEqual(['1-1', '1-2'])
  })

  // The world-completion moment's decision. Today 1-3 is the last built level of WORLD 1, so its
  // clear must read as a world clear; 1-1 and 1-2 must not.
  it('reads a world clear off the catalogue, not a hardcoded level id', () => {
    expect(levelSet('1-4')).toBe('WORLD 1')
    // The Baron's Clocktower is the world's last linear level now, so the world-clear heading moves
    // onto it and 1-4 no longer reads as the end.
    expect(isLastLevelOfWorld('1-B')).toBe(true)
    expect(isLastLevelOfWorld('1-4')).toBe(false)
    // World 2's set piece sorts after its boss, so an id-order read would make `2-S` the finish and
    // the exam a mid-world level. The exam is the last level whatever its id.
    expect(isLastLevelOfWorld('2-B')).toBe(true)
    expect(isLastLevelOfWorld('2-S')).toBe(false)
    expect(isLastLevelOfWorld('1-3')).toBe(false)
    expect(isLastLevelOfWorld('1-1')).toBe(false)
    expect(isLastLevelOfWorld('nope')).toBe(false)
  })

  // The second half of the constraint: the moment 1-4's module exists, 1-3 stops being the end and
  // 1-4 becomes it, with no edit to the predicate.
  it('moves the world clear to 1-4 the moment its module exists', () => {
    expect(isLastLevelOfWorld('1-3', FIXTURE_WITH_1_4)).toBe(false)
    expect(isLastLevelOfWorld('1-4', FIXTURE_WITH_1_4)).toBe(true)
  })

  // A secret branch is a side door, not the end of the world: clearing a secret level must never
  // read as finishing its world, even when it is the last entry in the set. (A set with no declared
  // path keeps the last-linear-level rule; World 1's own path ends on 1-B, its exam.)
  it('never lets a secret level end a world', () => {
    const withSecret: readonly LevelEntry[] = [
      { id: '9-1', name: 'FIRST LEDGE', set: 'WORLD 9', role: 'intro', hero: { x: 8, y: 16 }, rows: ['#S#'] },
      { id: '9-2', name: 'SECOND LEDGE', set: 'WORLD 9', role: 'develop', hero: { x: 8, y: 16 }, rows: ['#S#'] },
      { id: '9-S', name: 'SECRET LEDGE', set: 'WORLD 9', role: 'secret', hero: { x: 8, y: 16 }, rows: ['#S#'] },
    ]
    expect(isLastLevelOfWorld('9-S', withSecret)).toBe(false)
    expect(isLastLevelOfWorld('9-2', withSecret)).toBe(true)
    expect(isLastLevelOfWorld('9-1', withSecret)).toBe(false)
  })

  it('restores the focus to the tile that was started', () => {
    expect(tileIndexFor(tileItems(FIXTURE), '1-2')).toBe(1)
    expect(tileIndexFor(tileItems(FIXTURE), '2-1')).toBe(2)
    expect(tileIndexFor(tileItems(FIXTURE), null)).toBe(0)
    expect(tileIndexFor(tileItems(FIXTURE), 'missing')).toBe(0)
  })

  it('resolves a level id to its entry', () => {
    expect(findLevel('1-1')?.name).toBe('FIRST FLIGHT')
    expect(findLevel('nope')).toBeUndefined()
  })

  it('gives every catalogue level a hero spot inside its own map', () => {
    expect(LEVEL_CATALOGUE.length).toBeGreaterThan(0)
    for (const level of LEVEL_CATALOGUE) {
      const map = parseLevel(level.rows)
      expect(level.hero.x).toBeGreaterThan(0)
      expect(level.hero.x).toBeLessThan(map.cols * TILE)
      expect(level.hero.y).toBeGreaterThan(0)
      expect(level.hero.y).toBeLessThanOrEqual(map.rows * TILE)
    }
  })

  it("frames 1-1's hero on the windmill leap, the level's set piece", () => {
    const centre = ((MILL.col + 0.5) * TILE)
    expect(LEVEL_1_1_HERO.x).toBe(centre)
    expect(LEVEL_1_1_HERO).toEqual(findLevel('1-1')?.hero)
  })

  it("frames 1-2's hero on the big sluice, the level's set piece", () => {
    expect(LEVEL_1_2_HERO.x).toBe(((GATE.race.fromCol + GATE.race.toCol + 1) / 2) * TILE)
    expect(LEVEL_1_2_HERO).toEqual(findLevel('1-2')?.hero)
    expect(findLevel('1-2')?.name).toBe('THE MILLRACE')
  })

  it("frames 1-3's hero on the hatch, with the bot over it and the way below", () => {
    expect(LEVEL_1_3_HERO).toEqual({ x: (HATCH.toCol + 1) * TILE, y: COURT.floorRow * TILE })
    expect(LEVEL_1_3_HERO).toEqual(findLevel('1-3')?.hero)
    expect(findLevel('1-3')?.name).toBe('ROOFTOP RUSE')
    expect(findLevel('1-3')?.hint).toContain('bot')
  })

  it("frames 1-4's hero on the last lift, between the gear and the gate", () => {
    expect(LEVEL_1_4_HERO).toEqual({ x: LIFTS.last.col * TILE, y: SWITCH.row * TILE })
    expect(LEVEL_1_4_HERO).toEqual(findLevel('1-4')?.hero)
    expect(SWITCH.col).toBeLessThan(LIFTS.last.col)
    expect(MILL_GATE.fromCol).toBeGreaterThan(LIFTS.last.col)
    expect(findLevel('1-4')?.name).toBe('THE RED MILL')
    expect(findLevel('1-4')?.hint).toContain('gate')
  })

  it("teaches 1-2's own Echo use at its sign, not 1-1's platform", () => {
    // The operator played 1-2 and asked how the door worked — the sign still read "C leaves a ghost
    // platform ... jump on it", which is 1-1's lesson and the wrong one where the Echo holds a gate.
    const hint = findLevel('1-2')?.hint
    expect(hint).toBeTruthy()
    expect(hint).toContain('Echo')
    expect(hint).toContain('gear')
    // 1-1 declares none, so its sign keeps the shared platform hint.
    expect(findLevel('1-1')?.hint).toBeUndefined()
  })

  it('keeps the old Drift Relay out of the level selection: no way in World 2 leads there', () => {
    expect(findLevel('2-S')?.unlisted).toBe(true)
    const world2 = tileGroups().find((group) => group.set === 'WORLD 2')
    expect(world2?.items.map((item) => item.level)).toEqual(['2-1', '2-2', '2-3', '2-4', '2-B'])
  })

  it('makes the Stormwright’s rig (4-B) the end of World 4, and every World 4 clear still shows results', () => {
    for (const id of ['4-1', '4-2', '4-3', '4-4']) {
      expect(isLastLevelOfWorld(id), id).toBe(false)
      expect(clearOutcome(id), id).toBe('results')
    }
    expect(isLastLevelOfWorld('4-B')).toBe(true)
    expect(clearOutcome('4-B')).toBe('results')
    // The exam is the world's boss: 4-B, not 4-4, which is the twist before it.
    expect(findLevel('4-B')?.role).toBe('exam')
    expect(findLevel('4-4')?.role).toBe('twist')
  })

  it('gives World 5 no end while its boss 5-B is not built: 5-1 to 5-4 all end on their results, not a world clear', () => {
    // 5-B, the Clockmaker, stands after 5-4 on the world's path and is not built yet: the path still has an
    // unbuilt level, so 5-4 is not the world's last level and its clear shows the ordinary results screen.
    for (const id of ['5-1', '5-2', '5-3', '5-4']) {
      expect(isLastLevelOfWorld(id), id).toBe(false)
      expect(clearOutcome(id), id).toBe('results')
    }
    expect(findLevel('5-B')).toBeUndefined()
    expect(findLevel('5-4')?.role).toBe('twist')
  })

  it("opens The Clockmaker's ending on his own tile 5-B and nowhere else: 5-4 keeps its results", () => {
    expect(CLOCKMAKER_LEVEL_ID).toBe('5-B')
    expect(clearOutcome(CLOCKMAKER_LEVEL_ID)).toBe('clockmaker-ending')
    // 5-4 is The Eleventh Hour, a normal level: its clear shows the results screen, built or not.
    expect(clearOutcome('5-4')).toBe('results')
    const fifth = (id: string, role: LevelEntry['role']): LevelEntry => ({ id, name: id, set: 'WORLD 5', role, hero: { x: 8, y: 16 }, rows: ['#S#'] })
    const with54 = [fifth('5-1', 'intro'), fifth('5-2', 'develop'), fifth('5-3', 'twist'), fifth('5-4', 'twist')]
    expect(clearOutcome('5-4', with54)).toBe('results')
    // The boss tile is not built yet, so no clear a player can reach returns his ending, and no tile offers 5-B.
    expect(findLevel(CLOCKMAKER_LEVEL_ID)).toBeUndefined()
    for (const group of tileGroups()) {
      for (const item of group.items) {
        const id = item.level ?? ''
        expect(id, id).not.toBe('5-B')
        expect(clearOutcome(id), id).not.toBe('clockmaker-ending')
      }
    }
    expect(clearOutcome('1-B')).toBe('ending')
  })

  it('makes 3-B the end of World 3 now its boss is there, and every World 3 clear still shows results, not the ending', () => {
    // Clearing 3-1 to 3-4 and 3-B must show the normal results screen (time, medal, RETRY, SHARE), never the ending.
    expect(isLastLevelOfWorld('3-1')).toBe(false)
    expect(isLastLevelOfWorld('3-2')).toBe(false)
    expect(isLastLevelOfWorld('3-3')).toBe(false)
    expect(isLastLevelOfWorld('3-4')).toBe(false)
    expect(isLastLevelOfWorld('3-B')).toBe(true)
    expect(clearOutcome('3-1')).toBe('results')
    expect(clearOutcome('3-2')).toBe('results')
    expect(clearOutcome('3-3')).toBe('results')
    expect(clearOutcome('3-4')).toBe('results')
    expect(clearOutcome('3-B')).toBe('results')
    // Worlds 1, 2 and 3 end on their exams; the ending itself is World 1's finale alone.
    expect([isLastLevelOfWorld('1-B'), isLastLevelOfWorld('2-B')]).toEqual([true, true])
    expect(clearOutcome('1-B')).toBe('ending')
    expect(clearOutcome('2-B')).toBe('results')
    expect(clearOutcome('2-4')).toBe('results')
    const entry = (id: string, role: LevelEntry['role']): LevelEntry => ({
      id, name: id, set: 'WORLD 3', role, hero: { x: 8, y: 16 }, rows: ['#S#'],
    })
    // A path with an unbuilt level has no last level yet: 3-4 built but 3-B not is still unfinished.
    const partial = [entry('3-1', 'intro'), entry('3-2', 'develop'), entry('3-3', 'twist'), entry('3-4', 'twist')]
    expect(isLastLevelOfWorld('3-3', partial)).toBe(false)
    expect(isLastLevelOfWorld('3-4', partial)).toBe(false)
    // Once the whole path is built and there is no boss, the path's last level is the world's last, but it
    // keeps its results (time, medal, RETRY), and so does a boss after it.
    const full = [...partial, entry('3-B', 'develop')]
    expect(isLastLevelOfWorld('3-B', full)).toBe(true)
    expect(clearOutcome('3-B', full)).toBe('results')
    expect(isLastLevelOfWorld('3-4', full)).toBe(false)
    expect(clearOutcome('3-B', [...partial, entry('3-B', 'exam')])).toBe('results')
    expect(isLastLevelOfWorld('3-2', full)).toBe(false)
    expect(isLastLevelOfWorld('3-3', full)).toBe(false)
  })
})

describe('the test-only tile rows', () => {
  it('leaves the shipped list untouched when no extra rows are asked for', () => {
    expect(testTileGroups(0)).toEqual([])
    expect(testTileGroups(-1)).toEqual([])
    expect(tileGroups().some((group) => group.set === 'BONUS WORLD')).toBe(false)
  })

  it('adds the not-yet-shipped row for the scrolling check, startable', () => {
    const extra = testTileGroups(1)
    expect(extra.map((group) => group.set)).toEqual(['BONUS WORLD'])
    expect(extra.flatMap((group) => group.items).every((item) => item.level === '1-1' && item.locked !== true)).toBe(true)
    // Only one row exists to add; asking for more does not invent a second.
    expect(testTileGroups(5).length).toBe(1)
  })
})

describe('where the tile list opens', () => {
  const ITEMS = [
    { id: 'level' as const, label: '1-1', level: '1-1' },
    { id: 'level' as const, label: '1-2', level: '1-2' },
    { id: 'level' as const, label: '2-1', level: '2-1' },
    { id: 'level' as const, label: '3-1', level: '3-1' },
  ]

  it('opens on the first tile for a fresh save, an old save without a list, or no match', () => {
    expect(newestOpenTileIndex(ITEMS, ['1-1'])).toBe(0)
    expect(newestOpenTileIndex(ITEMS, undefined)).toBe(0)
    expect(newestOpenTileIndex(ITEMS, [])).toBe(0)
    expect(newestOpenTileIndex(ITEMS, ['1-S', 'unlisted', 'nope'])).toBe(0)
    expect(newestOpenTileIndex([], ['1-1'])).toBe(0)
  })

  it('opens on the newest open level that has a tile, skipping entries without one', () => {
    expect(newestOpenTileIndex(ITEMS, ['1-1', '1-2', '3-1'])).toBe(3)
    expect(newestOpenTileIndex(ITEMS, ['1-1', '2-1', '3-1', '1-S'])).toBe(3)
    expect(newestOpenTileIndex(ITEMS, ['3-1', '1-2'])).toBe(1)
  })
})
