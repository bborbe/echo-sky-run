// Test room "DECOY SAWTOOTH" — the second full candidate for 1-4 Piston Works. Loads from
// `?level=test-decoy-sawtooth`; never appears on the map or in the catalogue.
//
// Where the first candidate (`test-decoy-guard`) is a flat floor under a catwalk, this one is a
// SAWTOOTH body: the floor rises and falls two rows every RUN_LEN columns, so the route shape itself
// differs from its sibling and from the flat neighbours. The decoy gauntlet sits on the short flat
// lead-in at the spacing `test-piston-trap` proves; the sawtooth past it is what the speed-independent
// camera lead (`CAMERA_LEAD_RAMP`) now lets pass the blind-jump check.
//
// One character per tile: '.' empty, '#' solid, 'S' spawn, 'F' goal, 'g' Gear-Goomba, 't' Steam-Turtle,
// '?' ? block, 'C' checkpoint, 'i' sign, 'r' Chaser-Bot, 'p' piston.
// Both edges are closed full height.

import { TILE } from '../../physics/constants.ts'

const COLS = 292
const ROWS = 14
const LOW_ROW = 11
const START_ROW = 4
const RUN_LEN = 24
const LEAD_IN = 40
const DESCENT_END = 232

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

/** The floor row at `col`: flat lead-in, then one-row steps down to LOW_ROW, then flat. */
export function terraceRow(col: number): number {
  if (col < LEAD_IN) return START_ROW
  if (col >= DESCENT_END) return LOW_ROW
  return Math.min(START_ROW + 1 + Math.floor((col - LEAD_IN) / RUN_LEN), LOW_ROW)
}

/** The decoy gauntlet on the lead-in — the same proven spacing as the first candidate. */
export const LEVEL_DECOY_SAWTOOTH_BOT_COL = 10
export const LEVEL_DECOY_SAWTOOTH_PISTONS = [16, 28] as const
export const LEVEL_DECOY_SAWTOOTH_GAP = { firstCol: 32, lastCol: 34 } as const
export const LEVEL_DECOY_SAWTOOTH_CHECKPOINT_COL = 146
export const LEVEL_DECOY_SAWTOOTH_GOAL_COL = 288

function buildRows(): readonly string[] {
  const grid = blank()

  for (let col = 0; col < COLS; col++) fillSolid(grid, col, col, terraceRow(col), ROWS - 1)

  fillSolid(grid, 0, 0, 0, ROWS - 1)
  fillSolid(grid, COLS - 1, COLS - 1, 0, ROWS - 1)

  for (let col = LEVEL_DECOY_SAWTOOTH_GAP.firstCol; col <= LEVEL_DECOY_SAWTOOTH_GAP.lastCol; col++) {
    for (let row = terraceRow(col); row < ROWS; row++) grid[row][col] = '.'
  }

  put(grid, 2, terraceRow(2) - 1, '#')

  put(grid, LEVEL_DECOY_SAWTOOTH_BOT_COL, terraceRow(LEVEL_DECOY_SAWTOOTH_BOT_COL) - 1, 'r')
  for (const col of LEVEL_DECOY_SAWTOOTH_PISTONS) put(grid, col, terraceRow(col) - 1, 'p')

  put(grid, 110, terraceRow(110) - 1, 'g')
  put(grid, 140, terraceRow(140) - 1, 't')
  put(grid, 210, terraceRow(210) - 4, '?')

  put(grid, 1, terraceRow(1) - 1, 'S')
  put(grid, 8, terraceRow(8) - 1, 'i')
  put(grid, LEVEL_DECOY_SAWTOOTH_CHECKPOINT_COL, terraceRow(LEVEL_DECOY_SAWTOOTH_CHECKPOINT_COL) - 1, 'C')
  put(grid, LEVEL_DECOY_SAWTOOTH_GOAL_COL, terraceRow(LEVEL_DECOY_SAWTOOTH_GOAL_COL) - 1, 'F')

  return grid.map((row) => row.join(''))
}

export const LEVEL_META = { id: 'test-decoy-sawtooth', name: 'DECOY SAWTOOTH' } as const

export const LEVEL_ROWS: readonly string[] = buildRows()

/** The walked path length in pixels, including every sawtooth step. */
export const LEVEL_DECOY_SAWTOOTH_PATH_PX: number = (() => {
  let px = 0
  for (let col = 0; col < COLS; col++) {
    px += TILE
    if (col > 0 && terraceRow(col) !== terraceRow(col - 1)) px += 2 * TILE
  }
  return px
})()
