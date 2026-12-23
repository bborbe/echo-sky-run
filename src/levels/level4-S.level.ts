// Level 4-S "The Stormworks": World 4's set piece, from the game description § 4
// (`### World 4 Set Piece: The Stormworks`).
//
// Four beats in one room, each built on a different one of the world's forces:
//
//   beat-gale      wind     — a 7-tile (112 px) pit the wind carries a running jump across
//   beat-sluice    water    — a flooded shaft 8 tiles taller than a jump, floated up at 0.5 px/f
//   beat-belt      conveyor — a belt that carries an Echo off its end and across a 7-tile pit
//   beat-saw-gate  saw      — one two-tile blade, crossed in the 135 frames it is in or only warns
//
// The beat table is the single source of the geometry, so the tiles and the tests cannot disagree
// about where a beat is. One character per tile: '.' empty, '#' solid, 'S' spawn, 'F' goal,
// 'C' checkpoint, 'A' wind right, '~' water, '>' conveyor right, 'z' saw blade.

import { TILE } from '../physics/constants.ts'

export const LEVEL_4_S_ID = '4-S'
export const LEVEL_4_S_COLS = 90
export const LEVEL_4_S_ROWS = 14

/** The lower floor's top row (y = 192) and the upper plateau's top row (y = 80). */
export const LEVEL_4_S_FLOOR_ROW = 12
export const LEVEL_4_S_TOP_ROW = 5

/**
 * The four beats, in order. `firstCol` and `lastCol` bound the hazard the beat is made of: the pit,
 * the shaft, the belt-end pit and the blade row. A beat's `id` is what the autopilot records when
 * the player passes its far edge.
 */
export const LEVEL_4_S_BEATS = [
  { id: 'beat-gale', firstCol: 10, lastCol: 16 },
  { id: 'beat-sluice', firstCol: 34, lastCol: 36 },
  { id: 'beat-belt', firstCol: 57, lastCol: 63 },
  { id: 'beat-saw-gate', firstCol: 74, lastCol: 75 },
] as const

export type StormworksBeatId = (typeof LEVEL_4_S_BEATS)[number]['id']

export const LEVEL_4_S_SPAWN_COL = 1
export const LEVEL_4_S_CHECKPOINT_COL = 39
export const LEVEL_4_S_GOAL_COL = 86

/** The x of each beat's far edge, in pixels — the line the autopilot records a crossing at. */
export const LEVEL_4_S_BEAT_EDGES: readonly (readonly [StormworksBeatId, number])[] = [
  ['beat-gale', (LEVEL_4_S_BEATS[0].lastCol + 1) * TILE],
  ['beat-sluice', (LEVEL_4_S_BEATS[1].lastCol + 1) * TILE],
  ['beat-belt', (LEVEL_4_S_BEATS[2].lastCol + 1) * TILE],
  ['beat-saw-gate', (LEVEL_4_S_BEATS[3].lastCol + 1) * TILE],
]

function blank(): string[][] {
  return Array.from({ length: LEVEL_4_S_ROWS }, () => Array.from({ length: LEVEL_4_S_COLS }, () => '.'))
}

function fillSolid(
  grid: string[][],
  firstCol: number,
  lastCol: number,
  firstRow: number,
  lastRow: number,
): void {
  for (let row = firstRow; row <= lastRow; row++) {
    for (let col = firstCol; col <= lastCol; col++) grid[row][col] = '#'
  }
}

function put(grid: string[][], col: number, row: number, ch: string): void {
  grid[row][col] = ch
}

function buildRows(): readonly string[] {
  const grid = blank()
  const FLOOR = LEVEL_4_S_FLOOR_ROW
  const TOP = LEVEL_4_S_TOP_ROW

  // --- the lower floor (top y = 192), cut by the wind pit (cols 10-16) ---
  fillSolid(grid, 0, 33, FLOOR, LEVEL_4_S_ROWS - 1)
  const gale = LEVEL_4_S_BEATS[0]
  for (let col = gale.firstCol; col <= gale.lastCol; col++) {
    for (let row = FLOOR; row < LEVEL_4_S_ROWS; row++) grid[row][col] = '.'
  }

  // --- beat-gale: the wind zone across the pit, and the far ledge at the lower floor's own level ---
  for (let row = 4; row < LEVEL_4_S_ROWS; row++) {
    for (let col = gale.firstCol; col <= gale.lastCol; col++) grid[row][col] = 'A'
  }
  // The far ledge's floor is the lower floor's own row (row 12, top y = 192): the pit is 112 px
  // against a sprint jump's 102 px reach, so the wind's 0.25 px/f push is what carries the jump —
  // a one-tile drop would let the same jump cross with the wind off.
  fillSolid(grid, gale.lastCol + 1, 33, FLOOR, LEVEL_4_S_ROWS - 1)

  // --- beat-sluice: the flooded shaft (cols 34-36, rows 5-12) against the plateau's left face ---
  // The water reaches down to row 12 so a player standing on the row-13 floor is inside it, and the
  // row-13 tile beneath is the shaft's floor.
  const sluice = LEVEL_4_S_BEATS[1]
  fillSolid(grid, sluice.firstCol, sluice.lastCol, LEVEL_4_S_ROWS - 1, LEVEL_4_S_ROWS - 1)
  for (let row = TOP; row <= FLOOR; row++) {
    for (let col = sluice.firstCol; col <= sluice.lastCol; col++) grid[row][col] = '~'
  }

  // --- the plateau (cols 37-56, top y = 80), its top row cut by the conveyor belt (cols 48-56) ---
  const BELT_FIRST = 48
  const PLATEAU_LAST = 56
  fillSolid(grid, sluice.lastCol + 1, PLATEAU_LAST, TOP, LEVEL_4_S_ROWS - 1)
  for (let col = BELT_FIRST; col <= PLATEAU_LAST; col++) grid[TOP][col] = '>'

  // --- beat-belt: the pit after the belt (cols 57-63), the far ledge (cols 64-88) ---
  const belt = LEVEL_4_S_BEATS[2]
  for (let col = belt.firstCol; col <= belt.lastCol; col++) {
    for (let row = TOP; row < LEVEL_4_S_ROWS; row++) grid[row][col] = '.'
  }
  fillSolid(grid, belt.lastCol + 1, LEVEL_4_S_COLS - 1, TOP, LEVEL_4_S_ROWS - 1)

  // --- beat-saw-gate: the blade row one tile above the far ledge's floor (row 4) ---
  const saw = LEVEL_4_S_BEATS[3]
  for (let col = saw.firstCol; col <= saw.lastCol; col++) grid[TOP - 1][col] = 'z'

  // Both edges closed full height: an open edge lets the player walk out of the world.
  fillSolid(grid, 0, 0, 0, LEVEL_4_S_ROWS - 1)
  fillSolid(grid, LEVEL_4_S_COLS - 1, LEVEL_4_S_COLS - 1, 0, LEVEL_4_S_ROWS - 1)

  // The spawn, the checkpoint after the water shaft and the goal.
  put(grid, LEVEL_4_S_CHECKPOINT_COL, TOP - 1, 'C')
  put(grid, LEVEL_4_S_SPAWN_COL, FLOOR - 1, 'S')
  put(grid, LEVEL_4_S_GOAL_COL, TOP - 1, 'F')

  return grid.map((row) => row.join(''))
}

/** The rows the catalogue loads. Every level module exports this name, so the loader is uniform. */
export const LEVEL_ROWS: readonly string[] = buildRows()

/** The x boundaries the results screen splits 4-S's run at, in pixels: one per beat. */
export const LEVEL_4_S_SECTION_BOUNDS: readonly number[] = LEVEL_4_S_BEATS.map((beat) => beat.firstCol * TILE)

/** The spot the tile view's thumbnail is framed on: the belt-and-wind middle of the room. */
export const LEVEL_4_S_HERO = {
  x: (LEVEL_4_S_BEATS[2].firstCol * TILE) + TILE,
  y: LEVEL_4_S_TOP_ROW * TILE,
} as const

/** Catalogue metadata: id, name, set, role and the set piece the level is. */
export const LEVEL_META = {
  id: LEVEL_4_S_ID,
  name: 'THE STORMWORKS',
  set: 'WORLD 4',
  role: 'twist',
  hero: LEVEL_4_S_HERO,
  setPiece: 'The Stormworks',
  sectionBounds: LEVEL_4_S_SECTION_BOUNDS,
  // World 2's momentum Echo: the belt accelerates a placed Echo at 1 px/f² (the world 4 force table),
  // which is what carries it off the belt and across the pit.
  echoMomentum: true,
  // Unfinished: reachable by link (`?level=4-S`) for testing, not offered on the map.
  unlisted: true,
} as const
