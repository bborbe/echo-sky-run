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
// 'C' checkpoint. Both edges are closed full height. It is drawn with World 1's kit, as the old aqueduct
// behind the clock town.

import { TILE } from '../physics/constants.ts'
import type { ArtKit } from './art-kit.ts'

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

/** How many tiles wide a gap is. */
const gapTiles = (gap: { readonly firstCol: number; readonly lastCol: number }): number => gap.lastCol - gap.firstCol + 1

/** The whole height over the floor: what a room or a stump of an arch needs to run up out of the view. */
const FULL_H = FLOOR_ROW * TILE

/**
 * The old aqueduct behind the clock town. Vaulted rooms and open stretches of its deck take turns, about a
 * view each, and a bay is six tiles, so every room starts and ends on a pier. Each of the three sections has
 * its own landmark: the makers' crest, the orrery, the water wheel with the race that feeds it.
 */
const ART_KIT: ArtKit = {
  name: 'windmill-meadows',
  horizon: { shift: -60, rise: 22, chasm: true },
  stone: [{ fromCol: 0, toCol: COLS - 1, fromRow: 0, toRow: ROWS - 1 }],
  water: [{ kind: 'flume', col: 174, tiles: 28, row: 3.1, runs: 'right' }],
  wheels: [{ col: 202, row: 6.6 }],
  windows: [{ col: 318, row: 5.6, reach: 46 }],
  decor: [
    // To the first gap: in from the town, and past the crest.
    { kind: 'room', col: 1, floorRow: FLOOR_ROW, tiles: 17, height: FULL_H, style: 'vault' },
    { kind: 'relic', col: 9, floorRow: FLOOR_ROW, relic: 'amphora' },
    { kind: 'relic', col: 15, floorRow: FLOOR_ROW, relic: 'hourglass' },
    { kind: 'railing', col: 18.1, floorRow: FLOOR_ROW, tiles: 6.25 },
    { kind: 'poppies', col: 21, floorRow: FLOOR_ROW, count: 2 },
    { kind: 'railing', col: 26.4, floorRow: FLOOR_ROW, tiles: 8.25 },
    { kind: 'blindvault', col: 36, floorRow: FLOOR_ROW, tiles: 12, bay: 12, height: FULL_H },
    { kind: 'crest', col: 42, floorRow: FLOOR_ROW, height: 92 },
    { kind: 'pinwheel', col: 50.5, floorRow: FLOOR_ROW, height: 28 },
    { kind: 'poppies', col: 51.6, floorRow: FLOOR_ROW, count: 4 },
    { kind: 'brokenarch', col: LEVEL_1_S_GAP_A.firstCol - 1, floorRow: FLOOR_ROW, span: gapTiles(LEVEL_1_S_GAP_A), height: FULL_H, breaks: 'right' },
    // Between the gaps: the relics' hall, and the orrery's.
    { kind: 'brokenarch', col: LEVEL_1_S_GAP_A.lastCol + 1, floorRow: FLOOR_ROW, span: gapTiles(LEVEL_1_S_GAP_A), height: FULL_H, breaks: 'left' },
    { kind: 'railing', col: 75.2, floorRow: FLOOR_ROW, tiles: 8.25 },
    { kind: 'poppies', col: 79, floorRow: FLOOR_ROW, count: 3 },
    { kind: 'room', col: 84, floorRow: FLOOR_ROW, tiles: 18, height: FULL_H, style: 'vault' },
    { kind: 'relic', col: 87, floorRow: FLOOR_ROW, relic: 'amphora' },
    { kind: 'relic', col: 99, floorRow: FLOOR_ROW, relic: 'mill' },
    { kind: 'planter', col: 103, floorRow: FLOOR_ROW, tiles: 1.6 },
    { kind: 'railing', col: 106.4, floorRow: FLOOR_ROW, tiles: 12.25 },
    { kind: 'blindvault', col: 120, floorRow: FLOOR_ROW, tiles: 12, bay: 12, height: FULL_H },
    { kind: 'blindvault', col: 132, floorRow: FLOOR_ROW, tiles: 6, height: FULL_H },
    { kind: 'orrery', col: 126, floorRow: FLOOR_ROW, height: 116 },
    { kind: 'relic', col: 135, floorRow: FLOOR_ROW, relic: 'hourglass' },
    { kind: 'poppies', col: 139, floorRow: FLOOR_ROW, count: 3 },
    { kind: 'railing', col: 141, floorRow: FLOOR_ROW, tiles: 6.25 },
    { kind: 'brokenarch', col: LEVEL_1_S_GAP_B.firstCol - 1, floorRow: FLOOR_ROW, span: gapTiles(LEVEL_1_S_GAP_B), height: FULL_H, breaks: 'right' },
    // To the flag: along the race to its wheel, and through two more rooms to the last window.
    { kind: 'brokenarch', col: LEVEL_1_S_GAP_B.lastCol + 1, floorRow: FLOOR_ROW, span: gapTiles(LEVEL_1_S_GAP_B), height: FULL_H, breaks: 'left' },
    { kind: 'pinwheel', col: 166.5, floorRow: FLOOR_ROW, height: 26 },
    { kind: 'buttercups', col: 168, floorRow: FLOOR_ROW, count: 4 },
    { kind: 'room', col: 174, floorRow: FLOOR_ROW, tiles: 24, height: FULL_H, style: 'vault' },
    { kind: 'relic', col: 183, floorRow: FLOOR_ROW, relic: 'amphora' },
    { kind: 'relic', col: 195, floorRow: FLOOR_ROW, relic: 'mask' },
    { kind: 'railing', col: 206.4, floorRow: FLOOR_ROW, tiles: 14.25 },
    { kind: 'poppies', col: 214, floorRow: FLOOR_ROW, count: 3 },
    { kind: 'blindvault', col: 222, floorRow: FLOOR_ROW, tiles: 24, height: FULL_H },
    { kind: 'relic', col: 225, floorRow: FLOOR_ROW, relic: 'mill' },
    { kind: 'relic', col: 231, floorRow: FLOOR_ROW, relic: 'amphora' },
    { kind: 'relic', col: 237, floorRow: FLOOR_ROW, relic: 'hourglass' },
    { kind: 'relic', col: 243, floorRow: FLOOR_ROW, relic: 'mask' },
    { kind: 'poppies', col: 248, floorRow: FLOOR_ROW, count: 4 },
    { kind: 'cottage', col: 253, floorRow: FLOOR_ROW, tiles: 4.6, height: 54, roof: 'slate' },
    { kind: 'planter', col: 259.4, floorRow: FLOOR_ROW, tiles: 2 },
    { kind: 'pinwheel', col: 262, floorRow: FLOOR_ROW, height: 28 },
    { kind: 'room', col: 264, floorRow: FLOOR_ROW, tiles: 24, height: FULL_H, style: 'vault' },
    { kind: 'relic', col: 273, floorRow: FLOOR_ROW, relic: 'hourglass' },
    { kind: 'relic', col: 279, floorRow: FLOOR_ROW, relic: 'mill' },
    { kind: 'railing', col: 288.2, floorRow: FLOOR_ROW, tiles: 16.25 },
    { kind: 'poppies', col: 293, floorRow: FLOOR_ROW, count: 3 },
    { kind: 'buttercups', col: 300, floorRow: FLOOR_ROW, count: 3 },
    { kind: 'blindvault', col: 306, floorRow: FLOOR_ROW, tiles: 6, height: FULL_H },
    { kind: 'blindvault', col: 312, floorRow: FLOOR_ROW, tiles: 12, bay: 12, height: FULL_H },
    { kind: 'blindvault', col: 324, floorRow: FLOOR_ROW, tiles: 15, height: FULL_H },
    { kind: 'relic', col: 309, floorRow: FLOOR_ROW, relic: 'amphora' },
    { kind: 'relic', col: 327, floorRow: FLOOR_ROW, relic: 'mill' },
    { kind: 'relic', col: 333, floorRow: FLOOR_ROW, relic: 'hourglass' },
  ],
}

/** Catalogue metadata: id, name, set, role and the Echo Goggles the level grants. */
export const LEVEL_META = {
  id: '1-S',
  name: 'RELIC VAULT',
  set: 'WORLD 1',
  // Secret: the side-door reward for 1-3's secret switch. A secret level is scored on its own idea,
  // not on the world's progression, and it never counts as a world's last level.
  role: 'secret',
  hero: LEVEL_1_S_HERO,
  artKit: ART_KIT,
  sectionBounds: LEVEL_1_S_SECTION_BOUNDS,
  // The Echo Goggles: two live Echoes, each lasting 6 s (360 f). This is the only level that grants
  // them; every other level keeps the shipped one-at-a-time, 240 f rules.
  goggles: { maxEchoes: 2, lifeF: 360 },
} as const
