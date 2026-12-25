// Level 5-3 "THE PENDULUM", World 5's third level. It is the accepted room `?level=test-5-3` as a level: the same map,
// lamps, signs and rules, in World 5's look, with its catalogue entry, its medal table, its routes, its replay and its
// tests. The room module is the single source of the map; what each room is and why its measures are what they are
// stands there.
//
//   0 step 1 Taken along: the pendulum carries the ghost through the fence and Pip warps after it.
//   1 step 2 The watchman: one ghost holds the Chaser at the wrong end of his hall and is the way back up.
//   2 step 3 Get hit: the smooth bob throws Pip up; the ghost is left at the top of the flight.
//   3 3b part 1: the bob throws Pip through the window; the seed opens the gate for good.
//   4 3b part 2: the ghost is carried over the fence, and Pip warps to it.
//   5 step 4 It goes first: the ghost goes up the wind; two ways, warp or ride.
//   6 4b One beat: the ghost above the deck lures the Chaser, then the bob throws Pip up.
//   7 step 5 The shaft (the moment): two ghosts in one breath, the wind carries the last one up.
import { TILE } from '../physics/constants.ts'
import type { CrownKit, HallWindow } from './art-kit.ts'
import { LEVEL_META as ROOM_META, LEVEL_ROWS as ROOM_ROWS, ROOM_5_3_COLS as C } from './test/test-5-3.level.ts'

/** The rows the catalogue loads: the room's own rows, never copied. */
export const LEVEL_ROWS: readonly string[] = ROOM_ROWS
export const LEVEL_5_3_ROWS = LEVEL_ROWS

/** The seven flags' columns, one at the end of each room but the last. */
export const FLAG_COLS: readonly number[] = [
  C.checkpoint0.col,
  C.checkpoint1.col,
  C.checkpoint2.col,
  C.flag3bLeft.col,
  C.checkpoint3b.col,
  C.checkpoint4.col,
  C.checkpoint4b.col,
]

/** Where the level's sections end, in x pixels: at each flag. */
export const LEVEL_5_3_SECTION_BOUNDS: readonly number[] = FLAG_COLS.map((col) => col * TILE)

/**
 * The 3b left-chamber flag's bound records on the flag's claim, not the first x crossing: Pip crosses its
 * column on the roof above before he is thrown into the chamber where the flag is claimed.
 */
export const LEVEL_5_3_SECTION_CLAIM_BOUNDS: readonly number[] = [C.flag3bLeft.col * TILE]

/** The spot the tile view's thumbnail is framed on: the shaft, where the last ghost rides the wind to the light. */
export const LEVEL_5_3_HERO = { x: (C.bank5Last - 3) * TILE, y: C.bank5Row * TILE } as const

/** A window of a hall: tall, arched, its sill over the floor. */
const arch = (col: number, row: number, tiles: number, height: number): HallWindow => ({ col, row, tiles, height, arch: true })

/**
 * The palace of time over the clouds. The level runs along its terraces and goes inside where the map has a roof: the
 * two chambers of 3b, step 4's chamber and shaft with its tunnel, 4b's hall under the deck, and the last shaft's bank.
 */
const ART_KIT: CrownKit = {
  name: 'crown-of-hours',
  horizon: { sink: 0.06 },
  halls: [
    // Step 4's chamber: a pillar ends the wall at its open left side (the corridor), and the window sits on it.
    {
      fromCol: C.chamber4First, toCol: C.chamber4Last, fromRow: 41, toRow: 49,
      posts: [C.chamber4First + 0.4],
      windows: [arch(C.chamber4First + 1.2, 42, 2.4, 4.4)],
    },
    // The shaft and the tunnel, and the tunnel's back wall runs on behind 4b's deck to the fence at col 136,
    // where the solid fence pillar ends it; the piece under the deck (cols 127..135) comes with it.
    {
      fromCol: C.shaftFirst, toCol: C.deck4bLast - 1, fromRow: C.shaftRowFirst, toRow: 49,
      cornice: true,
    },
    // The under-deck hall's last tile: a pillar under the deck ends it at its open side to the strip.
    {
      fromCol: C.deck4bLast, toCol: C.deck4bLast, fromRow: 40, toRow: 43,
      posts: [C.deck4bLast + 0.4],
    },
  ],
  decor: [
    { kind: 'hourglass', col: 5.5, floorRow: 48 },
    { kind: 'hourglass', col: 30.5, floorRow: 48 },
    { kind: 'hourglass', col: 49.5, floorRow: 48 },
    { kind: 'hourglass', col: 113.5, floorRow: 50 },
    { kind: 'hourglass', col: 166.5, floorRow: 34 },
    { kind: 'hourglass', col: 172.5, floorRow: 34 },
    { kind: 'clock', col: 190, row: 8.4, reach: 22 },
    { kind: 'banner', col: 181.2, row: 6.2, height: 44 },
    { kind: 'banner', col: 186.8, row: 6.2, height: 44 },
    { kind: 'plaque', col: 159, row: 31.8 },
  ],
  // Step 4's flag stands beside the lamp at col 112: drawn 8 px left so its cloth clears the lamp; the
  // checkpoint still claims on its own column (110).
  flagDx: [{ col: C.checkpoint3b.col, dx: -8 }],
}

/** Catalogue metadata: the level's id, the name the tile view draws and the set it is grouped under. */
export const LEVEL_META = {
  id: '5-3',
  name: ROOM_META.name,
  set: 'WORLD 5',
  role: 'develop',
  hero: LEVEL_5_3_HERO,
  sectionBounds: LEVEL_5_3_SECTION_BOUNDS,
  sectionClaimBounds: LEVEL_5_3_SECTION_CLAIM_BOUNDS,
  warp: true,
  openings: ROOM_META.openings,
  smoothPendulums: ROOM_META.smoothPendulums,
  throwStrips: ROOM_META.throwStrips,
  updrafts: ROOM_META.updrafts,
  lureCue: ROOM_META.lureCue,
  wells: ROOM_META.wells,
  looks: ROOM_META.looks,
  echoRooms: ROOM_META.echoRooms,
  // The usual refusal picture and sound beside a wall: a grounded press at the ledge wall shows the wall sign.
  wallSignOnGround: true,
  music: 'world-5',
  artKit: ART_KIT,
} as const
