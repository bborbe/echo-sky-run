// Level 3-B "The Prism Keeper": World 3's finale, the Prism Keeper's room. One screen: 24 x 14 tiles,
// rock above (rows 0-3), the cave (rows 4-11, 128 px high, exactly as high as his wall), the floor
// (rows 12-13, top edge y 192), rock on both sides (cols 0 and 23). World 3's warp and one Echo at a
// time, as in 3-1, the Prism Hollow kit and the `world-3` music. The fight itself is
// `src/boss/keeper.ts`, named by the level's own `bossId`.
//
// Three rounds: 1, the wall; 2, the cage; 3, the clock. Two hits end each round; the goal flag on the
// floor at the far right stays sealed until the fight is won. The test room `test-keeper` imports
// these rows and this kit, so the room and the shipped level can never drift apart.
//
// One character per tile: '.' empty, '#' solid, 'S' spawn, 'F' goal.

import type { PrismKit } from './art-kit.ts'
import { TILE } from '../physics/constants.ts'
import { KEEPER_BODY_W, KEEPER_HOME_BODY_X } from '../boss/keeper.ts'

export const KEEPER_ROOM_COLS = 24
export const KEEPER_ROOM_ROWS = 14
/** The row the floor's top tile is: rows 12-13 are solid, so the floor's surface is y 192. */
export const KEEPER_FLOOR_ROW = 12
/** Where Pip starts, and where the goal flag stands (columns, on the floor's top row). */
export const KEEPER_SPAWN_COL = 11
export const KEEPER_GOAL_COL = 22

function buildRows(): readonly string[] {
  const rows: string[] = []
  for (let r = 0; r < KEEPER_ROOM_ROWS; r++) {
    if (r < 4 || r >= KEEPER_FLOOR_ROW) rows.push('#'.repeat(KEEPER_ROOM_COLS))
    else rows.push('#' + '.'.repeat(KEEPER_ROOM_COLS - 2) + '#')
  }
  const floorRow = rows[KEEPER_FLOOR_ROW - 1].split('')
  floorRow[KEEPER_SPAWN_COL] = 'S'
  floorRow[KEEPER_GOAL_COL] = 'F'
  rows[KEEPER_FLOOR_ROW - 1] = floorRow.join('')
  return rows
}

/** The rows the catalogue loads. Every level module exports this name, so the loader is uniform. */
export const LEVEL_ROWS: readonly string[] = buildRows()

/** The walked path length: the room's full width. */
export const LEVEL_3_B_PATH_PX = KEEPER_ROOM_COLS * TILE

/** The spot the tile view frames: the Keeper at home on his side of the cave. */
export const LEVEL_3_B_HERO = {
  x: KEEPER_HOME_BODY_X + KEEPER_BODY_W / 2,
  y: KEEPER_FLOOR_ROW * TILE,
} as const

export const LEVEL_3_B_ART_KIT: PrismKit = {
  name: 'prism-hollow',
  // No giant glowcaps on the painted shore: in round 2 the red arrow above the dome sat right over a
  // bright pink one and read as half hidden.
  bareShore: true,
  // Dark while he has the light, and every colour of the rainbow when he has not.
  keeperCave: true,
  decor: [
    { kind: 'chain', col: 4, row: 3, length: 26, lamp: 'cyan' },
    { kind: 'chain', col: 19, row: 3, length: 22, lamp: 'violet' },
    { kind: 'crystals', col: 1.4, floorRow: KEEPER_FLOOR_ROW, height: 20, tint: 'cyan', muted: true },
    { kind: 'crystals', col: 22.2, floorRow: KEEPER_FLOOR_ROW, height: 18, tint: 'violet', muted: true },
  ],
}

export const LEVEL_3_B_ID = '3-B'

/**
 * Catalogue metadata. `exam`, not `secret`: the fight is World 3's last linear level, so clearing it
 * is what finishes World 3 and opens World 4.
 */
export const LEVEL_META = {
  id: LEVEL_3_B_ID,
  name: 'THE PRISM KEEPER',
  set: 'WORLD 3',
  role: 'exam',
  hero: LEVEL_3_B_HERO,
  warp: true,
  oneEcho: true,
  artKit: LEVEL_3_B_ART_KIT,
  music: 'world-3',
  boss: true,
  bossId: 'keeper',
} as const
