// Level 1-S "Relic Vault". The secret level, reached only through 1-3's secret switch. Its one idea
// is the Echo Goggles: two Echoes may live at once, and each lasts 6 s instead of the shipped 4 s, so
// the vault is a chain of wide Echo bridges rather than a walk.
//
// A flat floor carries two gaps, each thirteen tiles (208 px) — wider than a sprint jump's measured
// 171 px reach, so neither can be crossed without the Echo. The first gap teaches the placement; the
// second is the same beat at the level's far end, where the goggles' longer lifetime keeps the first
// Echo of the run alive across the whole vault. A walker is penned on each landing so the run is not a
// sprint-only corridor, and two checkpoints keep every respawn gap under the rating guide's 45 s.
//
// One character per tile: '.' empty, '#' solid, 'S' spawn, 'F' goal, 'g' Gear-Goomba, '?' ? block,
// 'C' checkpoint. Both edges are closed full height. The level is a grey-box: the Relic Vault's own
// art and music are a separate task, so the tiles are the stock world-1 set.

import { TILE } from '../physics/constants.ts'

const COLS = 340
const ROWS = 14
/** The floor's top row. */
const FLOOR_ROW = 11

/** The first Echo gap: the level's teaching beat. Thirteen tiles, past a sprint jump's reach. */
export const LEVEL_1_S_GAP_A = { firstCol: 60, lastCol: 72 } as const
/** The second Echo gap: the same beat at the far end, where the goggles' 6 s life carries the run. */
export const LEVEL_1_S_GAP_B = { firstCol: 150, lastCol: 162 } as const

/** The two checkpoints, splitting the run into three sub-45 s stretches. */
export const LEVEL_1_S_CHECKPOINTS = [130, 240] as const
/** The one ? block, on the floor run before the first checkpoint. */
export const LEVEL_1_S_POWER_UP_COL = 90
export const LEVEL_1_S_GOAL_COL = COLS - 2
export const LEVEL_1_S_SPAWN_COL = 1

/**
 * Where the autopilot places its two Echoes, one per gap. The sprint and no-sprint lists differ on the
 * first gap only: a sprinter's jump peaks further on, so its placement sits one tile later.
 */
export const LEVEL_1_S_ECHO_PLACEMENTS = {
  sprint: [65 * TILE, 155 * TILE],
  noSprint: [64 * TILE, 155 * TILE],
} as const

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

  // The flat floor, cut by the two Echo gaps.
  fillSolid(grid, 0, COLS - 1, FLOOR_ROW, ROWS - 1)
  for (const gap of [LEVEL_1_S_GAP_A, LEVEL_1_S_GAP_B]) {
    for (let col = gap.firstCol; col <= gap.lastCol; col++) {
      for (let row = FLOOR_ROW; row < ROWS; row++) grid[row][col] = '.'
    }
  }

  // Both edges closed full height: an open edge lets the player walk out of the world.
  fillSolid(grid, 0, 0, 0, ROWS - 1)
  fillSolid(grid, COLS - 1, COLS - 1, 0, ROWS - 1)

  // A walker on each landing, penned by a one-tile kerb at its left edge so it cannot wander into a
  // gap and so the run-up to the next Echo gap is clear.
  for (const [kerb, col] of [[25, 30], [105, 110], [205, 210]] as const) {
    put(grid, kerb, FLOOR_ROW - 1, '#')
    put(grid, col, FLOOR_ROW - 1, 'g')
  }

  // The ? block sits before the first checkpoint, where Pip may still be Small.
  put(grid, LEVEL_1_S_POWER_UP_COL, FLOOR_ROW - 3, '?')

  // The spawn, the checkpoints and the goal.
  for (const col of LEVEL_1_S_CHECKPOINTS) put(grid, col, FLOOR_ROW - 1, 'C')
  put(grid, LEVEL_1_S_SPAWN_COL, FLOOR_ROW - 1, 'S')
  put(grid, LEVEL_1_S_GOAL_COL, FLOOR_ROW - 1, 'F')

  return grid.map((row) => row.join(''))
}

/** The rows the catalogue loads. Every level module exports this name, so the loader is uniform. */
export const LEVEL_ROWS: readonly string[] = buildRows()

/**
 * The walked path length in pixels: the full width, which is what a runner traverses. The two gaps are
 * crossed on Echo bridges, so the walked distance is the level's width.
 */
export const LEVEL_1_S_PATH_PX = COLS * TILE

/**
 * The x boundaries the results screen splits 1-S's run at, in pixels: the start of each Echo gap. Three
 * sections — the approach, the first bridge, the second bridge and run-out.
 */
export const LEVEL_1_S_SECTION_BOUNDS: readonly number[] = [
  LEVEL_1_S_GAP_A.firstCol * TILE,
  LEVEL_1_S_GAP_B.firstCol * TILE,
]

/**
 * The spot the tile view's thumbnail is framed on: the second Echo gap, the level's own question and
 * the goggles' payoff, rather than the patch of ground every level opens on.
 */
export const LEVEL_1_S_HERO = {
  x: ((LEVEL_1_S_GAP_B.firstCol + LEVEL_1_S_GAP_B.lastCol + 1) / 2) * TILE,
  y: FLOOR_ROW * TILE,
} as const

/** Catalogue metadata: id, name, set, role and the Echo Goggles the level grants. */
export const LEVEL_META = {
  id: '1-S',
  name: 'RELIC VAULT',
  set: 'WORLD 1',
  // Secret: the side-door reward for 1-3's secret switch. A secret level is scored on its own idea,
  // not on the world's progression, and it never counts as a world's last level.
  role: 'secret',
  hero: LEVEL_1_S_HERO,
  sectionBounds: LEVEL_1_S_SECTION_BOUNDS,
  // The Echo Goggles: two live Echoes, each lasting 6 s (360 f). This is the only level that grants
  // them; every other level keeps the shipped one-at-a-time, 240 f rules.
  goggles: { maxEchoes: 2, lifeF: 360 },
} as const
