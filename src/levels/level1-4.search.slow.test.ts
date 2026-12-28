import { describe, expect, it } from 'vitest'
import { SMALL_H, SUPER_H, TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { GHOST, LANDING_ROW, LEVEL_ROWS, PRESS_ROW } from './level1-4.level.ts'
import { searchWithoutEcho, type BotSearchResult } from './test/bot-search.ts'

/**
 * From the floor of the ghost's storey up to its block or its ledge without an Echo. The storey alone, the shutter a
 * wall: that the real one stays shut without an Echo is in `level1-4.test.ts`. `blockRow` lowers the block for the control.
 */
function climb(h: number, sprint: boolean, hold: number, blockRow: number = GHOST.block.row): BotSearchResult {
  const rows = LEVEL_ROWS.map((line, r) =>
    [...line]
      .map((tile, c) => {
        if (r <= PRESS_ROW || r >= LANDING_ROW || c < GHOST.fromCol || c > GHOST.toCol) return '#'
        if (c === GHOST.shutter.col && r < GHOST.ledge.row) return '#'
        // The block itself, two rows of it, hung as low as `blockRow`.
        if (c > GHOST.block.toCol || r >= blockRow + 2 || blockRow === GHOST.block.row) return tile
        return r < blockRow ? '.' : '#'
      })
      .join(''),
  )
  return searchWithoutEcho(parseLevel(rows), {
    from: { col: 50, row: LANDING_ROW, h },
    goal: (p) => p.grounded && p.y + p.h <= blockRow * TILE,
    sprint,
    hold,
  })
}

describe('1-4: the ghost’s storey without an Echo', () => {
  for (const [who, h] of [['small', SMALL_H], ['Super', SUPER_H]] as const) for (const sprint of [false, true]) {
    const pace = sprint ? 'sprint' : 'run'
    for (const hold of [2, 3, 4]) {
      it(`has no way up to the block or the ledge (${who}, ${pace}, keys held ${hold} frames)`, () => {
        expect(climb(h, sprint, hold)).toEqual({ found: false, exhausted: true, frames: 0 })
      })
    }
    it(`would have one with the block three rows lower: the search can find it (${who}, ${pace})`, () => {
      expect(climb(h, sprint, 4, GHOST.block.row + 3).found).toBe(true)
    })
  }
})
