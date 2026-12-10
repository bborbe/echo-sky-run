// Level 1-B "Baron's Clocktower": World 1's finale arena, reached by clearing 1-4.
//
// The room is deliberately plain. The Clockwork Baron supplies the hazards, the phases and the Echo
// exam; the tiles only give it a floor to fight on, the two pistons phase 2 needs, a checkpoint just
// before the arena, and walls so nobody walks out of the world. The boss itself is attached by the
// level's rules (`BossHook`), not by a tile — a boss is not scenery.
//
// One character per tile: '.' empty, '#' solid, 'S' spawn, 'F' goal, 'p' piston, 'C' checkpoint.
// The goal tile sits at the far right so `createSim` has the one it requires; the fight ends on the
// ninth hit, not on reaching it.

import { TILE } from '../physics/constants.ts'

// Twenty-four columns: the arena starts at world x=64, so the checkpoint at col 2 sits outside it.
const COLS = 24
const ROWS = 14
/** The floor's top row: twelve tiles down, so the floor's surface is the arena's `BARON_FLOOR_Y`. */
const FLOOR_ROW = 12

export const LEVEL_BARON_ID = '1-B'
export const LEVEL_BARON_SPAWN_COL = 1
/** The checkpoint stands before the arena's left edge, so a death returns to the fight, not the map. */
export const LEVEL_BARON_CHECKPOINT_COL = 2
/**
 * The two pistons phase 2 requires. Both stand to the RIGHT of the phase-1 gear (128 px), which is
 * the point: the checkpoint puts the player down at 32 px, so a rod left of the gear would crush him
 * 32 px from respawn, before he could read a single cycle. Starting at 160 px gives a 128 px lane —
 * about 100 frames of walk — in which the stroke is visible and the crossing can be timed, without
 * moving a rod out of the arena, removing one, or touching the gear the first phase is fought on.
 */
export const LEVEL_BARON_PISTON_COLS = [9, 14] as const
export const LEVEL_BARON_GOAL_COL = COLS - 2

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

function buildRows(): readonly string[] {
  const grid = blank()

  // The floor and both walls. A closed edge keeps the player inside the arena.
  fillSolid(grid, 0, COLS - 1, FLOOR_ROW, ROWS - 1)
  fillSolid(grid, 0, 0, 0, ROWS - 1)
  fillSolid(grid, COLS - 1, COLS - 1, 0, ROWS - 1)

  // The pistons phase 2 jams, standing on the floor at their own columns.
  // 'p' is phase 0 and 'q' is half a cycle (60 f), so the two rods alternate: one rises while the
  // other descends. Placing both as 'p' put them in lockstep, which is not what `BARON_ARENAS`
  // declares and leaves the player with no safe rod to stand at while the other strokes.
  put(grid, LEVEL_BARON_PISTON_COLS[0], FLOOR_ROW - 1, 'p')
  put(grid, LEVEL_BARON_PISTON_COLS[1], FLOOR_ROW - 1, 'q')

  // The checkpoint before the arena, then the spawn at the room's mouth.
  put(grid, LEVEL_BARON_CHECKPOINT_COL, FLOOR_ROW - 1, 'C')
  put(grid, LEVEL_BARON_SPAWN_COL, FLOOR_ROW - 1, 'S')
  put(grid, LEVEL_BARON_GOAL_COL, FLOOR_ROW - 1, 'F')

  return grid.map((row) => row.join(''))
}

/** The rows the catalogue loads. Every level module exports this name, so the loader is uniform. */
export const LEVEL_ROWS: readonly string[] = buildRows()

/** The walked path length: the room's full width. */
export const LEVEL_BARON_PATH_PX = COLS * TILE

/** The spot the tile view frames: the middle of the arena, where the Baron stands. */
export const LEVEL_BARON_HERO = {
  x: (COLS / 2) * TILE,
  y: FLOOR_ROW * TILE,
} as const

/**
 * Catalogue metadata. `exam`, not `secret`: the fight is the world's last linear level, so clearing it
 * is what finishes World 1 — and `isLastLevelOfWorld` reads exactly that.
 */
export const LEVEL_META = {
  id: LEVEL_BARON_ID,
  name: "BARON'S CLOCKTOWER",
  set: 'WORLD 1',
  role: 'exam',
  hero: LEVEL_BARON_HERO,
  // The fight itself. `simRulesFor` attaches a fresh boss to every sim built from this level.
  boss: true,
} as const
