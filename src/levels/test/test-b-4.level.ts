// Test room "B-4 THE THIRTEENTH HOUR" — the plain room of bonus level B-4, from the designer's paper
// (result-2.md, the second version): map 156 x 24, ground row 16, five steps and a short way to the
// bell, five flags, no boss, coin or enemy. Loaded from `?level=test-b-4`; a preview of each step
// starts at its own column (`&x=<col*16>&y=<row*16>`).
//
// Steps: 1 the beat (a flat blade, three biting steps over a pit, the tunnel and the wall); 2 send
// (gear in a one-tile hole, belt, gate and landing); 3 ride (wind shaft with teeth from both walls,
// the ledge over them); 4 race (the Echo above, Pip below, one beat); 5 the blade under him (the
// hole itself bites, the bell behind the gates). Flags at cols 43, 68, 85, 105 and 134; the first
// flag past the middle (85) grants Super by the normal rule.
//
// One character per tile: the game's own. `z` blade, `s` gear, `D` gate, `d` gate that stays open
// while he is behind it, `>` `<` belts, `^` wind upwards. Each gate is four tiles tall: two doors,
// one a tile higher; draw it as one gate. No art kit yet: the plain room.
import type { GateCue, PlateSpec } from '../../game/switches.ts'
import type { LevelSign } from '../../game/echo-rooms.ts'
import type { CameraLook } from '../../render/camera.ts'
import type { RoomPicture } from '../../render/room-pictures.ts'
import type { HoleLampSpec } from '../../render/hole-lamps.ts'
import type { ThirteenthHourKit } from '../art-kit.ts'

/** The rows the test-room loader reads. */
export const LEVEL_ROWS: readonly string[] = [
  '#..............................................###########...............######........####...................#############................#######.........#',
  '#..............................................###########...............######........####...................#############................#######.........#',
  '#..............................................###########...............######........####...................#############................#######.........#',
  '#..............................................###########...............######........####...................#############................#######.........#',
  '#..............................................###########...............######........####...................#############................#######.........#',
  '#..............................................###########...............######........####...####............#############................#######.........#',
  '#..............................................###########...............######........####...####............#############................#######.........#',
  '#..............................................###########...............######........####...####............#############................#######.........#',
  '#..............................................###########...............######........####^^^####............#############................#######.........#',
  '#..............................................###########...............######........####z^z####............#############................#######.........#',
  '#...............................zz....####.....###########...............######........####z^z#######.........#############................#######.........#',
  '#...............................##....####.....###########..zzz..........######........####z^z#######.........#############................#######.........#',
  '#.........................zz....##....####..................###............................^^^#######..................................................F...#',
  '#.........................##....##....####......zzz...zzz...###............................^^^#######..................zzz............................######',
  '#........zzz........zz....##....##....####......zzz...zzz...###...............D............^^^#######..................zzzD....................d.D....######',
  '#..S.....zzz........##....##....##....####.C....zzz...zzz...###.....C.........D......C.....^^^#######....C.............zzzD...........C........d.D..########',
  '#################...##....##....##....#########<<<<<<<<<<###############.##>>>>>>##########################...##>>>>>>>>>>>>##############.##>>>>>>#########',
  '#################...##....##....##....##################################s##################################..........#####################z#################',
  '#################...##....##....##....######################################################################.........#######################################',
  '#################...##....##....##....######################################################################...zzz...#######################################',
  '#################...##....##....##....######################################################################...zzz...#######################################',
  '#################...##....##....##....#############################################################################.########################################',
  '#################...##....##....##....#############################################################################s########################################',
  '#################...##....##....##....######################################################################################################################',
]

/** The camera looks, one per stretch: the paper's own fields (step 3's shaft and step 4's two floors look further up). */
export const LOOKS: readonly CameraLook[] = [
  { fromCol: 1, showCol: 13 },
  { fromCol: 13, showCol: 34 },
  { fromCol: 42, showCol: 58 },
  { fromCol: 67, showCol: 85 },
  { fromCol: 84, showCol: 97, showRow: 3, bottomMargin: 16 },
  { fromCol: 102, showCol: 125, showRow: 10, showRowDown: true, inAir: true },
  { fromCol: 133, showCol: 152 },
]

/** The one sign board: two tiles before flag 68, the warp's picture with the Echo key (col 66, row 15). */
export const SIGNS: readonly LevelSign[] = [
  { sign: { col: 66, row: 15 }, picture: 'warps', key: 'echo' },
]

/** Step 5's gear shares its cell with the blade at (138,17), so it is placed by its cell. */
export const PLATES: readonly PlateSpec[] = [{ col: 138, row: 17 }]

/** The four gear-gate pairs get the plate's cable, its flash and the gate-shut sound; all four bend up to the gate. */
export const GATE_CUES: readonly GateCue[] = [
  { switchCol: 72, gateCol: 78, bend: true },
  { switchCol: 115, gateCol: 122, bend: true },
  { switchCol: 138, gateCol: 143, bend: true },
  { switchCol: 138, gateCol: 145, bend: true },
]

/** The Echo's plank outline on the shaft floor, the middle of step 3 (col 92, row 16). */
export const ROOM_PICTURES: readonly RoomPicture[] = [{ kind: 'plank-outline', col: 92, row: 16 }]

/** The two shoulder lamps of the last hole (cols 137 and 139), showing the blade at (138,17)'s beat. */
export const HOLE_LAMPS: readonly HoleLampSpec[] = [
  { col: 137, row: 16, bladeCol: 138, bladeRow: 17 },
  { col: 139, row: 16, bladeCol: 138, bladeRow: 17 },
]

/**
 * The bonus world's look on B-4: The Thirteenth Hour (the snow ground, the navy starry sky, the sleeping
 * town behind the play layer), its music, and the level's own sky picture: the great clock face with
 * its thirteenth mark, nearer from part to part, no moon. The decor stands in open stretches on the
 * ground row 16, never behind a sign, a gear, a gate, a flag, a blade, a lamp or the floor mark.
 * Drawing and sound only.
 */
const ART_KIT: ThirteenthHourKit = {
  name: 'thirteenth-hour',
  decor: [
    { kind: 'belltower', col: 5, floorRow: 16, tiles: 4, height: 112 },
    { kind: 'house', col: 12, floorRow: 16, tiles: 4, height: 64, roof: 'snow', window: 'amber', shutter: 'pine' },
    { kind: 'snowpine', col: 46, floorRow: 16, height: 28 },
    { kind: 'house', col: 81, floorRow: 16, tiles: 3, height: 64, roof: 'slate', window: 'amber', shutter: 'open' },
    { kind: 'snowpine', col: 103, floorRow: 16, height: 28 },
    { kind: 'house', col: 124, floorRow: 16, tiles: 4, height: 64, roof: 'snow', window: 'amber', shutter: 'pine' },
    { kind: 'house', col: 129, floorRow: 16, tiles: 4, height: 64, roof: 'slate', window: 'dark', shutter: 'open' },
  ],
  // The great clock face: radius 18 -> 56 px over the level; its centre per part keeps the hand and the
  // thirteenth mark in open sky (part 5 left of the rock above the houses, part 3 left of the shaft) and
  // glides between anchors as the camera runs.
  clockFace: {
    fromCol: 1,
    toCol: 152,
    startR: 18,
    endR: 56,
    anchors: [
      { col: 9.25, x: 0.14, y: 74 },
      { col: 9.5, x: 0.14, y: 74 },
      { col: 12.5, x: 0.14, y: 74 },
      { col: 21.5, x: 0.14, y: 74 },
      { col: 24.75, x: 0.14, y: 78 },
      { col: 31.5, x: 0.16, y: 82 },
      { col: 45.5, x: 0.18, y: 86 },
      { col: 48.75, x: 0.24, y: 90 },
      { col: 55.5, x: 0.34, y: 110 },
      { col: 72.5, x: 0.18, y: 104 },
      { col: 75.75, x: 0.18, y: 100 },
      { col: 77.5, x: 0.22, y: 100 },
      { col: 84.5, x: 0.3, y: 100 },
      { col: 87.75, x: 0.22, y: 104 },
      { col: 90.5, x: 0.18, y: 110 },
      { col: 96.5, x: 0.16, y: 118 },
      { col: 111.5, x: 0.14, y: 86 },
      { col: 112.5, x: 0.14, y: 60 },
      { col: 113.5, x: 0.16, y: 64 },
      { col: 114.5, x: 0.18, y: 68 },
      { col: 115.75, x: 0.18, y: 72 },
      { col: 121.5, x: 0.2, y: 76 },
      { col: 139.5, x: 0.26, y: 78 },
      { col: 142.5, x: 0.2, y: 82 },
      { col: 142.75, x: 0.18, y: 86 },
      { col: 143.5, x: 0.18, y: 98 },
      { col: 144.5, x: 0.16, y: 112 },
      { col: 146.75, x: 0.16, y: 130 },
    ],
  },
  sounds: { sawWarn: true, goalStrike: true },
}

export const LEVEL_META = {
  id: 'test-b-4',
  name: 'B-4 THE THIRTEENTH HOUR',
  role: 'exam',
  // The bonus world's look and its own music (The Thirteenth Hour), with B-4's clock-face sky picture.
  artKit: ART_KIT,
  music: 'thirteenth-hour',
  // The bonus world's Echo combination (SC1, the plan page's pair): the warp and the saw.
  echoes: ['warp', 'saw'],
  warp: true,
  wallSignOnGround: true,
  // A shut Echo gate refuses a new Echo, placing only (this room alone): the belt cannot carry him
  // through a shut gate; beside a shut gate no jump clears, the advice names the wall.
  shutGateRefusesEcho: true,
  // Gates 143 (latching) and 145 share gear 138: the latch releases once he is past 145, so both
  // change together.
  pairedLatch: true,
  // In a gear hole a grounded press says NO ROOM and flashes the two ends on the shoulders (display
  // only; the placement is refused either way).
  gearHoleNoRoom: true,
  plates: PLATES,
  signs: SIGNS,
  looks: LOOKS,
  gateCues: GATE_CUES,
  roomPictures: ROOM_PICTURES,
  holeLamps: HOLE_LAMPS,
  sawWarningOutline: true,
  cableEdge: true,
} as const
