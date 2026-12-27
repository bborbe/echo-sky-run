/**
 * One tab's save: the visit's save — the boot save plus every change made in it — and the list of
 * changes that have not reached storage yet.
 *
 * Every commit applies the whole unsaved list to the latest stored save under the cross-tab lock
 * and empties the list only after a successful write. A full storage therefore keeps every change
 * in memory for the visit, and the next commit after space returns writes them all; a missing or
 * corrupt store is rebuilt from the visit's save; and a save a newer build wrote is never
 * overwritten, its changes staying in memory only.
 *
 * `flush` writes the unsaved changes at once, without the lock: the shell calls it when the page is
 * hidden or closed and on every screen change, so a store that works again later gets them and a
 * tab closed right after a finish keeps its progress.
 */
import { commitSave, type Save, type SaveCommitResult } from './save.ts'
import { withSaveLock, type SaveLocks } from './save-lock.ts'

type SaveStorage = Pick<Storage, 'getItem' | 'setItem'> | null

export class SaveSession {
  private current: Save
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
   * save (with every earlier unsaved change) under the save lock. Returns null when there was
   * nothing to do — no new change and nothing unsaved; `onResult` hears how the write came out.
   */
  commit(change: (latest: Save) => Save, onResult?: (result: SaveCommitResult) => void): Save | null {
    const before = this.current
    const next = change(before)
    if (next === before && this.unsaved.length === 0) return null
    if (next !== before) {
      this.current = next
      this.unsaved.push(change)
    }
    const optimistic = this.current
    withSaveLock(this.locks, () => {
      const result = commitSave(this.storage(), this.current, (latest) => this.applyPending(latest))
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
   * Write the unsaved changes now, without the lock. Does nothing when nothing is unsaved. A store
   * that has space again gets every change; a store emptied in mid-visit is rebuilt from the visit's
   * save; a newer build's save is left untouched and the changes stay in memory.
   */
  flush(): SaveCommitResult | null {
    if (this.unsaved.length === 0) return null
    const result = commitSave(this.storage(), this.current, (latest) => this.applyPending(latest))
    if (result.status === 'saved') {
      this.unsaved.length = 0
      this.current = result.save
    }
    return result
  }

  private applyPending(latest: Save): Save {
    let out = latest
    for (const pending of this.unsaved) out = pending(out)
    return out
  }
}
