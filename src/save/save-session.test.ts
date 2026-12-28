import { describe, expect, it } from 'vitest'
import { completeLevel } from '../levels/map.ts'
import { timesKey } from '../levels/revisions.ts'
import {
  bestTimeFor,
  freshSave,
  isUnlocked,
  loadSave,
  SAVE_KEY,
  storeSave,
  type Save,
} from './save.ts'
import { SaveSession } from './save-session.ts'

/** A Storage stand-in whose writes can be made to fail like a full store. */
function flakyStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial))
  let full = false
  let writes = 0
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (full) throw new Error('QuotaExceededError')
      writes += 1
      data.set(k, v)
    },
    data,
    setFull(value: boolean) {
      full = value
    },
    get writes() {
      return writes
    },
  }
}

/**
 * Two tabs sharing one store where a write reaches the other tab's view late, as Chrome hands a
 * localStorage write to another tab's process with a delay. Each tab reads only its own view; a
 * write updates the shared store and the writer's view; `deliver` is the storage event that brings
 * the latest stored text to a tab's view.
 */
function laggingTabs(initial: string) {
  let shared: string | null = initial
  const views: { a: string | null; b: string | null } = { a: initial, b: initial }
  let writes = 0
  const view = (tab: 'a' | 'b') => ({
    getItem: (key: string) => (key === SAVE_KEY ? views[tab] : null),
    setItem: (key: string, value: string) => {
      if (key !== SAVE_KEY) return
      writes += 1
      shared = value
      views[tab] = value
    },
  })
  return {
    a: view('a'),
    b: view('b'),
    deliver(tab: 'a' | 'b') {
      views[tab] = shared
    },
    setStored(value: string) {
      shared = value
    },
    removeStored() {
      shared = null
    },
    get stored(): string | null {
      return shared
    },
    get writes() {
      return writes
    },
  }
}

/** A read-only storage over the shared store, as a fresh load would read it. */
function storedOnly(store: { stored: string | null }) {
  return { getItem: () => store.stored, setItem: () => {} }
}

describe('progress that cannot be written yet', () => {
  it('keeps two clears in memory while the store is full, and writes all three when space returns', () => {
    const storage = flakyStorage()
    storeSave(storage, freshSave())
    const session = new SaveSession(() => storage, loadSave(storage), undefined)
    storage.setFull(true)

    // Two clears while every write fails: both stay in memory and in the unsaved list.
    const first = session.commit((latest) => completeLevel(latest, '1-1', 10))
    const second = session.commit((latest) => completeLevel(latest, '1-2', 12))
    expect(first).not.toBeNull()
    expect(second).not.toBeNull()
    expect(session.unsavedCount).toBe(2)
    expect(bestTimeFor(session.save, '1-1')).toBe(10)
    expect(bestTimeFor(session.save, '1-2')).toBe(12)
    expect(isUnlocked(session.save, '1-3')).toBe(true)
    // Nothing reached the store yet.
    const storedWhileFull = loadSave({ getItem: storage.getItem, setItem: () => {} })
    expect(bestTimeFor(storedWhileFull, '1-1')).toBeNull()

    // Space returns: one more clear writes all three changes to the stored save.
    storage.setFull(false)
    session.commit((latest) => completeLevel(latest, '1-3', 14))
    expect(session.unsavedCount).toBe(0)
    const reloaded = loadSave({ getItem: storage.getItem, setItem: () => {} })
    expect(bestTimeFor(reloaded, '1-1')).toBe(10)
    expect(bestTimeFor(reloaded, '1-2')).toBe(12)
    expect(bestTimeFor(reloaded, '1-3')).toBe(14)
    expect(isUnlocked(reloaded, '1-4')).toBe(true)
  })

  it('writes the unsaved changes on a later commit that adds nothing itself', () => {
    const storage = flakyStorage()
    storeSave(storage, freshSave())
    const session = new SaveSession(() => storage, loadSave(storage), undefined)
    storage.setFull(true)
    session.commit((latest) => completeLevel(latest, '1-1', 10))
    expect(session.unsavedCount).toBe(1)
    storage.setFull(false)

    // A no-op change (the same clear again) still flushes what is unsaved.
    const result = session.commit((latest) => completeLevel(latest, '1-1', 10))
    expect(result).not.toBeNull()
    expect(session.unsavedCount).toBe(0)
    expect(bestTimeFor(loadSave({ getItem: storage.getItem, setItem: () => {} }), '1-1')).toBe(10)
  })

  it('does nothing for a no-op change when nothing is unsaved', () => {
    const storage = flakyStorage()
    storeSave(storage, freshSave())
    const session = new SaveSession(() => storage, loadSave(storage), undefined)
    const writes = storage.writes
    expect(session.commit((latest) => latest)).toBeNull()
    expect(storage.writes).toBe(writes)
  })

  it('does not lose the visit’s progress when the store is emptied in mid-visit', () => {
    const storage = flakyStorage()
    storeSave(storage, { ...freshSave(), unlockedLevels: ['1-1'], bestTimes: { [timesKey('1-1')]: 10 } })
    const session = new SaveSession(() => storage, loadSave(storage), undefined)

    // The stored key disappears mid-visit (cleared by hand or another page).
    storage.data.clear()
    session.commit((latest) => completeLevel(latest, '1-2', 12))

    const reloaded = loadSave({ getItem: storage.getItem, setItem: () => {} })
    // The progress from before the store was emptied is rebuilt from the visit's save, not lost.
    expect(bestTimeFor(reloaded, '1-1')).toBe(10)
    expect(bestTimeFor(reloaded, '1-2')).toBe(12)
    expect(isUnlocked(reloaded, '1-3')).toBe(true)
  })

  it('keeps a newer build’s save byte-identical and keeps every change in memory', () => {
    const newer = '{"version":7,"bestSeconds":30,"relics":["a"]}'
    const storage = flakyStorage({ [SAVE_KEY]: newer })
    const session = new SaveSession(() => storage, freshSave(), undefined)
    const statuses: string[] = []
    session.commit((latest) => completeLevel(latest, '1-1', 10), (result) => statuses.push(result.status))
    session.commit((latest) => completeLevel(latest, '1-2', 12), (result) => statuses.push(result.status))
    expect(statuses).toEqual(['newer-version', 'newer-version'])
    expect(storage.data.get(SAVE_KEY)).toBe(newer)
    expect(bestTimeFor(session.save, '1-1')).toBe(10)
    expect(bestTimeFor(session.save, '1-2')).toBe(12)
    expect(isUnlocked(session.save, '1-3')).toBe(true)
  })

  it('reports a failed write to the caller while keeping the change', () => {
    const storage = flakyStorage()
    storeSave(storage, freshSave())
    const session = new SaveSession(() => storage, loadSave(storage), undefined)
    storage.setFull(true)
    const results: Save[] = []
    session.commit((latest) => completeLevel(latest, '1-1', 10), (result) => {
      expect(result.status).toBe('unavailable')
      results.push(result.save)
    })
    expect(results).toHaveLength(1)
    expect(bestTimeFor(results[0]!, '1-1')).toBe(10)
  })

  it('writes the unsaved changes on a flush even while the lock is held', () => {
    const storage = flakyStorage()
    storeSave(storage, freshSave())
    // A lock whose callback stays queued: the commit's write has not happened yet.
    const queued: { run?: () => void } = {}
    const locks = {
      request: (_name: string, callback: () => void) =>
        new Promise<void>((resolve) => {
          queued.run = () => {
            callback()
            resolve()
          }
        }),
    }
    const session = new SaveSession(() => storage, loadSave(storage), locks)
    session.commit((latest) => completeLevel(latest, '1-1', 10))
    expect(session.unsavedCount).toBe(1)
    expect(bestTimeFor(loadSave({ getItem: storage.getItem, setItem: () => {} }), '1-1')).toBeNull()

    // The page is hidden while the lock is held: the flush writes the clear without the lock.
    const flushed = session.flush()
    expect(flushed?.status).toBe('saved')
    expect(session.unsavedCount).toBe(0)
    const stored = loadSave({ getItem: storage.getItem, setItem: () => {} })
    expect(bestTimeFor(stored, '1-1')).toBe(10)
    expect(isUnlocked(stored, '1-2')).toBe(true)
    // The queued lock callback later finds nothing left to write.
    queued.run?.()
    expect(session.unsavedCount).toBe(0)
  })

  it('writes everything on a flush when the store has space again', () => {
    const storage = flakyStorage()
    storeSave(storage, freshSave())
    const session = new SaveSession(() => storage, loadSave(storage), undefined)
    storage.setFull(true)
    session.commit((latest) => completeLevel(latest, '1-1', 10))
    session.commit((latest) => completeLevel(latest, '1-2', 12))
    expect(session.unsavedCount).toBe(2)
    storage.setFull(false)
    // A screen change flushes the unsaved list without waiting for another clear.
    const flushed = session.flush()
    expect(flushed?.status).toBe('saved')
    expect(session.unsavedCount).toBe(0)
    const stored = loadSave({ getItem: storage.getItem, setItem: () => {} })
    expect(bestTimeFor(stored, '1-1')).toBe(10)
    expect(bestTimeFor(stored, '1-2')).toBe(12)
  })

  it('does nothing on a flush when nothing is unsaved', () => {
    const storage = flakyStorage()
    storeSave(storage, freshSave())
    const session = new SaveSession(() => storage, loadSave(storage), undefined)
    const writes = storage.writes
    expect(session.flush()).toBeNull()
    expect(storage.writes).toBe(writes)
  })

  it('puts this visit’s clear back when another tab’s write, read from a late copy, replaced it', () => {
    const store = laggingTabs(JSON.stringify({ ...freshSave(), unlockedLevels: ['1-1', '1-2'] }))
    const tabA = new SaveSession(() => store.a, loadSave(store.a), undefined)
    const tabB = new SaveSession(() => store.b, loadSave(store.b), undefined)

    // Tab A clears 1-2 and its write lands: the stored save holds the clear and the unlock of 1-3.
    tabA.commit((latest) => completeLevel(latest, '1-2', 30))
    expect(bestTimeFor(loadSave(storedOnly(store)), '1-2')).toBe(30)
    expect(isUnlocked(loadSave(storedOnly(store)), '1-3')).toBe(true)

    // Tab B has not seen that write yet (its view still holds the boot save) and clears 1-1: its
    // write puts a copy without tab A's clear into the store.
    tabB.commit((latest) => completeLevel(latest, '1-1', 20))
    const afterB = loadSave(storedOnly(store))
    expect(bestTimeFor(afterB, '1-1')).toBe(20)
    expect(bestTimeFor(afterB, '1-2')).toBeNull()
    expect(isUnlocked(afterB, '1-3')).toBe(false)

    // The storage event reaches tab A: the stored save lacks its clear, so it applies it again.
    store.deliver('a')
    tabA.reconcile()
    const merged = loadSave(storedOnly(store))
    expect(bestTimeFor(merged, '1-1')).toBe(20)
    expect(bestTimeFor(merged, '1-2')).toBe(30)
    expect(isUnlocked(merged, '1-3')).toBe(true)

    // The event reaches tab B in turn: the store already holds its clear, so nothing is written back.
    store.deliver('b')
    const writesBefore = store.writes
    tabB.reconcile()
    expect(store.writes).toBe(writesBefore)
    // Tab A's next look also finds its clear in place: no write either.
    store.deliver('a')
    const writesAfterB = store.writes
    tabA.reconcile()
    expect(store.writes).toBe(writesAfterB)
  })

  it('writes nothing on a reconcile when the stored save already holds every change of the visit', () => {
    const store = laggingTabs(JSON.stringify(freshSave()))
    const session = new SaveSession(() => store.a, loadSave(store.a), undefined)
    session.commit((latest) => completeLevel(latest, '1-1', 10))
    const writes = store.writes
    store.deliver('a')
    session.reconcile()
    expect(store.writes).toBe(writes)
    expect(bestTimeFor(loadSave(storedOnly(store)), '1-1')).toBe(10)
  })

  it('never overwrites a newer build’s save on a reconcile, and keeps the visit’s changes in memory', () => {
    const store = laggingTabs(JSON.stringify(freshSave()))
    const session = new SaveSession(() => store.a, loadSave(store.a), undefined)
    session.commit((latest) => completeLevel(latest, '1-1', 10))
    // Another tab on a newer build writes its save; the storage event shows it to this tab.
    const newer = '{"version":7,"bestSeconds":30,"relics":["a"]}'
    store.setStored(newer)
    store.deliver('a')
    session.reconcile()
    expect(store.stored).toBe(newer)
    expect(bestTimeFor(session.save, '1-1')).toBe(10)
  })

  it('reconciles only once a visit has made a change', () => {
    const store = laggingTabs(JSON.stringify({ ...freshSave(), unlockedLevels: ['1-1', '1-2'] }))
    const session = new SaveSession(() => store.a, loadSave(store.a), undefined)
    // Another tab writes a clear; this visit has made no change of its own to put back.
    store.setStored(JSON.stringify({ ...freshSave(), unlockedLevels: ['1-1', '1-2'], bestTimes: { [timesKey('1-2')]: 30 } }))
    store.deliver('a')
    const writes = store.writes
    session.reconcile()
    expect(store.writes).toBe(writes)
    expect(bestTimeFor(session.save, '1-2')).toBeNull()
  })

  it('leaves a removed save removed on a reconcile, and a new clear writes the visit’s save again', () => {
    const store = laggingTabs(JSON.stringify(freshSave()))
    const session = new SaveSession(() => store.a, loadSave(store.a), undefined)
    session.commit((latest) => completeLevel(latest, '1-1', 10))
    expect(bestTimeFor(loadSave(storedOnly(store)), '1-1')).toBe(10)

    // Another tab removes the save: the storage event reaches this tab.
    store.removeStored()
    store.deliver('a')
    const writesAfterRemoval = store.writes
    session.reconcile()
    expect(store.stored).toBeNull()
    expect(store.writes).toBe(writesAfterRemoval)
    // The visit's own save still holds the clear on screen.
    expect(bestTimeFor(session.save, '1-1')).toBe(10)

    // Only a new clear of the player writes again, and it writes the whole visit's save.
    session.commit((latest) => completeLevel(latest, '1-2', 12))
    const restored = loadSave(storedOnly(store))
    expect(bestTimeFor(restored, '1-1')).toBe(10)
    expect(bestTimeFor(restored, '1-2')).toBe(12)
    expect(isUnlocked(restored, '1-3')).toBe(true)
  })

  it('merges a clear that waited for the lock into a clear another tab wrote meanwhile', () => {
    const storage = flakyStorage()
    storeSave(storage, { ...freshSave(), unlockedLevels: ['1-1', '1-2'] })
    // A lock whose callbacks stay queued: tab A's commit has not run yet.
    const queued: Array<() => void> = []
    const locks = {
      request: (_name: string, callback: () => void) =>
        new Promise<void>((resolve) => {
          queued.push(() => {
            callback()
            resolve()
          })
        }),
    }
    // Tab A clears 1-2: its write is waiting for the lock.
    const tabA = new SaveSession(() => storage, loadSave(storage), locks)
    tabA.commit((latest) => completeLevel(latest, '1-2', 30))
    expect(queued).toHaveLength(1)
    expect(tabA.unsavedCount).toBe(1)

    // Tab B, still holding the boot copy (1-1 and 1-2 open, no clears), clears 1-1 meanwhile; its
    // write lands first.
    const tabB = new SaveSession(() => storage, loadSave(storage), undefined)
    tabB.commit((latest) => completeLevel(latest, '1-1', 20))
    const afterB = loadSave({ getItem: storage.getItem, setItem: () => {} })
    expect(bestTimeFor(afterB, '1-1')).toBe(20)
    expect(bestTimeFor(afterB, '1-2')).toBeNull()

    // Tab A's queued commit now runs: it applies its 1-2 clear to the latest stored save (tab B's
    // 1-1 clear), so both clears and the 1-3 unlock survive.
    queued.shift()?.()
    const merged = loadSave({ getItem: storage.getItem, setItem: () => {} })
    expect(bestTimeFor(merged, '1-1')).toBe(20)
    expect(bestTimeFor(merged, '1-2')).toBe(30)
    expect(isUnlocked(merged, '1-3')).toBe(true)
    expect(tabA.unsavedCount).toBe(0)
  })

  it('loses nothing when the stored text becomes "null" in mid-visit', () => {
    const storage = flakyStorage()
    storeSave(storage, { ...freshSave(), unlockedLevels: ['1-1'], bestTimes: { [timesKey('1-1')]: 10 } })
    const session = new SaveSession(() => storage, loadSave(storage), undefined)
    storage.data.set(SAVE_KEY, 'null')
    session.commit((latest) => completeLevel(latest, '1-2', 12))
    const stored = loadSave({ getItem: storage.getItem, setItem: () => {} })
    expect(bestTimeFor(stored, '1-1')).toBe(10)
    expect(bestTimeFor(stored, '1-2')).toBe(12)
    expect(isUnlocked(stored, '1-3')).toBe(true)
  })
})
