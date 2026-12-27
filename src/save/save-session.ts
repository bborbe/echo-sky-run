/**
 * One tab's save: the visit's save — the boot save plus every change made in it — and the list of
 * changes that have not reached storage yet.
 *
 * Every commit applies the whole visit's changes to the latest stored save under the cross-tab lock
 * and empties the unsaved list only after a successful write. A full storage therefore keeps every
 * change in memory for the visit, and the next commit after space returns writes them all; a missing
 * or corrupt store is rebuilt from the visit's save; and a save a newer build wrote is never
 * overwritten, its changes staying in memory only.
 *
 * The visit's changes are kept after a write, not only until it: Chrome hands a localStorage write
 * to another tab's process with a delay, so a second tab can read a copy from before a write landed
 * and overwrite it. When a storage event (or the return to the tab) shows a stored save without
 * this tab's changes, `reconcile` applies them again under the lock. They are pure and safe to
 * re-apply, and a store that already holds them is not written again, so two tabs never write back
 * and forth.
 *
 * `flush` writes the unsaved changes at once, without the lock: the shell calls it when the page is
 * hidden or closed and on every screen change, so a store that works again later gets them and a
 * tab closed right after a finish keeps its progress.
 */
import { commitSave, readSave, type Save, type SaveCommitResult } from './save.ts'
import { withSaveLock, type SaveLocks } from './save-lock.ts'

type SaveStorage = Pick<Storage, 'getItem' | 'setItem'> | null

export class SaveSession {
  private current: Save
  /** Every change this visit made, in order, kept after a write so a stored save that lost them gets them again. */
  private readonly visit: Array<(latest: Save) => Save> = []
  /** The changes not known to have reached storage yet. */
  private readonly unsaved: Array<(latest: Save) => Save> = []
  private readonly storage: () => SaveStorage
  private readonly locks: SaveLocks | undefined

  constructor(storage: () => SaveStorage, initial: Save, locks: SaveLocks | undefined) {
    this.storage = storage
    this.current = initial
    this.locks = locks
  }

  /** The visit's save, as the screen reads it. */
  get save(): Save {
    return this.current
  }

  /** How many changes have not reached storage yet. */
  get unsavedCount(): number {
    return this.unsaved.length
  }

  /**
   * Apply one progress change. It is visible on the screen at once and written to the latest stored
   * save (with every change this visit made) under the save lock. Returns null when there was
   * nothing to do — no new change and nothing unsaved; `onResult` hears how the write came out.
   */
  commit(change: (latest: Save) => Save, onResult?: (result: SaveCommitResult) => void): Save | null {
    const before = this.current
    const next = change(before)
    if (next === before && this.unsaved.length === 0) return null
    if (next !== before) {
      this.current = next
      this.unsaved.push(change)
      this.visit.push(change)
    }
    const optimistic = this.current
    withSaveLock(this.locks, () => {
      const result = commitSave(this.storage(), this.current, (latest) => this.applyVisit(latest))
      if (result.status === 'saved') {
        this.unsaved.length = 0
        // A newer commit already applied optimistically owns the in-memory save; its own callback
        // will carry the merged state. Otherwise bring in what the latest save held.
        if (this.current === optimistic && result.save !== this.current) this.current = result.save
      }
      onResult?.(result)
    })
    return this.current
  }

  /**
   * Put this visit's changes back when the stored save does not hold them — another tab's write that
   * read a copy from before they landed replaced them. Applies them to the latest stored save under
   * the lock; writes only when that changes the stored save, and never over a newer build's save.
   * Does nothing when this visit made no change, and does nothing when the stored save is gone: a
   * removed save stays removed until the player makes a new change.
   */
  reconcile(onResult?: (result: SaveCommitResult) => void): void {
    if (this.visit.length === 0) return
    if (readSave(this.storage()).status === 'missing') return
    const optimistic = this.current
    withSaveLock(this.locks, () => {
      const result = commitSave(this.storage(), this.current, (latest) => this.applyVisit(latest))
      if (result.status === 'saved') {
        this.unsaved.length = 0
        if (this.current === optimistic && result.save !== this.current) this.current = result.save
      }
      onResult?.(result)
    })
  }

  /**
   * Write the unsaved changes now, without the lock. Does nothing when nothing is unsaved. A store
   * that has space again gets every change; a store emptied in mid-visit is rebuilt from the visit's
   * save; a newer build's save is left untouched and the changes stay in memory.
   */
  flush(): SaveCommitResult | null {
    if (this.unsaved.length === 0) return null
    const result = commitSave(this.storage(), this.current, (latest) => this.applyVisit(latest))
    if (result.status === 'saved') {
      this.unsaved.length = 0
      this.current = result.save
    }
    return result
  }

  private applyVisit(latest: Save): Save {
    let out = latest
    for (const change of this.visit) out = change(out)
    return out
  }
}
