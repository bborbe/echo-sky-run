// Level 5-2 "MINUTE HAND", World 5's second level. It is the accepted room `?level=test-5-2` as a level: the same map,
// lamps, signs and rules, in World 5's look, with its catalogue entry, its medal table, its routes, its replay and its
// tests. The room module is the single source of the map; what each room is and why its measures are what they are
// stands there.
//
//   0 the shadow: a ghost left over the plate holds the Royal Chaser still under the grating and the gate opens.
//   1b as slow as my ghost: a slow ghost carries Pip over the 14-tile pit while the Chaser crawls along under it.
//   1 keep it lit (the crossing): two moving containers, no lamp and no ghost — the way there.
//   1b keep it lit (the far bank): the lamp gives the tunnel's ghost, the hanging plate holds the gate behind the beetle.
//   2b the bait is me: the lift sinks under the Chaser, and the ghost is the step up to the exit ledge.
//   3 to the wall: the fast ghost rides the 16-tile pit past the Hook-Gull and springs onto the wall.
//   4 minute hand (the ride): the shoulder's ghost carries Pip over the pit and the lane to the island.
//   4 minute hand (the throw): the island's ghost is thrown left to draw the Chaser off the exit.
import { TILE } from '../physics/constants.ts'
import type { CrownKit, HallWindow } from './art-kit.ts'
import { LEVEL_META as ROOM_META, LEVEL_ROWS as ROOM_ROWS, ROOM_5_2_COLS as C } from './test/test-5-2.level.ts'

/** The rows the catalogue loads: the room's own rows, never copied. */
export const LEVEL_ROWS: readonly string[] = ROOM_ROWS
export const LEVEL_5_2_ROWS = LEVEL_ROWS

/** The seven flags' columns, one at the end of each room but the last. */
export const FLAG_COLS: readonly number[] = [
  C.checkpoint0.col,
  C.checkpoint1b.col,
  C.checkpoint2a.col,
  C.checkpoint2b.col,
  C.checkpoint2bEnd.col,
  C.checkpoint3.col,
  C.checkpoint4.col,
]

/** Where the level's sections end, in x pixels: at each flag. */
export const LEVEL_5_2_SECTION_BOUNDS: readonly number[] = FLAG_COLS.map((col) => col * TILE)

/** The spot the tile view's thumbnail is framed on: the island, where the ride ends and the throw begins. */
export const LEVEL_5_2_HERO = { x: (C.islandFirst + 2) * TILE, y: 13 * TILE } as const

/** A window of a hall: tall, arched, its sill over the floor. */
const arch = (col: number, row: number, tiles: number, height: number): HallWindow => ({ col, row, tiles, height, arch: true })

/**
 * The palace of time over the clouds. The level runs along its terraces and goes inside where the map has a roof: the
 * corridor past 1b's flag, the gate chamber behind the beetle's tunnel, the lane under 2b's deck, the lane under the
 * island and the corridor to the goal.
 */
const ART_KIT: CrownKit = {
  name: 'crown-of-hours',
  horizon: { sink: 0.06 },
  // The picture board hangs 48 px above its cell (drawing only: the sign cell at col 122, row 20 stays where it
  // is), so its frame is clear of the lamp's crown at col 121 and of Pip reading at the tile; hung, it stands on
  // no legs, and its hooks carry two thin chains up out of the picture.
  boardDy: [{ col: C.board.col, dy: 48 }],
  halls: [
    { fromCol: C.exitStep, toCol: C.wall1bLast, fromRow: 19, toRow: 20 },
    {
      fromCol: C.chamberFirst, toCol: C.gate2.col, fromRow: 16, toRow: 20,
      windows: [arch(C.chamberFirst + 1.4, 16.4, 2, 3.4)],
    },
    {
      fromCol: C.lane2bFirst, toCol: C.wall2b, fromRow: 18, toRow: 22,
      posts: [C.lane2bFirst + 0.6, C.wall2b - 0.4],
      windows: [arch(C.lane2bFirst + 4.2, 19.4, 2.4, 2.8), arch(C.lane2bFirst + 14.2, 19.4, 2.4, 2.8)],
    },
    { fromCol: C.islandFirst, toCol: C.islandLast, fromRow: 17, toRow: 19 },
    { fromCol: C.wall4, toCol: C.rightWall - 1, fromRow: 17, toRow: 18 },
  ],
  decor: [
    { kind: 'hourglass', col: 28.5, floorRow: 18 },
    { kind: 'hourglass', col: 38.5, floorRow: 18 },
    { kind: 'hourglass', col: 86.5, floorRow: 21 },
    // On the dock: the far bank's 122.5 is where the beetle's picture board stands.
    { kind: 'hourglass', col: 89.2, floorRow: 21 },
    { kind: 'hourglass', col: 154.5, floorRow: 23 },
    { kind: 'hourglass', col: 177.5, floorRow: 17 },
    { kind: 'hourglass', col: 190.5, floorRow: 21 },
    { kind: 'hourglass', col: 211.5, floorRow: 15 },
    { kind: 'hourglass', col: 226.5, floorRow: 15 },
    { kind: 'hourglass', col: 257.5, floorRow: 15 },
    { kind: 'clock', col: 258, row: 4.4, reach: 22 },
    { kind: 'banner', col: 156.6, row: 18.2, height: 44 },
    { kind: 'banner', col: 161.2, row: 18.2, height: 44 },
    { kind: 'plaque', col: 131, row: 17.8 },
    { kind: 'plaque', col: 75, row: 19.8 },
  ],
}

/** Catalogue metadata: the level's id, the name the tile view draws and the set it is grouped under. */
export const LEVEL_META = {
  id: '5-2',
  name: ROOM_META.name,
  set: 'WORLD 5',
  role: 'develop',
  hero: LEVEL_5_2_HERO,
  sectionBounds: LEVEL_5_2_SECTION_BOUNDS,
  hint: ROOM_META.hint,
  hintGoneAtCol: ROOM_META.hintGoneAtCol,
  hintGoneBeforeCol: ROOM_META.hintGoneBeforeCol,
  // The line speaks of the tunnel's Royal Beetle: it goes down when the beetle is dead.
  hintGoneAtEnemy: ROOM_META.hintGoneAtEnemy,
  signText: true,
  echoMomentum: ROOM_META.echoMomentum,
  echoByRunKey: ROOM_META.echoByRunKey,
  gullGuards: ROOM_META.gullGuards,
  cargo: ROOM_META.cargo,
  plates: ROOM_META.plates,
  looks: ROOM_META.looks,
  echoRooms: ROOM_META.echoRooms,
  music: 'world-5',
  artKit: ART_KIT,
} as const
