import { describe, expect, it } from 'vitest'
import { LEVEL_1_1_GAP, LEVEL_1_1_HERO } from './level1-1.level.ts'
import {
  LEVEL_CATALOGUE,
  LEVEL_ROLES,
  findLevel,
  groupBySet,
  isLastLevelOfWorld,
  levelSet,
  tileIndexFor,
  tileItems,
  type LevelEntry,
} from './catalogue.ts'
import { TILE } from '../physics/constants.ts'

// The same eager glob `catalogue.ts` uses, evaluated fresh in this file. Its expansion is part of
// the module's transform output and Vite caches it by file content, so a newly added level module
// is invisible to `catalogue.ts` until that file's text changes — and `simRulesFor` then returns
// `{}`, which reads exactly like a broken level rather than a stale catalogue.
const LEVEL_MODULES = import.meta.glob<{ readonly LEVEL_META: { readonly id: string } }>('./*.level.ts', {
  eager: true,
})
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

  // A secret branch is a side door, not the end of the world: clearing 1-S must never read as
  // finishing WORLD 1, even when it is the last entry in the set.
  it('never lets a secret level end a world', () => {
    const withSecret: readonly LevelEntry[] = [
      ...FIXTURE,
      { id: '1-S', name: 'SECRET LEDGE', set: 'WORLD 1', role: 'secret', hero: { x: 8, y: 16 }, rows: ['#S#'] },
    ]
    expect(isLastLevelOfWorld('1-S', withSecret)).toBe(false)
    expect(isLastLevelOfWorld('1-2', withSecret)).toBe(true)
  })

  it('restores the focus to the tile that was started', () => {
    expect(tileIndexFor(tileItems(FIXTURE), '1-2')).toBe(1)
    expect(tileIndexFor(tileItems(FIXTURE), '2-1')).toBe(2)
    expect(tileIndexFor(tileItems(FIXTURE), null)).toBe(0)
    expect(tileIndexFor(tileItems(FIXTURE), 'missing')).toBe(0)
  })

  it('resolves a level id to its entry', () => {
    expect(findLevel('1-1')?.name).toBe('MEADOW LEDGE')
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

  it("frames 1-1's hero on the Echo gap, the level's one lesson", () => {
    const centre = ((LEVEL_1_1_GAP.firstCol + LEVEL_1_1_GAP.lastCol + 1) / 2) * TILE
    expect(LEVEL_1_1_HERO.x).toBe(centre)
    expect(LEVEL_1_1_HERO).toEqual(findLevel('1-1')?.hero)
  })

  it("teaches 1-2's own Echo use at its sign, not 1-1's platform", () => {
    // The operator played 1-2 and asked how the door worked — the sign still read "C leaves a ghost
    // platform ... jump on it", which is 1-1's lesson and the wrong one where the Echo holds a plate.
    const hint = findLevel('1-2')?.hint
    expect(hint).toBeTruthy()
    expect(hint).toContain('Echo')
    expect(hint).toContain('plate')
    // 1-1 declares none, so its sign keeps the shared platform hint.
    expect(findLevel('1-1')?.hint).toBeUndefined()
  })

  it('holds every level module in the folder, not a stale glob expansion', () => {
    const onDisk = Object.values(LEVEL_MODULES).map((module) => module.LEVEL_META.id)
    const inCatalogue = LEVEL_CATALOGUE.map((level) => level.id)
    expect(onDisk.sort()).toEqual(inCatalogue.slice().sort())
  })
})
