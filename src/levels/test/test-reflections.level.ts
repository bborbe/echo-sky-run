// Test room "REFLECTIONS" — level 3-3, as a playable grey-box room. Loaded from `?level=test-reflections`;
// never on the map and never in the level list.
//
// The rule it teaches: when Pip warps, a Mirror-Slime within 8 tiles leaps to the spot he left. Five steps:
//
//   1  a pit with a glow seed, the slime in a niche beside it: he can warp out, and it leaps to where he was. The niche is also a way out without a ghost.
//   2  a tunnel stopped up by two slimes, one over the other. He leaves his ghost before it, walks off and warps
//      back: they leap to the far side of the pit, and he goes on through where they were.
//   3  a slime at home on a plate, in the middle of a bridge, holds the gate right under it open. The way goes over
//      the slime, down at the bridge's end and back under it. Stomped, it lets the gate shut for three seconds.
//   4  a Chaser-Bot keeps over Pip's head, and the only way up is a shaft into its lane. It walks straight over
//      while he has to go under a pillar and climb, so in ordinary play it is there first, but it stays over the
//      ghost he leaves at the lane's other end. Keys right to the frame get by without one (`reflections-guard.ts`).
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
  '#############################################................#.=######.....===.............####################', // 22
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
  // The three Relic Coins, as cells: over the bridge's left end, in step 4's shaft, on step 5's upper gallery.
  coins: [{ col: 40, row: 9 }, { col: 68, row: 12 }, { col: 100, row: 7 }],
} as const

const WELLS: readonly GlowWellSpec[] = [{ seed: REFLECTIONS.seed, gate: REFLECTIONS.gate1 }]
const PLATES: readonly PlateSpec[] = [REFLECTIONS.plate3, REFLECTIONS.plate5]

export const SIGN_TEXT = 'THE SLIME GOES WHERE YOU WERE'

/**
 * The cave's look for this room. Violet and rose is what is alive and bites, steel with cyan light is what a weight
 * holds, and amber light falls where the way leads up and on step 4's place for the ghost. Each step has a light of its own: cyan at the start, rose
 * over the pit with the two slimes, violet under the bridge, cold and bare in the guard's lane, amber on the ladder.
 * The open shaft of step 5 lies in shade, with cyan light at its foot: it is a way down, not up. No glowcaps: they pass for bouncers.
 */
const C = REFLECTIONS
const ART_KIT: PrismKit = {
  name: 'prism-hollow',
  board: 'warp',
  caption: true,
  leapBoards: [{ col: 22.5, row: 12.6 }],
  superSign: true,
  gemCoins: true,
  bareShore: true,
  liveSlimes: true,
  guards: true,
  weightGates: true,
  // Step 5's wire: from the plate through the floor's rock and up to the gate, in sight of both.
  plateWires: [{ door: C.gate5, points: [[83.5, 25], [83.5, 25.6], [94.5, 25.6], [94.5, 21]] }],
  // Step 4: wherever on this stretch he leaves his ghost, it keeps the guard away long enough. Not in the shaft: a
  // ghost there is refused in its right half, and in its left half keeps the guard over the shaft.
  ghostSpots: [{ fromCol: 57.75, toCol: C.ledgeLast + 1, floorRow: C.ledge4, rows: 3 }],
  airs: [
    { fromCol: C.shaft4, toCol: C.shaft4 + 1, fromRow: 16, toRow: 24, light: 'up' },
    { fromCol: C.ladder5 - 1, toCol: C.ladder5 + 1, fromRow: 7, toRow: 21, light: 'up' },
    { fromCol: C.shaftFirst5, toCol: C.shaftLast5, fromRow: C.lowerGallery, toRow: 21, light: 'dim' },
  ],
  decor: [
    // Step 1: the hall with the sign, cyan.
    { kind: 'chain', col: 3, row: 3, length: 40, lamp: 'cyan' },
    { kind: 'chain', col: 13.5, row: 3, length: 26, lamp: 'cyan' },
    { kind: 'chain', col: 20, row: 3, length: 52, lamp: 'cyan' },
    { kind: 'crystals', col: 13.6, floorRow: 12, height: 30, tint: 'violet', muted: true },
    { kind: 'crystals', col: 1.8, floorRow: 12, height: 34, tint: 'cyan', muted: true },
    { kind: 'crystals', col: 16, floorRow: 17, height: 12, tint: 'cyan', muted: true },
    { kind: 'chain', col: 25.5, row: 8, length: 4, lamp: 'cyan' },

    // Step 2: the pit with the two slimes, rose.
    { kind: 'chain', col: 31, row: 8, length: 34, lamp: 'rose' },
    { kind: 'chain', col: 34.5, row: 8, length: 14, lamp: 'rose' },
    { kind: 'crystals', col: 28.4, floorRow: 12, height: 22, tint: 'rose', muted: true },
    { kind: 'chain', col: 41.5, row: 8, length: 10, lamp: 'rose' },

    // Step 3: the bridge with the doorkeeper, violet, and the room under it.
    { kind: 'crystals', col: 44, floorRow: 15, height: 18, tint: 'violet', muted: true },
    { kind: 'chain', col: 47, row: 10, length: 12, lamp: 'violet' },
    { kind: 'chain', col: 52.5, row: 10, length: 10, lamp: 'violet' },
    { kind: 'chain', col: 46.4, row: 15, length: 18, lamp: 'violet' },
    { kind: 'chain', col: 51.6, row: 15, length: 8, lamp: 'violet' },
    { kind: 'crystals', col: 47, floorRow: 25, height: 30, tint: 'violet', muted: true },
    { kind: 'crystals', col: 55, floorRow: 25, height: 16, tint: 'cyan', muted: true },

    // Step 4: cold and bare round the guard; warm are the ghost's place, the shaft's slabs and the way out.
    { kind: 'sling', col: C.shaft4, row: C.slabs4[1], tiles: 1 },
    { kind: 'sling', col: C.shaft4 + 1, row: C.slabs4[0], tiles: 1 },
    { kind: 'chain', col: 58.4, row: C.laneRow4, length: 4, lamp: 'amber' },
    { kind: 'crystals', col: C.out4 + 1, floorRow: C.outRow4, height: 13, tint: 'amber', muted: true },
    { kind: 'chain', col: 65.6, row: 10, length: 20, lamp: 'cyan' },

    // Step 5: the ladder in amber, seen from the flag; the galleries over it in rose, towards the flag.
    { kind: 'sling', col: 75, row: C.slabs5[0], tiles: 3 },
    { kind: 'sling', col: 75, row: C.slabs5[1], tiles: 3 },
    { kind: 'sling', col: 75, row: C.slabs5[2], tiles: 3 },
    { kind: 'sling', col: 75, row: C.slabs5[3], tiles: 3 },
    { kind: 'sling', col: 75, row: C.slabs5[4], tiles: 3 },
    { kind: 'chain', col: 76.5, row: 6, length: 168, lamp: 'amber' },
    { kind: 'crystals', col: 74.4, floorRow: 25, height: 20, tint: 'amber', muted: true },
    { kind: 'crystals', col: 78.4, floorRow: 25, height: 26, tint: 'amber', muted: true },
    { kind: 'crystals', col: 90.2, floorRow: 25, height: 16, tint: 'cyan', muted: true },
    { kind: 'chain', col: 72.5, row: 21, length: 6, lamp: 'cyan' },
    { kind: 'crystals', col: 82, floorRow: 10, height: 24, tint: 'cyan', muted: true },
    { kind: 'chain', col: 87, row: 6, length: 10, lamp: 'cyan' },
    { kind: 'crystals', col: 97, floorRow: 10, height: 18, tint: 'violet', muted: true },
    { kind: 'chain', col: 104, row: 6, length: 12, lamp: 'rose' },
    { kind: 'crystals', col: 106, floorRow: 15, height: 26, tint: 'rose', muted: true },
    { kind: 'chain', col: 98, row: 11, length: 10, lamp: 'rose' },
    { kind: 'crystals', col: 98.5, floorRow: 21, height: 18, tint: 'rose', muted: true },
    { kind: 'chain', col: 100.5, row: 17, length: 8, lamp: 'rose' },
    { kind: 'crystals', col: 105.4, floorRow: 21, height: 24, tint: 'rose', muted: true },
  ],
}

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
  // The line belongs to step 1.
  hintGoneAtCol: C.pitLast + 1,
} as const
