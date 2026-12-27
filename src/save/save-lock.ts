/**
 * The cross-tab lock a save commit runs under.
 *
 * Two tabs share one save in localStorage, so a read–merge–write that is not serialized across tabs
 * can still interleave: both tabs read the same save, and the second write replaces the first tab's
 * progress. The browser's Web Locks API queues callbacks with the same lock name across tabs, so the
 * first tab's read–merge–write finishes before the second tab's starts. Where Web Locks is absent
 * (an older browser, a non-secure context) the commit runs at once — the merge into the latest save
 * still keeps both tabs' progress in every case but a literal same-instant commit.
 */

/** The slice of the Web Locks API the save writer uses; absent in older browsers and in tests. */
export interface SaveLocks {
  request(name: string, callback: () => void): Promise<unknown>
}

/** The lock every tab's save commit takes, so two tabs never interleave a read–merge–write. */
export const SAVE_LOCK_NAME = 'echo-sky-run.save'

/**
 * Run one save commit under the save lock. The callback is synchronous, so the lock is held for the
 * whole read–merge–write and released as soon as it returns. Without Web Locks the commit runs at
 * once, and a refused or rejected lock request runs it directly too: a lock that never ran the
 * commit must not lose the progress.
 */
export function withSaveLock(locks: SaveLocks | undefined, run: () => void): void {
  if (locks === undefined) {
    run()
    return
  }
  let ran = false
  const once = (): void => {
    if (ran) return
    ran = true
    run()
  }
  try {
    void locks.request(SAVE_LOCK_NAME, once).catch(() => once())
  } catch {
    once()
  }
}

/** The browser's Web Locks API, or undefined where it is absent. */
export function browserSaveLocks(): SaveLocks | undefined {
  if (typeof navigator === 'undefined') return undefined
  return (navigator as unknown as { readonly locks?: SaveLocks }).locks
}
