// Test room "REFLECTIONS" — level 3-3, as a playable grey-box room. Loaded from `?level=test-reflections`;
// never on the map and never in the level list.
//
// The rule it teaches: when Pip warps, a Mirror-Slime within 8 tiles leaps to the spot he left. Five steps:
//
//   1  a pit with a glow seed, the slime in a niche beside it: he warps out, and it leaps to where he was.
//   2  a drop into a room whose way up is a neck one tile wide, with a slime in it. He warps from the pocket, and
//      it leaps in there. The drop is one-way: everywhere he can warp from, the slime hears it.
//   3  a Chaser-Bot under a ledge follows the ghost he leaves behind, while he drops off the front and runs.
//   4  a slime at home on a plate, at the foot of a shaft he can only land in on top of it. Flat, it holds no
//      gate; three seconds later it is back and does.
//   5  a plate, and its gate a long way round. From the gate it is a short drop back to the plate: he leaves his
//      ghost by the gate, warps off the plate, and the slime takes his place on it.
//
// One character per tile: '.' empty, '#' solid, '=' one-way slab, 'S' spawn, 'F' goal, 'C' checkpoint, 'c' Relic
// Coin, 'M' Mirror-Slime, 'r' Chaser-Bot, 's' plate, 'D' gate (its bottom cell), 'i' the sign. Two things are
// placed by cell below: step 1's glow seed with its gate, and step 4's plate, which lies in the slime's own cell.
import type { GlowWellSpec } from '../../game/glow-well.ts'
import type { PrismKit } from '../art-kit.ts'

/** The rows the test-room loader reads: 121 columns by 27 rows. */
export const LEVEL_ROWS: readonly string[] = [
  '#########################################################################################################################', //  0
  '#########################################################################################################################', //  1
  '#########################################################################################################################', //  2
  '#########################################################################################################################', //  3
  '#...................#####################################################################################################', //  4
  '#...................#####################################################################################################', //  5
  '#...................#####################################################################################################', //  6
  '#...................#####################################################################################################', //  7
  '#...................###############################################################...........................c........##', //  8
  '#.............................########.c.##########################################....................................##', //  9
  '#.............................#................................####################....................................##', // 10
  '#..S..i.......................#..........................c.........################===##############################...##', // 11
  '#############.....##########..#.............................................#######...#############....................##', // 12
  '#############.......########..#.............................................#######...#############....................##', // 13
  '#############......M########..#...M........C................................#######===#############....................##', // 14
  '#############.....##########..####=################.........................#######...#############......################', // 15
  '#############.....##########.............####...............................#######...#############.#....################', // 16
  '############################.............####..................####..C......#######===#############.#....################', // 17
  '############################.....###.....####.....r............############.#######...#############.####...............##', // 18
  '###########################################################################.#######...#############.####...............##', // 19
  '###########################################################################........===.................#.D.......F.....##', // 20
  '###########################################################################............................##################', // 21
  '###########################################################################M.....D.....C......s......M.##################', // 22
  '#########################################################################################################################', // 23
  '#########################################################################################################################', // 24
  '#########################################################################################################################', // 25
  '#########################################################################################################################', // 26
]

/** The columns and rows the steps stand in, left to right, for the room's player and its proofs. */
export const REFLECTIONS = {
  // Step 1: the pit's columns, its floor row, the seed in it, the slime's niche and the gate past it.
  floor1: 12,
  pitFirst: 13,
  pitLast: 17,
  pitFloor: 17,
  seed: { col: 16, row: 16 },
  gate1: { col: 21, row: 11 },
  // Step 2: the neck in the roof with the slab the slime sits on, the block under it, the pocket.
  neck: 34,
  drop: 28,
  floor2: 19,
  slabRow: 15,
  blockRow: 18,
  pocket: 39,
  pocketEnd: 41,
  roomFirst: 28,
  roomLast: 40,
  // Step 3: the ledge's last column, the wall at the yard's far end and its top row.
  ledgeLast: 50,
  yardFirst: 45,
  yardFloor: 19,
  yardWall: 63,
  yardWallTop: 17,
  // Step 4: the shaft with the plate at its foot, the gate, and the two floors.
  shaft4: 75,
  top4: 18,
  floor4: 23,
  gate4: { col: 81, row: 22 },
  // Step 5: the way up, the plate, the hole over it, the rim, the gate's floor, shaft and gate.
  slabs5: [20, 17, 14, 11],
  chimney5: 84,
  plate5: { col: 94, row: 22 },
  hole5: 99,
  slime5: 101,
  rim5: { col: 100, row: 16 },
  gateFloor5: 18,
  shaft5: 104,
  gate5: { col: 105, row: 20 },
  galleryEnd: 117,
  lowerGallery: 15,
  goal: 113,
} as const

const WELLS: readonly GlowWellSpec[] = [{ seed: REFLECTIONS.seed, gate: REFLECTIONS.gate1 }]
const PLATES = [{ col: REFLECTIONS.shaft4, row: REFLECTIONS.floor4 - 1 }] as const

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
