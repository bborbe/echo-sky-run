// Level 4-B "THE STORMWRIGHT'S RIG": World 4's boss arena, the ox's wind fight, round 1, in plain shapes
// on the Tempest Works ("Night Shift") tiles. The room is the same one `?level=test-stormwright` loads:
// the test room imports its rows, hero and kit from here, so the two can never drift apart.
//
// The arena, from the concept's table:
//   - floor at y 208; the grate with its updraft x 160-224 up to y 96; the fans' air y 64-96, wall to wall
//   - two belts running towards the grate: x 16-144 and x 240-368
//   - the roof at the picture's top edge (the fight adds that solid, `OX_ROOF`)
//   - the two generators' places are x 88 and x 296, top at y 62 — drawn by the fight, not tiles
//   - six lamps in the floor under the grate — drawn by the fight, not tiles
// The goal tile sits in the sky at the room's far end, sealed until the fight is won.
//
// One character per tile: '.' empty, '#' solid, 'S' spawn (on the grate), 'F' goal, '^' updraft,
// 'E' fan that starts to the right, '>' and '<' belts.

import type { FanWheel, HallWindow, TempestKit } from './art-kit.ts'

export const STORMWRIGHT_ROOM_COLS = 24
export const STORMWRIGHT_ROOM_ROWS = 14
/** The floor's top row: rows 13 is solid, so the floor's surface is y 208. */
export const STORMWRIGHT_FLOOR_ROW = 13
/** The spawn, on the grate's middle. A death restarts the round here. */
export const STORMWRIGHT_SPAWN_COL = 11
/** The goal: the top-right corner, out of every jump's reach. */
export const STORMWRIGHT_GOAL_COL = 22

function buildRows(): readonly string[] {
  const grid = Array.from({ length: STORMWRIGHT_ROOM_ROWS }, () => Array.from({ length: STORMWRIGHT_ROOM_COLS }, () => '.'))
  // Walls on both edges, full height.
  for (let r = 0; r < STORMWRIGHT_ROOM_ROWS; r++) {
    grid[r][0] = '#'
    grid[r][STORMWRIGHT_ROOM_COLS - 1] = '#'
  }
  // The fans' air: rows 4 and 5 (y 64-96), wall to wall.
  for (let r = 4; r <= 5; r++) for (let c = 1; c < STORMWRIGHT_ROOM_COLS - 1; c++) grid[r][c] = 'E'
  // The updraft over the grate: cols 10-13 (x 160-224), rows 6 to 12 (y 96-208).
  for (let r = 6; r <= 12; r++) for (let c = 10; c <= 13; c++) grid[r][c] = '^'
  // The floor: belts inwards on both sides, a solid strip under the grate (cols 9-14).
  grid[STORMWRIGHT_FLOOR_ROW][0] = '#'
  for (let c = 1; c <= 8; c++) grid[STORMWRIGHT_FLOOR_ROW][c] = '>'
  for (let c = 9; c <= 14; c++) grid[STORMWRIGHT_FLOOR_ROW][c] = '#'
  for (let c = 15; c <= 22; c++) grid[STORMWRIGHT_FLOOR_ROW][c] = '<'
  grid[STORMWRIGHT_FLOOR_ROW][STORMWRIGHT_ROOM_COLS - 1] = '#'
  grid[12][STORMWRIGHT_SPAWN_COL] = 'S'
  grid[0][STORMWRIGHT_GOAL_COL] = 'F'
  return grid.map((row) => row.join(''))
}

/** The rows the catalogue loads. Every level module exports this name, so the loader is uniform. */
export const LEVEL_ROWS: readonly string[] = buildRows()

/** The walked path length: the room's full width. */
export const LEVEL_4_B_PATH_PX = STORMWRIGHT_ROOM_COLS * 16

/** The spot the tile view frames: the middle of the grate, where Pip starts and the ox sits. */
export const STORMWRIGHT_HERO = { x: 12 * 16, y: 12 * 16 } as const

const windows = (cols: readonly number[]): readonly HallWindow[] => cols.map((col) => ({ col, row: 5.6, tiles: 4.4, height: 5.4, arch: false }))

/** The two fans in the side walls, and the hall's storm windows either side of the ox. */
const WHEELS: readonly FanWheel[] = [
  { col: 0.6, row: 5.0, reach: 24 },
  { col: 22.4, row: 5.0, reach: 24 },
]

/** The Tempest Works kit: the hall's tiled back wall, its storm windows, the two fans and the wall lamps. */
export const LEVEL_4_B_ART_KIT: TempestKit = {
  name: 'tempest-works',
  halls: [
    {
      fromCol: 1, toCol: 22, fromRow: 0, toRow: 13,
      posts: [1, 22],
      windows: windows([2.6, 18.0]),
    },
  ],
  wheels: WHEELS,
  decor: [
    { kind: 'walllamp', col: 1, row: 1.4 },
    { kind: 'walllamp', col: 22, row: 1.4 },
  ],
}

export const LEVEL_4_B_ID = '4-B'

/**
 * Catalogue metadata. `exam`, not `secret`: the ox is World 4's last linear level, so clearing him is
 * what finishes World 4 — and `isLastLevelOfWorld` reads exactly that. The fight is `src/boss/ox.ts`;
 * `simRulesFor` attaches a fresh ox to every sim built from this level.
 */
export const LEVEL_META = {
  id: LEVEL_4_B_ID,
  name: "THE STORMWRIGHT'S RIG",
  set: 'WORLD 4',
  role: 'exam',
  hero: STORMWRIGHT_HERO,
  artKit: LEVEL_4_B_ART_KIT,
  music: 'stormwright',
  boss: true,
  bossId: 'ox',
  wallSignOnGround: true,
} as const
