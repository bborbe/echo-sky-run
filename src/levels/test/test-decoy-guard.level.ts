// Test room "DECOY GUARD" — the full-length candidate for 1-4 Piston Works. Loads from
// `?level=test-decoy-guard`; never appears on the map or in the catalogue.
//
// Built on the geometry the autopilot's decoy strategy proved (`test-piston-trap`): pistons sit on
// the critical path and force Pip to wait, the waits let a Chaser-Bot that started ahead close in
// from behind, and the Echo placed at Pip's feet becomes the nearer target that parks the bot while
// Pip clears the rods. The toolkit autopilot places ONE Echo per run, so the decoy beat appears once
// — the rest of the level is piston waits (a timing texture, not a second Echo requirement).
//
// One character per tile: '.' empty, '#' solid, 'S' spawn, 'F' goal, 'g' Gear-Goomba, 't' Steam-Turtle,
// '?' ? block, 'C' checkpoint, 'i' sign, 'r' Chaser-Bot, 'p' piston.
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

/** The small gap after the Gear-Goomba, well inside a sprint jump. */
export const LEVEL_DECOY_GUARD_GAP = { firstCol: 32, lastCol: 34 } as const
/** The decoy gauntlet at the start — the exact spacing `test-piston-trap` proves requires the decoy. */
export const LEVEL_DECOY_GUARD_BOT_COL = 12
export const LEVEL_DECOY_GUARD_DECOY_PISTONS = [16, 28] as const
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

  // A spawn pocket: a one-tile wall the bot cannot cross, so retreating left is safe rather than a
  // corner. Pip jumps it on the way out; the bot walks into it and stops.
  put(grid, 2, FLOOR_ROW - 1, '#')

  // The decoy gauntlet: a Chaser-Bot ahead of the first piston, then the two crush columns.
  put(grid, LEVEL_DECOY_GUARD_BOT_COL, FLOOR_ROW - 1, 'r')
  for (const col of LEVEL_DECOY_GUARD_DECOY_PISTONS) put(grid, col, FLOOR_ROW - 1, 'p')

  // The pacing beats, clear of the gauntlet so the piston jump is not also an enemy jump.
  put(grid, 90, FLOOR_ROW - 1, 'g')
  put(grid, 70, 9, '?')
  put(grid, 120, FLOOR_ROW - 1, 't')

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
