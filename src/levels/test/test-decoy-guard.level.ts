// Test room "DECOY GUARD" — the full-length grey-box candidate for the 1-4 idea. Loads from
// `?level=test-decoy-guard`; never appears on the map or in the catalogue.
//
// This is the *skeleton* of the candidate, built while the toolkit autopilot cannot yet decoy or time
// a piston. Everything that does not depend on those two strategies is real: the walked length, the
// safe enemy-free intro, the one Gear-Goomba and the small gap, the midpoint checkpoint, and the three
// low-ceiling corridors that will carry the Chaser-Bots. The corridors are empty for now so the
// autopilot still clears the room; the bots go in when the strategy lands, and each corridor becomes
// the decoy beat.
//
// One character per tile: '.' empty, '#' solid, 'S' spawn, 'F' goal, 'g' Gear-Goomba, 't' Steam-Turtle,
// '?' ? block, 'C' checkpoint, 'i' sign, 'p' piston.
// Both edges are closed full height.

import { TILE } from '../../physics/constants.ts'

const COLS = 292
const ROWS = 14
/** The bottom floor's top row. Rows below it are solid. */
const FLOOR_ROW = 12

function blank(): string[][] {
  return Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => '.'))
}

function fillSolid(grid: string[][], firstCol: number, lastCol: number, firstRow: number, lastRow: number): void {
  for (let row = firstRow; row <= lastRow; row++) {
    for (let col = firstCol; col <= lastCol; col++) grid[row][col] = '#'
  }
}

function put(grid: string[][], col: number, row: number, ch: string): void {
  grid[row][col] = ch
}

/** The three low-ceiling corridors the Chaser-Bots will patrol. Ceiling at row 10, floor row 12. */
export const LEVEL_DECOY_GUARD_CORRIDORS = [
  { firstCol: 64, lastCol: 74 },
  { firstCol: 172, lastCol: 182 },
  { firstCol: 240, lastCol: 250 },
] as const

/** The small gap after the Gear-Goomba, well inside a sprint jump. */
export const LEVEL_DECOY_GUARD_GAP = { firstCol: 46, lastCol: 48 } as const
export const LEVEL_DECOY_GUARD_CHECKPOINT_COL = 146
export const LEVEL_DECOY_GUARD_GOAL_COL = 288

function buildRows(): readonly string[] {
  const grid = blank()

  // The floor, with the one small gap cut out of it.
  fillSolid(grid, 0, COLS - 1, FLOOR_ROW, ROWS - 1)
  for (let col = LEVEL_DECOY_GUARD_GAP.firstCol; col <= LEVEL_DECOY_GUARD_GAP.lastCol; col++) {
    for (let row = FLOOR_ROW; row < ROWS; row++) grid[row][col] = '.'
  }

  // Both edges closed full height.
  fillSolid(grid, 0, 0, 0, ROWS - 1)
  fillSolid(grid, COLS - 1, COLS - 1, 0, ROWS - 1)

  // The pacing beats: a Gear-Goomba, a ? block, a Steam-Turtle.
  put(grid, 34, FLOOR_ROW - 1, 'g')
  put(grid, 55, 9, '?')
  put(grid, 85, FLOOR_ROW - 1, 't')

  // The spawn, the sign, the checkpoint and the goal.
  put(grid, 1, FLOOR_ROW - 1, 'S')
  put(grid, 8, FLOOR_ROW - 1, 'i')
  put(grid, LEVEL_DECOY_GUARD_CHECKPOINT_COL, FLOOR_ROW - 1, 'C')
  put(grid, LEVEL_DECOY_GUARD_GOAL_COL, FLOOR_ROW - 1, 'F')

  return grid.map((row) => row.join(''))
}

/** The room's id and name. A test room's metadata is lighter than a level's. */
export const LEVEL_META = { id: 'test-decoy-guard', name: 'DECOY GUARD' } as const

/** The rows the test-room loader reads. Every test room module exports this name. */
export const LEVEL_ROWS: readonly string[] = buildRows()

/** The walked path length in pixels: the full width, which is what a runner actually traverses. */
export const LEVEL_DECOY_GUARD_PATH_PX = COLS * TILE
