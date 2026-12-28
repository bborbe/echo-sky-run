import { describe, expect, it } from 'vitest'
import { completeLevel } from '../levels/map.ts'
import { timesKey } from '../levels/revisions.ts'
import {
  bestTimeFor,
  commitSave,
  EMPTY_SAVE,
  freshSave,
  isUnlocked,
  loadSave,
  readSave,
  SAVE_KEY,
  storeSave,
  type Save,
} from './save.ts'
import { SaveSession } from './save-session.ts'

/** A Storage stand-in backed by a map — the same shape `save.test.ts` uses. */
function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial))
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    data,
  }
}

describe('two tabs share one save', () => {
  it('keeps both clears and their unlocks when the second tab still holds its boot copy', () => {
    const storage = memoryStorage()
    storeSave(storage, { ...freshSave(), unlockedLevels: ['1-1', '1-2'] })
    // Both tabs read the save at boot; tab B's copy is stale the moment tab A clears a level.
    const tabA = new SaveSession(() => storage, loadSave(storage), undefined)
    const tabB = new SaveSession(() => storage, loadSave(storage), undefined)

    // Tab A clears 1-2, which unlocks 1-3.
    tabA.commit((latest) => completeLevel(latest, '1-2', 30))
    // Tab B finishes its run of 1-1 from its stale copy, and commits through the same path.
    const seen: number[] = []
    tabB.commit((latest) => {
      seen.push(latest.bestTimes?.[timesKey('1-2')] ?? 0)
      return completeLevel(latest, '1-1', 20)
    })
    // The write applied the change to the latest stored save, not to the stale copy read at boot.
    expect(seen[seen.length - 1]).toBe(30)

    const reloaded = loadSave(memoryStorage(Object.fromEntries(storage.data)))
    expect(bestTimeFor(reloaded, '1-2')).toBe(30)
    expect(bestTimeFor(reloaded, '1-1')).toBe(20)
    expect(isUnlocked(reloaded, '1-3')).toBe(true)
  })

  it('applies a progress change on top of a save another tab wrote after this tab booted', () => {
    const storage = memoryStorage()
    storeSave(storage, { ...freshSave(), unlockedLevels: ['1-1'] })
    const tab = new SaveSession(() => storage, loadSave(storage), undefined)

    // Another tab unlocks 2-1 and records its time while this tab is still open on its boot copy.
    const other: Save = { ...freshSave(), unlockedLevels: ['1-1', '2-1'], bestTimes: { [timesKey('2-1')]: 40 } }
    storeSave(storage, other)

    const result = commitSave(storage, completeLevel(tab.save, '1-1', 12), (latest) => completeLevel(latest, '1-1', 12))
    expect(result.status).toBe('saved')
    expect(bestTimeFor(result.save, '2-1')).toBe(40)
    expect(bestTimeFor(result.save, '1-1')).toBe(12)
    expect(isUnlocked(result.save, '2-1')).toBe(true)
    expect(isUnlocked(result.save, '1-2')).toBe(true)
  })

  it('writes nothing when the change has nothing to add', () => {
    let writes = 0
    const data = new Map<string, string>()
    const storage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => {
        writes += 1
        data.set(k, v)
      },
    }
    storeSave(storage, { ...freshSave(), unlockedLevels: ['1-1', '1-2'], bestTimes: { [timesKey('1-1')]: 10 } })
    writes = 0
    const current = loadSave(storage)
    const result = commitSave(storage, current, (latest) => completeLevel(latest, '1-1', 25))
    expect(result.status).toBe('saved')
    expect(writes).toBe(0)
  })
})

describe('a save a newer build wrote', () => {
  it('is never overwritten by a clear, and the clear stays in memory for this visit', () => {
    const newer = '{"version":7,"bestSeconds":30,"relics":["a"]}'
    const storage = memoryStorage({ [SAVE_KEY]: newer })
    const read = readSave(storage)
    expect(read.status).toBe('newer')
    expect(read.save).toEqual(EMPTY_SAVE)

    const current = completeLevel(read.save, '1-1', 12)
    const result = commitSave(storage, current, (latest) => completeLevel(latest, '1-1', 12))
    expect(result.status).toBe('newer-version')
    // The stored bytes are untouched, so a later build still finds what it wrote.
    expect(storage.data.get(SAVE_KEY)).toBe(newer)
    // Play continues for this visit with the clear in memory.
    expect(result.save).toBe(current)
    expect(bestTimeFor(result.save, '1-1')).toBe(12)
    expect(isUnlocked(result.save, '1-2')).toBe(true)
  })
})

describe('a full or unavailable store', () => {
  it('reports the failed write and keeps the visit’s save in memory', () => {
    const data = new Map<string, string>()
    let full = false
    const storage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => {
        if (full) throw new Error('QuotaExceededError')
        data.set(k, v)
      },
    }
    storeSave(storage, freshSave())
    full = true
    const before = data.get(SAVE_KEY)

    const current = completeLevel(freshSave(), '1-1', 12)
    const result = commitSave(storage, current, (latest) => completeLevel(latest, '1-1', 12))
    expect(result.status).toBe('unavailable')
    expect(result.save).toBe(current)
    expect(bestTimeFor(result.save, '1-1')).toBe(12)
    expect(isUnlocked(result.save, '1-2')).toBe(true)
    // The stored save did not change.
    expect(data.get(SAVE_KEY)).toBe(before)
  })

  it('reports unavailable when there is no storage at all', () => {
    const current = completeLevel(freshSave(), '1-1', 12)
    const result = commitSave(null, current, (latest) => completeLevel(latest, '1-1', 12))
    expect(result.status).toBe('unavailable')
    expect(result.save).toBe(current)
    expect(bestTimeFor(result.save, '1-1')).toBe(12)
  })

  it('reports a store that throws on read as unavailable and keeps the change in memory', () => {
    const storage = {
      getItem: () => {
        throw new Error('SecurityError')
      },
      setItem: () => {},
    }
    expect(readSave(storage)).toEqual({ save: EMPTY_SAVE, status: 'unavailable' })
    const current = completeLevel(freshSave(), '1-1', 12)
    const result = commitSave(storage, current, (latest) => completeLevel(latest, '1-1', 12))
    expect(result.status).toBe('unavailable')
    expect(bestTimeFor(result.save, '1-1')).toBe(12)
  })
})

describe('how a read comes out', () => {
  it('distinguishes a missing key from a corrupt payload', () => {
    expect(readSave(memoryStorage())).toEqual({ save: EMPTY_SAVE, status: 'missing' })
    expect(readSave(null)).toEqual({ save: EMPTY_SAVE, status: 'unavailable' })
    expect(readSave(memoryStorage({ [SAVE_KEY]: 'not json' }))).toEqual({ save: EMPTY_SAVE, status: 'corrupt' })
  })

  it('treats valid JSON that is no save as corrupt, not as ok', () => {
    for (const raw of ['null', '42', '[]', '"save"', 'true', '{}']) {
      expect(readSave(memoryStorage({ [SAVE_KEY]: raw })), raw).toEqual({ save: EMPTY_SAVE, status: 'corrupt' })
    }
  })

  it('rebuilds a corrupt store from the visit’s save on the next commit', () => {
    const storage = memoryStorage({ [SAVE_KEY]: 'null' })
    const current = completeLevel(freshSave(), '1-1', 12)
    const result = commitSave(storage, current, (latest) => completeLevel(latest, '1-1', 12))
    expect(result.status).toBe('saved')
    const stored = loadSave(storage)
    expect(bestTimeFor(stored, '1-1')).toBe(12)
    expect(isUnlocked(stored, '1-2')).toBe(true)
  })
})
