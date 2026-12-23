// Level 3-3 "REFLECTIONS": five steps left to right, each with a question of its own. It is the accepted
// room `?level=test-reflections` as a shipped level: the same rows, the same Mirror-Slimes, plates, gates
// and Chaser-Bot, and the same look and sound, with its catalogue entry, its medal table, its routes, its
// replay and its tests. The room module is the single source of the rows and the rules; this module only
// gives them a shipped id, a name, a set and the level's own bounds.
//
//   1  a pit with a glow seed, the slime in a niche beside it: he can warp out, and it leaps to where he
//      was. The niche is also a way out without a ghost.
//   2  a tunnel stopped up by two slimes, one over the other. He leaves his ghost before it, walks off and
//      warps back: they leap to the far side of the pit, and he goes on through where they were.
//   3  a slime at home on a plate, in the middle of a bridge, holds the gate right under it open. The way
//      goes over the slime, down at the bridge's end and back under it. Stomped, it lets the gate shut for
//      three seconds.
//   4  a Chaser-Bot keeps over Pip's head, and the only way up is a shaft into its lane. It walks straight
//      over while he has to go under a pillar and climb, so in ordinary play it is there first, but it
//      stays over the ghost he leaves at the lane's other end. Keys right to the frame get by without one
//      (`reflections-guard.ts`).
//   5  a plate, and its gate up on the right. A ladder leads round to it, or a ghost in the open shaft, and
//      from there it is a short drop back to the plate: he leaves his ghost by the gate, warps off the
//      plate, and the slime takes his place on it. Its home is a cell in the rock over the plate, where
//      nobody meets it.
import { TILE } from '../physics/constants.ts'
import { LEVEL_META as ROOM_META, LEVEL_ROWS as ROOM_ROWS, REFLECTIONS, SIGN_TEXT } from './test/test-reflections.level.ts'

/** The rows the catalogue loads: the room's own rows, never copied, so the two cannot drift apart. */
export const LEVEL_ROWS: readonly string[] = ROOM_ROWS
export const LEVEL_3_3_ROWS = LEVEL_ROWS

/** The room's places, its wells and plates, and its sign line are the level's own. */
export { REFLECTIONS, SIGN_TEXT }
export const WELLS = ROOM_META.wells
export const PLATES = ROOM_META.plates

/** The five steps' ends, in x pixels: past the first gate, past the tunnel, past the lower corridor, past the guard's way out. */
export const LEVEL_3_3_SECTION_BOUNDS: readonly number[] = [
  (REFLECTIONS.gate1.col + 1) * TILE,
  REFLECTIONS.out2 * TILE,
  (REFLECTIONS.downLast + 1) * TILE,
  REFLECTIONS.entry5 * TILE,
]

/** The spot the tile view's thumbnail is framed on: the Chaser-Bot's lane and the shaft beside it. */
export const LEVEL_3_3_HERO = { x: (REFLECTIONS.shaft4 + 0.5) * TILE, y: REFLECTIONS.laneRow4 * TILE } as const

/** Catalogue metadata: the level's id, the name the tile view draws and the set it is grouped under. */
export const LEVEL_META = {
  id: '3-3',
  name: 'REFLECTIONS',
  set: 'WORLD 3',
  role: 'twist',
  hero: LEVEL_3_3_HERO,
  sectionBounds: LEVEL_3_3_SECTION_BOUNDS,
  hint: SIGN_TEXT,
  signText: true,
  warp: true,
  oneEcho: true,
  wells: WELLS,
  plates: PLATES,
  artKit: ROOM_META.artKit,
  music: ROOM_META.music,
  // The line belongs to step 1.
  hintGoneAtCol: ROOM_META.hintGoneAtCol,
} as const
