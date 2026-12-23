// Step 4 of Closing Time: the moving wall cannot be passed without the warp.
import { describe, expect, it } from 'vitest'
import { PLAYER_W, SMALL_H, SMALL_W, SUPER_H, SUPER_W, TILE } from '../../physics/constants.ts'
import { searchToTheEnd, searchWithGhost, wallSite } from './closing-time-wall.ts'
import { CLOSING, LEVEL_ROWS } from './test-closing-time.level.ts'

const C = CLOSING
const SIZES = [
  ['Small', SMALL_H],
  ['Super', SUPER_H],
] as const
/** Where the search starts: on the ledge, in the pocket. */
const POCKET = { x: (C.ledgeFace + 1) * TILE, feet: C.ledgeRow * TILE }

/** The room with some tiles replaced. */
const withTiles = (cells: readonly (readonly [number, number, string])[]): string[] => {
  const rows = [...LEVEL_ROWS]
  for (const [col, row, ch] of cells) rows[row] = rows[row].slice(0, col) + ch + rows[row].slice(col + 1)
  return rows
}
/** Rock right against the wall's left end. */
const NO_POCKET = withTiles(Array.from({ length: 6 }, (_, i) => [C.sweepFirst - 1, C.ledgeRow - 1 - i, '#'] as const))
/** One tile of the floor under the track taken out. */
const DIP = withTiles([[C.sweepFirst + 4, C.ledgeRow, '.']])

describe("the three things the room's wall stands on", () => {
  const site = wallSite(LEVEL_ROWS)

  it('has at least a tile of room past the wall at its left end, so that it never pins Pip', () => {
    expect(site.wall.minX - site.leftRock).toBeGreaterThanOrEqual(TILE)
    expect(site.rightRock - (site.wall.maxX + site.wall.w)).toBeGreaterThanOrEqual(TILE)
  })

  it('has a tunnel no taller than the wall, all along the track and the pocket', () => {
    for (let col = C.ledgeFace; col <= C.sweepLast + 1; col++) {
      let row = site.row
      while (LEVEL_ROWS[row][col] !== '#') row--
      expect((site.row - row) * TILE, `column ${col}`).toBeLessThanOrEqual(site.wall.h)
    }
    expect(site.airRows * TILE).toBeLessThanOrEqual(site.wall.h)
  })

  it('has a flat floor, with nothing under the track but rock and nothing standing in it', () => {
    for (let col = C.ledgeFace; col <= C.sweepLast + 1; col++) {
      expect(LEVEL_ROWS[site.row + 1][col], `floor of column ${col}`).toBe('#')
      expect(LEVEL_ROWS[site.row][col], `column ${col}`).toMatch(/[.j]/)
    }
  })
})

describe('the way past the wall without the warp', () => {
  it('does not exist: every place Pip could be, at every phase, searched to the end', () => {
    // Small and Super are equally wide, and only the width matters between floor and ceiling.
    expect([SMALL_W, SUPER_W]).toEqual([PLAYER_W, PLAYER_W])
    expect(searchToTheEnd(LEVEL_ROWS)).toEqual({ inside: false, past: false, finished: true })
  })

  it('would be found by that search if rock stood at the end of the track', () => {
    expect(searchToTheEnd(NO_POCKET)).toMatchObject({ inside: true, past: true })
  })

  // Capped: the real sim, ghost and all, 30 states with a ghost a step and 36 steps, which is what the fast
  // tier has time for. `closing-time-wall.slow.test.ts` runs it wide and long. Finding nothing is no proof.
  it.each(SIZES)('is not found by a capped search of the real sim with a ghost, as %s Pip', (_, height) => {
    expect(searchWithGhost(LEVEL_ROWS, POCKET, height, 30, 36)).toMatchObject({ inside: false, past: false })
  }, 30_000)

  it('looks at enough states to mean something: thousands expanded in the capped search', () => {
    expect(searchWithGhost(LEVEL_ROWS, POCKET, SMALL_H, 30, 36).states).toBeGreaterThanOrEqual(5000)
  }, 30_000)

  it('is found by that capped search through a dip in the floor', () => {
    expect(searchWithGhost(DIP, POCKET, SMALL_H, 30, 36).past).toBe(true)
  }, 30_000)
})
