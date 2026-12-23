import { describe, expect, it } from 'vitest'
import { findLevel } from './catalogue.ts'
import { showsSignText } from './sign-text.ts'
import { findTestRoom } from './test-rooms.ts'

describe('the line of text at a sign', () => {
  it('stays away from a shipped kit level, whose board says it, even when the level has a hint', () => {
    for (const id of ['2-1', '2-2']) {
      expect(findLevel(id)?.hint, id).toBeDefined()
      expect(showsSignText(id), id).toBe(false)
    }
  })

  it('shows on a level without a kit, and in a kit room that declares its own text', () => {
    expect(showsSignText('test-old-1-1')).toBe(true)
    expect(showsSignText('test-leave-a-light')).toBe(true)
    expect(showsSignText('test-closing-time')).toBe(true)
    expect(showsSignText('test-reflections')).toBe(true)
    expect(showsSignText('test-2-2')).toBe(false)
  })

  it('shows the sign line of shipped 3-1, 3-2 and 3-3 exactly as it does in their rooms', () => {
    for (const [level, room] of [['3-1', 'test-leave-a-light'], ['3-2', 'test-closing-time'], ['3-3', 'test-reflections']] as const) {
      expect(showsSignText(level), level).toBe(true)
      expect(showsSignText(level), level).toBe(showsSignText(room))
      expect(findLevel(level)?.hint, level).toBe(findTestRoom(room)?.hint)
    }
    // Their hint stones still carry the same line as the rooms' signs.
    expect(findLevel('3-1')?.hint).toBe('LEAVE YOUR GHOST BEFORE THE DROP')
    expect(findLevel('3-2')?.hint).toBe('LEAVE YOUR GHOST BY THE DOOR')
    expect(findLevel('3-3')?.hint).toBe('THE SLIME GOES WHERE YOU WERE')
  })

  it('keeps the sign line off 2-1 and 2-2', () => {
    for (const id of ['2-1', '2-2']) expect(showsSignText(id), id).toBe(false)
  })
})
