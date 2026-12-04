// Test room "DECOY INTRO" — the no-fail opening of 1-4 Piston Works on its own, with no hazard.
// Loads from `?level=test-decoy-intro`; never appears on the map or in the catalogue.
//
// The room rebuilds 1-4's opening geometry — the flat floor, the spawn-pocket wall, and the one-way
// shelf carrying a caged Chaser-Bot — and nothing else. Its job is one assertion: the autopilot's run
// of the room has `chaserBehind` false on every frame, so the caged bot is never a tail and the Echo
// is never spent on it. The geometry constants come from the level module, so the room and the level
// cannot drift apart.
//
// One character per tile: '.' empty, '#' solid, '=' one-way, 'S' spawn, 'F' goal, 'r' Chaser-Bot.
// Both edges are closed full height.

import {
  LEVEL_1_4_CAGED_BOT_COL,
  LEVEL_1_4_CAGE_WALLS,
  LEVEL_1_4_SHELF,
} from '../level1-4.level.ts'

const COLS = 18
const ROWS = 14
/** The floor's top row, as in the level. */
const FLOOR_ROW = 11
/** The spawn-pocket wall's column, as in the level. */
const SPAWN_WALL_COL = 2
const SPAWN_COL = 1
const GOAL_COL = 15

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

  fillSolid(grid, 0, COLS - 1, FLOOR_ROW, ROWS - 1)
  fillSolid(grid, 0, 0, 0, ROWS - 1)
  fillSolid(grid, COLS - 1, COLS - 1, 0, ROWS - 1)

  // The spawn pocket, then the shelf and its cage — the level's own opening geometry.
  put(grid, SPAWN_WALL_COL, FLOOR_ROW - 1, '#')
  for (let col = LEVEL_1_4_SHELF.firstCol; col <= LEVEL_1_4_SHELF.lastCol; col++) {
    put(grid, col, LEVEL_1_4_SHELF.row, '=')
  }
  for (const col of LEVEL_1_4_CAGE_WALLS) put(grid, col, LEVEL_1_4_SHELF.row - 1, '#')
  put(grid, LEVEL_1_4_CAGED_BOT_COL, LEVEL_1_4_SHELF.row - 1, 'r')

  put(grid, SPAWN_COL, FLOOR_ROW - 1, 'S')
  put(grid, GOAL_COL, FLOOR_ROW - 1, 'F')

  return grid.map((row) => row.join(''))
}

/** The room's id and name. A test room's metadata is lighter than a level's. */
export const LEVEL_META = { id: 'test-decoy-intro', name: 'DECOY INTRO' } as const

/** The rows the test-room loader reads. Every test room module exports this name. */
export const LEVEL_ROWS: readonly string[] = buildRows()
