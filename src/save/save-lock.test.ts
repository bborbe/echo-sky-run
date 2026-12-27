import { describe, expect, it } from 'vitest'
import { SAVE_LOCK_NAME, withSaveLock, type SaveLocks } from './save-lock.ts'

/** A Web Locks stand-in: queues callbacks under one lock name and runs them in request order. */
function queuedLocks(): { locks: SaveLocks; drained: () => Promise<void> } {
  let tail = Promise.resolve()
  return {
    locks: {
      request: (_name, callback) => {
        const next = tail.then(() => callback())
        tail = next.then(() => {})
        return next
      },
    },
    drained: () => tail,
  }
}

describe('the save lock', () => {
  it('runs the commit under the save lock', async () => {
    const requests: string[] = []
    const order: string[] = []
    const locks: SaveLocks = {
      request: (name, callback) => {
        requests.push(name)
        return Promise.resolve().then(() => {
          callback()
          order.push('done')
        })
      },
    }
    withSaveLock(locks, () => order.push('commit'))
    expect(requests).toEqual([SAVE_LOCK_NAME])
    expect(order).toEqual([])
    await Promise.resolve()
    expect(order).toEqual(['commit', 'done'])
  })

  it('runs at once where Web Locks is absent', () => {
    const order: string[] = []
    withSaveLock(undefined, () => order.push('commit'))
    expect(order).toEqual(['commit'])
  })

  it('serializes two commits queued together, in request order', async () => {
    const { locks, drained } = queuedLocks()
    const order: string[] = []
    withSaveLock(locks, () => order.push('first'))
    withSaveLock(locks, () => order.push('second'))
    expect(order).toEqual([])
    await drained()
    expect(order).toEqual(['first', 'second'])
  })

  it('runs the commit directly when the lock request rejects', async () => {
    let ran = 0
    const locks: SaveLocks = { request: () => Promise.reject(new Error('denied')) }
    withSaveLock(locks, () => {
      ran += 1
    })
    expect(ran).toBe(0)
    await Promise.resolve()
    await Promise.resolve()
    expect(ran).toBe(1)
  })

  it('runs the commit once when the lock ran it and the request still rejects', async () => {
    let ran = 0
    const locks: SaveLocks = {
      request: (_name, callback) => {
        callback()
        return Promise.reject(new Error('callback threw after running'))
      },
    }
    withSaveLock(locks, () => {
      ran += 1
    })
    await Promise.resolve()
    await Promise.resolve()
    expect(ran).toBe(1)
  })

  it('runs the commit directly when requesting the lock throws', () => {
    let ran = 0
    const locks: SaveLocks = {
      request: () => {
        throw new Error('no locks')
      },
    }
    withSaveLock(locks, () => {
      ran += 1
    })
    expect(ran).toBe(1)
  })
})
