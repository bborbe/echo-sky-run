// Level 2-1 "MOMENTUM HALL" — world 2's first level, and the momentum Echo's teach room.
//
// The goal requires this room to be **no-fail**: a player cannot die learning the verb. So the level
// has no hazard and no lethal pit — but it still needs a real Echo beat, and the toolkit's own
// no-Echo sweep keys on a gap in the floor. The resolution is a two-tier floor:
//
//   The main path is the upper floor. One 13-tile gap interrupts it — wider than the ~10.7 tiles a
//   held sprint jump covers — and a placed Echo in mid-air is the only way across. Underneath the
//   whole level runs a **lower floor**, so a missed jump is not a death: the player lands on it, walks
//   back to the stair at the left edge and climbs up to try again. Nothing in the level can kill Pip;
//   the cost of a mistake is the walk back, which is exactly what "no-fail" means here.
//
// The stair sits at the far LEFT of the lower floor, so the lower route cannot be used to walk around
// the gap — falling in always costs the whole run-up. That is what keeps the Echo required rather
// than optional.
//
// One character per tile: '.' empty, '#' solid, 'S' spawn, 'F' goal.

import { TILE } from '../physics/constants.ts'

const COLS = 64
const ROWS = 16
/** The row Pip stands on along the upper path: the upper floor's top surface is one row below it. */
const WALK_ROW = 10
/** The upper floor's top row. */
const UPPER_FLOOR_ROW = 11
/** The lower floor's top row — the safe catch under the gap. */
const LOWER_FLOOR_ROW = 15
/** The gap's first and last open column, in the upper floor. */
const GAP_FIRST_COL = 30
const GAP_LAST_COL = 42
/** The stair's columns at the far left of the lower floor, climbing back to the upper path. */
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
  // The lower floor, edge to edge: the safe catch. It is what makes the gap a retry, not a death.
  fillSolid(grid, 0, COLS - 1, LOWER_FLOOR_ROW, ROWS - 1)
  // The upper floor, with its one gap. It starts past the stair: a step built under the floor's own
  // row can never reach it, which is how this level first trapped a player who missed the jump.
  fillSolid(grid, STAIR_LAST_COL + 1, GAP_FIRST_COL - 1, UPPER_FLOOR_ROW, UPPER_FLOOR_ROW)
  fillSolid(grid, GAP_LAST_COL + 1, COLS - 1, UPPER_FLOOR_ROW, UPPER_FLOOR_ROW)
  // The stair back up, at the far left so the lower route cannot shortcut the gap: three one-tile
  // steps from the lower walkway to the upper floor's own level.
  fillSolid(grid, 1, STAIR_LAST_COL, UPPER_FLOOR_ROW + 3, UPPER_FLOOR_ROW + 3)
  fillSolid(grid, 2, STAIR_LAST_COL, UPPER_FLOOR_ROW + 2, UPPER_FLOOR_ROW + 2)
  fillSolid(grid, 3, STAIR_LAST_COL, UPPER_FLOOR_ROW + 1, UPPER_FLOOR_ROW + 1)
  // Both edges closed full height, so Pip cannot walk out of the world.
  fillSolid(grid, 0, 0, 0, ROWS - 1)
  fillSolid(grid, COLS - 1, COLS - 1, 0, ROWS - 1)
  grid[WALK_ROW][SPAWN_COL] = 'S'
  grid[WALK_ROW][GOAL_COL] = 'F'
  return grid.map((row) => row.join(''))
}

export const LEVEL_2_1_ROWS: readonly string[] = buildRows()

/** Width of the level in tiles, asserted by the level's own test. */
export const LEVEL_2_1_COLS = COLS

/** The gap's extent in the upper floor, in tiles — the level's own test reads the region off this. */
export const LEVEL_2_1_GAP = { firstCol: GAP_FIRST_COL, lastCol: GAP_LAST_COL } as const

/**
 * The gap declared as a **survivable** beat. `echoBeats` cannot find it — there is a floor under it, by
 * design, so a missed jump costs a retry instead of a life — so the level names it and the toolkit
 * trusts the name. This is what lets the room be both no-fail and Echo-required.
 */
export const LEVEL_2_1_SURVIVABLE_BEAT = {
  firstCol: GAP_FIRST_COL,
  lastCol: GAP_LAST_COL,
  widthPx: (GAP_LAST_COL - GAP_FIRST_COL + 1) * TILE,
} as const

/** The lower floor's top row — the safe catch that makes a missed jump a retry rather than a death. */
export const LEVEL_2_1_LOWER_FLOOR_ROW = LOWER_FLOOR_ROW

/**
 * Where the Echo is placed: at the gap's near lip, so the momentum Echo is still under Pip when he
 * leaves the edge and it carries him the rest of the way. A placement further into the gap (col + 6)
 * clears only while the Echo is static — with the momentum rule on, the Echo slides away from the
 * landing and the crossing fails, which is what the toolkit measured once it ran the level's rules.
 */
export const LEVEL_2_1_ECHO_AT_X = (GAP_FIRST_COL + 1) * TILE

/** The spot the tile view's thumbnail is framed on: the gap, with both lips and the sky above them. */
export const LEVEL_2_1_HERO = {
  x: ((GAP_FIRST_COL + GAP_LAST_COL + 1) / 2) * TILE,
  y: WALK_ROW * TILE,
} as const

/** Catalogue metadata: the level's id, the name the tile view draws and the set it is grouped under. */
export const LEVEL_META = {
  id: '2-1',
  name: 'MOMENTUM HALL',
  set: 'WORLD 2',
  role: 'intro',
  hero: LEVEL_2_1_HERO,
  echoMomentum: true,
} as const

/** The rows the catalogue loads. Every level module exports this name, so the loader is uniform. */
export const LEVEL_ROWS = LEVEL_2_1_ROWS
