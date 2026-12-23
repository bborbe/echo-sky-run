// Test room "REFLECTIONS" — level 3-3, as a playable grey-box room. Loaded from `?level=test-reflections`;
// never on the map and never in the level list.
//
// The rule it teaches: when Pip warps, a Mirror-Slime within 8 tiles leaps to the spot he left. Five steps:
//
//   1  a pit with a glow seed, the slime in a niche beside it: he warps out, and it leaps to where he was.
//   2  a drop into a room whose way up is a neck one tile wide, with a slime in it. He warps from the pocket, and
//      it leaps in there. The drop is one-way: everywhere he can warp from, the slime hears it.
//   3  a slime at home on a plate, in the middle of a bridge, holds the gate right under it open. The way goes over
//      the slime, down at the bridge's end and back under it. Stomped, it lets the gate shut for three seconds.
//   4  a Chaser-Bot on a floor of slabs over a bay keeps over Pip's head, and the only way up is through the slabs.
//      It stays over the ghost he leaves at one end while he goes up at the other.
//   5  a plate, and its gate a long way round. From the gate it is a short drop back to the plate: he leaves his
//      ghost by the gate, warps off the plate, and the slime takes his place on it.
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
  '#.....................#########################################################################################', //  7
  '#.....................###################################################...........................c........##', //  8
  '#................................######.c.###############################....................................##', //  9
  '#................................#............###########################....................................##', // 10
  '#..S....i.................C......#......................#########.......#===##############################...##', // 11
  '###############.....##########...#......................#########...c...#...#############....................##', // 12
  '###############.......########...#......................#########.......#...#############....................##', // 13
  '###############......M########...#.M.......C.....M......#########.......#===#############....................##', // 14
  '###############.....##########...##=#################...#########.......#...#############......################', // 15
  '###############.....#########.............###....#......#########.......#...#############.#....################', // 16
  '#############################.............###.........==#...............#===#############.#....################', // 17
  '#############################.....###.....###...........#...........##..#...#############.####...............##', // 18
  '#############################....############....D......#......r....##..#...#############.####...............##', // 19
  '#############################################...#########========#####...===.................#.D.......F.....##', // 20
  '#############################################...#########........#####.......................##################', // 21
  '#############################################....................#####.......C.............M.##################', // 22
  '#############################################..................################################################', // 23
  '#############################################.......f..........################################################', // 24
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
  // Step 2: the drop, the neck in the roof with the slab the slime sits on, the block under it, the pocket.
  dropFirst: 30,
  dropLast: 32,
  floor2: 19,
  landingFloor: 20,
  landingLast: 32,
  neck: 35,
  slabRow: 15,
  blockRow: 18,
  pocket: 40,
  roomFirst: 29,
  roomLast: 41,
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
  // Step 4: the floor, the bay and the slabs over it, the block at its end, the lane's end wall.
  floor4: 25,
  bayFirst: 57,
  bayLast: 64,
  slabRow4: 20,
  block4: 63,
  blockTop4: 23,
  wall4: 68,
  wallTop4: 18,
  // Step 5: the way in, the way up, the plate, the hole over it, the rim, the gate's floor, shaft and gate.
  entry5: 70,
  floor5: 23,
  slabs5: [20, 17, 14, 11],
  chimney5: 74,
  plate5: { col: 84, row: 22 },
  hole5: 89,
  slime5: 91,
  rim5: { col: 90, row: 16 },
  gateFloor5: 18,
  shaft5: 94,
  gate5: { col: 95, row: 20 },
  galleryEnd: 107,
  lowerGallery: 15,
  goal: 103,
} as const

const WELLS: readonly GlowWellSpec[] = [{ seed: REFLECTIONS.seed, gate: REFLECTIONS.gate1 }]
const PLATES: readonly PlateSpec[] = [REFLECTIONS.plate3, REFLECTIONS.plate5]

export const SIGN_TEXT = 'THE SLIME GOES WHERE YOU WERE'

/** The dark cave as it is, with no decoration of its own yet. The board shows the drop and the way back. */
const ART_KIT: PrismKit = { name: 'prism-hollow', board: 'warp', superSign: true }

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
