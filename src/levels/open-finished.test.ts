import { describe, expect, it } from 'vitest'
import { bestTimeFor, EMPTY_SAVE, freshSave, isUnlocked, loadSave, recordSectionBests, relicsFor, SAVE_KEY, sectionBests } from '../save/save.ts'
import { openEarnedWorlds } from './map.ts'
import { openBehindFinished } from './open-finished.ts'
import { timesKey } from './revisions.ts'

const WORLD1 = ['1-1', '1-2', '1-3', '1-4', '1-B']

/** What the game holds after booting on `stored`, as `main.ts` reads it. */
function boot(stored: unknown) {
  return openBehindFinished(openEarnedWorlds(loadSave({ getItem: (key) => (key === SAVE_KEY ? JSON.stringify(stored) : null), setItem: () => {} })))
}

describe('a finished level opens what stands behind it today, on load', () => {
  it('opens 2-3 on a save that finished 2-2 before 2-3 existed, and nothing further', () => {
    const save = boot({ version: 5, bestSeconds: 40, unlockedLevels: [...WORLD1, '2-1', '2-2'], bestTimes: { '2-1': 60, '2-2': 70 }, baronDefeated: true })
    expect(save.unlockedLevels).toEqual([...WORLD1, '2-1', '2-2', '2-3'])
  })

  it('opens 2-4 on a save that finished 2-3 before 2-4 existed', () => {
    const save = boot({ version: 5, bestSeconds: 40, unlockedLevels: [...WORLD1, '2-1', '2-2', '2-3', '3-1'], bestTimes: { '2-2': 70, '2-3': 80 }, baronDefeated: true })
    expect(save.unlockedLevels).toEqual([...WORLD1, '2-1', '2-2', '2-3', '3-1', '2-4'])
  })

  it.each([
    ['finished', { bestTimes: { [timesKey('4-1')]: 80 } }],
    ['skipped', { skipped: ['4-1'] }],
  ])('opens 4-2 on a save that %s Updraft before 4-2 existed, with nothing won in it', (_name, done) => {
    const save = boot({ version: 5, bestSeconds: null, unlockedLevels: [...WORLD1, '2-1', '3-1', '4-1'], baronDefeated: true, ...done })
    expect(isUnlocked(save, '4-2')).toBe(true)
    expect(isUnlocked(save, '4-3')).toBe(false)
    expect(bestTimeFor(save, '4-2')).toBeNull()
    expect(relicsFor(save, '4-2')).toBe(0)
  })

  it('leaves 4-2 shut while 4-1 is only open', () => {
    const save = boot({ version: 5, bestSeconds: null, unlockedLevels: [...WORLD1, '2-1', '3-1', '4-1'], baronDefeated: true })
    expect(isUnlocked(save, '4-2')).toBe(false)
  })

  it.each([
    ['finished', { bestTimes: { [timesKey('4-2')]: 60 } }],
    ['skipped', { skipped: ['4-2'] }],
  ])('opens 4-3 on a save that %s The Spillway before 4-3 existed, with nothing won in it', (_name, done) => {
    const save = boot({ version: 5, bestSeconds: null, unlockedLevels: [...WORLD1, '2-1', '3-1', '4-1', '4-2'], baronDefeated: true, ...done })
    expect(isUnlocked(save, '4-3')).toBe(true)
    expect(isUnlocked(save, '4-4')).toBe(false)
    expect(bestTimeFor(save, '4-3')).toBeNull()
    expect(relicsFor(save, '4-3')).toBe(0)
  })

  it('leaves 4-3 shut while 4-2 is only open', () => {
    const save = boot({ version: 5, bestSeconds: null, unlockedLevels: [...WORLD1, '2-1', '3-1', '4-1', '4-2'], baronDefeated: true })
    expect(isUnlocked(save, '4-3')).toBe(false)
  })

  it.each([
    ['finished', { bestTimes: { [timesKey('4-3')]: 50 } }],
    ['skipped', { skipped: ['4-3'] }],
  ])('opens 4-4 on a save that %s Assembly Required before 4-4 existed, with nothing won in it', (_name, done) => {
    const save = boot({ version: 5, bestSeconds: null, unlockedLevels: [...WORLD1, '2-1', '3-1', '4-1', '4-2', '4-3'], baronDefeated: true, ...done })
    expect(isUnlocked(save, '4-4')).toBe(true)
    expect(bestTimeFor(save, '4-4')).toBeNull()
    expect(relicsFor(save, '4-4')).toBe(0)
  })

  it('leaves 4-4 shut while 4-3 is only open', () => {
    const save = boot({ version: 5, bestSeconds: null, unlockedLevels: [...WORLD1, '2-1', '3-1', '4-1', '4-2', '4-3'], baronDefeated: true })
    expect(isUnlocked(save, '4-4')).toBe(false)
  })

  it.each([
    ['finished', { bestTimes: { [timesKey('4-B')]: 70 } }],
    ['skipped', { skipped: ['4-B'] }],
  ])('opens 5-1 on a save that %s the Stormwright’s Rig before World 5 existed, with nothing won in it', (_name, done) => {
    const save = boot({ version: 5, bestSeconds: null, unlockedLevels: [...WORLD1, '2-1', '3-1', '4-1', '4-2', '4-3', '4-4', '4-B'], baronDefeated: true, ...done })
    expect(isUnlocked(save, '5-1')).toBe(true)
    expect(bestTimeFor(save, '5-1')).toBeNull()
  })

  it.each([
    ['finished', { bestTimes: { [timesKey('5-1')]: 80 } }],
    ['skipped', { skipped: ['5-1'] }],
  ])('opens 5-2 on a save that %s Borrowed Time before 5-2 existed, with nothing won in it', (_name, done) => {
    const save = boot({ version: 5, bestSeconds: null, unlockedLevels: [...WORLD1, '2-1', '3-1', '4-1', '4-2', '4-3', '4-4', '5-1'], baronDefeated: true, ...done })
    expect(isUnlocked(save, '5-2')).toBe(true)
    expect(bestTimeFor(save, '5-2')).toBeNull()
  })

  it('keeps 5-1 open on a save that finished 4-4 after World 5 existed, and opens 4-B too', () => {
    const save = boot({
      version: 5,
      bestSeconds: null,
      unlockedLevels: [...WORLD1, '2-1', '3-1', '4-1', '4-2', '4-3', '4-4', '5-1'],
      bestTimes: { [timesKey('4-4')]: 70 },
      baronDefeated: true,
    })
    expect(isUnlocked(save, '5-1')).toBe(true)
    expect(isUnlocked(save, '4-B')).toBe(true)
  })

  it('keeps 5-1 open with its best time on a save that cleared 5-1 before 4-B stood behind 4-4, and opens 4-B too', () => {
    const save = boot({
      version: 5,
      bestSeconds: null,
      unlockedLevels: [...WORLD1, '2-1', '3-1', '4-1', '4-2', '4-3', '4-4', '5-1'],
      bestTimes: { [timesKey('4-4')]: 70, [timesKey('5-1')]: 55 },
      baronDefeated: true,
    })
    expect(isUnlocked(save, '5-1')).toBe(true)
    expect(bestTimeFor(save, '5-1')).toBe(55)
    expect(isUnlocked(save, '4-B')).toBe(true)
  })

  it('opens the Ferrier on a save that finished 2-4 before he stood behind it', () => {
    const save = boot({ version: 5, bestSeconds: 40, unlockedLevels: [...WORLD1, '2-1', '2-2', '2-3', '2-4'], bestTimes: { '2-4': 90 }, baronDefeated: true })
    expect(save.unlockedLevels).toEqual([...WORLD1, '2-1', '2-2', '2-3', '2-4', '2-B'])
  })

  it('opens the Prism Keeper on a save that finished or skipped 3-4 before he stood behind it, and keeps 4-1 when it has it', () => {
    for (const done of [{ bestTimes: { '3-1': 60, '3-2': 70, '3-3': 80, '3-4': 90 } }, { bestTimes: { '3-1': 60, '3-2': 70, '3-3': 80 }, skipped: ['3-4'] }]) {
      const without41 = boot({ version: 5, bestSeconds: 40, unlockedLevels: [...WORLD1, '2-1', '3-1', '3-2', '3-3', '3-4'], ...done, baronDefeated: true })
      expect(isUnlocked(without41, '3-B'), JSON.stringify(done)).toBe(true)
      expect(isUnlocked(without41, '4-1'), JSON.stringify(done)).toBe(false)
      const with41 = boot({ version: 5, bestSeconds: 40, unlockedLevels: [...WORLD1, '2-1', '3-1', '3-2', '3-3', '3-4', '4-1'], ...done, baronDefeated: true })
      expect(isUnlocked(with41, '3-B'), JSON.stringify(done)).toBe(true)
      expect(isUnlocked(with41, '4-1'), JSON.stringify(done)).toBe(true)
    }
  })

  it('keeps every World 4 level that is open on an old save, 4-1 through 4-4, and loses nothing that was open', () => {
    const levels = [...WORLD1, '2-1', '3-1', '3-2', '3-3', '3-4', '4-1', '4-2', '4-3', '4-4']
    const save = boot({ version: 5, bestSeconds: null, unlockedLevels: levels, baronDefeated: true })
    for (const id of ['4-1', '4-2', '4-3', '4-4']) expect(isUnlocked(save, id), id).toBe(true)
    for (const id of levels) expect(isUnlocked(save, id), id).toBe(true)
  })

  it('keeps a World 4 level that is open while 3-B was never opened, and opens nothing further behind it', () => {
    const save = boot({ version: 5, bestSeconds: null, unlockedLevels: [...WORLD1, '2-1', '3-1', '4-1', '4-3'], baronDefeated: true })
    expect(isUnlocked(save, '4-1')).toBe(true)
    expect(isUnlocked(save, '4-3')).toBe(true)
    expect(isUnlocked(save, '3-B')).toBe(false)
    expect(isUnlocked(save, '4-2')).toBe(false)
    expect(isUnlocked(save, '4-4')).toBe(false)
  })

  it('4-1 finished but 3-B never opened: 4-1 stays open, 4-2 opens behind it, and 3-B stays as it was', () => {
    const save = boot({
      version: 5,
      bestSeconds: null,
      unlockedLevels: [...WORLD1, '2-1', '3-1', '3-2', '3-3', '3-4', '4-1'],
      bestTimes: { [timesKey('4-1')]: 80 },
      baronDefeated: true,
    })
    expect(isUnlocked(save, '4-1')).toBe(true)
    expect(isUnlocked(save, '4-2')).toBe(true)
    expect(isUnlocked(save, '3-B')).toBe(false)
    expect(isUnlocked(save, '4-3')).toBe(false)
  })

  it('nobody loses a level that was open before: every stored save keeps every level it had open', () => {
    const stored = [
      { version: 5, bestSeconds: 40, unlockedLevels: [...WORLD1, '2-1', '3-1', '4-1'], baronDefeated: true },
      { version: 5, bestSeconds: 40, unlockedLevels: [...WORLD1, '2-1', '3-1', '3-2', '3-3', '3-4'], baronDefeated: true },
      { version: 5, bestSeconds: 40, unlockedLevels: [...WORLD1, '2-1', '2-2', '3-1', '4-1', '4-2'], bestTimes: { '2-2': 60, '3-1': 50 }, baronDefeated: true },
      { version: 5, bestSeconds: null, unlockedLevels: [...WORLD1, '2-1', '3-1', '3-2', '3-3', '3-4', '3-B', '4-1', '4-2', '4-3', '4-4'], skipped: ['3-4', '3-B'] },
    ]
    for (const s of stored) {
      const save = boot(s)
      for (const id of s.unlockedLevels) expect(isUnlocked(save, id), `${id} in ${JSON.stringify(s.unlockedLevels)}`).toBe(true)
    }
  })

  it('keeps 4-1 on an old save that already has it and never beat 3-B, and does not open it behind the Baron', () => {
    const old = { version: 5, bestSeconds: 40, unlockedLevels: [...WORLD1, '2-1', '3-1', '4-1'], bestTimes: { '3-1': 60 }, baronDefeated: true }
    const kept = boot(old)
    expect(isUnlocked(kept, '4-1')).toBe(true)
    expect(isUnlocked(kept, '3-B')).toBe(false)
    const without = boot({ ...old, unlockedLevels: [...WORLD1, '2-1', '3-1'] })
    expect(isUnlocked(without, '4-1')).toBe(false)
  })

  it.each([
    ['finished', { bestTimes: { '3-1': 60, '3-2': 70, '3-3': 80, '3-4': 90, '3-B': 50 } }],
    ['skipped', { bestTimes: { '3-1': 60, '3-2': 70, '3-3': 80, '3-4': 90 }, skipped: ['3-B'] }],
  ])('opens 4-1 on a save that %s 3-B before 4-1 stood behind him, with nothing won in it', (_name, done) => {
    const save = boot({ version: 5, bestSeconds: 40, unlockedLevels: [...WORLD1, '2-1', '3-1', '3-2', '3-3', '3-4', '3-B'], ...done, baronDefeated: true })
    expect(isUnlocked(save, '4-1')).toBe(true)
    expect(isUnlocked(save, '4-2')).toBe(false)
    expect(bestTimeFor(save, '4-1')).toBeNull()
  })

  it('leaves 4-1 shut while 3-B is only open', () => {
    const save = boot({ version: 5, bestSeconds: null, unlockedLevels: [...WORLD1, '2-1', '3-1', '3-4', '3-B'], baronDefeated: true })
    expect(isUnlocked(save, '4-1')).toBe(false)
  })

  it.each([
    ['finished', { bestTimes: { [timesKey('4-4')]: 70 } }],
    ['skipped', { skipped: ['4-4'] }],
  ])('opens the Stormwright’s rig (4-B) on a save that %s 4-4 before it stood behind it, with nothing won in it', (_name, done) => {
    const save = boot({ version: 5, bestSeconds: null, unlockedLevels: [...WORLD1, '2-1', '3-1', '4-1', '4-2', '4-3', '4-4'], baronDefeated: true, ...done })
    expect(isUnlocked(save, '4-B')).toBe(true)
    expect(isUnlocked(save, '5-1')).toBe(false)
    expect(bestTimeFor(save, '4-B')).toBeNull()
    expect(relicsFor(save, '4-B')).toBe(0)
  })

  it.each([
    ['finished', { bestTimes: { [timesKey('5-4')]: 70 } }, true],
    ['skipped', { skipped: ['5-4'] }, true],
    ['only opened', {}, false],
  ])('the Clockmaker (5-B) on a save that %s 5-4 before he stood behind it', (_name, done, open) => {
    const save = boot({ version: 5, bestSeconds: null, unlockedLevels: [...WORLD1, '2-1', '3-1', '4-1', '4-B', '5-1', '5-2', '5-3', '5-4'], baronDefeated: true, ...done })
    expect(isUnlocked(save, '5-B')).toBe(open)
    expect(bestTimeFor(save, '5-B')).toBeNull()
  })

  it('leaves the Stormwright’s rig shut while 4-4 is only open', () => {
    const save = boot({ version: 5, bestSeconds: null, unlockedLevels: [...WORLD1, '2-1', '3-1', '4-1', '4-2', '4-3', '4-4'], baronDefeated: true })
    expect(isUnlocked(save, '4-B')).toBe(false)
  })

  it('opens 4-B on a save that cleared 5-1 through its link with no 4-4 evidence, and keeps 5-1 open with its time', () => {
    const save = boot({
      version: 5,
      bestSeconds: null,
      unlockedLevels: [...WORLD1, '2-1', '3-1', '4-1', '4-2', '4-3', '4-4'],
      bestTimes: { [timesKey('5-1')]: 55 },
      baronDefeated: true,
    })
    expect(isUnlocked(save, '4-B')).toBe(true)
    expect(isUnlocked(save, '5-1')).toBe(true)
    expect(bestTimeFor(save, '5-1')).toBe(55)
  })

  it('opens 4-B on a save that cleared 5-1 and 4-4 but never unlocked 5-1, and keeps 5-1 open with its best time', () => {
    const save = boot({
      version: 5,
      bestSeconds: null,
      unlockedLevels: [...WORLD1, '2-1', '3-1', '4-1', '4-2', '4-3', '4-4'],
      bestTimes: { [timesKey('4-4')]: 70, [timesKey('5-1')]: 55 },
      baronDefeated: true,
    })
    expect(isUnlocked(save, '4-B')).toBe(true)
    expect(isUnlocked(save, '5-1')).toBe(true)
    expect(bestTimeFor(save, '5-1')).toBe(55)
  })

  it('opens 4-B on a save that only has 5-1 unlocked, with no 4-4 evidence', () => {
    const save = boot({ version: 5, bestSeconds: null, unlockedLevels: [...WORLD1, '2-1', '3-1', '4-1', '4-2', '4-3', '4-4', '5-1'], baronDefeated: true })
    expect(isUnlocked(save, '4-B')).toBe(true)
  })

  it('opens 4-B on a save that skipped 5-1 with no 4-4 evidence', () => {
    const save = boot({
      version: 5,
      bestSeconds: null,
      unlockedLevels: [...WORLD1, '2-1', '3-1', '4-1', '4-2', '4-3', '4-4'],
      skipped: ['5-1'],
      baronDefeated: true,
    })
    expect(isUnlocked(save, '4-B')).toBe(true)
  })

  it('opens 3-3 on a save that finished or skipped 3-2 before 3-3 existed, and not 3-4', () => {
    for (const done of [{ bestTimes: { '3-1': 60, '3-2': 70 } }, { bestTimes: { '3-1': 60 }, skipped: ['3-2'] }]) {
      const save = boot({ version: 5, bestSeconds: 40, unlockedLevels: [...WORLD1, '2-1', '3-1', '3-2'], ...done, baronDefeated: true })
      expect(isUnlocked(save, '3-3'), JSON.stringify(done)).toBe(true)
      expect(isUnlocked(save, '3-4'), JSON.stringify(done)).toBe(false)
    }
  })

  it('opens 3-4 on a save that finished or skipped 3-3 before 3-4 existed', () => {
    for (const done of [{ bestTimes: { '3-1': 60, '3-2': 70, '3-3': 80 } }, { bestTimes: { '3-1': 60, '3-2': 70 }, skipped: ['3-3'] }]) {
      const save = boot({ version: 5, bestSeconds: 40, unlockedLevels: [...WORLD1, '2-1', '3-1', '3-2', '3-3'], ...done, baronDefeated: true })
      expect(isUnlocked(save, '3-4'), JSON.stringify(done)).toBe(true)
    }
  })

  it('does not open a level behind one that is only open', () => {
    const save = boot({ version: 5, bestSeconds: null, unlockedLevels: [...WORLD1, '2-1', '2-2'], bestTimes: { '2-1': 60 }, baronDefeated: true })
    expect(isUnlocked(save, '2-3')).toBe(false)
  })

  it.each([
    ['0, a best time alone', { bestSeconds: 42 }],
    ['1', { version: 1, bestSeconds: 42 }],
    ['2', { version: 2, bestSeconds: 42, unlockedLevels: ['1-1'], relics: {}, bestTimes: { '1-1': 42 } }],
    ['3', { version: 3, bestSeconds: null, unlockedLevels: ['1-1'], bestTimes: {}, skipped: ['1-1'] }],
    ['4', { version: 4, bestSeconds: null, unlockedLevels: ['1-1'], bestTimes: { [timesKey('1-1')]: 42 }, skipped: [], baronDefeated: false }],
    ['5', { version: 5, bestSeconds: null, unlockedLevels: ['1-1'], bestTimes: { [timesKey('1-1')]: 42 }, secretExits: {} }],
  ])('a save of version %s with 1-1 finished or skipped has 1-2 open, and World 2 shut', (_version, stored) => {
    expect(boot(stored).unlockedLevels).toEqual(['1-1', '1-2'])
  })

  it.each([
    ['the flag of the win', { baronDefeated: true }],
    ['a time on the old fight', { bestTimes: { '1-B': 90 } }],
    ['a time on the fight of today', { bestTimes: { [timesKey('1-B')]: 90 } }],
    ['the skip', { skipped: ['1-B'] }],
  ])('World 2 opens only behind the Baron, and World 4 not behind him: %s', (_name, won) => {
    const before = { version: 5, bestSeconds: null, unlockedLevels: WORLD1, bestTimes: { '1-4': 50 } }
    expect(boot(before).unlockedLevels).toEqual(WORLD1)
    expect(boot({ ...before, ...won }).unlockedLevels).toEqual([...WORLD1, '2-1'])
  })

  it('World 3 opens behind the Ferrier, also when he was beaten before his berth was rebuilt', () => {
    for (const key of ['2-B', timesKey('2-B')]) {
      const save = boot({ version: 5, bestSeconds: null, unlockedLevels: ['1-1', '2-B'], bestTimes: { [key]: 90 } })
      expect(save.unlockedLevels).toEqual(['1-1', '2-B', '3-1'])
    }
  })

  it.each([
    ['the Baron not beaten', {}, false],
    ['the Baron beaten', { baronDefeated: true }, true],
  ])('a save with a time and coins of Gale Crossing, the old 4-1, has 4-1 open and nothing won in it: %s', (_name, won, world2) => {
    const save = boot({ version: 5, bestSeconds: null, unlockedLevels: WORLD1, relics: { '4-1': 3 }, bestTimes: { '4-1': 7.1, '4-1#0': 3.2 }, ...won })
    expect(isUnlocked(save, '4-1')).toBe(true)
    expect(isUnlocked(save, '2-1')).toBe(world2)
    expect(bestTimeFor(save, '4-1')).toBeNull()
    expect(sectionBests(save, '4-1', 1)).toEqual([null])
    expect(relicsFor(save, '4-1')).toBe(0)
    // What was won in Gale Crossing stays written down.
    expect(save.relics).toEqual({ '4-1': 3 })
    expect(save.bestTimes?.['4-1']).toBe(7.1)
  })

  it('never opens the secret level, and a section best is not a finish', () => {
    expect(isUnlocked(boot({ version: 5, bestSeconds: null, unlockedLevels: ['1-3'], bestTimes: { '1-3': 50 }, secretExits: { '1-3': 1 } }), '1-S')).toBe(false)
    const sections = recordSectionBests(freshSave(), '1-1', [10, 12])
    expect(openBehindFinished(sections)).toBe(sections)
  })

  it('inserts 4-B before 5-1 in the unlock list so the tile list still opens on 5-1', () => {
    const save = boot({ version: 5, unlockedLevels: ['1-1', '5-1'], baronDefeated: true })
    // 2-1 opens behind the Baron; 4-B sits before 5-1, not after it.
    expect(save.unlockedLevels).toEqual(['1-1', '4-B', '5-1', '2-1'])
  })

  it('moves 4-B before 5-1 when a preview save holds it after 5-1', () => {
    const save = boot({ version: 5, unlockedLevels: ['1-1', '5-1', '4-B'], baronDefeated: true })
    // 2-1 opens behind the Baron; 4-B is moved from after 5-1 to before it.
    expect(save.unlockedLevels).toEqual(['1-1', '4-B', '5-1', '2-1'])
  })

  it('inserts 4-B before the first World 5 entry on a save that cleared 5-1 through its link', () => {
    const save = boot({ version: 5, unlockedLevels: ['1-1', '5-2'], bestTimes: { [timesKey('5-1')]: 55 }, baronDefeated: true })
    // The loop adds 5-1 itself; 4-B still stands before 5-2, and 5-1 stays last so the tile list opens on it.
    expect(save.unlockedLevels).toEqual(['1-1', '4-B', '5-2', '2-1', '5-1'])
    expect(save.unlockedLevels?.at(-1)).toBe('5-1')
  })

  it('inserts 4-B before the World 5 entries that 5-1 being skipped opens', () => {
    const save = boot({ version: 5, unlockedLevels: ['1-1'], skipped: ['5-1'], baronDefeated: true })
    expect(save.unlockedLevels).toEqual(['1-1', '2-1', '4-B', '5-1', '5-2'])
    expect(isUnlocked(save, '4-B')).toBe(true)
  })

  it('returns the same save when nothing is missing, so nothing is written', () => {
    for (const save of [EMPTY_SAVE, freshSave(), boot({ version: 5, bestSeconds: 40, unlockedLevels: ['1-1'] })]) {
      expect(openBehindFinished(save)).toBe(save)
    }
  })
})
