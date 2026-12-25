// The lamp hint's line is shown only on the play field: never over the pause menu, the settings, the
// results, the ending or the controls card.

import { describe, expect, it } from 'vitest'
import { lampHintShown } from './lamp-hint.ts'

describe('lampHintShown: the lamp hint belongs on the play field only', () => {
  it('shows while the hint applies and the level is being played', () => {
    expect(lampHintShown(true, 'level', false)).toBe(true)
  })

  it('hides when the hint does not apply', () => {
    expect(lampHintShown(false, 'level', false)).toBe(false)
  })

  it('hides over the pause menu and every other screen', () => {
    for (const screen of ['pause', 'settings', 'results', 'ending', 'tiles'] as const) {
      expect(lampHintShown(true, screen, false), screen).toBe(false)
    }
  })

  it('hides while the controls card is open', () => {
    expect(lampHintShown(true, 'level', true)).toBe(false)
  })
})
