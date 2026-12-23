// The long half of step 5's proof: the hole over the plate's chamber, for both sizes, for ghosts at every height
// that still touch the plate, and with controls the same search gets through.
import { describe, expect, it } from 'vitest'
import { ECHO_W } from '../../echo/echo.ts'
import { SMALL_H, SUPER_H, TILE } from '../../physics/constants.ts'
import { highestInHole } from './reflections-hole.ts'
import { LEVEL_ROWS, REFLECTIONS as C } from './test-reflections.level.ts'

const RIM = C.rim5.row * TILE
const TOP = C.plate5.row * TILE - 3.99
const RIGHT = (C.plate5.col + 1) * TILE + ECHO_W - 0.01

describe('the hole over step 5\'s chamber, with the ghost on the plate', () => {
  it.each([SMALL_H, SUPER_H])('is over a tile too high for a Pip %i px tall, wherever on the plate the ghost lies', (height) => {
    let highest = Infinity
    for (let up = 0; up <= 16; up += 4) {
      for (const left of [0, 12]) highest = Math.min(highest, highestInHole({ height, top: TOP + up, right: RIGHT - left, fine: 1 }).highest)
    }
    expect(highest - RIM).toBeGreaterThan(TILE)
  })

  it('is too high in the finer search too', () => {
    expect(highestInHole({ height: SMALL_H, top: TOP, right: RIGHT, fine: 2 }).highest - RIM).toBeGreaterThan(TILE)
  })

  it('would not be with a slab in it', () => {
    const slab = LEVEL_ROWS.map((row, r) => (r === C.gateFloor5 + 1 ? `${row.slice(0, C.hole5)}=${row.slice(C.hole5 + 1)}` : row))
    expect(highestInHole({ height: SMALL_H, top: TOP, right: RIGHT, fine: 1, rows: slab }).highest).toBeLessThanOrEqual(RIM)
  })
})
