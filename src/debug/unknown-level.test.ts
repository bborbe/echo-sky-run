import { describe, expect, it } from 'vitest'
import { shownId, withoutLevel } from './unknown-level.ts'

describe('the unknown-level message', () => {
  it('links to the page without its level parameter and keeps the rest', () => {
    expect(withoutLevel('https://example.test/echo-sky-run/?level=does-not-exist&vol=0')).toBe('https://example.test/echo-sky-run/?vol=0')
    expect(withoutLevel('https://example.test/echo-sky-run/?level=nope')).toBe('https://example.test/echo-sky-run/')
    expect(withoutLevel('https://example.test/echo-sky-run/')).toBe('https://example.test/echo-sky-run/')
  })

  it('shows a short id as it is and cuts a long one', () => {
    expect(shownId('does-not-exist')).toBe('does-not-exist')
    const long = 'x'.repeat(120)
    const shown = shownId(long)
    expect(shown.length).toBe(40)
    expect(shown.endsWith('…')).toBe(true)
  })
})
