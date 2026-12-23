// Level 3-1 "LEAVE A LIGHT": the whole level runs left to right along the rim of the cave, and the wells hang
// below the path, each deeper than the last. It is the accepted room `?level=test-leave-a-light` as a shipped
// level: the same rows, the same wells and the same look and sound, with its catalogue entry, its medal table,
// its routes, its replay and its tests. The room module is the single source of the rows and the rules; this
// module only gives them a shipped id, a name, a set and the level's own bounds.
//
//   0  a step six rows high: the Echo platform is back, and the first ghost brings the rope. A long walk along
//      the top follows, so the first ghost has faded before the pit, and the sign at its end says to leave a
//      ghost before the drop.
//   1  a shallow pit with Relic Coin 1 on the way.
//   2  a shallow well with slow light: a glow seed on the floor, a gate over the hole, and a chimney of
//      one-way slabs as the way out on foot.
//   3  a Spike-Beetle stretch with no well: a wide bed for an Echo used as a stepping stone, then a narrower
//      one cleared by a plain jump; Relic Coin 3 on the ledge above.
//   4  a deeper well with a glow seed: the warp saves about 10 s, and the way on foot always works.
//   5  the deep well, 20 rows: Relic Coin 2 at the bottom, light waking under the floor, warp back, and a
//      short run to the flag.
//
// Every gate stays open once its coin or glow seed is taken.
import { TILE } from '../physics/constants.ts'
import { CELLS, FLOOR_ROW, LEVEL_META as ROOM_META, LEVEL_ROWS as ROOM_ROWS, SIGN_TEXT, WELLS } from './test/test-leave-a-light.level.ts'

/** The rows the catalogue loads: the room's own rows, never copied, so the two cannot drift apart. */
export const LEVEL_ROWS: readonly string[] = ROOM_ROWS
export const LEVEL_3_1_ROWS = LEVEL_ROWS

/** The wells, the sign's line and the cave's look are the room's own. */
export { CELLS, FLOOR_ROW, SIGN_TEXT, WELLS }

/** The six steps' ends, in x pixels: the walk, each of the four wells, and the beetle stretch. */
export const LEVEL_3_1_SECTION_BOUNDS: readonly number[] = [
  CELLS[0].first * TILE,
  CELLS[0].pathEnd * TILE,
  CELLS[1].pathEnd * TILE,
  CELLS[2].first * TILE,
  CELLS[2].pathEnd * TILE,
  CELLS[3].pathEnd * TILE,
]

/** The spot the tile view's thumbnail is framed on: the deep well and the light waking under its floor. */
export const LEVEL_3_1_HERO = { x: (CELLS[3].lamp + 0.5) * TILE, y: (FLOOR_ROW + 8) * TILE } as const

/** Catalogue metadata: the level's id, the name the tile view draws and the set it is grouped under. */
export const LEVEL_META = {
  id: '3-1',
  name: 'LEAVE A LIGHT',
  set: 'WORLD 3',
  role: 'intro',
  hero: LEVEL_3_1_HERO,
  sectionBounds: LEVEL_3_1_SECTION_BOUNDS,
  hint: SIGN_TEXT,
  signText: true,
  warp: true,
  oneEcho: true,
  wells: WELLS,
  artKit: ROOM_META.artKit,
  music: 'world-3',
} as const
