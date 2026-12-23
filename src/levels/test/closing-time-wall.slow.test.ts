// The wide, long version of the ghost search at step 4 of Closing Time. It is still capped.
import { describe, expect, it } from 'vitest'
import { SMALL_H, SUPER_H, TILE } from '../../physics/constants.ts'
import { searchWithGhost } from './closing-time-wall.ts'
import { CLOSING, LEVEL_ROWS } from './test-closing-time.level.ts'

const POCKET = { x: (CLOSING.ledgeFace + 1) * TILE, feet: CLOSING.ledgeRow * TILE }

describe('the way past the wall without the warp, searched wide', () => {
  // Three cycles of the wall, 600 states with a ghost a step.
  it.each([
    ['Small', SMALL_H],
    ['Super', SUPER_H],
  ])('is not found by the real sim with a ghost, as %s Pip', (_, height) => {
    const found = searchWithGhost(LEVEL_ROWS, POCKET, height, 600, 150)
    expect(found).toMatchObject({ inside: false, past: false })
    // The wide search looks at a hundred thousand states, not a handful.
    expect(found.states).toBeGreaterThanOrEqual(100_000)
  }, 120_000)
})
