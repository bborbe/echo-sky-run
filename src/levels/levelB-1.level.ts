// Level B-1 "The Bell Stair" — the first level of the hidden bonus world, The Thirteenth Hour, in
// the set `BONUS WORLD`. It is the accepted room `?level=test-b-1` as a level: the same map, lamps,
// plates, looks, glass cases and rules, with its catalogue entry, its medal table and its tests. The
// room module is the single source of the map; what each room is and why its measures are what they
// are stands there. The room and its `?level=test-b-1` link stay exactly as they were.
import { TILE } from '../physics/constants.ts'
import { LEVEL_META as ROOM_META, LEVEL_ROWS as ROOM_ROWS } from './test/test-b-1.level.ts'

/** The level's id: the bonus world's first tile on the map and in the level selection. */
export const LEVEL_B_1_ID = 'B-1'

/** The rows the catalogue loads: the room's own rows, never copied. */
export const LEVEL_ROWS: readonly string[] = ROOM_ROWS
export const LEVEL_B_1_ROWS = LEVEL_ROWS

/** The six flags' columns, one at the end of each room but the last. */
export const LEVEL_B_1_FLAG_COLS: readonly number[] = [28, 50, 75, 102, 128, 161]

/** Where the level's sections end, in x pixels: at each flag. */
export const LEVEL_B_1_SECTION_BOUNDS: readonly number[] = LEVEL_B_1_FLAG_COLS.map((col) => col * TILE)

/** The spot the tile view's thumbnail is framed on: the last room's chain across to the bell ledge. */
export const LEVEL_B_1_HERO = { x: 180 * TILE, y: 11 * TILE } as const

/** Catalogue metadata: the level's id, the name the tile view draws and the set it is grouped under. */
export const LEVEL_META = {
  id: LEVEL_B_1_ID,
  name: 'THE BELL STAIR',
  set: 'BONUS WORLD',
  role: ROOM_META.role,
  hero: LEVEL_B_1_HERO,
  sectionBounds: LEVEL_B_1_SECTION_BOUNDS,
  artKit: ROOM_META.artKit,
  music: ROOM_META.music,
  echoes: ROOM_META.echoes,
  echoRooms: ROOM_META.echoRooms,
  plates: ROOM_META.plates,
  looks: ROOM_META.looks,
  glassCases: ROOM_META.glassCases,
  wallSignOnGround: ROOM_META.wallSignOnGround,
  doorRattle: ROOM_META.doorRattle,
  lampHint: ROOM_META.lampHint,
  beetleWaitWide: ROOM_META.beetleWaitWide,
  gateCues: ROOM_META.gateCues,
  gateFlashOnPress: ROOM_META.gateFlashOnPress,
  returnPuff: ROOM_META.returnPuff,
  retryHint: ROOM_META.retryHint,
} as const
