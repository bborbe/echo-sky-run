// Level B-2 "The Sleeping Fountain" — the second level of the hidden bonus world, The Thirteenth
// Hour, in the set `BONUS WORLD`. It is the accepted room `?level=test-b-2` as a level: the same
// map, Echo Goggles, streams, signs and rules, with its catalogue entry, its medal table and its
// tests. The room module is the single source of the map; what each step is and why its measures are
// what they are stands there. The room and its `?level=test-b-2` link stay exactly as they were.
import { TILE } from '../physics/constants.ts'
import { LEVEL_META as ROOM_META, LEVEL_ROWS as ROOM_ROWS } from './test/test-b-2.level.ts'

/** The level's id: the bonus world's second tile on the map and in the level selection. */
export const LEVEL_B_2_ID = 'B-2'

/** The rows the catalogue loads: the room's own rows, never copied. */
export const LEVEL_ROWS: readonly string[] = ROOM_ROWS
export const LEVEL_B_2_ROWS = LEVEL_ROWS

/** The six flags' columns, one at the end of each room but the last. */
export const LEVEL_B_2_FLAG_COLS: readonly number[] = [29, 56, 85, 117, 147, 178]

/** Where the level's sections end, in x pixels: at each flag. */
export const LEVEL_B_2_SECTION_BOUNDS: readonly number[] = LEVEL_B_2_FLAG_COLS.map((col) => col * TILE)

/** The spot the tile view's thumbnail is framed on: the pool across the middle of the moment's step. */
export const LEVEL_B_2_HERO = { x: 70 * TILE, y: 13 * TILE } as const

/** Catalogue metadata: the level's id, the name the tile view draws and the set it is grouped under. */
export const LEVEL_META = {
  id: LEVEL_B_2_ID,
  name: 'THE SLEEPING FOUNTAIN',
  set: 'BONUS WORLD',
  role: ROOM_META.role,
  hero: LEVEL_B_2_HERO,
  sectionBounds: LEVEL_B_2_SECTION_BOUNDS,
  artKit: ROOM_META.artKit,
  music: ROOM_META.music,
  echoes: ROOM_META.echoes,
  goggles: ROOM_META.goggles,
  gateCues: ROOM_META.gateCues,
  gateFlashOnPress: ROOM_META.gateFlashOnPress,
  wholeGhostPresses: ROOM_META.wholeGhostPresses,
  wallSignOnGround: ROOM_META.wallSignOnGround,
  looks: ROOM_META.looks,
  signs: ROOM_META.signs,
} as const
