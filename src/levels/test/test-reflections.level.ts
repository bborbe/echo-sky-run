// Test room "REFLECTIONS" — level 3-3, as a playable grey-box room. Loaded from `?level=test-reflections`;
// never on the map and never in the level list.
//
// The rule it teaches: when Pip warps, a Mirror-Slime within 8 tiles leaps to the spot he left. Five steps:
//
//   1  a pit with a glow seed, the slime in a niche beside it: he warps out, and it leaps to where he was.
//   2  a tunnel stopped up by two slimes, one over the other. He leaves his ghost before it, walks off and warps
//      back: they leap to the far side of the pit, and he goes on through where they were.
//   3  a slime at home on a plate, in the middle of a bridge, holds the gate right under it open. The way goes over
//      the slime, down at the bridge's end and back under it. Stomped, it lets the gate shut for three seconds.
//   4  a Chaser-Bot keeps over Pip's head, and the only way up is a shaft into its lane. It walks straight over
//      while he has to go under a pillar and climb, so it is always there first, but it stays over the ghost he
//      leaves at the lane's other end.
//   5  a plate, and its gate up on the right. A ladder leads round to it, or a ghost in the open shaft, and from
//      there it is a short drop back to the plate: he leaves his ghost by the gate, warps off the plate, and the
//      slime takes his place on it. Its home is a cell in the rock over the plate, where nobody meets it.
//
// One character per tile: '.' empty, '#' solid, '=' one-way slab, 'S' spawn, 'F' goal, 'C' checkpoint, 'c' Relic
// Coin, 'M' Mirror-Slime, 'r' Chaser-Bot, 'D' gate (its bottom cell), 'i' the sign. 'f' is a checkpoint that only
// counts on its own floor: the bridge passes over it. Placed by cell below: step 1's glow seed with its gate, and
// the two plates, step 3's in the slime's own cell.
import type { GlowWellSpec } from '../../game/glow-well.ts'
import type { PlateSpec } from '../../game/switches.ts'
import type { PrismKit } from '../art-kit.ts'

/** The rows the test-room loader reads: 111 columns by 27 rows. */
export const LEVEL_ROWS: readonly string[] = [
  '###############################################################################################################', //  0
  '###############################################################################################################', //  1
  '###############################################################################################################', //  2
  '###############################################################################################################', //  3
  '#.....................#########################################################################################', //  4
  '#.....................#########################################################################################', //  5
  '#.....................#########################################################################################', //  6
  '#.....................#####################################################.........................c........##', //  7
  '#.....................#####################################################..................................##', //  8
  '#...................................###.c.#################################..................................##', //  9
  '#...................................###.......#############################===############################...##', // 10
  '#..S....i.................C.........###.................########........###...############################...##', // 11
  '###############.....##########......###.................########....c...###...##########.....................##', // 12
  '###############.......########......###.................########........###===##########.....................##', // 13
  '###############......M########......M......C.....M......########........###...##########.....................##', // 14
  '###############.....##########......=M..#############...########........###...##########......#################', // 15
  '###############.....#########################....#......###.............###===##########......#################', // 16
  '#############################################.........==###.............###...##########......#################', // 17
  '#############################################...........###..r..######..###...##########...##................##', // 18
  '#############################################....D......######==######..###===###M######...##................##', // 19
  '#############################################...########.....#..######..###...##########...##.D........F.....##', // 20
  '#############################################...######.......#..######..###...##########...####################', // 21
  '#############################################................#==######.....===.............####################', // 22
  '#############################################............##.....######.....................####################', // 23
  '#############################################.......f....##.....######...C.................####################', // 24
  '###############################################################################################################', // 25
  '###############################################################################################################', // 26
]

/** The columns and rows the steps stand in, left to right, for the room's player and its proofs. */
export const REFLECTIONS = {
  // Step 1: the pit's columns, its floor row, the seed in it, the slime's niche and the gate past it.
  floor1: 12,
  pitFirst: 15,
  pitLast: 19,
  pitFloor: 17,
  slime1: 21,
  seed: { col: 18, row: 16 },
  gate1: { col: 23, row: 11 },
  // Step 2: the pit, the tunnel and the two slimes in it, the upper one's slab, and the step up behind it.
  floor2: 16,
  roomFirst: 30,
  roomLast: 35,
  tunnelFirst: 36,
  tunnelLast: 38,
  slimes2: [{ col: 36, row: 14 }, { col: 37, row: 15 }],
  slabRow: 15,
  out2: 40,
  // Step 3: the bridge, the slime on it and its plate, the gate under it, the floor there, the hole beyond the gate.
  bridgeFirst: 46,
  bridgeLast: 52,
  plate3: { col: 48, row: 14, tiles: 3 },
  slime3: 49,
  gate3: { col: 49, row: 19 },
  floor3: 20,
  downLast: 55,
  hole3First: 45,
  hole3Last: 47,
  // Step 4: the floor, the ledge under the guard's lane, the pillar, the shaft with its slabs, and the way out.
  floor4: 25,
  ledgeFirst: 57,
  ledgeLast: 58,
  ledge4: 23,
  pillar4: 61,
  shaft4: 62,
  slabs4: [22, 19],
  laneFirst: 59,
  laneRow4: 19,
  out4: 64,
  outRow4: 18,
  // Step 5: the way in, the ladder, the slime's cell, the plate, the open shaft, the gate's floor, its pit and gate.
  entry5: 70,
  floor5: 25,
  slabs5: [22, 19, 16, 13, 10],
  ladder5: 76,
  slime5: { col: 81, row: 19 },
  plate5: { col: 83, row: 24 },
  shaftFirst5: 88,
  shaftLast5: 90,
  gateFloor5: 18,
  gatePit5: 93,
  gate5: { col: 94, row: 20 },
  galleryEnd: 107,
  lowerGallery: 15,
  goal: 103,
} as const

const WELLS: readonly GlowWellSpec[] = [{ seed: REFLECTIONS.seed, gate: REFLECTIONS.gate1 }]
const PLATES: readonly PlateSpec[] = [REFLECTIONS.plate3, REFLECTIONS.plate5]

export const SIGN_TEXT = 'THE SLIME GOES WHERE YOU WERE'

/** The dark cave as it is, with no decoration of its own yet. The board at
 * the sign shows the drop and the way back; the one on the rock beside step 2's pit, how its slimes are fetched. */
const ART_KIT: PrismKit = { name: 'prism-hollow', board: 'warp', leapBoards: [{ col: 22.5, row: 12.6 }], superSign: true }

/** The room's id and name, its rules, its sign text, and the dark cave look and music of World 3. */
export const LEVEL_META = {
  id: 'test-reflections',
  name: 'REFLECTIONS',
  warp: true,
  oneEcho: true,
  wells: WELLS,
  plates: PLATES,
  artKit: ART_KIT,
  music: 'world-3',
  hint: SIGN_TEXT,
} as const
