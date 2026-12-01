// Level 1-4 "Piston Works". Built from the settled grey-box layout
// ([[Design the Echo Sky Run 1-4 Piston Works Funnel and Grey-Box Pick]] § Grey-Box Layout, candidate A).
//
// A flat floor carries the toolkit autopilot's route and the decoy gauntlet at the spacing
// `test-piston-trap` proves: a Chaser-Bot ahead, two crush columns whose waits let it close in, and a
// gap where the Echo is placed to park it. Above the lead-in a one-way shelf carries a CAGED Chaser-Bot
// — the no-fail decoy intro: the player jumps up through the shelf, places an Echo left of the cage
// wall, and the bot turns onto it instead of the player. Above the body, two one-way catwalk tiers
// carry their own walkers, so the level has vertical depth without a non-flat floor.
//
// The shelf sits above the floor lane and the autopilot never jumps onto it, so the validated run and
// the fixed piston phase are untouched.
//
// One character per tile: '.' empty, '#' solid, '=' one-way, 'S' spawn, 'F' goal, 'g' Gear-Goomba,
// 't' Steam-Turtle, 'b' Spike-Beetle, '?' ? block, 'C' checkpoint, 'r' Chaser-Bot, 'p' piston.
// Both edges are closed full height.

import { TILE } from '../physics/constants.ts'

const COLS = 292
const ROWS = 14
/** The floor's top row. */
const FLOOR_ROW = 11
/** The one-way catwalk's row — four tiles above the floor. */
const CATWALK_ROW = 7
/** The no-fail decoy-intro shelf's row — above the floor lane, below the catwalk. */
const SHELF_ROW = 8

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

/** The decoy gauntlet on the floor: a bot ahead, two pistons, then the gap. */
export const LEVEL_1_4_BOT_COL = 10
export const LEVEL_1_4_PISTONS = [16, 28] as const
export const LEVEL_1_4_GAP = { firstCol: 32, lastCol: 34 } as const
/** The one-way catwalk tiers above the body. */
export const LEVEL_1_4_CATWALK = [
  { firstCol: 56, lastCol: 96 },
  { firstCol: 152, lastCol: 196 },
] as const
/** The no-fail decoy-intro shelf over the lead-in, with its cage. */
export const LEVEL_1_4_SHELF = { firstCol: 1, lastCol: 8 } as const
export const LEVEL_1_4_CAGE_WALLS = [4, 7] as const
export const LEVEL_1_4_CAGED_BOT_COL = 5
/** The single checkpoint. The engine reads only the first `C` (`sim.ts:220`), so the layout's second
 * checkpoint at col 196 is not written — it would be inert until the engine supports more than one. */
export const LEVEL_1_4_CHECKPOINT_COL = 146
export const LEVEL_1_4_GOAL_COL = 288

function buildRows(): readonly string[] {
  const grid = blank()

  // The flat floor, with the one gap the decoy Echo crosses.
  fillSolid(grid, 0, COLS - 1, FLOOR_ROW, ROWS - 1)
  for (let col = LEVEL_1_4_GAP.firstCol; col <= LEVEL_1_4_GAP.lastCol; col++) {
    for (let row = FLOOR_ROW; row < ROWS; row++) grid[row][col] = '.'
  }

  // Both edges closed full height.
  fillSolid(grid, 0, 0, 0, ROWS - 1)
  fillSolid(grid, COLS - 1, COLS - 1, 0, ROWS - 1)

  // A spawn pocket: a one-tile wall the bot cannot cross, so retreating left is safe, not a corner.
  put(grid, 2, FLOOR_ROW - 1, '#')

  // The decoy gauntlet on the floor.
  put(grid, LEVEL_1_4_BOT_COL, FLOOR_ROW - 1, 'r')
  for (const col of LEVEL_1_4_PISTONS) put(grid, col, FLOOR_ROW - 1, 'p')

  // The one-way catwalk tiers, with a walker on each (overhead, not ahead).
  for (const seg of LEVEL_1_4_CATWALK) {
    for (let col = seg.firstCol; col <= seg.lastCol; col++) put(grid, col, CATWALK_ROW, '=')
  }
  put(grid, 76, CATWALK_ROW - 1, 'g')
  put(grid, 174, CATWALK_ROW - 1, 'b')

  // The pacing beats on the floor, clear of the catwalk edges so their jumps are not blind.
  put(grid, 110, FLOOR_ROW - 1, 'g')
  put(grid, 140, FLOOR_ROW - 1, 't')
  put(grid, 210, 8, '?')

  // The spawn, the checkpoint and the goal. No sign: ECHO_HINT re-teaches 1-1's placement, not the decoy.
  put(grid, 1, FLOOR_ROW - 1, 'S')
  put(grid, LEVEL_1_4_CHECKPOINT_COL, FLOOR_ROW - 1, 'C')
  put(grid, LEVEL_1_4_GOAL_COL, FLOOR_ROW - 1, 'F')

  return grid.map((row) => row.join(''))
}

/** Catalogue metadata: id, name, set and the hero spot the tile view frames. */
export const LEVEL_META = {
  id: '1-4',
  name: 'PISTON WORKS',
  set: 'WORLD 1',
  // Twist: the Echo as a decoy for Chaser-Bots — a known element used against expectation, per
  // [[Platformer World Design Guide]] § World Structure.
  role: 'twist',
  hero: { x: 16 * TILE, y: SHELF_ROW * TILE },
} as const

/** The rows the catalogue loads. */
export const LEVEL_ROWS: readonly string[] = buildRows()

/** The walked path length in pixels: the full width, which is what a runner traverses. */
export const LEVEL_1_4_PATH_PX = COLS * TILE
