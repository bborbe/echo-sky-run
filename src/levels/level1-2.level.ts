// Level 1-2 "Gear Garden". The spec's § 7 shape: an enemy-free opening that teaches the Echo-switch
// use with nothing to fall from, then a route that rises in gentle steps and pits rather than running
// one flat line to the goal.
//
// One character per tile: '.' empty, '#' solid, '=' one-way, 'S' spawn, 'F' goal, 'g' Gear-Goomba,
// 't' Steam-Turtle, '?' ? block, 'C' checkpoint, 'i' sign, 'n' Nimbus, 's' Echo switch, 'D' Echo
// door (feet-anchored, three tiles tall).
// Both edges are closed full height at column 0 and the last column: an open edge lets the player
// walk out of the world, and a wall shorter than the jump arc is not a wall.
//
// The Echo-switch lesson sits in a walled corridor at columns 6-26, in the enemy-free opening: the
// switch at 10 and the door at 17 are three rows above the floor, under a roof at row 9 that sits
// directly on the door's top edge, so the corridor is 48 px tall — exactly the door's height. That
// is what makes the door mean something: a plain jump peaks at ~67 px, which would clear a free-
// standing 48 px door and walk around it on an open ledge, but the roof caps the rise at the door's
// own top. The door is solid while no switch is pressed and opens on the frame one is, and it is
// seven tiles from the switch, so standing on the switch is not enough. The Echo is what holds it:
// jump and place it mid-air so its thin 4 px box overlaps the plate, and it keeps the switch pressed
// for its 240-frame life, long enough to walk through. Placing it from the floor does not work: the
// Echo box sits at Pip's feet and lands inside the floor tile, which the placement check refuses.
// A ? block and the level's Nimbus sit behind the door as the reward.
//
// The ground is built from a short list of plateaus rather than typed as 18 hand-written strings:
// the floor rises one tile every ~24 columns, so no stretch of the route is one long flat run. The
// two pits differ on purpose — the first is a three-tile jump at one height, the second is a
// five-tile jump onto ground a tile higher — so the crossings are two different actions. One-tile
// rises keep every jump short: a jump up lands on higher ground and comes down sooner, while a jump
// off a drop falls further and lands past the edge of the view it was made from — a blind jump. Both
// pits stay inside a sprint jump's horizontal reach, so neither is an Echo beat.

import { TILE } from '../physics/constants.ts'

/** Rows in the level; row 17 is the bottom, and the running floor climbs from row 16 to row 7. */
const ROWS = 18
/** The level's width in tiles. */
const COLS = 300
const BOTTOM_ROW = ROWS - 1

/** The midpoint checkpoint's column: the engine honours only the first 'C' tile it finds. */
export const LEVEL_1_2_CHECKPOINT_COL = 150

/** The raised ledge carrying the Echo-switch lesson, its switch and its door: three rows above the
 * ground at the opening, so a plain jump onto it teaches the Echo with nothing to fall from. */
export const LEVEL_1_2_LEDGE = { firstCol: 6, lastCol: 26, row: 13 } as const
/** The corridor's roof, which sits on the door's top edge so the door cannot be jumped over. */
export const LEVEL_1_2_CEILING = { firstCol: 6, lastCol: 26, row: 9 } as const
export const LEVEL_1_2_SWITCH_COL = 10
export const LEVEL_1_2_DOOR_COL = 17

/** One stretch of ground: its columns and the row its top surface sits on. */
interface Ground {
  readonly firstCol: number
  readonly lastCol: number
  readonly row: number
}

/**
 * The running floor, left to right. Columns not covered are pits. Each stretch sits one row higher
 * than the last (the row number falls), so every boundary is a one-tile rise the player (and the
 * autopilot) must act on; the two gaps left uncovered are the level's two pits. One-tile rises keep
 * every jump short: a jump up lands on higher ground and drops back sooner, whereas a jump off a
 * drop falls further and lands outside the view it was made from — a blind jump. The climb stops at
 * row 7 so a Super Pip's jump from the top terrace still stays inside the world.
 */
const GROUND: readonly Ground[] = [
  { firstCol: 0, lastCol: 33, row: 16 },
  { firstCol: 37, lastCol: 58, row: 16 },
  { firstCol: 59, lastCol: 82, row: 15 },
  { firstCol: 83, lastCol: 106, row: 14 },
  { firstCol: 107, lastCol: 130, row: 13 },
  { firstCol: 136, lastCol: 159, row: 12 },
  { firstCol: 160, lastCol: 183, row: 11 },
  { firstCol: 184, lastCol: 207, row: 10 },
  { firstCol: 208, lastCol: 231, row: 9 },
  { firstCol: 232, lastCol: 255, row: 8 },
  { firstCol: 256, lastCol: 298, row: 7 },
]

/** The two pits. They are deliberately not the same jump: the first is three tiles at one height, the
 * second five tiles onto ground a tile higher. Neither is wider than a sprint jump, so neither is an
 * Echo beat — the level's Echo requirement is the door, not a gap.
 */
export const LEVEL_1_2_PITS = [
  { firstCol: 34, lastCol: 36 },
  { firstCol: 131, lastCol: 135 },
] as const

/** A mutable grid the builder writes into, then freezes into rows. */
function blankGrid(): string[][] {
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

/** The floor row under `col`, or null when the column is a pit. Used to place entities on the ground. */
function floorRow(col: number): number | null {
  for (const ground of GROUND) if (col >= ground.firstCol && col <= ground.lastCol) return ground.row
  return null
}

/** An entity's row: one above the floor it stands on. */
function standRow(col: number): number {
  const row = floorRow(col)
  if (row === null) throw new Error(`col ${col} has no floor to stand on`)
  return row - 1
}

function buildRows(): readonly string[] {
  const grid = blankGrid()

  // The running floor: each stretch solid from its surface row to the bottom.
  for (const ground of GROUND) fillSolid(grid, ground.firstCol, ground.lastCol, ground.row, BOTTOM_ROW)

  // The Echo-switch corridor: a ledge at row 13, a roof at row 9 sitting on the door's top edge, and
  // a far wall at the ledge's end so the door is the only way through. The near end is open — that is
  // the entrance — and the running floor passes underneath, so the lesson is off the critical path.
  fillSolid(grid, LEVEL_1_2_LEDGE.firstCol, LEVEL_1_2_LEDGE.lastCol, LEVEL_1_2_LEDGE.row, LEVEL_1_2_LEDGE.row)
  fillSolid(grid, LEVEL_1_2_CEILING.firstCol, LEVEL_1_2_CEILING.lastCol, LEVEL_1_2_CEILING.row, LEVEL_1_2_CEILING.row)
  fillSolid(grid, LEVEL_1_2_LEDGE.lastCol, LEVEL_1_2_LEDGE.lastCol, LEVEL_1_2_CEILING.row + 1, LEVEL_1_2_LEDGE.row - 1)
  put(grid, LEVEL_1_2_SWITCH_COL, LEVEL_1_2_LEDGE.row - 1, 's')
  put(grid, LEVEL_1_2_DOOR_COL, LEVEL_1_2_LEDGE.row - 1, 'D')
  put(grid, 23, LEVEL_1_2_LEDGE.row - 1, '?')
  put(grid, 24, LEVEL_1_2_LEDGE.row - 1, 'n')

  // The spawn, the sign that teaches the Echo, the midpoint checkpoint and the goal.
  put(grid, 1, standRow(1), 'S')
  put(grid, 4, standRow(4), 'i')
  put(grid, LEVEL_1_2_CHECKPOINT_COL, standRow(LEVEL_1_2_CHECKPOINT_COL), 'C')
  put(grid, 297, standRow(297), 'F')

  // The enemies, kept on the level's flat opening and clear of the pit and step landing zones. A
  // walker drifts left into a jump's landing arc and gets stomped mid-air; a stomp bounce carries
  // the autopilot past the view edge, which is the blind-jump failure this spacing avoids.
  put(grid, 30, standRow(30), 'g')

  // Both edges are closed full height: an open edge lets the player walk out of the world.
  fillSolid(grid, 0, 0, 0, BOTTOM_ROW)
  fillSolid(grid, COLS - 1, COLS - 1, 0, BOTTOM_ROW)

  return grid.map((row) => row.join(''))
}

/** The rows the catalogue loads. Every level module exports this name, so the loader is uniform. */
export const LEVEL_1_2_ROWS: readonly string[] = buildRows()

/** Width of the level in tiles, asserted by the level's own test. */
export const LEVEL_1_2_COLS = COLS

/**
 * The spot the tile view's thumbnail is framed on: the switch ledge, so a tile shows the level's
 * lesson rather than the patch of ground every level opens on.
 */
export const LEVEL_1_2_HERO = {
  x: LEVEL_1_2_SWITCH_COL * TILE,
  y: LEVEL_1_2_LEDGE.row * TILE,
} as const

/** Catalogue metadata: the level's id, the name the tile view draws and the set it is grouped under. */
export const LEVEL_META = {
  id: '1-2',
  name: 'GEAR GARDEN',
  set: 'WORLD 1',
  // Develop: the world's second Echo use (an Echo on a switch holds a door open) — a new element on
  // top of 1-1's mid-air Echo, per [[Platformer World Design Guide]] § World Structure.
  role: 'develop',
  hero: LEVEL_1_2_HERO,
} as const

/** The rows the catalogue loads. Every level module exports this name, so the loader is uniform. */
export const LEVEL_ROWS = LEVEL_1_2_ROWS
