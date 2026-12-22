import { describe, expect, it } from 'vitest'
import { LEVEL_CATALOGUE, tileGroups } from './catalogue.ts'
import { completeLevel } from './map.ts'
import { freshSave, isUnlocked, type Save } from '../save/save.ts'

/**
 * The tile view's lock flags, read the way `main.ts` reads them: a fresh grid resolved against the
 * save at call time. Nothing is captured between calls, so a flag that changed in the save shows up
 * in the very next read — the no-reload behaviour the task's SC2 asks for.
 */
function lockFlags(save: Save): boolean[] {
  return tileGroups((id) => isUnlocked(save, id)).flatMap((group) => group.items.map((item) => item.locked === true))
}

describe('the tile view grid', () => {
  // The operator's reproduction: a save holding only 1-1 renders every tile but the first locked, and
  // after the clear writes 1-2 the same grid read must render 1-2 unlocked too, with no reload. The
  // expected flags are derived from the catalogue rather than hand-listed: the property under test is
  // that the flags follow the save on every read, not that the game has a particular number of levels,
  // and a hand-listed array turns every new level into a false failure.
  it('resolves its lock flags against the current save on every read', () => {
    const linear = LEVEL_CATALOGUE.filter((level) => level.role !== 'secret' && level.unlisted !== true)
    expect(linear.length).toBeGreaterThanOrEqual(5)
    const before = freshSave()
    expect(before.unlockedLevels).toEqual(['1-1'])
    expect(lockFlags(before)).toEqual(linear.map((level) => level.id !== '1-1'))

    // The same write `advance()` makes at the flag: record the time, unlock the successor.
    const after = completeLevel(before, '1-1', 12.3)
    expect(after.unlockedLevels).toEqual(['1-1', '1-2'])

    // No reload, no rebuild call: the next read of the same function sees the new save.
    expect(lockFlags(after)).toEqual(linear.map((level) => level.id !== '1-1' && level.id !== '1-2'))
  })

  // A load-time constant would return the identical array on every call; the fix is that the grid is
  // rebuilt per read. Assert the identity differs while the contents match, so the test fails if
  // anyone reintroduces memoisation at module load.
  it('builds a fresh grid on every read rather than handing back a load-time constant', () => {
    const save = freshSave()
    const first = tileGroups((id) => isUnlocked(save, id))
    const second = tileGroups((id) => isUnlocked(save, id))
    expect(first).not.toBe(second)
    expect(first[0]).not.toBe(second[0])
    expect(first).toEqual(second)
  })

  // The first-load rendering must be unchanged: every linear shipped level, under its set heading, in
  // catalogue order — the same rows the tile view drew before the fix. A secret level is reached
  // through the overworld's secret branch, not the tile view, so it is deliberately not a tile.
  it('keeps every linear shipped level under its set heading in catalogue order', () => {
    const groups = tileGroups()
    expect(groups.length).toBeGreaterThan(0)
    expect(groups.flatMap((group) => group.items.map((item) => item.label))).toEqual(
      LEVEL_CATALOGUE.filter((level) => level.role !== 'secret' && level.unlisted !== true).map((level) => level.id),
    )
    expect(groups.flatMap((group) => group.items).every((item) => item.locked !== true)).toBe(true)
  })
})
