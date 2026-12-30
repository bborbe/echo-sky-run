// Test room "B-1 THE BELL STAIR" — the plain room of bonus level B-1, from the designer's paper
// (result.md, room.ts, grid.txt). Map 203 x 26, floor row 14, seven echo rooms (step 1 is two short
// halves), six checkpoints. Loaded from `?level=test-b-1`; a preview of each step starts at its own
// column (`&x=<col*16>&y=210`).
//
// Steps: 1a don't feed it; 1b it lies too low (stomp the eater first); 2 the chain carries you;
// 3 send it ahead; 4 both lamps dark; 5 the combination; 6 the race (twist and end).
//
// One character per tile: the game's own, with `v` the Dream-Eater. No art kit yet: the plain room.
import type { EchoRoomRule, EchoLamp, EchoTileBox } from '../../game/echo-rooms.ts'
import type { PlateSpec } from '../../game/switches.ts'
import type { CameraLook } from '../../render/camera.ts'
import type { ThirteenthHourKit } from '../art-kit.ts'
import type { GlassCase } from '../../render/glass-case.ts'

/** The rows the test-room loader reads. */
export const LEVEL_ROWS: readonly string[] = [
  '#......................#.....................#...........################.........###########..............................#............######################......................##################....#',
  '#......................#.....................#...........################.........###########..............................#............######################......................##################....#',
  '#......................#.....................#...........################.........###########..............................#............######################......................##################....#',
  '#......................#.....................#...........################.........###########..............................#............######################......................##################....#',
  '#......................#.....................#...........################.........###########..............................#............######################......................##################....#',
  '#......................#.....................#...........################.........###########..............................#............######################......................##################....#',
  '#......................#.....................#...........################.........###########..............................#............######################......................##################....#',
  '#......................#.....................#...........################.........###########..............................#............######################......................##################....#',
  '#......................#.....................#...........################.........###########..................######......#............######################....................#.##################..F.#',
  '#......................#.....................#...........################.........###########..............................#............######################....................#.##################..###',
  '#......................#.....................#...........################.........###########..............................#............######################....................#=.................#..###',
  '#...........................................................................................#..........................................................................................................####',
  '#...................................###...................................................s.#......................................................................................=...................####',
  '#..S...........s.......D....C................D....C........................C................#.........C....................D....C............y...............D...C.........s......D.......y..........D#####',
  '############.....v.###############...s.v.#################>>>.........#########...>>>.......#......######################################>>>=>>.......##################.......#######>>>=>>.......########',
  '#############################################################....u....#########...###...u...#......###################..#######################...u...###..#################################...u...########',
  '#############################################################.>>>>>>>.##########..###.>>>>>>#....#####################y.#######################.>>>>>.###y.#################################.>>>>>.########',
  '#############################################################.#######.##########..###########....##############################################.#####.######################################.#####.########',
  '#############################################################.#######.##########........#........##############################################.#####.######################################.#####.########',
  '#############################################################.#######.###########..............################################################.#####.######################################.#####.########',
  '#############################################################.#######.###########..............################################################.#####.######################################.#####.########',
  '#############################################################.#######.###########.#..v#.D......################################################.#####.######################################.#####.########',
  '#############################################################.#######.#########################################################################.#####.######################################.#####.########',
  '#############################################################.#######.#########################################################################.#####.######################################.#####.########',
  '#############################################################.#######.#########################################################################.#####.######################################.#####.########',
  '#############################################################.#######.#########################################################################.#####.######################################.#####.########',
]

/** One won place: the tile box where a room counts as won, from `fromCol` to `toCol` exclusive. */
function won(fromCol: number, toCol: number): readonly EchoTileBox[] {
  return [{ col: fromCol, row: 0, cols: toCol - fromCol, rows: 26 }]
}
const lamp = (col: number, row: number): EchoLamp => ({ col, row })

export const ECHO_ROOMS: readonly EchoRoomRule[] = [
  { echoes: 1, picture: 'turns', sign: { col: 5, row: 13 }, won: won(24, 28), lamp: lamp(8, 14), enemiesReturn: true },
  { echoes: 1, picture: 'turns', sign: { col: 26, row: 13 }, won: won(46, 50), lamp: lamp(31, 14), enemiesReturn: true },
  { echoes: 1, picture: 'drifts', sign: { col: 48, row: 13 }, won: won(70, 75), lamp: lamp(54, 14), enemiesReturn: true },
  { echoes: 1, picture: 'drifts', sign: { col: 73, row: 13 }, won: won(89, 102), lamp: lamp(77, 14), enemiesReturn: true },
  { echoes: 2, picture: 'turns', sign: { col: 100, row: 13 }, won: won(124, 128), lamps: [lamp(106, 14), lamp(114, 8)], gateFaces: { col: 123 }, enemiesReturn: true },
  { echoes: 2, picture: 'turns', sign: { col: 126, row: 13 }, won: won(158, 161), lamps: [lamp(131, 14), lamp(151, 14)], lampLifeF: [330], gateFaces: { col: 157 }, enemiesReturn: true },
  { echoes: 2, picture: 'turns', sign: { col: 159, row: 13 }, won: won(198, 202), lamps: [lamp(165, 14), lamp(180, 14)], enemiesReturn: true },
]

export const PLATES: readonly PlateSpec[] = [
  { col: 118, row: 15, tiles: 2 },
  { col: 153, row: 15, tiles: 2 },
  { col: 186, row: 12, tiles: 2 },
]

export const LOOKS: readonly CameraLook[] = [
  { fromCol: 9, showCol: 24 },
  { fromCol: 31, showCol: 46 },
  { fromCol: 55, showCol: 71 },
  { fromCol: 76, showCol: 92, showRow: 9, showRowDown: true, inAir: true },
  { fromCol: 104, showCol: 124, showRow: 4, showRowDown: true, inAir: true },
  { fromCol: 150, showCol: 159, rowOnly: true, showRow: 5, showRowDown: true, inAir: true },
  { fromCol: 134, showCol: 153 },
  { fromCol: 164, showCol: 179 },
  { fromCol: 179, showCol: 201 },
]

export const GLASS_CASES: readonly GlassCase[] = [
  { col: 118, row: 14, cols: 2, rows: 3, framed: true, dark: true },
  { col: 153, row: 14, cols: 2, rows: 3, framed: true, dark: true },
]

/**
 * The bonus world's look on B-1: The Thirteenth Hour (the snow ground, the navy sky with its stars, the
 * sleeping town behind the play layer). The decor stands on the floor row 14 in the open stretches,
 * behind the play layer: the bell tower behind the spawn, five houses along the level and snow-laden
 * pines. No lantern stands here: the only lamps a player sees are the ghost lamps, and the ghost in its
 * glass must be the one that reads as the lamp. Drawing only.
 */
const ART_KIT: ThirteenthHourKit = {
  name: 'thirteenth-hour',
  decor: [
    { kind: 'belltower', col: 4, floorRow: 14, tiles: 4, height: 112 },
    { kind: 'snowpine', col: 10, floorRow: 14, height: 44 },
    { kind: 'snowpine', col: 21, floorRow: 14, height: 44 },
    { kind: 'house', col: 29, floorRow: 14, tiles: 4, height: 64, roof: 'snow', window: 'amber', shutter: 'pine' },
    { kind: 'snowpine', col: 48, floorRow: 14, height: 44 },
    { kind: 'house', col: 52, floorRow: 14, tiles: 4, height: 64, roof: 'snow', window: 'amber', shutter: 'open' },
    { kind: 'snowpine', col: 77, floorRow: 14, height: 44 },
    { kind: 'house', col: 104, floorRow: 14, tiles: 4, height: 64, roof: 'slate', window: 'amber', shutter: 'pine' },
    { kind: 'snowpine', col: 110, floorRow: 14, height: 44 },
    { kind: 'house', col: 126, floorRow: 14, tiles: 4, height: 64, roof: 'snow', window: 'dark', shutter: 'pine' },
    { kind: 'snowpine', col: 134, floorRow: 14, height: 44 },
    { kind: 'snowpine', col: 158, floorRow: 14, height: 44 },
    { kind: 'house', col: 163, floorRow: 14, tiles: 4, height: 64, roof: 'snow', window: 'amber', shutter: 'pine' },
  ],
}

/** The columns each step starts at: the spawn, then each checkpoint's column. */
export const STEP_START_COLS: readonly number[] = [3, 50, 75, 102, 128, 161]

export const LEVEL_META = {
  id: 'test-b-1',
  name: 'B-1 THE BELL STAIR',
  role: 'intro',
  // The bonus world's look and its own music (The Thirteenth Hour): the snow ground, the navy sky,
  // the sleeping town behind the play layer.
  artKit: ART_KIT,
  music: 'thirteenth-hour',
  // The bonus world's Echo combination (SC1, the plan page's pair): two ghost lamps and the conveyor.
  echoes: ['two-lamps', 'conveyor'],
  echoRooms: ECHO_ROOMS,
  plates: PLATES,
  looks: LOOKS,
  glassCases: GLASS_CASES,
  wallSignOnGround: true,
  // A bumped switch's shut gate rattles in place (a 1 px shake and a brass bolt) instead of lifting:
  // the plate under the glass case is bumped by the Royal Beetle when he is not raised.
  doorRattle: true,
  lampHint: true,
  beetleWaitWide: true,
  // The gear at 171 and its gate at 178 get the plate's cable, one white flash and the gate-shut sound.
  gateCues: [{ switchCol: 171, gateCol: 178 }],
  // The cable flashes in the frame the gear is pressed and the gate opens, as B-3's do (drawing only).
  gateFlashOnPress: true,
  // A short puff where a stomped room enemy comes back, in the last half second of the last Echo.
  returnPuff: true,
  // On the far landing (cols 195-196) the lamp hint says how to retry: the pit is the way back.
  retryHint: { fromCol: 195, text: 'the ghost is back in its lamp: jump into the pit to try again' },
} as const
