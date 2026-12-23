// Level 1-B "Baron's Clocktower": World 1's finale arena, reached by clearing 1-4.
//
// The layout is deliberately plain. The Clockwork Baron (FISTS) supplies the hazards, the rounds and
// the Echo exam; the tiles only give him a floor to fight on, a checkpoint just before the arena,
// and walls so nobody walks out of the world. The boss itself is attached by the level's rules
// (`BossHook`), not by a tile — a boss is not scenery.
//
// One character per tile: '.' empty, '#' solid, 'S' spawn, 'F' goal, 'C' checkpoint.
// The goal tile sits in the ceiling at the right (col 22, row 0) and the fight seals it, so the level
// ends on the last hit and on nothing else. `createSim` requires a goal tile.

import { TILE } from '../physics/constants.ts'
import type { ArtKit } from './art-kit.ts'

// Twenty-four columns: the arena starts at world x=64, so the checkpoint at col 2 sits outside it.
const COLS = 24
const ROWS = 14
/** The floor's top row: twelve tiles down, so the floor's surface is the arena's 192. */
const FLOOR_ROW = 12

export const LEVEL_BARON_ID = '1-B'
export const LEVEL_BARON_SPAWN_COL = 1
/** The checkpoint stands before the arena's left edge, so a death returns to the fight, not the map. */
export const LEVEL_BARON_CHECKPOINT_COL = 2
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

  // The checkpoint before the arena, then the spawn at the room's mouth.
  put(grid, LEVEL_BARON_CHECKPOINT_COL, FLOOR_ROW - 1, 'C')
  put(grid, LEVEL_BARON_SPAWN_COL, FLOOR_ROW - 1, 'S')
  // `createSim` needs a goal tile; the fight seals it, so the level ends on the last hit.
  put(grid, LEVEL_BARON_GOAL_COL, 0, 'F')

  return grid.map((row) => row.join(''))
}

/** The rows the catalogue loads. Every level module exports this name, so the loader is uniform. */
export const LEVEL_ROWS: readonly string[] = buildRows()

/** The walked path length: the room's full width. */
export const LEVEL_BARON_PATH_PX = COLS * TILE

/** The spot the tile view frames: the middle of the arena, where he stands. */
export const LEVEL_BARON_HERO = {
  x: (COLS / 2) * TILE,
  y: FLOOR_ROW * TILE,
} as const

/**
 * The clock room at the top of the tower beside 1-4's bell. What there is to look at hangs high: the window
 * with the great mill in it, the clock and its cogs. Behind the fight the wall is one plain, light tone.
 * The FISTS test room shares this kit, so the two rooms cannot drift apart.
 */
export const LEVEL_BARON_ART_KIT: ArtKit = {
  name: 'windmill-meadows',
  // High up: the hills stand at the window's height, and the mill in it, off on its own meadow.
  horizon: { shift: 60, rise: 54, chasm: true, mill: { col: 5.4, hubRow: 4.5, footRow: 7.7 } },
  stone: [
    { fromCol: 0, toCol: 0, fromRow: 0, toRow: ROWS - 1 },
    { fromCol: COLS - 1, toCol: COLS - 1, fromRow: 0, toRow: ROWS - 1 },
  ],
  brick: [{ fromCol: 1, toCol: COLS - 2, fromRow: FLOOR_ROW, toRow: ROWS - 1 }],
  windows: [{ col: 5.9, row: 4.6, reach: 46 }],
  dials: [{ col: 18.1, row: 4.3, reach: 42 }],
  cogs: [
    { col: 13.7, row: 1.7, reach: 26, turns: 'left' },
    { col: 11, row: 1.4, reach: 20, turns: 'right' },
  ],
  decor: [{ kind: 'clockroom', col: 1, floorRow: FLOOR_ROW, tiles: COLS - 2, height: FLOOR_ROW * TILE }],
}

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
  artKit: LEVEL_BARON_ART_KIT,
  // The fight itself. `simRulesFor` attaches a fresh boss to every sim built from this level.
  boss: true,
  bossId: 'fists',
} as const
