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

const ART_KIT: PrismKit = {
  name: 'prism-hollow',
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
