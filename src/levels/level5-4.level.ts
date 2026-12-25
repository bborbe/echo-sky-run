// Level 5-4 "THE ELEVENTH HOUR", World 5's fourth level, before the boss. It is the accepted room `?level=test-5-4` as a
// level: the same map, lamps, signs and rules, in World 5's look, with its catalogue entry, its medal table, its
// routes, its replay and its tests. The room module is the single source of the map; what each room is and why its
// measures are what they are stands there.
//
//   0 step 1 The wheel: the ghost is a step across the pit past the turning wheel, the beetle on the pillar only
//     falls while the lamp burns.
//   1 step 2 After him: the ghost runs ahead to draw the Chaser, Pip walks behind his back and climbs the net.
//   2 step 3 Two leaps: the slime leaps to where Pip warps from, twice, onto the plate that opens the gate.
//   3 3b's stair: no lamp and no ghost, the way up to the deck.
//   4 3b Keep one in hand: two lamps, the ghost kept for the way out, the Chaser below the deck; warp or lure.
//   5 step 4 Be there first: the ghost drifts in the stream past the switch, Pip waits at the gate.
//   6 step 5 The crown (the moment): the strike at the pendulum's left end is the start signal; run right behind
//     the bob, leave the ghost in the air and spring from it onto the crown's plank.
import { TILE } from '../physics/constants.ts'
import type { CrownKit, HallWindow } from './art-kit.ts'
import { LEVEL_META as ROOM_META, LEVEL_ROWS as ROOM_ROWS, ROOM_5_4_COLS as C } from './test/test-5-4.level.ts'

/** The rows the catalogue loads: the room's own rows, never copied. */
export const LEVEL_ROWS: readonly string[] = ROOM_ROWS
export const LEVEL_5_4_ROWS = LEVEL_ROWS

/** The six flags' columns, one at the end of each room but the last (the goal closes step 5). */
export const FLAG_COLS: readonly number[] = [
  C.checkpoint0.col,
  C.checkpoint1.col,
  C.stairStep2, // the midpoint flag (103,20) on the stair's second step
  C.flag3bDeck.col,
  C.checkpoint3b.col,
  C.checkpoint4.col,
]

/** Where the level's sections end, in x pixels: at each flag. */
export const LEVEL_5_4_SECTION_BOUNDS: readonly number[] = FLAG_COLS.map((col) => col * TILE)

/**
 * Every one of the six splits records on its flag's claim, not on the first x crossing: the midpoint flag
 * (103,20) is claimed in the air over the stair, 15 frames before Pip's left edge crosses its column, and the
 * echo rooms themselves change at the claim — so each section is exactly one room.
 */
export const LEVEL_5_4_SECTION_CLAIM_BOUNDS: readonly number[] = LEVEL_5_4_SECTION_BOUNDS

/** The spot the tile view's thumbnail is framed on: the crown's plank under the pendulum. */
export const LEVEL_5_4_HERO = { x: (C.crownFirst + 1) * TILE, y: C.crownRow * TILE } as const

/** A window of a hall: tall, arched, its sill over the floor. */
const arch = (col: number, row: number, tiles: number, height: number): HallWindow => ({ col, row, tiles, height, arch: true })

/**
 * The palace of time over the clouds. The level runs along its terraces and goes inside where the map has a roof:
 * step 2's chamber under the tower and its hall under the deck, 3b's lane under the boards and the tunnel under
 * the hanging wall, step 4's stream channel and the gallery before the gate. The crown is the open sky with the
 * great dial behind it.
 */
const ART_KIT: CrownKit = {
  name: 'crown-of-hours',
  // The dial stands behind the wheel in step 1: paler while the view is in the wheel room (cols 0..46), so the wheel
  // with its four planks is the first thing one sees; full again from the tower on.
  horizon: { sink: 0.06, sunAlpha: { untilCol: C.chamberFirst, alpha: 0.4 } },
  halls: [
    // Step 2's chamber under the tower: a pillar ends its wall at the open left side, and the window sits on it.
    {
      fromCol: C.chamberFirst, toCol: C.chamberLast, fromRow: 33, toRow: 35,
      posts: [C.chamberFirst + 0.4],
      windows: [arch(C.chamberFirst + 1.4, 33.4, 2, 2.0)],
    },
    // Step 2's hall under the deck: the wall behind the hall, a window either side of the net shaft.
    {
      fromCol: C.hallFirst, toCol: C.hallLast, fromRow: 34, toRow: 36,
      windows: [arch(60.4, 34.4, 2, 2.0), arch(69.4, 34.4, 2, 2.0)],
    },
    // 3b's lane under the deck boards: the cornice runs along its open top edge, under the boards.
    {
      fromCol: C.laneFirst, toCol: C.tunnelFirst - 1, fromRow: 19, toRow: 23,
      cornice: true,
    },
    // 3b's tunnel under the hanging wall: the wall behind the tunnel.
    {
      fromCol: C.tunnelFirst, toCol: C.tunnelLast, fromRow: 19, toRow: 21,
    },
    // Step 4's stream channel: the wall behind the water, its cornice on the open top edge left of the bridge.
    {
      fromCol: C.streamFirst, toCol: C.streamLast, fromRow: 22, toRow: 25,
      cornice: true,
    },
    // Step 4's gallery before the gate: the wall behind the walk, the gate at its right end.
    {
      fromCol: C.walkFirst, toCol: C.gate4.col, fromRow: 18, toRow: 20,
      cornice: true,
    },
  ],
  decor: [
    { kind: 'hourglass', col: 7.5, floorRow: 38 },
    { kind: 'hourglass', col: 57.4, floorRow: 36 },
    { kind: 'hourglass', col: 74.5, floorRow: 37 },
    { kind: 'hourglass', col: 68.5, floorRow: 28 },
    { kind: 'hourglass', col: 89.5, floorRow: 28 },
    { kind: 'hourglass', col: 111.5, floorRow: 24 },
    { kind: 'hourglass', col: 126.5, floorRow: 24 },
    { kind: 'hourglass', col: 149.5, floorRow: 24 },
    { kind: 'hourglass', col: 172.8, floorRow: 17 },
    { kind: 'clock', col: 73.4, row: 35.4, reach: 22 },
    { kind: 'banner', col: 44.6, row: 6.2, height: 44 },
    { kind: 'banner', col: 63.9, row: 6.2, height: 44 },
    // The crown's own thing: a great golden crown round the goal plank (band behind the plank at row 10, five
    // points and their balls up to row 8), in the picture from the lip and from the terrace's right part.
    { kind: 'crown', col: C.crownFirst + 1, row: C.crownRow + 1, tiles: 7, height: 46 },
    // The two banners flank the crown; both fully in the picture when Pip stands at the lip (view top row 8).
    { kind: 'banner', col: 183.6, row: 8.2, height: 40 },
    { kind: 'banner', col: 192.4, row: 8.2, height: 40 },
    { kind: 'plaque', col: 55, row: 34.3 },
    { kind: 'plaque', col: 159, row: 19.3 },
  ],
  // Flags beside a sign board are drawn 13 px right so they clear it; each still claims on its own column (the
  // trigger stays on the tile). 3b's board at col 109 is drawn 18 px right instead: the deck's two lamps and its
  // flag stand close together, and the board clears both the front lamp and the flag that way.
  flagDx: [
    { col: C.checkpoint0.col, dx: 13 }, // clear of step 2's board at col 42
    { col: C.checkpoint1.col, dx: 13 }, // clear of step 3's board at col 65
    { col: C.checkpoint3b.col, dx: 13 }, // clear of step 4's board at col 142; the cloth's tip lies behind the bank's lamp
    { col: C.checkpoint4.col, dx: 13 }, // clear of step 5's board at col 171
  ],
  boardDx: [
    { col: C.sign0.col, dx: -1 }, // its right edge just clears step 1's lamp at col 5
    { col: C.sign3b.col, dx: 18 },
  ],
}

/** Catalogue metadata: the level's id, the name the tile view draws and the set it is grouped under. */
export const LEVEL_META = {
  id: '5-4',
  name: ROOM_META.name,
  set: 'WORLD 5',
  role: 'twist',
  hero: LEVEL_5_4_HERO,
  sectionBounds: LEVEL_5_4_SECTION_BOUNDS,
  sectionClaimBounds: LEVEL_5_4_SECTION_CLAIM_BOUNDS,
  shutGatePush: ROOM_META.shutGatePush,
  lampHint: ROOM_META.lampHint,
  beetleFold: ROOM_META.beetleFold,
  gazeDeckOnly: ROOM_META.gazeDeckOnly,
  echoRooms: ROOM_META.echoRooms,
  plates: ROOM_META.plates,
  launchStrips: ROOM_META.launchStrips,
  jumpStrips: ROOM_META.jumpStrips,
  roomPictures: ROOM_META.roomPictures,
  looks: ROOM_META.looks,
  music: 'world-5',
  artKit: ART_KIT,
} as const
