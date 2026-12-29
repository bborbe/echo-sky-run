import { describe, expect, it } from 'vitest'
import { CLOCKMAKER_LEVEL_ID } from '../levels/catalogue.ts'
import { completeLevel } from '../levels/map.ts'
import { timesKey } from '../levels/revisions.ts'
import {
  bestRunFor,
  bestTimeFor,
  bestTimesFor,
  clearBestRun,
  EMPTY_SAVE,
  freshSave,
  hasClearTime,
  isBaronDefeated,
  isUnlocked,
  isSkipped,
  loadSave,
  markSkipped,
  MAX_BEST_RUN_FRAMES,
  migrate,
  recordBaronDefeated,
  recordBestRun,
  recordLevelBest,
  recordRelics,
  recordSecretExit,
  recordSectionBests,
  isClockmakerDefeated,
  relicCountsFor,
  relicsFor,
  SAVE_KEY,
  SAVE_VERSION,
  secretExitsFor,
  sectionBests,
  storeSave,
  unlockLevel,
} from './save.ts'

/** A level that has only ever had one layout, so its times sit under its plain id. */
const PLAIN = '9-1'

/** A Storage stand-in backed by a map. */
function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial))
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    data,
  }
}

describe('the save schema', () => {
  it('is versioned, and a first run starts from the empty save', () => {
    expect(SAVE_KEY).toBe('echo-sky-run.v1')
    expect(SAVE_VERSION).toBe(5)
    expect(EMPTY_SAVE).toEqual({ version: SAVE_VERSION, bestSeconds: null })

    const storage = memoryStorage()
    expect(loadSave(storage)).toEqual(EMPTY_SAVE)
    expect(loadSave(null)).toEqual(EMPTY_SAVE)
    // A read of an empty store writes nothing: there is no migration to record.
    expect(storage.data.size).toBe(0)
  })

  it('seeds a fresh save with 1-1 open so the lock gate is real for a new player', () => {
    const fresh = freshSave()
    expect(fresh.unlockedLevels).toEqual(['1-1'])
    expect(isUnlocked(fresh, '1-1')).toBe(true)
    expect(isUnlocked(fresh, '1-2')).toBe(false)
    expect(fresh.relics).toEqual({})
    expect(fresh.bestTimes).toEqual({})
  })

  it("migrates G1's unversioned best-time store without losing the best time", () => {
    // The exact payload the previous build wrote, under the key it wrote it to.
    const storage = memoryStorage({ [SAVE_KEY]: '{"bestSeconds":42}' })

    const expected = {
      version: SAVE_VERSION,
      bestSeconds: 42,
      unlockedLevels: ['1-1'],
      relics: {},
      bestTimes: { '1-1': 42 },
      skipped: [],
      baronDefeated: false,
      secretExits: {},
    }
    expect(loadSave(storage)).toEqual(expected)
    // The migration is recorded, so it runs once rather than on every load.
    expect(JSON.parse(storage.data.get(SAVE_KEY)!)).toEqual(expected)
  })

  it('treats an explicit version 0 as the unversioned store', () => {
    expect(migrate({ version: 0, bestSeconds: 12.5 })).toEqual({
      version: SAVE_VERSION,
      bestSeconds: 12.5,
      unlockedLevels: ['1-1'],
      relics: {},
      bestTimes: { '1-1': 12.5 },
      skipped: [],
      baronDefeated: false,
      secretExits: {},
    })
  })

  it('round-trips a save it wrote itself', () => {
    const storage = memoryStorage()
    storeSave(storage, { version: SAVE_VERSION, bestSeconds: 31.25 })
    const written = { version: SAVE_VERSION, bestSeconds: 31.25, relics: {}, bestTimes: { '1-1': 31.25 }, skipped: [], baronDefeated: false, secretExits: {} }
    expect(JSON.parse(storage.data.get(SAVE_KEY)!)).toEqual(written)
    expect(loadSave(storage)).toEqual(written)
  })

  it('leaves a payload from a newer build alone instead of overwriting it', () => {
    const newer = '{"version":7,"bestSeconds":30,"relics":["a"]}'
    const storage = memoryStorage({ [SAVE_KEY]: newer })

    expect(loadSave(storage)).toEqual(EMPTY_SAVE)
    // Rewriting it would throw away progress a later version still understands.
    expect(storage.data.get(SAVE_KEY)).toBe(newer)
  })

  it('survives broken or hostile storage', () => {
    expect(loadSave(memoryStorage({ [SAVE_KEY]: 'not json' }))).toEqual(EMPTY_SAVE)
    expect(loadSave(memoryStorage({ [SAVE_KEY]: 'null' }))).toEqual(EMPTY_SAVE)
    expect(loadSave(memoryStorage({ [SAVE_KEY]: '{"bestSeconds":"fast"}' }))).toEqual(EMPTY_SAVE)
    expect(loadSave(memoryStorage({ [SAVE_KEY]: '{"bestSeconds":-3}' }))).toEqual(EMPTY_SAVE)

    const throwing = {
      getItem: () => {
        throw new Error('denied')
      },
      setItem: () => {
        throw new Error('denied')
      },
    }
    expect(loadSave(throwing)).toEqual(EMPTY_SAVE)
    expect(() => storeSave(throwing, EMPTY_SAVE)).not.toThrow()
  })

  it('never touches the settings key', () => {
    // Settings live under their own key by design, so a save read or write leaves them byte-identical.
    const settings = '{"music":0.3,"effects":0.9}'
    const storage = memoryStorage({ [SAVE_KEY]: '{"bestSeconds":42}', 'echo-sky-run.settings.v1': settings })

    loadSave(storage)
    storeSave(storage, { version: SAVE_VERSION, bestSeconds: 30 })

    expect(storage.data.get('echo-sky-run.settings.v1')).toBe(settings)
  })
})

describe('the v1 → v2 migration', () => {
  it('seeds 1-1 and the per-level best time from the reachable v1 shape (no unlock list)', () => {
    // The shape every real v1 save has: `unlockLevel` has no caller, so nothing ever wrote a list.
    const storage = memoryStorage({ [SAVE_KEY]: '{"version":1,"bestSeconds":42}' })

    const migrated = loadSave(storage)
    expect(migrated.unlockedLevels).toEqual(['1-1'])
    expect(migrated.relics).toEqual({})
    expect(migrated.bestTimes).toEqual({ '1-1': 42 })
    expect(migrated.bestSeconds).toBe(42)
  })

  it('keeps a tracked v1 unlock list rather than replacing it', () => {
    // The tracked shape, read through the real key and `loadSave` — not `migrate` on a literal, so the
    // store-to-save path is the one under test.
    const storage = memoryStorage({
      [SAVE_KEY]: '{"version":1,"bestSeconds":42,"unlockedLevels":["1-1","1-2"]}',
    })
    const migrated = loadSave(storage)
    expect(migrated.unlockedLevels).toEqual(['1-1', '1-2'])
    expect(migrated.bestTimes).toEqual({ '1-1': 42 })
    expect(relicsFor(migrated, '1-1')).toBe(0)
    expect(relicsFor(migrated, '1-2')).toBe(0)
  })

  it('keeps an explicit empty unlock list, which means nothing is unlocked', () => {
    expect(migrate({ version: 1, bestSeconds: null, unlockedLevels: [] }).unlockedLevels).toEqual([])
  })

  it('defaults the Relic Coins to none on a migrated save', () => {
    const migrated = migrate({ version: 1, bestSeconds: 42 })
    expect(relicsFor(migrated, '1-1')).toBe(0)
    expect(relicsFor(migrated, '1-4')).toBe(0)
  })

  it('round-trips Relic Coins and per-level best times', () => {
    const storage = memoryStorage()
    storeSave(storage, {
      version: SAVE_VERSION,
      bestSeconds: 42.3,
      unlockedLevels: ['1-1', '1-2'],
      relics: { '1-1': 2 },
      bestTimes: { '1-1': 42.3, [PLAIN]: 31 },
    })
    const loaded = loadSave(storage)
    expect(relicsFor(loaded, '1-1')).toBe(2)
    expect(bestTimeFor(loaded, PLAIN)).toBe(31)
    expect(bestTimeFor(loaded, '1-3')).toBeNull()
  })
})

describe("reading a level's best time", () => {
  it("reads each level's own entry, so two levels differ", () => {
    // The defect: both views read `bestSeconds`, which only ever holds 1-1's time, so every level's
    // results screen showed 1-1's best.
    const save = { version: SAVE_VERSION, bestSeconds: 42.3, bestTimes: { [PLAIN]: 42.3, '1-S': 176.9 } }
    expect(bestTimeFor(save, PLAIN)).toBe(42.3)
    expect(bestTimeFor(save, '1-S')).toBe(176.9)
    expect(bestTimeFor(save, PLAIN)).not.toBe(bestTimeFor(save, '1-S'))
  })

  it("honours 1-1's legacy bestSeconds as a clear of its old layout when the map lacks the entry", () => {
    // A save written before the per-level map existed carries only `bestSeconds`; the alias
    // materialises it as the old 1-1's entry on read. It proves the clear, never the new layout's time.
    const save = { version: SAVE_VERSION, bestSeconds: 42.3, bestTimes: { [PLAIN]: 176.9 } }
    expect(hasClearTime(save, '1-1')).toBe(true)
    expect(bestTimeFor(save, '1-1')).toBeNull()
  })

  it("returns null for a level with no recorded best, never another level's time", () => {
    // The results screen renders `BEST --` for null; another level's time here would be the bug.
    const save = { version: SAVE_VERSION, bestSeconds: 42.3, bestTimes: { '1-1': 42.3 } }
    expect(bestTimeFor(save, '1-3')).toBeNull()
  })
})

describe('recording a best time', () => {
  it('takes the first finish and every faster one after it', () => {
    const first = recordLevelBest(EMPTY_SAVE, PLAIN, 42)
    expect(first).toEqual({ version: SAVE_VERSION, bestSeconds: null, bestTimes: { [PLAIN]: 42 } })

    const faster = recordLevelBest(first, PLAIN, 40)
    expect(faster).toEqual({ version: SAVE_VERSION, bestSeconds: null, bestTimes: { [PLAIN]: 40 } })
  })

  it('returns the same object when the run is not faster, so no write is needed', () => {
    const save = { version: SAVE_VERSION, bestSeconds: null, bestTimes: { [PLAIN]: 42 } }
    expect(recordLevelBest(save, PLAIN, 42)).toBe(save)
    expect(recordLevelBest(save, PLAIN, 45)).toBe(save)
  })

  it('keeps the unlock list when it records a faster time', () => {
    const save = { version: SAVE_VERSION, bestSeconds: null, unlockedLevels: ['1-1'], bestTimes: { [PLAIN]: 42 } }
    expect(recordLevelBest(save, PLAIN, 30)).toEqual({
      version: SAVE_VERSION,
      bestSeconds: null,
      unlockedLevels: ['1-1'],
      bestTimes: { [PLAIN]: 30 },
    })
  })

  it('records a per-level best time without touching 1-1', () => {
    const save = { version: SAVE_VERSION, bestSeconds: 42, bestTimes: { '1-1': 42 } }
    const next = recordLevelBest(save, '1-2', 31)
    expect(bestTimeFor(next, '1-2')).toBe(31)
    expect(next.bestSeconds).toBe(42)
    // A slower run on the same level changes nothing.
    expect(recordLevelBest(next, '1-2', 40)).toBe(next)
  })
})

describe('recording per-section bests', () => {
  it('keeps the fastest duration per section in the existing best-times map', () => {
    const save = { version: SAVE_VERSION, bestSeconds: null, bestTimes: { [PLAIN]: 9 } }
    const first = recordSectionBests(save, PLAIN, [3, 2, 1, 3])
    expect(sectionBests(first, PLAIN, 4)).toEqual([3, 2, 1, 3])
    // The level total is untouched; only the section keys are added.
    expect(bestTimeFor(first, PLAIN)).toBe(9)

    const faster = recordSectionBests(first, PLAIN, [4, 1.5, 1, 2.5])
    expect(sectionBests(faster, PLAIN, 4)).toEqual([3, 1.5, 1, 2.5])
  })

  it('returns the same save when no section improved', () => {
    const save = { version: SAVE_VERSION, bestSeconds: null, bestTimes: { [`${PLAIN}#0`]: 2 } }
    expect(recordSectionBests(save, PLAIN, [3])).toBe(save)
  })

  it('reports null for a section with no stored best, and ignores extra sections', () => {
    expect(sectionBests(EMPTY_SAVE, PLAIN, 2)).toEqual([null, null])
    const save = { version: SAVE_VERSION, bestSeconds: null, bestTimes: { [`${PLAIN}#0`]: 2 } }
    expect(sectionBests(save, PLAIN, 3)).toEqual([2, null, null])
  })

  it('survives a storeSave → loadSave round-trip without disturbing the level best', () => {
    const storage = memoryStorage()
    const saved = recordSectionBests({ version: SAVE_VERSION, bestSeconds: null, bestTimes: { [PLAIN]: 9 } }, PLAIN, [
      3, 2, 1, 3,
    ])
    storeSave(storage, saved)
    const loaded = loadSave(storage)
    expect(sectionBests(loaded, PLAIN, 4)).toEqual([3, 2, 1, 3])
    expect(bestTimeFor(loaded, PLAIN)).toBe(9)
  })
})

describe('a rebuilt level starts with fresh times', () => {
  /** What a returning player has: the old 1-1 cleared in 7.4 s, 1-2 and 1-3 reached and 1-S cleared in 31 s. */
  const OLD = {
    version: SAVE_VERSION,
    bestSeconds: 7.4,
    unlockedLevels: ['1-1', '1-2', '1-3', '1-S'],
    relics: { '1-1': 2 },
    bestTimes: { '1-1': 7.4, '1-1#0': 1.5, '1-1#1': 2, '1-S': 31, '1-S#0': 9 },
    skipped: ['1-4'],
    baronDefeated: true,
    secretExits: { '1-3': 1 },
  }
  const load = (payload: unknown) => {
    const storage = memoryStorage({ [SAVE_KEY]: JSON.stringify(payload) })
    return { storage, save: loadSave(storage) }
  }

  it('shows no old best and no old section best, and keeps everything else', () => {
    const { save } = load(OLD)
    expect(bestTimeFor(save, '1-1')).toBeNull()
    expect(sectionBests(save, '1-1', 3)).toEqual([null, null, null])
    expect(bestTimesFor(save, ['1-1', '1-2', '1-S'])).toEqual({ '1-S': 31 })
    // Still cleared, still open, and nothing else on the save moved.
    expect(hasClearTime(save, '1-1')).toBe(true)
    expect(isUnlocked(save, '1-2')).toBe(true)
    expect(save).toEqual(OLD)
  })

  it('stores the first clear, keeps it over a slower one, and leaves the old times alone', () => {
    const { save } = load(OLD)
    const first = recordSectionBests(recordLevelBest(save, '1-1', 25), '1-1', [8, 9, 8])
    expect(bestTimeFor(first, '1-1')).toBe(25)
    expect(sectionBests(first, '1-1', 3)).toEqual([8, 9, 8])
    expect(first).toEqual({
      ...OLD,
      bestTimes: { ...OLD.bestTimes, '1-1@4': 25, '1-1@4#0': 8, '1-1@4#1': 9, '1-1@4#2': 8 },
    })

    expect(recordLevelBest(first, '1-1', 26)).toBe(first)
    expect(bestTimeFor(recordLevelBest(first, '1-1', 24), '1-1')).toBe(24)
  })

  it('round-trips through the store unchanged', () => {
    const { storage, save } = load(OLD)
    const cleared = recordSectionBests(recordLevelBest(save, '1-1', 25), '1-1', [8, 9, 8])
    storeSave(storage, cleared)
    const loaded = loadSave(storage)
    expect(loaded).toEqual(cleared)
    storeSave(storage, loaded)
    expect(loadSave(storage)).toEqual(cleared)
  })

  it("keeps G1's bare best time as a clear of the old layout only", () => {
    const { storage, save } = load({ bestSeconds: 7.4 })
    expect(bestTimeFor(save, '1-1')).toBeNull()
    expect(hasClearTime(save, '1-1')).toBe(true)

    storeSave(storage, recordLevelBest(save, '1-1', 25))
    const loaded = loadSave(storage)
    expect(bestTimeFor(loaded, '1-1')).toBe(25)
    expect(loaded.bestSeconds).toBe(7.4)
    expect(loaded.bestTimes).toEqual({ '1-1': 7.4, '1-1@4': 25 })
  })

  it('starts 1-1 afresh after the well and the wheel were changed: a best time from before counts as a clear only', () => {
    const { save } = load({ ...OLD, bestTimes: { '1-1@3': 26.8, '1-1@3#0': 5 } })
    expect(bestTimeFor(save, '1-1')).toBeNull()
    expect(sectionBests(save, '1-1', 3)).toEqual([null, null, null])
    expect(hasClearTime(save, '1-1')).toBe(true)
    // A slower clear of the rebuilt level is its new best, and the old time stays where it was.
    const cleared = recordLevelBest(save, '1-1', 58)
    expect(bestTimeFor(cleared, '1-1')).toBe(58)
    expect(cleared.bestTimes?.['1-1@3']).toBe(26.8)
  })

  it("never writes a new player's time into the old layout's slots", () => {
    const { storage, save } = load(freshSave())
    expect(hasClearTime(save, '1-1')).toBe(false)
    storeSave(storage, recordLevelBest(save, '1-1', 25))
    const loaded = loadSave(storage)
    expect(loaded.bestSeconds).toBeNull()
    expect(loaded.bestTimes).toEqual({ '1-1@4': 25 })
    expect(hasClearTime(loaded, '1-1')).toBe(true)
  })

  it('starts 1-2 fresh too, on its own second layout', () => {
    const veteran = { ...OLD, bestTimes: { ...OLD.bestTimes, '1-2': 33, '1-2#0': 6 } }
    const { save } = load(veteran)
    expect(bestTimeFor(save, '1-2')).toBeNull()
    expect(sectionBests(save, '1-2', 4)).toEqual([null, null, null, null])
    expect(hasClearTime(save, '1-2')).toBe(true)
    const cleared = recordSectionBests(recordLevelBest(save, '1-2', 28), '1-2', [7, 4, 3, 14])
    expect(bestTimeFor(cleared, '1-2')).toBe(28)
    expect(cleared.bestTimes).toEqual({
      ...veteran.bestTimes, '1-2@2': 28, '1-2@2#0': 7, '1-2@2#1': 4, '1-2@2#2': 3, '1-2@2#3': 14,
    })
  })

  it('starts 1-3 fresh too, and keeps the secret exit found on its old layouts', () => {
    const veteran = { ...OLD, bestTimes: { ...OLD.bestTimes, '1-3': 49.2, '1-3#0': 9, '1-3#5': 12, '1-3@2': 24.1 }, bestRuns: { '1-3@2': '1x1' } }
    const { save } = load(veteran)
    expect(bestTimeFor(save, '1-3')).toBeNull()
    // The run of the layout before stays in the save and is not played.
    expect(bestRunFor(save, '1-3')).toBeNull()
    expect(save.bestRuns).toEqual({ '1-3@2': '1x1' })
    expect(sectionBests(save, '1-3', 4)).toEqual([null, null, null, null])
    expect(hasClearTime(save, '1-3')).toBe(true)
    expect(secretExitsFor(save, '1-3')).toBe(1)
    const cleared = recordSectionBests(recordLevelBest(save, '1-3', 27), '1-3', [10, 2, 9, 6])
    expect(bestTimeFor(cleared, '1-3')).toBe(27)
    expect(cleared.bestTimes).toEqual({
      ...veteran.bestTimes, '1-3@3': 27, '1-3@3#0': 10, '1-3@3#1': 2, '1-3@3#2': 9, '1-3@3#3': 6,
    })
  })

  it('starts 1-4 fresh too, and leaves the way to the Baron open for who cleared an old layout', () => {
    const veteran = { ...OLD, unlockedLevels: [...OLD.unlockedLevels, '1-4', '1-B'], skipped: [], bestTimes: { ...OLD.bestTimes, '1-4': 40.2, '1-4#0': 5, '1-4#5': 8, '1-4@2': 29.5 }, bestRuns: { '1-4@2': '1x1' } }
    const { save } = load(veteran)
    expect(bestTimeFor(save, '1-4')).toBeNull()
    // The run of the layout before stays in the save and is not played.
    expect(bestRunFor(save, '1-4')).toBeNull()
    expect(save.bestRuns).toEqual({ '1-4@2': '1x1' })
    expect(sectionBests(save, '1-4', 4)).toEqual([null, null, null, null])
    expect(hasClearTime(save, '1-4')).toBe(true)
    expect(isUnlocked(save, '1-B')).toBe(true)
    const cleared = recordSectionBests(recordLevelBest(save, '1-4', 28), '1-4', [5, 5, 12, 6])
    expect(bestTimeFor(cleared, '1-4')).toBe(28)
    expect(cleared.bestTimes).toEqual({
      ...veteran.bestTimes, '1-4@3': 28, '1-4@3#0': 5, '1-4@3#1': 5, '1-4@3#2': 12, '1-4@3#3': 6,
    })
  })

  it('starts 1-B fresh under its new fight, keeping the old fight’s time as proof of the clear', () => {
    const veteran = { ...OLD, unlockedLevels: [...OLD.unlockedLevels, '1-B'], skipped: [], bestTimes: { ...OLD.bestTimes, '1-B': 55.5 } }
    const { save } = load(veteran)
    expect(bestTimeFor(save, '1-B')).toBeNull()
    expect(hasClearTime(save, '1-B')).toBe(true)
    const cleared = recordLevelBest(save, '1-B', 61.2)
    expect(bestTimeFor(cleared, '1-B')).toBe(61.2)
    expect(cleared.bestTimes).toEqual({ ...veteran.bestTimes, '1-B@2': 61.2 })
  })

  it('starts 2-B fresh under the ferry, keeping the old fight’s time as proof of the clear', () => {
    const veteran = { ...OLD, unlockedLevels: [...OLD.unlockedLevels, '2-B'], skipped: [], bestTimes: { ...OLD.bestTimes, '2-B': 77.5 } }
    const { save } = load(veteran)
    expect(bestTimeFor(save, '2-B')).toBeNull()
    expect(hasClearTime(save, '2-B')).toBe(true)
    const cleared = recordLevelBest(save, '2-B', 83.2)
    expect(bestTimeFor(cleared, '2-B')).toBe(83.2)
    expect(cleared.bestTimes).toEqual({ ...veteran.bestTimes, '2-B@2': 83.2 })
  })

  it('does not take a section best, or another level, for a clear', () => {
    const save = { version: SAVE_VERSION, bestSeconds: null, bestTimes: { '1-1#0': 2, '1-1@4#0': 2, '1-10': 9 } }
    expect(hasClearTime(save, '1-1')).toBe(false)
  })
})

describe('unlock state', () => {
  it('leaves every level open on a save that has not tracked unlocks', () => {
    expect(isUnlocked(EMPTY_SAVE, '1-1')).toBe(true)
    expect(isUnlocked({ version: SAVE_VERSION, bestSeconds: null }, '2-3')).toBe(true)
    expect(isUnlocked({ version: SAVE_VERSION, bestSeconds: null }, '2-4')).toBe(true)
  })

  it('narrows to exactly the ids a stored list holds', () => {
    const save = { version: SAVE_VERSION, bestSeconds: null, unlockedLevels: ['1-1', '1-2'] }
    expect(isUnlocked(save, '1-1')).toBe(true)
    expect(isUnlocked(save, '1-2')).toBe(true)
    expect(isUnlocked(save, '1-3')).toBe(false)
  })

  it('survives a storeSave → loadSave round-trip', () => {
    const storage = memoryStorage()
    storeSave(storage, { version: SAVE_VERSION, bestSeconds: 31.25, unlockedLevels: ['1-1', '2-1'] })
    const loaded = loadSave(storage)
    expect(loaded.unlockedLevels).toEqual(['1-1', '2-1'])
    expect(isUnlocked(loaded, '2-1')).toBe(true)
    expect(isUnlocked(loaded, '2-2')).toBe(false)
  })

  it('treats a malformed unlock list as untracked rather than locking every tile', () => {
    expect(migrate({ version: 1, bestSeconds: null, unlockedLevels: 'nope' }).unlockedLevels).toBeUndefined()
    expect(migrate({ version: 1, bestSeconds: null, unlockedLevels: ['1-1', 7] }).unlockedLevels).toBeUndefined()
    expect(migrate({ version: 1, bestSeconds: null, unlockedLevels: ['1-1', ''] }).unlockedLevels).toBeUndefined()
    // Untracked means open, so a corrupt list cannot brick the tile view.
    expect(isUnlocked(migrate({ version: 1, bestSeconds: null, unlockedLevels: 'nope' }), '1-1')).toBe(true)
  })

  it('treats a malformed count map as empty rather than half-reading it', () => {
    expect(migrate({ version: 2, bestSeconds: null, relics: 'nope' }).relics).toEqual({})
    expect(migrate({ version: 2, bestSeconds: null, relics: { '1-1': -1 } }).relics).toEqual({})
    expect(migrate({ version: 2, bestSeconds: null, bestTimes: { '1-1': 'fast' } }).bestTimes).toEqual({})
  })
})

describe('unlocking a level', () => {
  it('records an unlock on a tracked save and it survives a reload', () => {
    const storage = memoryStorage()
    const saved = unlockLevel({ version: SAVE_VERSION, bestSeconds: 12.5, unlockedLevels: ['1-1'] }, '1-2')
    expect(saved).toEqual({ version: SAVE_VERSION, bestSeconds: 12.5, unlockedLevels: ['1-1', '1-2'] })

    storeSave(storage, saved)
    const loaded = loadSave(storage)
    // The entry survives a reload, asserted on the save's unlock set (no second level exists to play).
    expect(loaded.unlockedLevels).toEqual(['1-1', '1-2'])
    expect(isUnlocked(loaded, '1-2')).toBe(true)
    expect(isUnlocked(loaded, '1-3')).toBe(false)
  })

  it('returns the same save when the id is already unlocked, so no write is needed', () => {
    const tracked = { version: SAVE_VERSION, bestSeconds: 42, unlockedLevels: ['1-1'] } as const
    expect(unlockLevel(tracked, '1-1')).toBe(tracked)
    // An untracked save has every level open already, so unlocking is a no-op there too.
    expect(unlockLevel(EMPTY_SAVE, '1-1')).toBe(EMPTY_SAVE)
  })

  it('refuses an empty id so it cannot degrade the stored list to untracked', () => {
    const save = { version: SAVE_VERSION, bestSeconds: null, unlockedLevels: ['1-1'] } as const
    expect(unlockLevel(save, '')).toBe(save)
  })

  it('leaves a save that carries no unlock list valid and open', () => {
    const loaded = loadSave(memoryStorage({ [SAVE_KEY]: '{"version":2,"bestSeconds":30}' }))
    expect(loaded.unlockedLevels).toBeUndefined()
    expect(isUnlocked(loaded, '9-9')).toBe(true)
  })
})

describe('the v2 → v3 migration', () => {
  it('preserves unlocks, relics and best times and adds an empty skip list', () => {
    const v2 = {
      version: 2,
      bestSeconds: 42.3,
      unlockedLevels: ['1-1', '1-2'],
      relics: { '1-1': 2, '1-2': 1 },
      bestTimes: { '1-1': 42.3, '1-2': 31 },
    }
    const migrated = migrate(v2)
    expect(migrated.version).toBe(SAVE_VERSION)
    expect(migrated.bestSeconds).toBe(42.3)
    expect(migrated.unlockedLevels).toEqual(['1-1', '1-2'])
    expect(migrated.relics).toEqual({ '1-1': 2, '1-2': 1 })
    expect(migrated.bestTimes).toEqual({ '1-1': 42.3, '1-2': 31 })
    expect(migrated.skipped).toEqual([])
  })

  it('lands a v0 and a v1 payload correctly through the whole chain', () => {
    const v0 = migrate({ bestSeconds: 10 })
    expect(v0.version).toBe(SAVE_VERSION)
    expect(v0.unlockedLevels).toEqual(['1-1'])
    expect(v0.skipped).toEqual([])

    const v1 = migrate({ version: 1, bestSeconds: 10 })
    expect(v1.version).toBe(SAVE_VERSION)
    expect(v1.bestTimes).toEqual({ '1-1': 10 })
    expect(v1.skipped).toEqual([])
  })
})

describe('skip-a-level', () => {
  it('marks a level skipped without recording a best time or clearing it', () => {
    const before = freshSave()
    const after = markSkipped(before, '1-2')
    expect(isSkipped(after, '1-2')).toBe(true)
    expect(bestTimeFor(after, '1-2')).toBeNull()
    expect(after.bestSeconds).toBe(before.bestSeconds)
    // Skipping is idempotent: a second skip changes nothing, so no write is needed.
    expect(markSkipped(after, '1-2')).toBe(after)
  })

  it('round-trips the skip list through storage', () => {
    const storage = memoryStorage()
    storeSave(storage, markSkipped(freshSave(), '1-3'))
    const loaded = loadSave(storage)
    expect(loaded.skipped).toEqual(['1-3'])
    expect(isSkipped(loaded, '1-3')).toBe(true)
    expect(isSkipped(loaded, '1-2')).toBe(false)
  })

  it('refuses an empty id, which would degrade the stored list', () => {
    const save = freshSave()
    expect(markSkipped(save, '')).toBe(save)
  })
})

describe('the v3 → v4 migration', () => {
  it('adds baronDefeated: false to a v0 payload and keeps its best time', () => {
    const m = migrate({ bestSeconds: 10 })
    expect(m.version).toBe(SAVE_VERSION)
    expect(m.bestSeconds).toBe(10)
    expect(m.baronDefeated).toBe(false)
  })

  it('adds baronDefeated: false to a v1 payload and keeps its unlocks', () => {
    const m = migrate({ version: 1, bestSeconds: 42, unlockedLevels: ['1-1', '1-2'] })
    expect(m.version).toBe(SAVE_VERSION)
    expect(m.unlockedLevels).toEqual(['1-1', '1-2'])
    expect(m.baronDefeated).toBe(false)
  })

  it('adds baronDefeated: false to a v2 payload and keeps relics and best times', () => {
    const m = migrate({
      version: 2,
      bestSeconds: 42.3,
      unlockedLevels: ['1-1'],
      relics: { '1-1': 2 },
      bestTimes: { '1-1': 42.3, '1-2': 31 },
    })
    expect(m.version).toBe(SAVE_VERSION)
    expect(m.relics).toEqual({ '1-1': 2 })
    expect(m.bestTimes).toEqual({ '1-1': 42.3, '1-2': 31 })
    expect(m.baronDefeated).toBe(false)
  })

  it('adds baronDefeated: false to a v3 payload and keeps every field byte-for-byte', () => {
    const m = migrate({
      version: 3,
      bestSeconds: 42.3,
      unlockedLevels: ['1-1', '1-2'],
      relics: { '1-1': 2, '1-2': 1 },
      bestTimes: { '1-1': 42.3, '1-2': 31 },
      skipped: ['1-3'],
    })
    expect(m.version).toBe(SAVE_VERSION)
    expect(m.bestSeconds).toBe(42.3)
    expect(m.unlockedLevels).toEqual(['1-1', '1-2'])
    expect(m.relics).toEqual({ '1-1': 2, '1-2': 1 })
    expect(m.bestTimes).toEqual({ '1-1': 42.3, '1-2': 31 })
    expect(m.skipped).toEqual(['1-3'])
    expect(m.baronDefeated).toBe(false)
  })

  it('reads a v3 payload written by the previous build rather than overwriting it', () => {
    const v3 =
      '{"version":3,"bestSeconds":42.3,"unlockedLevels":["1-1"],"relics":{},"bestTimes":{"1-1":42.3},"skipped":[]}'
    const loaded = loadSave(memoryStorage({ [SAVE_KEY]: v3 }))
    expect(loaded.version).toBe(SAVE_VERSION)
    expect(loaded.bestSeconds).toBe(42.3)
    expect(loaded.baronDefeated).toBe(false)
  })

  it('round-trips baronDefeated through storage and is idempotent', () => {
    const storage = memoryStorage()
    const saved = recordBaronDefeated(freshSave())
    expect(isBaronDefeated(saved)).toBe(true)
    expect(recordBaronDefeated(saved)).toBe(saved)
    storeSave(storage, saved)
    expect(isBaronDefeated(loadSave(storage))).toBe(true)
  })
})

describe('the v4 → v5 migration and the secret-exit record', () => {
  // The exact shape the previous build wrote: v4, with relics and the Baron flag but no secret exits.
  const V4 =
    '{"version":4,"bestSeconds":42.3,"unlockedLevels":["1-1","1-2","1-3","1-S"],"relics":{"1-3":2},"bestTimes":{"1-1":42.3},"skipped":["1-4"],"baronDefeated":true}'

  it('keeps every v4 field and adds an empty secret-exit record', () => {
    const loaded = loadSave(memoryStorage({ [SAVE_KEY]: V4 }))
    expect(loaded.version).toBe(SAVE_VERSION)
    expect(loaded.relics?.['1-3']).toBe(2)
    expect(loaded.bestTimes?.['1-1']).toBe(42.3)
    expect(loaded.unlockedLevels).toEqual(['1-1', '1-2', '1-3', '1-S'])
    expect(loaded.skipped).toEqual(['1-4'])
    expect(loaded.baronDefeated).toBe(true)
    expect(loaded.secretExits).toEqual({})
  })

  it('ignores unknown and old fields instead of failing to load', () => {
    const old = JSON.stringify({
      version: 5, bestSeconds: null, unlockedLevels: ['1-1', '1-B'], baronDefeated: true,
      relics: {}, bestTimes: { '1-B': 55.5 }, skipped: [], secretExits: {},
      baronPhase: 2, pistonJam: true, nineHits: 9, someRemovedFight: { hits: 9 },
    })
    const loaded = loadSave(memoryStorage({ [SAVE_KEY]: old }))
    expect(loaded.baronDefeated).toBe(true)
    expect(loaded.bestTimes).toEqual({ '1-B': 55.5 })
    expect(hasClearTime(loaded, '1-B')).toBe(true)
  })

  it('writes the secret-exit record and reads it back', () => {
    const storage = memoryStorage()
    const saved = recordSecretExit(freshSave(), '1-3')
    expect(secretExitsFor(saved, '1-3')).toBe(1)
    storeSave(storage, saved)
    expect(secretExitsFor(loadSave(storage), '1-3')).toBe(1)
  })

  it('records a level exit once, so a replay is a no-op that writes nothing', () => {
    const first = recordSecretExit(freshSave(), '1-3')
    const second = recordSecretExit(first, '1-3')
    // The same object is what lets the caller skip the write — the guard `unlockLevel` uses.
    expect(second).toBe(first)
    expect(secretExitsFor(second, '1-3')).toBe(1)
  })

  it('records nothing for a level with no secret exit and refuses an empty id', () => {
    const save = freshSave()
    // A level that is not the one holding the switch is never passed here, so the record stays empty
    // for every other id; the empty-id refusal keeps a key the readers cannot match out of the map.
    expect(secretExitsFor(save, '1-1')).toBe(0)
    expect(recordSecretExit(save, '')).toBe(save)
  })

  it('round-trips the record through a migrated payload', () => {
    const storage = memoryStorage({ [SAVE_KEY]: V4 })
    const loaded = loadSave(storage)
    storeSave(storage, recordSecretExit(loaded, '1-3'))
    const reloaded = loadSave(storage)
    expect(reloaded.secretExits).toEqual({ '1-3': 1 })
    expect(reloaded.baronDefeated).toBe(true)
  })
})

describe('recording Relic Coins', () => {
  it('raises a level’s count and never lowers it, returning the same save when nothing improves', () => {
    const first = recordRelics(freshSave(), '2-3', 2)
    expect(relicsFor(first, '2-3')).toBe(2)
    expect(first.relics).toEqual({ '2-3': 2 })

    // A replay that collects fewer leaves the stored count alone and writes nothing.
    expect(recordRelics(first, '2-3', 1)).toBe(first)
    expect(relicsFor(recordRelics(first, '2-3', 1), '2-3')).toBe(2)

    // A better run raises it.
    expect(relicsFor(recordRelics(first, '2-3', 3), '2-3')).toBe(3)
    // Another level's count is untouched.
    expect(relicsFor(recordRelics(first, '1-1', 1), '2-3')).toBe(2)
  })

  it('refuses an empty id or a count that could not come from a finished run', () => {
    const save = freshSave()
    expect(recordRelics(save, '', 2)).toBe(save)
    expect(recordRelics(save, '2-3', Number.NaN)).toBe(save)
    expect(recordRelics(save, '2-3', Number.POSITIVE_INFINITY)).toBe(save)
  })

  it('round-trips through storage and a reload', () => {
    const storage = memoryStorage()
    storeSave(storage, recordRelics(freshSave(), '2-3', 2))
    expect(relicsFor(loadSave(storage), '2-3')).toBe(2)
  })
})

describe("the best run's stored inputs", () => {
  const ENCODED = '3x1,1xe,1xM'
  // The exact shape the previous build wrote: v5, with best times on 1-1's third layout but no best-run inputs.
  const V5 = JSON.stringify({
    version: 5,
    bestSeconds: null,
    unlockedLevels: ['1-1'],
    relics: {},
    bestTimes: { '1-1@3': 13.4, '1-1@3#0': 3 },
    skipped: [],
    baronDefeated: false,
    secretExits: {},
  })
  // The same v5 shape on the current layout, for the tests that need a current best time.
  const CURRENT = { ...JSON.parse(V5), bestTimes: { '1-1@4': 13.4, '1-1@4#0': 3 } }

  it('loads a real version 5 save without bestRuns and keeps its best times', () => {
    const loaded = loadSave(memoryStorage({ [SAVE_KEY]: V5 }))
    expect(loaded.version).toBe(SAVE_VERSION)
    // The time was set on 1-1's third layout: kept in the save, but not compared with the rebuilt level.
    expect(bestTimeFor(loaded, '1-1')).toBeNull()
    expect(hasClearTime(loaded, '1-1')).toBe(true)
    expect(loaded.bestTimes).toEqual({ '1-1@3': 13.4, '1-1@3#0': 3 })
    expect(bestRunFor(loaded, '1-1')).toBeNull()
    expect(loaded.bestRuns).toBeUndefined()
  })

  it('records a best run under the current revision key and round-trips it through a reload', () => {
    const storage = memoryStorage()
    const saved = recordLevelBest(recordBestRun(freshSave(), '1-1', 13.4, ENCODED), '1-1', 13.4)
    expect(saved.bestRuns).toEqual({ '1-1@4': ENCODED })
    storeSave(storage, saved)
    const loaded = loadSave(storage)
    expect(bestRunFor(loaded, '1-1')).toBe(ENCODED)
    expect(bestTimeFor(loaded, '1-1')).toBe(13.4)
    expect(JSON.parse(storage.data.get(SAVE_KEY)!).bestRuns).toEqual({ '1-1@4': ENCODED })
  })

  it('keeps the old run on a slower or equal clear and replaces it on a faster one', () => {
    const first = recordLevelBest(recordBestRun(freshSave(), '1-1', 13.4, ENCODED), '1-1', 13.4)
    expect(recordBestRun(first, '1-1', 14, '1x1')).toBe(first)
    expect(recordBestRun(first, '1-1', 13.4, '1x1')).toBe(first)
    expect(bestRunFor(first, '1-1')).toBe(ENCODED)
    const faster = recordBestRun(first, '1-1', 12, '1x1')
    expect(bestRunFor(faster, '1-1')).toBe('1x1')
    expect(bestTimeFor(faster, '1-1')).toBe(13.4)
  })

  it('ignores a best run recorded on an older layout revision', () => {
    const old = migrate({ version: 5, bestSeconds: null, bestTimes: { '1-1@4': 13.4 }, bestRuns: { '1-1@3': ENCODED } })
    expect(bestRunFor(old, '1-1')).toBeNull()
    expect(bestTimeFor(old, '1-1')).toBe(13.4)
    expect(old.bestRuns).toEqual({ '1-1@3': ENCODED })
  })

  it('keeps the previous layout\'s run in the save, and plays only the new one after a clear', () => {
    const storage = memoryStorage()
    const old = migrate({ version: 5, bestSeconds: null, bestTimes: { '1-1@3': 20.1, '1-1@3#0': 4 }, bestRuns: { '1-1@3': '1x1' } })
    expect(bestRunFor(old, '1-1')).toBeNull()
    expect(bestTimeFor(old, '1-1')).toBeNull()
    expect(hasClearTime(old, '1-1')).toBe(true)
    // Slower than the old time: that one was run on another layout and is not compared.
    storeSave(storage, recordLevelBest(recordBestRun(old, '1-1', 25.8, ENCODED), '1-1', 25.8))
    const loaded = loadSave(storage)
    expect(bestRunFor(loaded, '1-1')).toBe(ENCODED)
    expect(bestTimeFor(loaded, '1-1')).toBe(25.8)
    expect(loaded.bestRuns).toEqual({ '1-1@3': '1x1', '1-1@4': ENCODED })
    expect(loaded.bestTimes).toEqual({ '1-1@3': 20.1, '1-1@3#0': 4, '1-1@4': 25.8 })
  })

  it('treats a broken stored value as no best run and keeps everything else', () => {
    for (const broken of ['nonsense', '', 7, null]) {
      const loaded = loadSave(
        memoryStorage({ [SAVE_KEY]: JSON.stringify({ ...CURRENT, bestRuns: { '1-1@4': broken } }) }),
      )
      expect(loaded.bestRuns, String(broken)).toBeUndefined()
      expect(bestRunFor(loaded, '1-1')).toBeNull()
      expect(bestTimeFor(loaded, '1-1')).toBe(13.4)
      expect(loaded.unlockedLevels).toEqual(['1-1'])
    }
  })

  it('refuses an empty id or empty inputs', () => {
    const save = freshSave()
    expect(recordBestRun(save, '', 10, ENCODED)).toBe(save)
    expect(recordBestRun(save, '1-1', 10, '')).toBe(save)
  })

  it('drops the stored run when an assisted clear sets a new best time', () => {
    const first = recordLevelBest(recordBestRun(freshSave(), '1-1', 13.4, ENCODED), '1-1', 13.4)
    const cleared = clearBestRun(first, '1-1')
    expect(bestRunFor(cleared, '1-1')).toBeNull()
    expect(cleared.bestRuns).toBeUndefined()
    expect(bestTimeFor(cleared, '1-1')).toBe(13.4)
    expect(clearBestRun(cleared, '1-1')).toBe(cleared)
    expect(clearBestRun(first, '')).toBe(first)

    const other = { ...first, bestRuns: { '1-1@4': ENCODED, '9-1': '1x1' } }
    expect(clearBestRun(other, '1-1').bestRuns).toEqual({ '9-1': '1x1' })
  })

  it('keeps a stored run at the five-minute limit, and ignores one over it or malformed without expanding it', () => {
    expect(MAX_BEST_RUN_FRAMES).toBe(18000)
    const atLimit = loadSave(
      memoryStorage({
        [SAVE_KEY]: JSON.stringify({ ...CURRENT, bestRuns: { '1-1@4': '18000x0' } }),
      }),
    )
    expect(bestRunFor(atLimit, '1-1')).toBe('18000x0')
    expect(bestTimeFor(atLimit, '1-1')).toBe(13.4)

    const overLimit = loadSave(
      memoryStorage({
        [SAVE_KEY]: JSON.stringify({ ...CURRENT, bestRuns: { '1-1@4': '18001x0' } }),
      }),
    )
    expect(overLimit.bestRuns).toBeUndefined()
    expect(bestRunFor(overLimit, '1-1')).toBeNull()
    expect(bestTimeFor(overLimit, '1-1')).toBe(13.4)

    const bad = loadSave(
      memoryStorage({
        [SAVE_KEY]: JSON.stringify({
          ...CURRENT,
          bestRuns: { '1-1@4': '999999999999999999999x0' },
        }),
      }),
    )
    expect(bad.bestRuns).toBeUndefined()
    expect(bestRunFor(bad, '1-1')).toBeNull()
    expect(bestTimeFor(bad, '1-1')).toBe(13.4)
  })

  it('stores a run at the limit and drops the old run when a faster clear is over the limit or malformed', () => {
    const first = recordLevelBest(recordBestRun(freshSave(), '1-1', 20, ENCODED), '1-1', 20)
    expect(bestRunFor(first, '1-1')).toBe(ENCODED)

    const atLimit = recordBestRun(first, '1-1', 19, '18000x0')
    expect(bestRunFor(atLimit, '1-1')).toBe('18000x0')
    // A faster clear over the limit cannot store its inputs, so the stale run goes with the new best time.
    const overLimit = recordBestRun(first, '1-1', 19, '18001x0')
    expect(bestRunFor(overLimit, '1-1')).toBeNull()
    expect(overLimit.bestRuns).toBeUndefined()
    // A malformed faster clear does the same; a slower one leaves the stored run alone.
    const malformed = recordBestRun(first, '1-1', 19, 'nonsense')
    expect(bestRunFor(malformed, '1-1')).toBeNull()
    expect(malformed.bestRuns).toBeUndefined()
    expect(recordBestRun(first, '1-1', 21, '18001x0')).toBe(first)
    expect(recordBestRun(first, '1-1', 21, 'nonsense')).toBe(first)
  })
})

describe('4-1, which got a new layout', () => {
  // What a player of Gale Crossing had in his store: a time, the bests of its sections and its three coins.
  const OLD = JSON.stringify({ version: SAVE_VERSION, bestSeconds: null, relics: { '4-1': 3, '2-3': 1 }, bestTimes: { '4-1': 7.1, '4-1#0': 3.2, '2-3': 60 } })

  it('shows nothing of Gale Crossing: no coin, no best time, no section best', () => {
    const save = loadSave(memoryStorage({ [SAVE_KEY]: OLD }))
    expect(relicsFor(save, '4-1')).toBe(0)
    expect(relicCountsFor(save, ['4-1', '2-3'])).toEqual({ '4-1': 0, '2-3': 1 })
    expect(bestTimeFor(save, '4-1')).toBeNull()
    expect(sectionBests(save, '4-1', 1)).toEqual([null])
    // The old numbers stay where they are, and every other level keeps its own.
    expect(save.relics).toEqual({ '4-1': 3, '2-3': 1 })
    expect(bestTimeFor(save, '2-3')).toBe(60)
  })

  it('counts from nothing: one coin and a slower time are the new level’s results', () => {
    const storage = memoryStorage({ [SAVE_KEY]: OLD })
    storeSave(storage, recordRelics(recordLevelBest(loadSave(storage), '4-1', 80), '4-1', 1))
    const save = loadSave(storage)
    expect(relicsFor(save, '4-1')).toBe(1)
    expect(bestTimeFor(save, '4-1')).toBe(80)
  })
})

describe('2-1, which got one more step', () => {
  // What a player of the shorter 2-1 had in his store: a time, the bests of its sections, its three coins and the way on.
  const OLD = JSON.stringify({ version: SAVE_VERSION, bestSeconds: null, unlockedLevels: ['1-1', '2-1', '2-2'], relics: { '2-1': 3 }, bestTimes: { '2-1': 55.5, '2-1#0': 9, '2-2': 60 } })

  it('compares no time of the shorter layout with the longer one, and takes nothing away', () => {
    const storage = memoryStorage({ [SAVE_KEY]: OLD })
    const before = loadSave(storage)
    expect(bestTimeFor(before, '2-1')).toBeNull()
    expect(sectionBests(before, '2-1', 1)).toEqual([null])
    expect(hasClearTime(before, '2-1')).toBe(true)
    // A slower clear than the old one is the longer level's best.
    storeSave(storage, recordLevelBest(before, '2-1', 80))
    const save = loadSave(storage)
    expect(bestTimeFor(save, '2-1')).toBe(80)
    expect(save.bestTimes).toMatchObject({ '2-1': 55.5, '2-1#0': 9, '2-2': 60 })
    expect(relicsFor(save, '2-1')).toBe(3)
    expect(save.unlockedLevels).toEqual(['1-1', '2-1', '2-2'])
  })
})

describe('4-1, which got one more step', () => {
  // What a player of Updraft before the hanging wind had: a time, a section best and its three coins, beside a time of Gale Crossing.
  const OLD = JSON.stringify({ version: SAVE_VERSION, bestSeconds: null, unlockedLevels: ['1-1', '4-1', '4-2'], relics: { '4-1@2': 3 }, bestTimes: { '4-1': 7.1, '4-1@2': 53.5, '4-1@2#0': 20 } })

  it('compares no time of the shorter layout with the longer one, and takes nothing away', () => {
    const storage = memoryStorage({ [SAVE_KEY]: OLD })
    const before = loadSave(storage)
    expect(bestTimeFor(before, '4-1')).toBeNull()
    expect(sectionBests(before, '4-1', 1)).toEqual([null])
    expect(hasClearTime(before, '4-1')).toBe(true)
    storeSave(storage, recordLevelBest(before, '4-1', 80))
    const save = loadSave(storage)
    expect(bestTimeFor(save, '4-1')).toBe(80)
    expect(save.bestTimes).toMatchObject({ '4-1': 7.1, '4-1@2': 53.5, '4-1@2#0': 20 })
    expect(relicsFor(save, '4-1')).toBe(3)
    expect(save.unlockedLevels).toEqual(['1-1', '4-1', '4-2'])
  })
})

describe('4-3, which got one more step', () => {
  // What a player of the shorter 4-3 had in his store: a time, the bests of its sections, its three coins and the way on.
  const OLD = JSON.stringify({ version: SAVE_VERSION, bestSeconds: null, unlockedLevels: ['1-1', '4-3', '4-4'], relics: { '4-3': 3 }, bestTimes: { '4-3': 32.3, '4-3#0': 6.1, '4-2': 60 } })

  it('compares no time of the shorter layout with the longer one, and shows no best time until it is cleared again', () => {
    const save = loadSave(memoryStorage({ [SAVE_KEY]: OLD }))
    expect(bestTimeFor(save, '4-3')).toBeNull()
    expect(sectionBests(save, '4-3', 1)).toEqual([null])
    expect(bestTimeFor(save, '4-2')).toBe(60)
    // A slower clear than the old one is the longer level's best.
    expect(bestTimeFor(recordLevelBest(save, '4-3', 80), '4-3')).toBe(80)
  })

  it('takes nothing away: the old numbers stay in the save, the coins count on, and the level is still cleared', () => {
    const storage = memoryStorage({ [SAVE_KEY]: OLD })
    storeSave(storage, recordLevelBest(loadSave(storage), '4-3', 80))
    const save = loadSave(storage)
    expect(save.bestTimes).toMatchObject({ '4-3': 32.3, '4-3#0': 6.1 })
    expect(relicsFor(save, '4-3')).toBe(3)
    expect(save.unlockedLevels).toEqual(['1-1', '4-3', '4-4'])
    expect(hasClearTime(loadSave(memoryStorage({ [SAVE_KEY]: OLD })), '4-3')).toBe(true)
  })
})

describe('the finished game in the save', () => {
  it('reads a save without a time of his level as not finished and keeps every field it had', () => {
    const m = migrate({
      version: 5,
      bestSeconds: 42.3,
      unlockedLevels: ['1-1', '1-2'],
      relics: { '1-1': 2 },
      bestTimes: { '1-1': 42.3, '1-2': 31 },
      skipped: ['1-3'],
      baronDefeated: true,
      secretExits: { '1-3': 1 },
    })
    expect(m.version).toBe(SAVE_VERSION)
    expect(isClockmakerDefeated(m)).toBe(false)
    expect(m.baronDefeated).toBe(true)
    expect(m.relics).toEqual({ '1-1': 2 })
    expect(m.secretExits).toEqual({ '1-3': 1 })
    expect(m.unlockedLevels).toEqual(['1-1', '1-2'])
  })

  it('leaves the version at 5: the live game shares the save and reads a newer one as empty', () => {
    const storage = memoryStorage()
    storeSave(storage, completeLevel(freshSave(), CLOCKMAKER_LEVEL_ID, 40))
    expect(JSON.parse(storage.data.get(SAVE_KEY)!).version).toBe(5)
    expect(isClockmakerDefeated(loadSave(storage))).toBe(true)
  })

  it('reads what an early preview wrote as version 6, with everything in it, and stores it as version 5 again', () => {
    const storage = memoryStorage({ [SAVE_KEY]: JSON.stringify({ ...freshSave(), version: 6, unlockedLevels: ['1-1', '5-B'], bestTimes: { '5-4': 60, '5-B': 40 }, clockmakerDefeated: true }) })
    const loaded = loadSave(storage)
    expect([loaded.unlockedLevels, loaded.bestTimes, isClockmakerDefeated(loaded)]).toEqual([['1-1', '5-B'], { '5-4': 60, '5-B': 40 }, true])
    expect(JSON.parse(storage.data.get(SAVE_KEY)!).version).toBe(5)
    expect(migrate({ ...freshSave(), version: 7 })).toEqual(EMPTY_SAVE)
  })

  it('reads the finished game from a time of his level, not from 5-4, the Baron or a skip', () => {
    const save = (bestTimes: Record<string, number>, skipped: string[] = []) => migrate({ ...freshSave(), bestTimes, skipped })
    expect(isClockmakerDefeated(save({ [timesKey(CLOCKMAKER_LEVEL_ID)]: 40 }))).toBe(true)
    expect(isClockmakerDefeated(save({ '5-4': 60, '4-B': 40 }, [CLOCKMAKER_LEVEL_ID]))).toBe(false)
  })

  it('drops the time of a debug start beside his flag, so the real win still counts', () => {
    const loaded = migrate({ ...freshSave(), bestTimes: { '5-4': 60, [timesKey(CLOCKMAKER_LEVEL_ID)]: 1.5 } })
    expect([loaded.bestTimes, isClockmakerDefeated(loaded)]).toEqual([{ '5-4': 60 }, false])
    expect(isClockmakerDefeated(completeLevel(loaded, CLOCKMAKER_LEVEL_ID, 40))).toBe(true)
  })

  it('keeps what it read from a version 6 save when the store refuses the rewrite', () => {
    const raw = JSON.stringify({ ...freshSave(), version: 6, unlockedLevels: ['1-1', '5-B'], bestTimes: { '5-4': 60 } })
    const refusing = { getItem: () => raw, setItem: () => { throw new Error('full') } }
    expect(loadSave(refusing).bestTimes).toEqual({ '5-4': 60 })
  })
})
