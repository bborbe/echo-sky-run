// Test room "B-3 THE CLOCKMAKER'S YARD" — the plain room of bonus level B-3, from the designer's paper
// (~/.local/share/echo-sky-run-plain-rooms/b-3/result.md, room.ts): map 171 x 25, six steps, five flags
// (cols 28, 55, 81, 107, 128) and the bell at col 165. Steps: 1 the slow one (a still Echo walks a belt
// to the gear); 2 the fast one (a running Echo rides a belt and carries him); 3 both (a slow Echo above,
// a running one below); 4 the shot (a running Echo on a belt shoots to the gear on the far wall);
// 5 two speeds on one belt; 6 the last ride to the bell. Loaded from `?level=test-b-3`.
//
// Rules: echoMomentum (the Echo keeps Pip's own speed; NOT echoByRunKey, so no SHIFT anywhere), the
// Echo Goggles (two Echoes, 6 s each), wholeGhostPresses, wallSignOnGround. No echoRooms: the room is
// the belts, the saws, the Dream-Eater at (93,16) and the boards. One character per tile: the game's
// own, with `z` the saw, `s` the gear, `D` the gate, `>` `<` the belts, `=` the boards, `v` the
// Dream-Eater, `C` a flag, `f` an at-height flag (step 3's flag at (81,15): claimed only with the feet
// between its floor and the tunnel floor above it) and `F` the bell. Never a belt within four open tiles below a gate: the
// gates are safe with the engine as it is (0 of 12,000 random runs slipped through a shut one).
import type { LevelSign } from '../../game/echo-rooms.ts'
import type { CameraLook } from '../../render/camera.ts'
import type { ThirteenthHourKit } from '../art-kit.ts'

/** The rows the test-room loader reads. */
export const LEVEL_ROWS: readonly string[] = [
  '#..................#..........##################...............####################.....................#.....############...#.....#################################...####',
  '#..................#..........##################...............####################.....................#.....############...#.....#################################...####',
  '#..................#..........##################...............####################.....................#.....############...#.....#################################...####',
  '#..................#..........##################...............####################.....................#.....############...#.....#################################...####',
  '#..................#..........##################...............####################.....................#.....############...#.......................zzz...............####',
  '#..................#...................zzz..zzz................####################.....................#.....############...#.......................zzz...............####',
  '#......................................zzz..zzz....##...........................###.....................#.....############...........................zzz...............####',
  '#......................................zzz..zzz....##.........................s.###.....................#.....############.............................................####',
  '#..................D........C......................##..C........................###.....................#.....############...D..C....................................F.####',
  '####..###########==#################...............#######....##>>>.............###.....................#............zzz....##########.........>>>..............###########',
  '#...................################...............#######....#####.zzz.zzz.zz..###..................................zzzs...##########.........###..............###########',
  '#...==............s.################==.............#######==..#####>>>>>>>>>>>#####........................C.........zzz....##########==.......###..............###########',
  '#.S................=################...............#######...........zzz.......#.....##.................D.############......##########.........###..............###########',
  '#########>>.........################==.............#######==.........zzz.............##....##########===##############......##########==.......###..............###########',
  '###########.........################....zzz........#######...........zzz...........==##.................##############>>....##########.....zzz.###..............###########',
  '############>>>>>>##################<<<<<<<<<......#######.....................D.f...##==..............s################....##########<<<<<<<<<###..............###########',
  '#############################################......##############...........###########......v..........################....######################..............###########',
  '#############################################......##############...........#####################>......##########################################..............###########',
  '#############################################......##############==.........######################......##########################################..............###########',
  '#############################################......##############...........######################==....##########################################..............###########',
  '#############################################......##############==.........######################......##########################################..............###########',
  '#############################################......##############....zz.....######################==....##########################################..............###########',
  '#############################################......##############<<<<<<<....######################......##########################################..............###########',
  '#############################################......#####################....######################<<<<<<##########################################..............###########',
  '#############################################......#####################....######################################################################..............###########',
]

/** Where each step starts: the spawn, then each flag's column. */
export const STEP_START_COLS: readonly number[] = [2, 28, 55, 81, 107, 128]

/** The camera looks, one per step: the paper's own fields (step 3's view down to its tunnel, step 4's down to the boards and the gate). */
export const LOOKS: readonly CameraLook[] = [
  { fromCol: 2, showCol: 26 },
  { fromCol: 29, showCol: 52 },
  { fromCol: 57, showCol: 81, showRow: 5, showRowDown: true },
  { fromCol: 83, showCol: 106, showRow: 9, showRowDown: true },
  { fromCol: 106, showCol: 128 },
  { fromCol: 128, showCol: 152 },
]

/**
 * The sign boards stand after each step's start (not before the flags), no key:
 * - step 1 (col 8, the belt's edge where one has to stand): Pip stands beside the belt, a dotted line, the Echo on the gear at the belt's end (beltStands; part 1 variant C has no saw, so the old one-scene picture is right);
 * - step 2 (col 31, after flag 28): the existing moves picture;
 * - step 4 (col 86, on the hump, after flag 81): Pip running onto a belt, a long arrow with Pip on the Echo, the far wall with a gear (beltRuns).
 */
export const SIGNS: readonly LevelSign[] = [
  { sign: { col: 8, row: 12 }, picture: 'beltStands' },
  { sign: { col: 31, row: 8 }, picture: 'moves' },
  { sign: { col: 86, row: 11 }, picture: 'beltRuns' },
]

/**
 * The bonus world's look on B-3: The Thirteenth Hour (the snow ground, the navy sky with its stars, the
 * sleeping town behind the play layer) with the level's own sky picture, the Clockmaker's Yard: the
 * great clock, a crane, a row of big wheels at rest and the workshop's one lit window, darker than
 * anything the player plays with. The decor stands on the floor in open stretches, behind the play
 * layer: houses, the bell tower stopped at 13 and snow-laden pines, never behind a sign, a gear, a
 * gate, a flag, a blade, a board or the Dream-Eater. The blade's warning outline and its warning
 * sound are B-4's (sawWarn, the goal's clock strike too). Drawing and sound only.
 */
const ART_KIT: ThirteenthHourKit = {
  name: 'thirteenth-hour',
  decor: [
    { kind: 'snowpine', col: 2, floorRow: 9, height: 28 },
    { kind: 'house', col: 21, floorRow: 9, tiles: 4, height: 64, roof: 'slate', window: 'dark', shutter: 'open' },
    { kind: 'snowpine', col: 26, floorRow: 9, height: 28 },
    { kind: 'snowpine', col: 35, floorRow: 9, height: 28 },
    { kind: 'snowpine', col: 52, floorRow: 6, height: 28 },
    { kind: 'snowpine', col: 58, floorRow: 16, height: 28 },
    { kind: 'snowpine', col: 61, floorRow: 16, height: 28 },
    { kind: 'house', col: 91, floorRow: 13, tiles: 4, height: 64, roof: 'snow', window: 'amber', shutter: 'pine' },
    { kind: 'belltower', col: 96, floorRow: 13, tiles: 4, height: 112 },
    { kind: 'snowpine', col: 110, floorRow: 12, height: 28 },
    { kind: 'house', col: 130, floorRow: 9, tiles: 4, height: 64, roof: 'snow', window: 'dark', shutter: 'pine' },
    { kind: 'house', col: 160, floorRow: 9, tiles: 4, height: 64, roof: 'snow', window: 'amber', shutter: 'pine' },
  ],
  // The Clockmaker's Yard, the level's own sky picture (120 x 64): its centre per part keeps the
  // clock's hand and thirteenth mark, the crane's wheel and the lit workshop window in open sky at
  // the camera's rest positions of all six parts (both views) and glides between anchors as the
  // camera runs. No house or pine stands in front of them there.
  yard: {
    w: 120,
    h: 64,
    anchors: [
      { col: 9.5, x: 0.4, y: 40 },
      { col: 13.6, x: 0.4, y: 40 },
      { col: 27.5, x: 0.4, y: 44 },
      { col: 54.5, x: 0.55, y: 44 },
      { col: 80.5, x: 0.32, y: 40 },
      { col: 115.5, x: 0.32, y: 104 },
      { col: 139.6, x: 0.65, y: 96 },
    ],
  },
  // The blade's warning sound (saw-warn) and the clock's strike at the bell (clock-last), as B-4's.
  sounds: { sawWarn: true, goalStrike: true },
}

export const LEVEL_META = {
  id: 'test-b-3',
  name: "B-3 THE CLOCKMAKER'S YARD",
  role: 'develop',
  // The bonus world's look and its own music (The Thirteenth Hour), with B-3's own sky picture, the
  // Clockmaker's Yard.
  artKit: ART_KIT,
  music: 'thirteenth-hour',
  // The bonus world's Echo combination (SC1, the plan page's pair): the Echo Goggles and the momentum Echo.
  echoes: ['goggles', 'momentum'],
  // The Echo Goggles: two Echoes at once, 6 s each.
  goggles: { maxEchoes: 2, lifeF: 360 },
  // World 2's momentum Echo, and NOT echoByRunKey: the Echo keeps Pip's own speed (no SHIFT anywhere).
  echoMomentum: true,
  // A ghost placed with less than 1 px/f of own speed stands still (B-3 only): a Pip still sliding a
  // little after a sprint still leaves a still ghost beside the belt (list-after-player point 1).
  echoStillBelowPxF: 1,
  // The whole ghost presses a gear: a ghost seen covering one always does.
  wholeGhostPresses: true,
  // A refused cast on the ground beside a full wall is the wall's doing.
  wallSignOnGround: true,
  // The cable flashes in the frame the gear is pressed and the gate opens (list-after-player point 6), not when the gate shuts.
  gateFlashOnPress: true,
  // A ghost with own speed leaves two or three speed lines behind it (list-after-player point 3).
  echoSpeedLines: true,
  // The tall blade's warning outline (B-4's mark) and the pale edge on the unlit cables on the night
  // ground (B-4's cableEdge): the blades and the cables stand out from the night sky and the slate.
  sawWarningOutline: true,
  cableEdge: true,
  // Each gear and the gate it opens get the cable, one white flash and the gate-shut sound, as B-1's
  // pair and B-2's pairs do: 19<-18 (part 1 variant C), 79<-78, 104<-103, 125<-120. Every gear row misses its gate (the
  // cable at the gear's row would end against the wall above or below it), so all four declare `bend`:
  // the cable turns at the gate's column and ends at the gate's edge.
  gateCues: [
    { switchCol: 18, gateCol: 19, bend: true },
    { switchCol: 78, gateCol: 79, bend: true },
    { switchCol: 103, gateCol: 104, bend: true },
    { switchCol: 120, gateCol: 125, bend: true },
  ],
  looks: LOOKS,
  signs: SIGNS,
} as const
