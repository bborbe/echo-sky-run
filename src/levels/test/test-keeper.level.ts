// Test room "KEEPER": level 3-B's room — the Prism Keeper's three rounds — with its own id so
// `?level=test-keeper` (round 1), `&phase=2` (round 2) and `&phase=3` (round 3) can try one round.
// The rows and art kit are imported from 3-B, so the room and the shipped level can never drift
// apart.
//
//   1. THE WALL: get behind him. 2. THE CAGE: you are the bait. 3. THE CLOCK: first the dial, then back.
// The fight itself is `src/boss/keeper.ts`, named by the room's own `bossId`.

import { LEVEL_3_B_ART_KIT } from '../level3-B.level.ts'

export { KEEPER_FLOOR_ROW, KEEPER_GOAL_COL, KEEPER_ROOM_COLS, KEEPER_ROOM_ROWS, KEEPER_SPAWN_COL, LEVEL_ROWS } from '../level3-B.level.ts'

/** The room's id and name, World 3's warp and one Echo, the Prism Hollow kit, the music and the Keeper. */
export const LEVEL_META = {
  id: 'test-keeper',
  name: 'KEEPER',
  warp: true,
  oneEcho: true,
  artKit: LEVEL_3_B_ART_KIT,
  music: 'world-3',
  boss: true,
  bossId: 'keeper',
} as const
