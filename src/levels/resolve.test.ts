import { describe, expect, it } from 'vitest'
import { findLevel } from './catalogue.ts'
import { resolveLevel, rowsFor } from './resolve.ts'
import { findTestRoom } from './test-rooms.ts'

describe('resolving a ?level= id', () => {
  it('resolves a shipped level to its catalogue rows', () => {
    const resolved = resolveLevel('1-1')
    expect(resolved.kind).toBe('level')
    expect(resolved.id).toBe('1-1')
    expect(resolved.kind !== 'unknown' && resolved.rows).toBe(findLevel('1-1')?.rows)
  })

  it('resolves a test room to its own rows', () => {
    const resolved = resolveLevel('test-echo-door')
    expect(resolved.kind).toBe('test')
    expect(resolved.id).toBe('test-echo-door')
    expect(resolved.kind !== 'unknown' && resolved.rows).toBe(findTestRoom('test-echo-door')?.rows)
  })

  it('reports an unknown test id instead of falling back to 1-1', () => {
    const resolved = resolveLevel('test-does-not-exist')
    expect(resolved).toEqual({ kind: 'unknown', id: 'test-does-not-exist' })
  })

  it('reports an unknown id outside the test namespace instead of falling back to 1-1', () => {
    const resolved = resolveLevel('does-not-exist')
    expect(resolved).toEqual({ kind: 'unknown', id: 'does-not-exist' })
  })

  it('gives rows for a level and a room, and nothing for an unknown id', () => {
    expect(rowsFor('1-1')).toBe(findLevel('1-1')?.rows)
    expect(rowsFor('test-echo-door')).toBe(findTestRoom('test-echo-door')?.rows)
    expect(rowsFor('nope')).toBeUndefined()
  })
})
