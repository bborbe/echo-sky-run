// Level B-4 "The Thirteenth Hour" — the fourth level of the hidden bonus world, The Thirteenth
// Hour, in the set `BONUS WORLD`. It is the accepted room `?level=test-b-4` as a level: the same
// map, blades, belts, shaft, gates, plates, signs and rules, with its catalogue entry, its medal
// table and its tests. The room module is the single source of the map; what each step is and why
// its measures are what they are stands there. The room and its `?level=test-b-4` link stay
// exactly as they were.
import { TILE } from '../physics/constants.ts'
import { LEVEL_META as ROOM_META, LEVEL_ROWS as ROOM_ROWS } from './test/test-b-4.level.ts'

/** The level's id: the bonus world's fourth tile on the map and in the level selection. */
export const LEVEL_B_4_ID = 'B-4'

/** The rows the catalogue loads: the room's own rows, never copied. */
export const LEVEL_ROWS: readonly string[] = ROOM_ROWS
export const LEVEL_B_4_ROWS = LEVEL_ROWS

/** The five flags' columns, one at the end of each step but the last. */
export const LEVEL_B_4_FLAG_COLS: readonly number[] = [43, 68, 85, 105, 134]

/** Where the level's sections end, in x pixels: at each flag. */
export const LEVEL_B_4_SECTION_BOUNDS: readonly number[] = LEVEL_B_4_FLAG_COLS.map((col) => col * TILE)

/** The spot the tile view's thumbnail is framed on: the wind shaft and its teeth in step 3. */
export const LEVEL_B_4_HERO = { x: 92 * TILE, y: 11 * TILE } as const

/** Catalogue metadata: the level's id, the name the tile view draws and the set it is grouped under. */
export const LEVEL_META = {
  id: LEVEL_B_4_ID,
  name: 'THE THIRTEENTH HOUR',
  set: 'BONUS WORLD',
  role: ROOM_META.role,
  echoes: ROOM_META.echoes,
  hero: LEVEL_B_4_HERO,
  sectionBounds: LEVEL_B_4_SECTION_BOUNDS,
  artKit: ROOM_META.artKit,
  music: ROOM_META.music,
  warp: ROOM_META.warp,
  wallSignOnGround: ROOM_META.wallSignOnGround,
  shutGateRefusesEcho: ROOM_META.shutGateRefusesEcho,
  pairedLatch: ROOM_META.pairedLatch,
  gearHoleNoRoom: ROOM_META.gearHoleNoRoom,
  plates: ROOM_META.plates,
  signs: ROOM_META.signs,
  looks: ROOM_META.looks,
  gateCues: ROOM_META.gateCues,
  roomPictures: ROOM_META.roomPictures,
  holeLamps: ROOM_META.holeLamps,
  sawWarningOutline: ROOM_META.sawWarningOutline,
  cableEdge: ROOM_META.cableEdge,
} as const
