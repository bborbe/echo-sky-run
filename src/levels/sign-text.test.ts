import { describe, expect, it } from 'vitest'
import { findLevel } from './catalogue.ts'
import { showsSignText } from './sign-text.ts'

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
    expect(showsSignText('test-2-2')).toBe(false)
  })
})
