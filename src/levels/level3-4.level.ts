// Level 3-4 "SHATTERED CATHEDRAL": World 3's twist, the last level before its boss 3-B. It is the accepted
// room `?level=test-cathedral` as a shipped level: the same rows, the same two pistons, moving wall with
// its Mirror-Slime, two Glow-Bats before a door and last switch-started door, and the same look and sound,
// with its catalogue entry, its medal table, its routes, its replay and its tests. The room module is the
// single source of the rows and the rules; this module only gives them a shipped id, a name, a set and
// the level's own bounds.
//
//   1  two pistons up a tower, half a cycle apart: ride the first, jump to the second while it is low. No
//      warp. With a full meter a jump right after a warp gets up there without them: a known way.
//   2  a moving wall in a low lane, and a Mirror-Slime in the gap behind it. Leave the ghost at the lane's
//      right end, wait in the pocket until the wall has gone over it, and warp: the same warp takes him
//      past the wall and pulls the slime out of the gap.
//   3  two Glow-Bats, one over the other, hang before the only door, three rows up. One ghost out in the
//      room draws both down; wait right under them and jump into the gap they leave, before they are back.
//   4  the cathedral door: ghost before the shutters, down the hole to the switch, back when the bat has
//      struck. The step is not proven: keys right to the frame pass it without ghost or warp
//      (`cathedral-door.ts`).
import { TILE } from '../physics/constants.ts'
import { CATHEDRAL, LEVEL_META as ROOM_META, LEVEL_ROWS as ROOM_ROWS } from './test/test-cathedral.level.ts'

/** The rows the catalogue loads: the room's own rows, never copied, so the two cannot drift apart. */
export const LEVEL_ROWS: readonly string[] = ROOM_ROWS
export const LEVEL_3_4_ROWS = LEVEL_ROWS

/** The room's places are the level's own. */
export { CATHEDRAL }

/** The four steps' ends, in x pixels: past the tower's corridor, past the wall's lane, past the two bats' room. */
export const LEVEL_3_4_SECTION_BOUNDS: readonly number[] = [
  (CATHEDRAL.towerLast + 1) * TILE,
  CATHEDRAL.roomFirst * TILE,
  (CATHEDRAL.roomLast + 1) * TILE,
]

/** The spot the tile view's thumbnail is framed on: the cathedral's last door and the hall before it. */
export const LEVEL_3_4_HERO = { x: (CATHEDRAL.door + 0.5) * TILE, y: CATHEDRAL.hallFloor * TILE } as const

/** Catalogue metadata: the level's id, the name the tile view draws and the set it is grouped under. */
export const LEVEL_META = {
  id: '3-4',
  name: 'SHATTERED CATHEDRAL',
  set: 'WORLD 3',
  role: 'twist',
  hero: LEVEL_3_4_HERO,
  sectionBounds: LEVEL_3_4_SECTION_BOUNDS,
  warp: ROOM_META.warp,
  oneEcho: ROOM_META.oneEcho,
  artKit: ROOM_META.artKit,
  music: ROOM_META.music,
} as const
