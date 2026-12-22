// Level 4-B "The Stormwright's Rig": World 4's boss arena, the sibling of 1-B (the Baron) and 2-B
// (the Ferrier). The room is deliberately plain — the Stormwright supplies the hazards, the phases
// and the forces; the tiles only give it a centre platform to fight on, a gap at either side and
// walls so nobody walks out of the world.
//
// One character per tile: '.' empty, '#' solid, 'S' spawn, 'F' goal, 'C' checkpoint.
// The goal tile sits in the sky at the room's far end, out of every jump's reach: `createSim`
// requires a goal tile, but the fight must end on the Stormwright's defeat, not by walking right.

import { TILE } from '../physics/constants.ts'

const COLS = 24
const ROWS = 14
/** The floor's top row: the platform's surface is the arena's `STORMWRIGHT_FLOOR_Y` (192). */
const FLOOR_ROW = 12
/** The centre platform: cols 8..15 = x 128..256, the arena's platform. */
const PLATFORM_FIRST_COL = 8
const PLATFORM_LAST_COL = 15

export const LEVEL_4_B_ID = '4-B'
export const LEVEL_4_B_SPAWN_COL = 9
export const LEVEL_4_B_CHECKPOINT_COL = 8
export const LEVEL_4_B_GOAL_COL = COLS - 2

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

  // The centre platform, with a gap at either side: a wind band that pushes Pip off it is a death.
  fillSolid(grid, PLATFORM_FIRST_COL, PLATFORM_LAST_COL, FLOOR_ROW, ROWS - 1)

  // Both edges closed full height: an open edge lets the player walk out of the world.
  fillSolid(grid, 0, 0, 0, ROWS - 1)
  fillSolid(grid, COLS - 1, COLS - 1, 0, ROWS - 1)

  // The checkpoint at the platform's left edge, the spawn beside it and the goal out of reach.
  put(grid, LEVEL_4_B_CHECKPOINT_COL, FLOOR_ROW - 1, 'C')
  put(grid, LEVEL_4_B_SPAWN_COL, FLOOR_ROW - 1, 'S')
  put(grid, LEVEL_4_B_GOAL_COL, 0, 'F')

  return grid.map((row) => row.join(''))
}

/** The rows the catalogue loads. Every level module exports this name, so the loader is uniform. */
export const LEVEL_ROWS: readonly string[] = buildRows()

/** The walked path length: the room's full width. */
export const LEVEL_4_B_PATH_PX = COLS * TILE

/** The spot the tile view frames: the middle of the platform, where the Stormwright hovers. */
export const LEVEL_4_B_HERO = {
  x: (COLS / 2) * TILE,
  y: FLOOR_ROW * TILE,
} as const

/** Catalogue metadata: id, name, set, role and the boss the level carries. */
export const LEVEL_META = {
  id: LEVEL_4_B_ID,
  name: "THE STORMWRIGHT'S RIG",
  set: 'WORLD 4',
  role: 'exam',
  hero: LEVEL_4_B_HERO,
  // The fight itself. `simRulesFor` attaches a fresh Stormwright to every sim built from this level.
  boss: true,
  bossId: 'stormwright',
  // Unfinished: reachable by link (`?level=4-B`) for testing, not offered on the map.
  unlisted: true,
} as const
