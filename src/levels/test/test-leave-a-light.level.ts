// Test room "LEAVE A LIGHT" — level 3-1's layout A, "down and back", as a playable grey-box room.
// Loaded from `?level=test-leave-a-light`; never on the map and never in the level list.
//
// The level runs left to right along the rim of the cave, and the wells hang below the path, each
// deeper than the last. Five steps:
//
//   0  a step six rows high: the Echo platform is back, and the first ghost brings the rope. A long
//      walk along the top follows, so the first ghost has faded (240 frames) before the pit, and the
//      sign at its end says to leave a ghost before the drop.
//   1  a shallow pit with Relic Coin 1 on the way.
//   2  a shallow well with slow light: a glow seed on the floor, a gate over the hole, and a chimney
//      of one-way slabs as the way out on foot.
//   3  a Spike-Beetle stretch with no well: a wide bed for an Echo used as a stepping stone, then a
//      narrower one cleared by a plain jump; Relic Coin 3 on the ledge above.
//   4  a deeper well with a glow seed: the warp saves about 10 s, and the way on foot always works.
//   5  the deep well, 20 rows: Relic Coin 2 at the bottom, light waking under the floor, warp back,
//      and a short run to the flag.
//
// Every gate stays open once its coin or glow seed is taken.
//
// One character per tile: '.' empty, '#' solid, '=' one-way slab, 'S' spawn, 'F' goal, 'C' checkpoint,
// 'c' Relic Coin, 'b' Spike-Beetle, 'i' the sign. The glow seeds are not tiles: they are placed by
// coordinates in the wells below.
import type { GlowWellSpec } from '../../game/glow-well.ts'
import { TILE } from '../../physics/constants.ts'
import type { PrismKit } from '../art-kit.ts'

/** The rows the test-room loader reads: 153 columns by 34 rows. */
export const LEVEL_ROWS: readonly string[] = [
  '#########################################################################################################################################################', //  0
  '#................................................########################...............................#################################################', //  1
  '#................................................########........########..................c......................#########..........########...........#', //  2
  '#....................................i................#...............#...................===..........................#..................#.............#', //  3
  '#............###########################................................................................................................................#', //  4
  '#............###########################................................................................................................................#', //  5
  '#............###########################................................................................................................................#', //  6
  '#............###########################.........########........########.........................................#########..........########...........#', //  7
  '#............###########################..............###.............###..............................................####...............###...........#', //  8
  '#..S.........###########################..............###..C..........###....#..b....b..#.....#...b..#.......C.........####...C...........###.......F...#', //  9
  '##########################################===#####....####===#####....###################################===#######....##########===##....###############', // 10
  '##########################################............####...#####....###################################...#######....##########...##....###############', // 11
  '##########################################............####............###################################===#######....#####..............###############', // 12
  '##########################################===.........####===.........###################################...#######....#####.....===......###############', // 13
  '##########################################.....c......####............###################################...#######....#####..............###############', // 14
  '##########################################################............###################################===.....##....#####..............###############', // 15
  '##########################################################===.........###################################........##....#####.....===......###############', // 16
  '##########################################################............###################################........##....#####..............###############', // 17
  '##########################################################............########################################===##....#####..............###############', // 18
  '##############################################################################################################...##....#####.....===......###############', // 19
  '############################################################################################..................===##....#####..............###############', // 20
  '############################################################################################.....................##....#####..............###############', // 21
  '############################################################################################.....................##....#####.....===......###############', // 22
  '############################################################################################===####################....#####..............###############', // 23
  '############################################################################################...####################....#####..............###############', // 24
  '############################################################################################===........................#####.....===......###############', // 25
  '############################################################################################...........................#####..............###############', // 26
  '############################################################################################...........................#####..............###############', // 27
  '############################################################################################################################.....===......###############', // 28
  '############################################################################################################################...........c..###############', // 29
  '#########################################################################################################################################################', // 30
  '#########################################################################################################################################################', // 31
  '#########################################################################################################################################################', // 32
  '#########################################################################################################################################################', // 33
]

/** The chambers' floor row, and the floor of the path over each hole, three rows above it. */
export const FLOOR_ROW = 10
export const PATH_ROW = 7

/** One well's geometry, for the room's scripted players and its measurements. */
export interface WellCell {
  /** The chamber's open columns, left to right. */
  readonly first: number
  readonly last: number
  /** The hole is `last + 2` to `last + 5`, the gate's column `last + 6`; the path ends at `pathEnd`. */
  readonly pathEnd: number
  /** The chimney's columns, and the slab rows below the chamber floor, top to bottom. */
  readonly chimney: readonly [number, number]
  readonly slabs: readonly number[]
  readonly treasure: { readonly col: number; readonly row: number }
  /** The column in the chamber that is the best spot for the ghost, four columns before the hole. */
  readonly lamp: number
  /** True for step 4: its slow way is the long route round the bottom, not a chimney. */
  readonly detour?: boolean
}

/** The four wells, left to right: the pit, the shallow well, the deeper well and the deep well. */
export const CELLS: readonly WellCell[] = [
  { first: 40, last: 48, pathEnd: 56, chimney: [42, 44], slabs: [13], treasure: { col: 47, row: 14 }, lamp: 44 },
  { first: 57, last: 64, pathEnd: 72, chimney: [58, 60], slabs: [16, 13], treasure: { col: 63, row: 18 }, lamp: 61 },
  { first: 104, last: 113, pathEnd: 122, chimney: [105, 107], slabs: [15, 12], treasure: { col: 117, row: 27 }, lamp: 111, detour: true },
  {
    first: 123,
    last: 132,
    pathEnd: 140,
    chimney: [129, 131],
    slabs: [28, 25, 22, 19, 16, 13],
    treasure: { col: 135, row: 29 },
    lamp: 130,
  },
]

/**
 * The four wells, left to right: the pit, the shallow well with light, the deeper well, and the deep
 * well with light. A well's `gate` is its bottom tile, as in the well room; a glow seed is placed by
 * coordinates and is not a Relic Coin.
 */
export const WELLS: readonly GlowWellSpec[] = [
  { coin: { col: 47, row: 14 }, gate: { col: 54, row: 6 } },
  {
    seed: { col: 63, row: 18 },
    gate: { col: 70, row: 6 },
    light: { firstCol: 58, lastCol: 69, floorRow: 19, topY: 13 * TILE + 8, wakeF: 50, creepF: 280, risePxF: 0.6 },
  },
  { seed: { col: 117, row: 27 }, gate: { col: 119, row: 6 } },
  {
    coin: { col: 135, row: 29 },
    gate: { col: 138, row: 6 },
    light: { firstCol: 124, lastCol: 137, floorRow: 30, topY: 13 * TILE + 8, wakeF: 50, creepF: 480, risePxF: 0.8 },
  },
]

/**
 * The sign's line. The sign stands at the end of the walk, above the first chamber: a sign on the chamber's floor
 * is jumped over by a Pip who drops in from the walk.
 */
export const SIGN_TEXT = 'LEAVE YOUR GHOST BEFORE THE DROP'

/**
 * The cave's own look for this room. Each well is a different place: the shallow well (step 2) is warm —
 * rose lamps and glowcaps around a mouth that glows amber when its light wakes; the deeper well (step 4)
 * is cold and bare of light — cyan and violet crystals down a long slung chimney and round the bottom
 * detour; and the deep well (step 5) is the moment — rose lamps, a fan of rose and violet crystals,
 * glowcaps and slung slabs, lit rose when the light wakes. The board at the sign teaches the drop and
 * the return.
 */
const ART_KIT: PrismKit = {
  name: 'prism-hollow',
  board: 'warp',
  // Step 2's shallow well glows warm amber, and steps 2 and 5 show the light climbing back to the rim.
  warmWells: [WELLS[1].gate.col],
  wakeWells: [WELLS[1].gate.col, WELLS[3].gate.col],
  superSign: true,
  decor: [
    // The walk up to the first pit and the pit itself.
    { kind: 'glowcaps', col: 15.4, floorRow: 4, count: 3, height: 18 },
    { kind: 'crystals', col: 21, floorRow: 4, height: 20, tint: 'violet', muted: true },
    { kind: 'glowcaps', col: 29.5, floorRow: 4, count: 2, height: 14 },
    { kind: 'chain', col: 20, row: 0, length: 34, lamp: 'cyan' },
    { kind: 'chain', col: 33, row: 0, length: 20 },
    { kind: 'chain', col: 44, row: 0, length: 22, lamp: 'cyan' },
    { kind: 'sling', col: 42, row: 10, tiles: 3 },
    { kind: 'sling', col: 42, row: 13, tiles: 3 },
    { kind: 'crystals', col: 43, floorRow: 15, height: 12, tint: 'cyan', muted: true },
    { kind: 'glowcaps', col: 49, floorRow: 15, count: 2, height: 10 },

    // Step 2, the shallow well: warm rose lamps, glowcaps, a slung chimney.
    { kind: 'sling', col: 58, row: 13, tiles: 3 },
    { kind: 'sling', col: 58, row: 16, tiles: 3 },
    { kind: 'glowcaps', col: 59.2, floorRow: 19, count: 3, height: 16 },
    { kind: 'glowcaps', col: 67.5, floorRow: 19, count: 2, height: 12 },
    { kind: 'chain', col: 67, row: 7, length: 12, lamp: 'rose' },
    { kind: 'chain', col: 61, row: 1, length: 32, lamp: 'rose' },
    { kind: 'glowcaps', col: 66.2, floorRow: 7, count: 2, height: 12 },
    { kind: 'crystals', col: 71.6, floorRow: 7, height: 12, tint: 'rose', muted: true },

    // Step 3, the Spike-Beetle beds: the wide floor, the slung coin ledge and two hanging lamps.
    { kind: 'crystals', col: 75, floorRow: 10, height: 16, tint: 'cyan', muted: true },
    { kind: 'glowcaps', col: 82, floorRow: 10, count: 3, height: 14 },
    { kind: 'glowcaps', col: 97, floorRow: 10, count: 3, height: 18 },
    { kind: 'crystals', col: 102, floorRow: 10, height: 20, tint: 'violet', muted: true },
    { kind: 'sling', col: 90, row: 3, tiles: 3 },
    { kind: 'chain', col: 85, row: 0, length: 30, lamp: 'cyan' },
    { kind: 'chain', col: 99, row: 0, length: 20, lamp: 'violet' },

    // Step 4, the deeper well: cold cyan and violet, every slab slung, crystals along the bottom detour.
    { kind: 'sling', col: 105, row: 10, tiles: 3 },
    { kind: 'sling', col: 105, row: 12, tiles: 3 },
    { kind: 'sling', col: 105, row: 15, tiles: 3 },
    { kind: 'sling', col: 110, row: 18, tiles: 3 },
    { kind: 'sling', col: 110, row: 20, tiles: 3 },
    { kind: 'sling', col: 92, row: 25, tiles: 3 },
    { kind: 'crystals', col: 96, floorRow: 28, height: 22, tint: 'cyan', muted: true },
    { kind: 'crystals', col: 101, floorRow: 28, height: 26, tint: 'violet', muted: true },
    { kind: 'glowcaps', col: 106, floorRow: 28, count: 3, height: 18 },
    { kind: 'crystals', col: 114, floorRow: 28, height: 18, tint: 'cyan', muted: true },
    { kind: 'chain', col: 116, row: 7, length: 26, lamp: 'cyan' },
    { kind: 'chain', col: 115, row: 7, length: 14, lamp: 'violet' },
    { kind: 'crystals', col: 115, floorRow: 7, height: 14, tint: 'cyan', muted: true },
    { kind: 'crystals', col: 121, floorRow: 7, height: 16, tint: 'violet', muted: true },
    { kind: 'chain', col: 108, row: 1, length: 30, lamp: 'cyan' },
    { kind: 'chain', col: 112, row: 1, length: 16, lamp: 'violet' },

    // Step 5, the deep well and its moment: rose lamps, a fan of crystals, glowcaps, every slab slung.
    { kind: 'sling', col: 129, row: 13, tiles: 3 },
    { kind: 'sling', col: 129, row: 16, tiles: 3 },
    { kind: 'sling', col: 129, row: 19, tiles: 3 },
    { kind: 'sling', col: 129, row: 22, tiles: 3 },
    { kind: 'sling', col: 129, row: 25, tiles: 3 },
    { kind: 'sling', col: 129, row: 28, tiles: 3 },
    { kind: 'crystals', col: 126, floorRow: 30, height: 34, tint: 'rose', muted: true },
    { kind: 'crystals', col: 130, floorRow: 30, height: 28, tint: 'violet', muted: true },
    { kind: 'crystals', col: 133, floorRow: 30, height: 38, tint: 'rose', muted: true },
    { kind: 'glowcaps', col: 125, floorRow: 30, count: 3, height: 16 },
    { kind: 'glowcaps', col: 136.5, floorRow: 30, count: 4, height: 22 },
    { kind: 'chain', col: 135, row: 7, length: 40, lamp: 'rose' },
    { kind: 'chain', col: 136, row: 7, length: 24, lamp: 'violet' },
    { kind: 'chain', col: 134, row: 7, length: 18, lamp: 'rose' },
    { kind: 'chain', col: 127, row: 1, length: 36, lamp: 'rose' },
    { kind: 'chain', col: 129, row: 1, length: 22, lamp: 'violet' },
    { kind: 'crystals', col: 134, floorRow: 7, height: 16, tint: 'rose', muted: true },
    { kind: 'crystals', col: 139.4, floorRow: 7, height: 18, tint: 'violet', muted: true },
    { kind: 'glowcaps', col: 135.2, floorRow: 7, count: 2, height: 12 },

    // The last run to the flag.
    { kind: 'glowcaps', col: 144, floorRow: 10, count: 3, height: 18 },
    { kind: 'crystals', col: 149, floorRow: 10, height: 20, tint: 'rose', muted: true },
    { kind: 'chain', col: 147, row: 1, length: 28, lamp: 'rose' },
  ],
}

/** The room's id and name, its rules, its sign text, and the dark cave look and music of World 3. */
export const LEVEL_META = {
  id: 'test-leave-a-light',
  name: 'LEAVE A LIGHT',
  warp: true,
  oneEcho: true,
  wells: WELLS,
  artKit: ART_KIT,
  music: 'world-3',
  hint: SIGN_TEXT,
} as const
