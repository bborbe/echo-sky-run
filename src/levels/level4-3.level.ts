// Level 4-3 "ASSEMBLY REQUIRED". In 4-1 the wind moved the Echo and in 4-2 the water; here belts do, and they take it
// where Pip does not fit. It is the accepted room `?level=test-4-3` as a level: the same map, block, look and music, with
// its catalogue entry, its medal table, its routes, its replay and its tests. The room module is the single source of the
// map, the block and the kit, so the two cannot drift apart; what each step is and why its measures are what they are
// stands there.
//
//   1. a belt over three dips: an Echo left over it is pulled along, with him on it. The first coin hangs over the ride.
//   2. a belt that runs against him, up to a ledge.
//   3. a saw in the floor of a low corridor: wait, and walk through while it is in.
//   4. calm ground with a flag, from where he watches the lift at work.
//   5. the lift and an Echo together reach a ledge. The second coin hangs on the lift's other side.
//   5b. a belt that feeds a draft: it takes the Echo into wind that hangs in the air, and the wind lifts it up to a bank.
//   6. a slit that only the Echo fits through. He hops over the block above it, the Echo comes out behind it, rests in the
//      open and is the step up to the exit. The third coin hangs over the exit.
//   7. a ride over a deep pit to a wall. On the resting Echo he waits for the saw on its top, and hops over the slot.
import { TILE } from '../physics/constants.ts'
import { BLOCK, BLOCK_ROW, LEVEL_META as ROOM_META, LEVEL_ROWS as ROOM_ROWS } from './test/test-4-3.level.ts'

/** The rows the catalogue loads: the room's own rows, never copied. */
export const LEVEL_ROWS: readonly string[] = ROOM_ROWS
export const LEVEL_4_3_ROWS = LEVEL_ROWS

/** The flags' columns: before the saw, before the lift, before the slit and before the pit. */
export const FLAG_COLS: readonly number[] = [35, 60, 102, 128]

/** Where the level's sections end, in x pixels: at each flag. */
export const LEVEL_4_3_SECTION_BOUNDS: readonly number[] = FLAG_COLS.map((col) => col * TILE)

/** The spot the tile view's thumbnail is framed on: the block over the slit. */
export const LEVEL_4_3_HERO = { x: (BLOCK[0] + 1) * TILE, y: (BLOCK_ROW + 2) * TILE } as const

/**
 * Catalogue metadata: the level's id, the name the tile view draws and the set it is grouped under. Its Echo is the
 * plain one: World 4 is about what moves it.
 */
export const LEVEL_META = {
  id: '4-3',
  name: 'ASSEMBLY REQUIRED',
  set: 'WORLD 4',
  role: 'twist',
  hero: LEVEL_4_3_HERO,
  sectionBounds: LEVEL_4_3_SECTION_BOUNDS,
  hint: ROOM_META.hint,
  signText: true,
  cargo: ROOM_META.cargo,
  // What the level takes from earlier worlds, and the forces on its map: `world4.test.ts` takes each away in turn.
  combines: ['platform'],
  forces: ['conveyor', 'updraft', 'saw-blade'],
  music: ROOM_META.music,
  artKit: ROOM_META.artKit,
} as const
