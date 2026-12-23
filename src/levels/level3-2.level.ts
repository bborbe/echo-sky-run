// Level 3-2 "CLOSING TIME": five steps left to right, each with a question of its own. It is the accepted
// room `?level=test-closing-time` as a shipped level: the same rows, the same doors, bats and wall, and
// the same look and sound, with its catalogue entry, its medal table, its routes, its replay and its
// tests. The room module is the single source of the rows and the rules; this module only gives them a
// shipped id, a name, a set and the level's own bounds.
//
//   1  switch and door close together: the switch starts a clock. On foot is enough.
//   2  the switch lies down a one-tile hole beside the door, too deep to climb back: the ghost has to be
//      left beside the door before Pip goes. The way back on foot goes round by a long passage and stairs.
//   3  a Glow-Bat hangs in front of a low wall, in the way of the jump, and there is no door: the ghost
//      is bait, left where Pip is not. Before it, a first look: the way on is a ledge seven rows up on the
//      left, so the ghost is left in the shaft as a step.
//   4  a wall of crystal sweeps back and forth along a ledge: the ghost is left in its path, and once it
//      has gone over the ghost, Pip warps to the other side.
//   5  the switch hangs over a bottomless drop at the far end of a long run: leap for it and warp back
//      before the fall ends.
import { TILE } from '../physics/constants.ts'
import { CLOSING, FLOOR_ROW, LEVEL_META as ROOM_META, LEVEL_ROWS as ROOM_ROWS, SIGN_TEXT } from './test/test-closing-time.level.ts'

/** The rows the catalogue loads: the room's own rows, never copied, so the two cannot drift apart. */
export const LEVEL_ROWS: readonly string[] = ROOM_ROWS
export const LEVEL_3_2_ROWS = LEVEL_ROWS

/** The room's places and sign line are the level's own. */
export { CLOSING, FLOOR_ROW, SIGN_TEXT }

/** The five steps' ends, in x pixels: past door 1, past door 2, past the bat's tunnel, past the wall's ledge. */
export const LEVEL_3_2_SECTION_BOUNDS: readonly number[] = [
  (CLOSING.door1 + 4) * TILE,
  (CLOSING.door2 + 4) * TILE,
  CLOSING.checkpoint4 * TILE,
  (CLOSING.ledgeLast + 1) * TILE,
]

/** The spot the tile view's thumbnail is framed on: the sweeping crystal wall and the coin above its track. */
export const LEVEL_3_2_HERO = { x: (CLOSING.coinWall + 0.5) * TILE, y: CLOSING.ledgeRow * TILE } as const

/** Catalogue metadata: the level's id, the name the tile view draws and the set it is grouped under. */
export const LEVEL_META = {
  id: '3-2',
  name: 'CLOSING TIME',
  set: 'WORLD 3',
  role: 'develop',
  hero: LEVEL_3_2_HERO,
  sectionBounds: LEVEL_3_2_SECTION_BOUNDS,
  hint: SIGN_TEXT,
  signText: true,
  warp: true,
  oneEcho: true,
  artKit: ROOM_META.artKit,
  music: 'world-3',
  // Door 2 is what the line is about: through it, the text goes (at the Glow-Bat the ghost is bait).
  hintGoneAtCol: ROOM_META.hintGoneAtCol,
  // And a ghost that stands there has done what it says.
  hintGoneAtGhost: ROOM_META.hintGoneAtGhost,
} as const
