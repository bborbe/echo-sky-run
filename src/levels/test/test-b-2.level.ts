// Test room "B-2 THE SLEEPING FOUNTAIN" — the plain room of bonus level B-2, from the designer's paper
// (result.md, room.ts, grid.txt) with the gap repairs of 2026-12-28 (esr-b2-gap/result.md): step 7's
// stream flows left, its pit is 8 tiles and the bell stands at col 206 (no gull); step 6 has a stone at
// (158,14-15); step 2's brink has water at (47,16-17). Map 213 x 24, bank row 14, water surface row 15.
// Seven steps: 1 two at once; 2 the boat; 3 the moment; 4 the oldest goes; 5 a ghost in hand;
// 6 the combination; 7 twist too slow. Six flags at cols 29, 56, 85, 117, 147, 178. Loaded from
// `?level=test-b-2`; a preview of each step starts at its own column (`&x=<col*16>&y=210`).
//
// One character per tile: the game's own, with `v` the Dream-Eater, `}` `{` the stream, `~` still
// water and `=` a one-way deck. No echoRooms: the room is the Echo Goggles and the water and the deck.
import type { LevelSign } from '../../game/echo-rooms.ts'
import type { ThirteenthHourKit } from '../art-kit.ts'
import type { CameraLook } from '../../render/camera.ts'

/** The rows the test-room loader reads. */
export const LEVEL_ROWS: readonly string[] = [
  '#....................#####..........############..................####......#.............######......#....#####..............######...........#...................####.....####........#########...................#',
  '#....................#####..........############..................####......#.............######......#....#####..............######...........#...................####.....####........#########...................#',
  '#....................#####..........############..................####......#.............######......#.......................######...........#...................####.....####........#########...................#',
  '#....................#####..........############..................####......#.............######......#.......................######...........#...................####.....####........#########...................#',
  '#....................#####..........############..................####......#.............######......#....D..................######...........#...................####.................#########...................#',
  '#...................................############..................####......#.............######......#....#####..............######...........#...................####.................#########...................#',
  '#...................................############..................####......#.............######......#....#####..............######...........#...................####.....D...........#########...................#',
  '#....................D..............############..................####......#.............######......#....#####..............######...........#...................####.....####........#########...................#',
  '#..................#######..........############..................####......#.............######....#......#####..............######...........#...................####.....####........#########...................#',
  '#..................#######..........############..................####......#.............######....#......#####..............######...........#...................####.....####........#########...................#',
  '#..................#######..........############..................####......#.............######....#......#####..............######..s........#.............s.....####.....####........#########...................#',
  '#..................#######..........................................................................############...............................................v............####....................................#',
  '#.......s..........#######...................................s..............................s.......############.........===...............................==#===...........####....................................#',
  '#..S...............#######...C..........................C...................D........C..............############.....C.........................D...C........................####..C...........................F.....#',
  '###############################~~###}}}}}}}}}}}}......###########}}}}}.....############################################}}}}}}}}}}}}}}}}}}.....###########}}}}}#}}}}}}}}.....##########{{{{{{{{{{{........############',
  '###############################~~###}}}}}}}}}}}}......###########}}}}}.....############################################}}}}}}}}}}}}}}}}}}.....###########}}}}}#}}}}}}}}.....##########{{{{{{{{{{{........############',
  '###############################~~##############}......################.....##############################################################.....#########################.....#####################........############',
  '###############################~~##############}......################.....##############################################################.....#########################.....#####################........############',
  '###############################~~.....................################.....##############################################################.....#########################.....#####################........############',
  '###############################~~.....................################.....##############################################################.....#########################.....#####################........############',
  '###############################~~{{{{{{{{{{{{{{{{{{{{{################.....##############################################################.....#########################.....#####################........############',
  '###############################~~{{{{{{{{{{{{{{{{{{{{{################.....##############################################################.....#########################.....#####################........############',
  '######################################################################.....##############################################################.....#########################.....#####################........############',
  '######################################################################.....##############################################################.....#########################.....#####################........############',
]

/** Where each step starts: the spawn, then each checkpoint's column. */
export const STEP_START_COLS: readonly number[] = [3, 29, 56, 85, 117, 147, 178]

/** The camera looks, one per step: the paper's own fields, with step 4's view one row higher (the gear 92 and its gate 107 whole at the press) and step 6's look from the step's own start to col 174 (the eater whole from the bank, the gear 157 and gate 172 whole at the cast). */
export const LOOKS: readonly CameraLook[] = [
  { fromCol: 1, showCol: 24, showRow: 4, showRowDown: true },
  { fromCol: 36, showCol: 56 },
  { fromCol: 56, showCol: 78 },
  { fromCol: 85, showCol: 108, showRow: 1, showRowDown: true, bottomMargin: 32 },
  { fromCol: 119, showCol: 144 },
  { fromCol: 147, showCol: 174, showRow: 3, showRowDown: true, inAir: true },
  { fromCol: 182, showCol: 205 },
]

/**
 * The sign boards, each two tiles before the flag that begins its step:
 * - step 5 (col 115): the high jump to the gear over the stream (a tap hop places nothing there);
 * - step 6 (col 150, between flag 147 and the stream at 153): the ghost on the stream at its left end
 *   drifting over the stone to the platform beyond, one arrow to the right, no key: start here;
 * - step 7 (col 176): the whole move, without a key: the stream at its edge with the arrow left, the
 *   dotted line over the edge and down, Pip on the ghost low in the gap, the dotted line up to the far bank.
 */
export const SIGNS: readonly LevelSign[] = [
  { sign: { col: 115, row: 13 }, picture: 'leaps' },
  { sign: { col: 150, row: 13 }, picture: 'overstone' },
  { sign: { col: 176, row: 13 }, picture: 'falls' },
]

/**
 * The bonus world's look on B-2: The Thirteenth Hour (the snow ground, the navy sky with its stars, the
 * sleeping town behind the play layer). The bell tower stands behind the spawn and the sleeping fountain
 * (the level's name) in the open stretch after the first gear; houses and snow-laden pines stand only
 * in open stretches of the bank, never behind a sign, a gear, a gate, the Dream-Eater or the bell. No
 * lantern stands here: the ghost lamps (none in this room) and the water are the only things that
 * shine. Drawing only.
 */
const ART_KIT: ThirteenthHourKit = {
  name: 'thirteenth-hour',
  decor: [
    { kind: 'belltower', col: 4, floorRow: 14, tiles: 4, height: 112 },
    { kind: 'fountain', col: 11, floorRow: 14, tiles: 4, height: 44 },
    { kind: 'snowpine', col: 16, floorRow: 14, height: 44 },
    { kind: 'house', col: 57, floorRow: 14, tiles: 4, height: 64, roof: 'snow', window: 'amber', shutter: 'pine' },
    // Moved from 63: the painted boughs (29 px each side) reached behind gear 61; at 64 the boughs start at 995, right of the gear's 976-992.
    { kind: 'snowpine', col: 64, floorRow: 14, height: 40 },
    { kind: 'house', col: 79, floorRow: 14, tiles: 4, height: 64, roof: 'slate', window: 'amber', shutter: 'open' },
    { kind: 'house', col: 86, floorRow: 14, tiles: 4, height: 64, roof: 'snow', window: 'dark', shutter: 'pine' },
    { kind: 'snowpine', col: 96, floorRow: 14, height: 44 },
    // Moved from 180: the painted boughs (32 px each side) reached behind flag 178; at 181 they start at 2864, the flag's right edge.
    { kind: 'snowpine', col: 181, floorRow: 14, height: 44 },
    { kind: 'house', col: 201, floorRow: 14, tiles: 4, height: 64, roof: 'snow', window: 'amber', shutter: 'pine' },
    { kind: 'snowpine', col: 209, floorRow: 14, height: 44 },
  ],
}

export const LEVEL_META = {
  id: 'test-b-2',
  name: 'B-2 THE SLEEPING FOUNTAIN',
  role: 'develop',
  // The bonus world's look and its own music (The Thirteenth Hour): the snow ground, the navy sky,
  // the sleeping town and the sleeping fountain behind the play layer.
  artKit: ART_KIT,
  music: 'thirteenth-hour',
  // The bonus world's Echo combination (SC1, the plan page's pair): the Echo Goggles and the water.
  echoes: ['goggles', 'water'],
  // The Echo Goggles: two Echoes at once, 6 s each, a third replaces the oldest (the puzzle of steps 4
  // and 6 is the order of leaving them).
  goggles: { maxEchoes: 2, lifeF: 360 },
  // Each gear and the gate it opens get the cable, one white flash and the gate-shut sound, as B-1's
  // pair does: 21<-8, 76<-61, 107<-92, 143<-134, 172<-157. Four of the five gear rows miss their gate
  // (the cable at the gear's row would end against the wall above or below it): those pairs declare
  // `bend`, so the cable turns at the gate's column and ends at the gate's edge. 61-76 meets its gate
  // straight (the gear's row 200 lies inside the gate's box 176-224) and keeps the straight run.
  gateCues: [
    { switchCol: 8, gateCol: 21, bend: true },
    { switchCol: 61, gateCol: 76 },
    { switchCol: 92, gateCol: 107, bend: true },
    { switchCol: 134, gateCol: 143, bend: true },
    { switchCol: 157, gateCol: 172, bend: true },
  ],
  // The cable flashes in the frame the gear is pressed and the gate opens, as B-3's do (drawing only).
  gateFlashOnPress: true,
  // The whole ghost presses a gear: a ghost seen covering one always does.
  wholeGhostPresses: true,
  // A refused cast on the ground beside a full wall is the wall's doing.
  wallSignOnGround: true,
  looks: LOOKS,
  signs: SIGNS,
} as const
