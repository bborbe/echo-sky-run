// Test room "KEEPER" — the Prism Keeper's arena, loaded from `?level=test-keeper`; never on the map
// and never in the level list. One screen: 24 x 14 tiles, rock above (rows 0-3), the cave (rows 4-11,
// 128 px high, exactly as high as his wall), the floor (rows 12-13, top edge y 192), rock on both
// sides (cols 0 and 23). World 3's warp and one Echo at a time, as in 3-1, the Prism Hollow kit and
// the `world-3` music. The fight itself is `src/boss/keeper.ts`, named by the room's own `bossId`.
//
// Round 1 only: the wall. Two hits end it and the room shows its goal (the goal flag on the floor at
// the far right is sealed until then).

import type { PrismKit } from '../art-kit.ts'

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

export const LEVEL_ROWS: readonly string[] = buildRows()

const ART_KIT: PrismKit = {
  name: 'prism-hollow',
  decor: [
    { kind: 'chain', col: 4, row: 3, length: 26, lamp: 'cyan' },
    { kind: 'chain', col: 19, row: 3, length: 22, lamp: 'violet' },
    { kind: 'crystals', col: 1.4, floorRow: KEEPER_FLOOR_ROW, height: 20, tint: 'cyan' },
    { kind: 'crystals', col: 22.2, floorRow: KEEPER_FLOOR_ROW, height: 18, tint: 'violet' },
  ],
}

/** The room's id and name, World 3's warp and one Echo, the Prism Hollow kit, the music and the Keeper. */
export const LEVEL_META = {
  id: 'test-keeper',
  name: 'KEEPER',
  warp: true,
  oneEcho: true,
  artKit: ART_KIT,
  music: 'world-3',
  boss: true,
  bossId: 'keeper',
} as const
