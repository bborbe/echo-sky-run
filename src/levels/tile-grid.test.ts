import { describe, expect, it } from 'vitest'
import { LEVEL_CATALOGUE, tileGroups } from './catalogue.ts'
import { completeLevel, unlockSecretLevel } from './map.ts'
import { BONUS_WORLD_SET } from './world-paths.ts'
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
  // The bonus world's row has its own gate (the 100 % unlock) and is never one of the grid's default
  // rows, so it is left out of the shipped catalogue's rows here; `completion.test.ts` covers its gate.
  const shipped = LEVEL_CATALOGUE.filter((level) => level.set !== BONUS_WORLD_SET)

  it('resolves its lock flags against the current save on every read', () => {
    const linear = shipped.filter((level) => level.role !== 'secret' && level.unlisted !== true)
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
  // catalogue order — the same rows the tile view drew before the fix. A secret level stays off the
  // list until the save unlocks it (the switch was found), so a fresh save shows no secret tile.
  it('keeps every linear shipped level under its set heading in catalogue order before the secret is found', () => {
    const save = freshSave()
    const groups = tileGroups((id) => isUnlocked(save, id))
    expect(groups.length).toBeGreaterThan(0)
    expect(groups.flatMap((group) => group.items.map((item) => item.label))).toEqual(
      shipped.filter((level) => level.role !== 'secret' && level.unlisted !== true).map((level) => level.id),
    )
    expect(groups.flatMap((group) => group.items.map((item) => item.label))).not.toContain('1-S')
    expect(groups.flatMap((group) => group.items).filter((item) => item.locked !== true).map((item) => item.level)).toEqual(['1-1'])
  })

  // A found secret is a tile in its own world's row, at the end after the world's last level, marked
  // as a secret — and it stays off the list before the switch that unlocks it.
  it('shows a found secret level as a marked tile at the end of its world row, and hides it before the switch', () => {
    const fresh = freshSave()
    const before = tileGroups((id) => isUnlocked(fresh, id))
    expect(before.flatMap((group) => group.items.map((item) => item.level))).not.toContain('1-S')

    const found = unlockSecretLevel(fresh)
    expect(found.unlockedLevels).toContain('1-S')
    const after = tileGroups((id) => isUnlocked(found, id))
    const world1 = after.find((group) => group.set === 'WORLD 1')
    expect(world1?.items.map((item) => item.level)).toEqual(['1-1', '1-2', '1-3', '1-4', '1-B', '1-S'])
    const tile = world1?.items.find((item) => item.level === '1-S')
    expect(tile?.secret).toBe(true)
    expect(tile?.locked).not.toBe(true)
    // The other tiles stay unmarked: the marker names the secret alone.
    expect(world1?.items.filter((item) => item.secret === true).map((item) => item.level)).toEqual(['1-S'])
    // With no unlock state (the default "everything open"), the secret is a tile too, at the row's end.
    expect(tileGroups().find((group) => group.set === 'WORLD 1')?.items.map((item) => item.level)).toEqual(['1-1', '1-2', '1-3', '1-4', '1-B', '1-S'])
  })

  // SC3: every secret level the catalogue carries has a way to be chosen once it is found. Derived
  // from the catalogue so a new secret level cannot ship without a tile; the length guard is the
  // known-positive control — an empty catalogue would otherwise pass this test vacuously.
  it('gives every secret level in the catalogue a tile once it is found', () => {
    const secrets = LEVEL_CATALOGUE.filter((level) => level.role === 'secret' && level.unlisted !== true)
    expect(secrets.length).toBeGreaterThan(0)
    for (const level of secrets) {
      const shown = tileGroups((id) => id === level.id).flatMap((group) => group.items.map((item) => item.level))
      expect(shown, level.id).toContain(level.id)
    }
  })
})
