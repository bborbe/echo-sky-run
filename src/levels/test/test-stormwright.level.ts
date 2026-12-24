// Test room "STORMWRIGHT": level 4-B's room — the ox's wind fight, round 1, in plain shapes on the
// Tempest Works ("Night Shift") tiles. Loaded from `?level=test-stormwright`; never on the map and never
// in the level list. The rows, hero and art kit are imported from 4-B, so the room and the shipped level
// can never drift apart.

import { LEVEL_4_B_ART_KIT, LEVEL_4_B_PATH_PX, STORMWRIGHT_HERO } from '../level4-B.level.ts'

export {
  LEVEL_ROWS,
  STORMWRIGHT_FLOOR_ROW,
  STORMWRIGHT_GOAL_COL,
  STORMWRIGHT_ROOM_COLS,
  STORMWRIGHT_ROOM_ROWS,
  STORMWRIGHT_SPAWN_COL,
} from '../level4-B.level.ts'

export const LEVEL_STORMWRIGHT_ID = 'test-stormwright'

/** The walked path length: the room's full width. */
export const LEVEL_STORMWRIGHT_PATH_PX = LEVEL_4_B_PATH_PX

/** Catalogue metadata: the room's id and name, the Tempest Works kit, his own music and the ox's wind fight. */
export const LEVEL_META = {
  id: LEVEL_STORMWRIGHT_ID,
  name: 'STORMWRIGHT',
  hero: STORMWRIGHT_HERO,
  artKit: LEVEL_4_B_ART_KIT,
  music: 'stormwright',
  boss: true,
  bossId: 'ox',
  wallSignOnGround: true,
} as const
