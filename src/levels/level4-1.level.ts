// Level 4-1 "Gale Crossing". World 4's intro — the world acts on the Echo.
//
// The level's one question: can Pip ride a momentum Echo the wind carries across a chasm wider than a
// sprint jump? The chasm runs cols 31-95 (65 tiles). Pip jumps from the near lip and places a
// momentum Echo mid-air at col 38; the Echo keeps his sprint speed (3 px/f), and he lands on it while
// both travel together. At col 50 the wind zone begins: wind pushes Pip and accelerates a momentum
// Echo, so the Echo (and the rider it carries) speeds up and crosses the rest of the chasm before its
// 240-frame life expires. Without wind the Echo's 3 px/f covers only 720 px — short of the far wall at
// col 96 — and without the momentum rule the Echo stays where it was placed. Both are required, and
// `src/levels/world4.test.ts` asserts each by removal.
//
// One character per tile: '.' empty, '#' solid, 'S' spawn, 'F' goal, 'C' checkpoint, 'i' sign,
// 'c' Relic Coin, 'A' wind pushing right. Both edges are closed full height.

import { TILE } from '../physics/constants.ts'
import type { GroundRun, LabelledSegment } from '../toolkit/variety.ts'

export const LEVEL_4_1_COLS = 99
export const LEVEL_4_1_ROWS_COUNT = 14
/** The floor's top row. */
const FLOOR_ROW = 11
/** The chasm: cols 31-95, open to the bottom of the map. */
export const LEVEL_4_1_GAP = { firstCol: 31, lastCol: 95 } as const
/** The wind zone over the chasm: every row from the sky down into the pit, cols 50-95. */
export const LEVEL_4_1_WIND = { firstCol: 50, lastCol: 95, firstRow: 6, lastRow: 13 } as const
/** The three Relic Coins, in the chasm's low ride line — collected on the no-sprint casual ride. */
export const LEVEL_4_1_COINS = [
  { col: 60, row: 12 },
  { col: 75, row: 12 },
  { col: 90, row: 12 },
] as const
/** Where the autopilot places its momentum Echo: mid-air on the jump off the near lip. */
export const LEVEL_4_1_ECHO_AT_X = 41 * TILE
/**
 * The per-speed placements: the sprint line places the Echo at col 41 (it lands at the floor lip and
 * rides at floor height), the no-sprint casual line places it at col 38 (it lands lower and rides the
 * pit's own height, through the Relic Coins).
 */
export const LEVEL_4_1_ECHO_PLACEMENTS = {
  sprint: [41 * TILE],
  noSprint: [38 * TILE],
} as const
/** The one ? block: before the checkpoint, where Pip is still Small, so the Mushroom is earned. */
export const LEVEL_4_1_POWER_UP = { col: 20, row: 8 } as const
export const LEVEL_4_1_CHECKPOINT_COL = 27
export const LEVEL_4_1_GOAL_COL = 97
export const LEVEL_4_1_HERO = { x: 50 * TILE, y: 9 * TILE } as const

function buildRows(): readonly string[] {
  const grid: string[][] = Array.from({ length: LEVEL_4_1_ROWS_COUNT }, () =>
    Array.from({ length: LEVEL_4_1_COLS }, () => '.'),
  )
  const fill = (c0: number, c1: number, r0: number, r1: number, ch: string): void => {
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) grid[r][c] = ch
  }
  // The floor, cut by the chasm.
  fill(0, LEVEL_4_1_COLS - 1, FLOOR_ROW, LEVEL_4_1_ROWS_COUNT - 1, '#')
  fill(LEVEL_4_1_GAP.firstCol, LEVEL_4_1_GAP.lastCol, FLOOR_ROW, LEVEL_4_1_ROWS_COUNT - 1, '.')
  // Both edges closed full height.
  fill(0, 0, 0, LEVEL_4_1_ROWS_COUNT - 1, '#')
  fill(LEVEL_4_1_COLS - 1, LEVEL_4_1_COLS - 1, 0, LEVEL_4_1_ROWS_COUNT - 1, '#')
  // The wind zone over the chasm.
  fill(LEVEL_4_1_WIND.firstCol, LEVEL_4_1_WIND.lastCol, LEVEL_4_1_WIND.firstRow, LEVEL_4_1_WIND.lastRow, 'A')
  // The Relic Coins sit in the wind zone's pit rows, so the wind fill is written before them.
  for (const coin of LEVEL_4_1_COINS) grid[coin.row][coin.col] = 'c'
  grid[FLOOR_ROW - 1][1] = 'S'
  // The sign teaches the Echo before the chasm (check L's safe encounter before the lethal one).
  grid[FLOOR_ROW - 1][25] = 'i'
  grid[LEVEL_4_1_POWER_UP.row][LEVEL_4_1_POWER_UP.col] = '?'
  grid[FLOOR_ROW - 1][LEVEL_4_1_CHECKPOINT_COL] = 'C'
  grid[FLOOR_ROW - 1][LEVEL_4_1_GOAL_COL] = 'F'
  return grid.map((row) => row.join(''))
}

/** The authored beat table (rating guide criterion 13): the level's stretches and their idea. */
export const LEVEL_4_1_SEGMENTS: readonly LabelledSegment[] = [
  { firstCol: 0, lastCol: 20, label: 'approach' },
  { firstCol: 21, lastCol: 30, label: 'sign-and-lip' },
  { firstCol: 31, lastCol: 49, label: 'wind-gate' },
  { firstCol: 50, lastCol: 80, label: 'wind-ride' },
  { firstCol: 81, lastCol: 95, label: 'landing' },
  { firstCol: 96, lastCol: 98, label: 'flag' },
]

/** The ground table (criterion 13): the flat runs' columns and floor row. The chasm has no ground. */
export const LEVEL_4_1_GROUND: readonly GroundRun[] = [
  { firstCol: 0, lastCol: 30, row: FLOOR_ROW },
  { firstCol: 96, lastCol: 98, row: FLOOR_ROW },
]

/** The rows the catalogue loads. */
export const LEVEL_ROWS: readonly string[] = buildRows()

/** Catalogue metadata: id, name, set, role, the world 4 combination and the hero spot. */
export const LEVEL_META = {
  id: '4-1',
  name: 'GALE CROSSING',
  set: 'WORLD 4',
  role: 'intro',
  hero: LEVEL_4_1_HERO,
  // World 4's combination rule: the momentum Echo (world 2's property) is the platform, and wind is
  // the one force this level places.
  combines: ['platform', 'momentum-carrier'],
  force: 'wind',
  echoMomentum: true,
  // Unfinished: reachable by link (`?level=4-1`) for testing, not offered on the map.
  unlisted: true,
} as const
