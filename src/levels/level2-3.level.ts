// Level 2-3 "CARRIER" — world 2's third level, and the momentum Echo's **carry** use: a placed Echo
// keeps its speed and carries a standing Pip with it.
//
// 2-1 taught the gap crossing (jump off the Echo), 2-2 the wall stop (park it against a wall). Here the
// Echo is not a platform to spring from but a **vehicle**: the gap is wider than the Echo's own reach
// from a jump-off, so the only way across is to land on it and let it carry you the whole way.
//
// The gap is survivable, like 2-1's: a lower walkway runs underneath and a stair at the far left brings
// you back, so a missed attempt costs the walk, never a life. The room has no hazard and no lethal pit.
//
// One character per tile: '.' empty, '#' solid, 'S' spawn, 'F' goal.

import { TILE } from '../physics/constants.ts'

const COLS = 72
const ROWS = 16
const WALK_ROW = 10
const UPPER_FLOOR_ROW = 11
const LOWER_FLOOR_ROW = 15
/** The gap: wider than an Echo reaches from a jump-off, so it has to be ridden. */
const GAP_FIRST_COL = 26
const GAP_LAST_COL = 58
const STAIR_LAST_COL = 4
const SPAWN_COL = 6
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
  fillSolid(grid, 0, COLS - 1, LOWER_FLOOR_ROW, ROWS - 1)
  // The upper floor starts past the stair: a step built under the floor's own row can never arrive
  // at it, which is how the first version of this level trapped a player who missed the ride.
  fillSolid(grid, STAIR_LAST_COL + 1, GAP_FIRST_COL - 1, UPPER_FLOOR_ROW, UPPER_FLOOR_ROW)
  fillSolid(grid, GAP_LAST_COL + 1, COLS - 1, UPPER_FLOOR_ROW, UPPER_FLOOR_ROW)
  // The stair back up, at the far left so the lower route cannot shortcut the gap: three one-tile
  // steps from the lower walkway to the upper floor's own level.
  fillSolid(grid, 1, STAIR_LAST_COL, UPPER_FLOOR_ROW + 3, UPPER_FLOOR_ROW + 3)
  fillSolid(grid, 2, STAIR_LAST_COL, UPPER_FLOOR_ROW + 2, UPPER_FLOOR_ROW + 2)
  fillSolid(grid, 3, STAIR_LAST_COL, UPPER_FLOOR_ROW + 1, UPPER_FLOOR_ROW + 1)
  fillSolid(grid, 0, 0, 0, ROWS - 1)
  fillSolid(grid, COLS - 1, COLS - 1, 0, ROWS - 1)
  grid[WALK_ROW][SPAWN_COL] = 'S'
  grid[WALK_ROW][GOAL_COL] = 'F'
  return grid.map((row) => row.join(''))
}

export const LEVEL_2_3_ROWS: readonly string[] = buildRows()

export const LEVEL_2_3_COLS = COLS

export const LEVEL_2_3_GAP = { firstCol: GAP_FIRST_COL, lastCol: GAP_LAST_COL } as const

export const LEVEL_2_3_LOWER_FLOOR_ROW = LOWER_FLOOR_ROW

/** Where the Echo is placed: at the gap's near lip, so the ride starts from the edge. */
export const LEVEL_2_3_ECHO_COL = GAP_FIRST_COL + 1
export const LEVEL_2_3_ECHO_AT_X = LEVEL_2_3_ECHO_COL * TILE

export const LEVEL_2_3_SURVIVABLE_BEAT = {
  firstCol: GAP_FIRST_COL,
  lastCol: GAP_LAST_COL,
  widthPx: (GAP_LAST_COL - GAP_FIRST_COL + 1) * TILE,
} as const

export const LEVEL_2_3_HERO = {
  x: ((GAP_FIRST_COL + GAP_LAST_COL + 1) / 2) * TILE,
  y: WALK_ROW * TILE,
} as const

export const LEVEL_META = {
  id: '2-3',
  name: 'CARRIER',
  set: 'WORLD 2',
  role: 'twist',
  hero: LEVEL_2_3_HERO,
  echoMomentum: true,
} as const

export const LEVEL_ROWS = LEVEL_2_3_ROWS
