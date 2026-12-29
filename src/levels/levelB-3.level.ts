// Level B-3 "The Clockmaker's Yard" — the third level of the hidden bonus world, The Thirteenth
// Hour, in the set `BONUS WORLD`. It is the accepted room `?level=test-b-3` as a level: the same
// map, Echo Goggles, momentum Echo, belts, saws, Dream-Eater, gates, signs and rules, with its
// catalogue entry, its medal table and its tests. The room module is the single source of the map;
// what each step is and why its measures are what they are stands there. The room and its
// `?level=test-b-3` link stay exactly as they were.
import { TILE } from '../physics/constants.ts'
import { LEVEL_META as ROOM_META, LEVEL_ROWS as ROOM_ROWS } from './test/test-b-3.level.ts'

/** The level's id: the bonus world's third tile on the map and in the level selection. */
export const LEVEL_B_3_ID = 'B-3'

/** The rows the catalogue loads: the room's own rows, never copied. */
export const LEVEL_ROWS: readonly string[] = ROOM_ROWS
export const LEVEL_B_3_ROWS = LEVEL_ROWS

/** The five flags' columns, one at the end of each step but the last. */
export const LEVEL_B_3_FLAG_COLS: readonly number[] = [28, 55, 81, 107, 128]

/** Where the level's sections end, in x pixels: at each flag. */
export const LEVEL_B_3_SECTION_BOUNDS: readonly number[] = LEVEL_B_3_FLAG_COLS.map((col) => col * TILE)

/** The spot the tile view's thumbnail is framed on: the trough crossing on the Echo in step 3. */
export const LEVEL_B_3_HERO = { x: 70 * TILE, y: 15 * TILE } as const

/** Catalogue metadata: the level's id, the name the tile view draws and the set it is grouped under. */
export const LEVEL_META = {
  id: LEVEL_B_3_ID,
  name: "THE CLOCKMAKER'S YARD",
  set: 'BONUS WORLD',
  role: ROOM_META.role,
  echoes: ROOM_META.echoes,
  hero: LEVEL_B_3_HERO,
  sectionBounds: LEVEL_B_3_SECTION_BOUNDS,
  artKit: ROOM_META.artKit,
  music: ROOM_META.music,
  goggles: ROOM_META.goggles,
  echoMomentum: ROOM_META.echoMomentum,
  echoStillBelowPxF: ROOM_META.echoStillBelowPxF,
  wholeGhostPresses: ROOM_META.wholeGhostPresses,
  wallSignOnGround: ROOM_META.wallSignOnGround,
  gateFlashOnPress: ROOM_META.gateFlashOnPress,
  echoSpeedLines: ROOM_META.echoSpeedLines,
  sawWarningOutline: ROOM_META.sawWarningOutline,
  cableEdge: ROOM_META.cableEdge,
  gateCues: ROOM_META.gateCues,
  looks: ROOM_META.looks,
  signs: ROOM_META.signs,
} as const
