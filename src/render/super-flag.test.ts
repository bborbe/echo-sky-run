import { describe, expect, it } from 'vitest'
import { TILE } from '../physics/constants.ts'
import { isSuperFlag } from './super-flag.ts'

describe('the flag that makes Pip big', () => {
  it('is the one flag the simulation placed at superCheckpoint, matched by its tile pixels', () => {
    const state = { superCheckpoint: { x: 4 * TILE, y: 3 * TILE } }
    expect(isSuperFlag(state, 4 * TILE, 3 * TILE)).toBe(true)
    expect(isSuperFlag(state, 8 * TILE, 3 * TILE)).toBe(false)
    expect(isSuperFlag(state, 4 * TILE, 2 * TILE)).toBe(false)
  })

  it('marks no flag when the level grows Pip at the spawn (no superCheckpoint) or a preview omits it', () => {
    expect(isSuperFlag({}, 0, 0)).toBe(false)
    expect(isSuperFlag({ superCheckpoint: null }, 0, 0)).toBe(false)
  })
})
