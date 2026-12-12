// Level 2-2 "WALL STOP" — world 2's second level, and the momentum Echo's **wall-stop** use, which
// 2-1 does not teach: there the Echo crossed a gap, here it parks.
//
// The ledge's top is five tiles above the walk, past the ~4.2-tile apex of a sprint jump, so it cannot
// be reached from the floor — and a floor-placed Echo adds only its own ~14 px. What reaches it is an
// Echo placed **at the ledge's own height**: it keeps that altitude, runs right, and stops dead against
// the ledge's side wall, parking as a platform part-way up. From there the top is inside the jump arc.
//
// The placement's altitude is declared (`echoAtY`), which is what the toolkit gained for this level:
// the autopilot jumps early enough to be at that height when it crosses `echoAtX`. Remove the Echo and
// the ledge is unreachable — that is the removal test.
//
// Like 2-1 the room cannot kill: no hazard, no lethal pit, both edges closed.
//
// One character per tile: '.' empty, '#' solid, 'S' spawn, 'F' goal.

import { TILE } from '../physics/constants.ts'

const COLS = 64
const ROWS = 16
/** The row Pip stands on along the hall: the floor's top surface is one row below it. */
const WALK_ROW = 10
/** The hall floor's top row. */
const FLOOR_ROW = 11
/** The ledge: its left wall column and its top row. */
const LEDGE_FIRST_COL = 40
const LEDGE_TOP_ROW = 5
const SPAWN_COL = 4
const GOAL_COL = COLS - 4

function blank(): string[][] {
  return Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => '.'))
}

function fillSolid(grid: string[][], firstCol: number, lastCol: number, firstRow: number, lastRow: number): void {
  for (let row = firstRow; row <= lastRow; row++) {
    for (let col = firstCol; col <= lastCol; col++) grid[row][col] = '#'
  }
}

function buildRows(): readonly string[] {
  const grid = blank()
  fillSolid(grid, 0, COLS - 1, FLOOR_ROW, ROWS - 1)
  fillSolid(grid, LEDGE_FIRST_COL, COLS - 2, LEDGE_TOP_ROW, FLOOR_ROW - 1)
  fillSolid(grid, 0, 0, 0, ROWS - 1)
  fillSolid(grid, COLS - 1, COLS - 1, 0, ROWS - 1)
  grid[WALK_ROW][SPAWN_COL] = 'S'
  grid[LEDGE_TOP_ROW - 1][GOAL_COL] = 'F'
  return grid.map((row) => row.join(''))
}

export const LEVEL_2_2_ROWS: readonly string[] = buildRows()

/** Width of the level in tiles, asserted by the level's own test. */
export const LEVEL_2_2_COLS = COLS

/** The ledge's extent, in tiles. */
export const LEVEL_2_2_LEDGE = { firstCol: LEDGE_FIRST_COL, topRow: LEDGE_TOP_ROW } as const

/** Where the Echo is placed, on the run-up. */
export const LEVEL_2_2_ECHO_COL = 30
export const LEVEL_2_2_ECHO_AT_X = LEVEL_2_2_ECHO_COL * TILE

/**
 * The altitude the Echo must be placed at: three tiles above the walk, so it parks against the ledge's
 * wall part-way up and the jump from it reaches the top.
 */
export const LEVEL_2_2_ECHO_AT_Y = (WALK_ROW - 3) * TILE

export const LEVEL_2_2_HERO = {
  x: (LEDGE_FIRST_COL - 3) * TILE,
  y: WALK_ROW * TILE,
} as const

export const LEVEL_META = {
  id: '2-2',
  name: 'WALL STOP',
  set: 'WORLD 2',
  role: 'develop',
  hero: LEVEL_2_2_HERO,
  echoMomentum: true,
} as const

export const LEVEL_ROWS = LEVEL_2_2_ROWS
