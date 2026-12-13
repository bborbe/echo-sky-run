// Level 2-B "The Ferrier's Berth": World 2's finale arena, reached by clearing 2-4.
//
// The room is deliberately plain. The Ferrier supplies the hazards, the phases and the momentum-Echo
// exam; the tiles only give it two decks to sprint on, one open-sky pit that no jump crosses, a
// checkpoint just before the arena, and walls so nobody walks out of the world. The boss itself is
// attached by the level's rules (`bossId: 'ferrier'`), not by a tile — a boss is not scenery.
//
// One character per tile: '.' empty, '#' solid, 'S' spawn, 'F' goal, 'C' checkpoint.
// The goal tile sits at the far right so `createSim` has the one it requires; the fight ends on the
// sixth hit, not on reaching it.

import { TILE } from '../physics/constants.ts'
import {
  FERRIER_ARENA_ORIGIN,
  FERRIER_ARENA_WIDTH,
  FERRIER_FLOOR_Y,
  FERRIER_PIT_FROM,
  FERRIER_PIT_TO,
} from '../boss/ferrier.ts'

/** The arena plus the strip left of it, rounded up to whole tiles. */
const COLS = Math.ceil((FERRIER_ARENA_ORIGIN + FERRIER_ARENA_WIDTH) / TILE)
const ROWS = 14
/** The floor's top row: twelve tiles down, so the deck's surface is the arena's `FERRIER_FLOOR_Y`. */
const FLOOR_ROW = 12

export const LEVEL_2_B_ID = '2-B'
export const LEVEL_2_B_SPAWN_COL = 1
/** The checkpoint stands before the arena's left edge, so a death returns to the fight, not the map. */
export const LEVEL_2_B_CHECKPOINT_COL = 3
export const LEVEL_2_B_GOAL_COL = COLS - 2
/** The pit's columns, derived from the arena geometry so the tiles and the boss cannot disagree. */
export const LEVEL_2_B_PIT_FIRST_COL = Math.floor((FERRIER_ARENA_ORIGIN + FERRIER_PIT_FROM) / TILE)
export const LEVEL_2_B_PIT_LAST_COL = Math.ceil((FERRIER_ARENA_ORIGIN + FERRIER_PIT_TO) / TILE) - 1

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

  // Both decks, and the open sky between them. A closed edge keeps the player inside the arena.
  fillSolid(grid, 0, LEVEL_2_B_PIT_FIRST_COL - 1, FLOOR_ROW, ROWS - 1)
  fillSolid(grid, LEVEL_2_B_PIT_LAST_COL + 1, COLS - 1, FLOOR_ROW, ROWS - 1)
  fillSolid(grid, 0, 0, 0, ROWS - 1)
  fillSolid(grid, COLS - 1, COLS - 1, 0, ROWS - 1)

  // The checkpoint before the arena, then the spawn at the room's mouth.
  put(grid, LEVEL_2_B_CHECKPOINT_COL, FLOOR_ROW - 1, 'C')
  put(grid, LEVEL_2_B_SPAWN_COL, FLOOR_ROW - 1, 'S')
  // The goal sits in the sky at the room's far end, out of every jump's reach: `createSim` requires a
  // goal tile, but the fight must not end because a rider was carried to the right-hand deck. The
  // fight ends on the sixth hit, not on touching this.
  put(grid, LEVEL_2_B_GOAL_COL, 0, 'F')

  return grid.map((row) => row.join(''))
}

/** The rows the catalogue loads. Every level module exports this name, so the loader is uniform. */
export const LEVEL_ROWS: readonly string[] = buildRows()

/** The walked path length: the room's full width. */
export const LEVEL_2_B_PATH_PX = COLS * TILE

/** The spot the tile view frames: the middle of the arena, where the Ferrier holds station. */
export const LEVEL_2_B_HERO = {
  x: FERRIER_ARENA_ORIGIN + FERRIER_ARENA_WIDTH / 2,
  y: FERRIER_FLOOR_Y,
} as const

/**
 * Catalogue metadata. `exam`, not `secret`: the fight is the world's last linear level, so clearing it
 * is what finishes World 2 — and `isLastLevelOfWorld` reads exactly that.
 */
export const LEVEL_META = {
  id: LEVEL_2_B_ID,
  name: "THE FERRIER'S BERTH",
  set: 'WORLD 2',
  role: 'exam',
  hero: LEVEL_2_B_HERO,
  // The fight itself. `simRulesFor` attaches a fresh Ferrier to every sim built from this level.
  boss: true,
  bossId: 'ferrier',
  // The arena is fought on moving Echoes: every phase refuses a static one.
  echoMomentum: true,
} as const
