// Test room "FISTS": the three rounds of the new Clockwork Baron, in the arena of levelBaron.level.ts
// without the two pistons. Rules in src/boss/fists.ts (round 1 the slam, round 2 the clap, round 3
// the charge), its entrance, pictures and fall in fists-field.ts, fists-pose.ts and fists-fall.ts, and the hints that teach
// each round in fists-hint.ts and fists-hint-show.ts. `?phase=2` and `?phase=3` start in those rounds (setPhase).
//
// One character per tile: '.' empty, '#' solid, 'S' spawn, 'F' goal, 'C' checkpoint.
//
// 1-B keeps its goal tile on the floor at the right (col 22) and `createSim` requires one. Plain
// walking right in 1-B dies to the first shockwave at x~74, but a jump over the wave reaches that
// goal tile at frame 155 and sets `goalReached` with zero boss hits — 1-B's goal is a live exit.
// FISTS never hits a walking Pip, so the same floor-level goal would end this room at frame 155 by
// holding right. Like 2-B and 4-B, the goal therefore sits in the sky at the same column. A jump off
// an Echo by the right wall still touches it there, so FISTS also seals it (`sealsGoal`): the level
// ends on the sixth hit and on nothing else.

import { TILE } from '../../physics/constants.ts'
import type { ArtKit } from '../art-kit.ts'

const COLS = 24
const ROWS = 14
/** The floor's top row: twelve tiles down, so the floor's surface is the arena's 192. */
const FLOOR_ROW = 12

export const LEVEL_FISTS_ID = 'test-fists'
export const LEVEL_FISTS_SPAWN_COL = 1
/** The checkpoint stands before the arena's left edge, so a death returns to the fight, not the map. */
export const LEVEL_FISTS_CHECKPOINT_COL = 2
export const LEVEL_FISTS_GOAL_COL = COLS - 2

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

  // The floor and both walls, exactly as in 1-B.
  fillSolid(grid, 0, COLS - 1, FLOOR_ROW, ROWS - 1)
  fillSolid(grid, 0, 0, 0, ROWS - 1)
  fillSolid(grid, COLS - 1, COLS - 1, 0, ROWS - 1)

  // The checkpoint before the arena, then the spawn at the room's mouth.
  put(grid, LEVEL_FISTS_CHECKPOINT_COL, FLOOR_ROW - 1, 'C')
  put(grid, LEVEL_FISTS_SPAWN_COL, FLOOR_ROW - 1, 'S')
  // `createSim` needs a goal tile; FISTS seals it, the fight ends on the sixth hit.
  put(grid, LEVEL_FISTS_GOAL_COL, 0, 'F')

  return grid.map((row) => row.join(''))
}

/** The rows the test-room loader reads. Every room module exports this name. */
export const LEVEL_ROWS: readonly string[] = buildRows()

/** The walked path length: the room's full width. */
export const LEVEL_FISTS_PATH_PX = COLS * TILE

/** The spot the tile view frames: the middle of the arena, where he stands. */
export const LEVEL_FISTS_HERO = {
  x: (COLS / 2) * TILE,
  y: FLOOR_ROW * TILE,
} as const

/** The same clock room as 1-B. */
const ART_KIT: ArtKit = {
  name: 'windmill-meadows',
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

/** Catalogue metadata: the room's id and name, the clock room, and the FISTS boss. */
export const LEVEL_META = {
  id: LEVEL_FISTS_ID,
  name: 'FISTS',
  hero: LEVEL_FISTS_HERO,
  artKit: ART_KIT,
  boss: true,
  bossId: 'fists',
} as const
