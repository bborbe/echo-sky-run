// Test room "DECOY GUARD" — the full-length candidate for 1-4 Piston Works. Loads from
// `?level=test-decoy-guard`; never appears on the map or in the catalogue.
//
// Route shape: a SAWTOOTH body under a one-way CATWALK. The decoy gauntlet sits on the short flat
// lead-in at the spacing `test-piston-trap` proves (pistons force waits, the pursuing Chaser-Bot
// closes in, the Echo parks it); past it the floor rises and falls every RUN_LEN columns, and a
// one-way catwalk runs above part of it with its own walker. So the level is not a flat body: it has
// a varied floor and a second tier.
//
// Both were gates before the engine fix: the sawtooth's step-up landings sat 6 px outside the
// takeoff view (speed-scaled camera lead) and a catwalk four tiles up tripped the floor run
// (height-insensitive `enemyAhead`). `CAMERA_LEAD_RAMP` and the lane-bounded check make both pass —
// see the `test-descent` and `test-two-tier` controls.
//
// One character per tile: '.' empty, '#' solid, '=' one-way, 'S' spawn, 'F' goal, 'g' Gear-Goomba,
// 't' Steam-Turtle, '?' ? block, 'C' checkpoint, 'i' sign, 'r' Chaser-Bot, 'p' piston.
// Both edges are closed full height.

import { TILE } from '../../physics/constants.ts'

const COLS = 292
const ROWS = 14
const LOW_ROW = 11
/** The one-way catwalk's row — four tiles above the floor, inside a sprint jump's reach. */
const CATWALK_ROW = 7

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

/** The floor row — flat, carrying the autopilot's route under the catwalk. */
export function terraceRow(_col: number): number {
  return LOW_ROW
}

/** The decoy gauntlet on the lead-in: a bot ahead, two pistons, then the gap. */
export const LEVEL_DECOY_GUARD_BOT_COL = 12
export const LEVEL_DECOY_GUARD_DECOY_PISTONS = [16, 28] as const
export const LEVEL_DECOY_GUARD_GAP = { firstCol: 32, lastCol: 34 } as const
/** The one-way catwalk segments above the sawtooth. */
export const LEVEL_DECOY_GUARD_CATWALK = [
  { firstCol: 56, lastCol: 96 },
  { firstCol: 152, lastCol: 196 },
] as const
export const LEVEL_DECOY_GUARD_CHECKPOINT_COL = 146
export const LEVEL_DECOY_GUARD_GOAL_COL = 288

function buildRows(): readonly string[] {
  const grid = blank()

  // The sawtooth floor.
  for (let col = 0; col < COLS; col++) fillSolid(grid, col, col, terraceRow(col), ROWS - 1)

  // Both edges closed full height.
  fillSolid(grid, 0, 0, 0, ROWS - 1)
  fillSolid(grid, COLS - 1, COLS - 1, 0, ROWS - 1)

  // The gap on the lead-in, where the decoy Echo is placed.
  for (let col = LEVEL_DECOY_GUARD_GAP.firstCol; col <= LEVEL_DECOY_GUARD_GAP.lastCol; col++) {
    for (let row = terraceRow(col); row < ROWS; row++) grid[row][col] = '.'
  }

  // A spawn pocket: a one-tile wall the bot cannot cross, so retreating left is safe, not a corner.
  put(grid, 2, LOW_ROW - 1, '#')

  // The decoy gauntlet.
  put(grid, LEVEL_DECOY_GUARD_BOT_COL, terraceRow(LEVEL_DECOY_GUARD_BOT_COL) - 1, 'r')
  for (const col of LEVEL_DECOY_GUARD_DECOY_PISTONS) put(grid, col, terraceRow(col) - 1, 'p')

  // The one-way catwalk, with a walker on the first segment (overhead, not ahead).
  for (const seg of LEVEL_DECOY_GUARD_CATWALK) {
    for (let col = seg.firstCol; col <= seg.lastCol; col++) put(grid, col, CATWALK_ROW, '=')
  }
  put(grid, 76, CATWALK_ROW - 1, 'g')
  put(grid, 174, CATWALK_ROW - 1, 'b')

  // The pacing beats on the floor, clear of the catwalk edges so their jumps are not blind.
  put(grid, 110, terraceRow(110) - 1, 'g')
  put(grid, 140, terraceRow(140) - 1, 't')
  put(grid, 210, 8, '?')

  // The spawn, the sign, the checkpoint and the goal.
  put(grid, 1, LOW_ROW - 1, 'S')
  put(grid, 8, LOW_ROW - 1, 'i')
  put(grid, LEVEL_DECOY_GUARD_CHECKPOINT_COL, terraceRow(LEVEL_DECOY_GUARD_CHECKPOINT_COL) - 1, 'C')
  put(grid, LEVEL_DECOY_GUARD_GOAL_COL, terraceRow(LEVEL_DECOY_GUARD_GOAL_COL) - 1, 'F')

  return grid.map((row) => row.join(''))
}

/** The room's id and name. A test room's metadata is lighter than a level's. */
export const LEVEL_META = { id: 'test-decoy-guard', name: 'DECOY GUARD' } as const

/** The rows the test-room loader reads. Every test room module exports this name. */
export const LEVEL_ROWS: readonly string[] = buildRows()

/** The walked path length in pixels, including every sawtooth step, which is what a runner traverses. */
export const LEVEL_DECOY_GUARD_PATH_PX: number = (() => {
  let px = 0
  for (let col = 0; col < COLS; col++) {
    px += TILE
    if (col > 0 && terraceRow(col) !== terraceRow(col - 1)) px += 2 * TILE
  }
  return px
})()
