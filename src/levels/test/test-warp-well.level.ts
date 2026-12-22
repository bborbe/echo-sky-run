// Test room "WARP WELL": why World 3's warp is fun, on about 40 seconds. Loaded from
// `?level=test-warp-well`; the operator plays it to decide whether World 3 is built around the warp.
//
// One picture, three times. Pip stands in a high chamber where he can jump and leave his ghost. Beside
// it, under a low roof, is a hole with something golden shining out of it. Above that roof is a gate
// with a coin-shaped lock. So: leave a ghost, drop in, take the coin, hold the Echo key, and he is back
// in front of the open gate.
//
//   1  a shallow pit, nothing dangerous.
//   2  a deep well. Taking the coin wakes the light under the floor, and it rises.
//   3  a deeper well, the coin on a plinth, the light faster.
//
// Two shapes carry the room. The roof over each hole is too low to jump under, so a ghost is always left
// in the chamber and the warp always ends on solid ground. And the left end of every well is a chimney
// of one-way slabs that comes up through the chamber's floor: the slow way out, faster than the light.
// The chimney's top slab is above the highest the light gets.
//
// One character per tile: '.' empty, '#' solid, '=' one-way slab, 'S' spawn, 'F' goal, 'C' checkpoint,
// 'c' Relic Coin, 'i' the board that shows how to leave a ghost.
import type { GlowWellSpec } from '../../game/glow-well.ts'
import { TILE } from '../../physics/constants.ts'
import type { PrismKit } from '../art-kit.ts'

const COLS = 62
const ROWS = 27
/** The chambers' floor, and the floor of the path over the holes, three rows up. */
export const FLOOR_ROW = 10
const PATH_ROW = 7

interface Cell {
  /** The chamber's columns; the path over the hole starts right after it. */
  readonly first: number
  readonly last: number
  readonly pathEnd: number
  readonly coin: { readonly col: number; readonly row: number }
  readonly floorRow: number
  /** The chimney's columns, and the rows of its slabs from the lowest up. */
  readonly chimney: readonly [number, number]
  readonly slabs: readonly number[]
  readonly light?: { readonly wakeF: number; readonly creepF: number; readonly risePxF: number }
}

/** The three wells, left to right. */
export const CELLS: readonly Cell[] = [
  { first: 1, last: 10, pathEnd: 18, coin: { col: 9, row: 14 }, floorRow: 15, chimney: [3, 5], slabs: [13] },
  {
    first: 19, last: 26, pathEnd: 34, coin: { col: 25, row: 18 }, floorRow: 19, chimney: [20, 22], slabs: [16, 13],
    light: { wakeF: 50, creepF: 280, risePxF: 0.6 },
  },
  {
    first: 35, last: 42, pathEnd: 50, coin: { col: 42, row: 22 }, floorRow: 24, chimney: [36, 38], slabs: [21, 18, 15, 13],
    light: { wakeF: 50, creepF: 240, risePxF: 0.8 },
  },
]
/** The hole is four tiles wide, one tile in from the chamber. */
export const holeOf = (cell: Cell): readonly [number, number] => [cell.last + 2, cell.last + 5]
const gateOf = (cell: Cell): { col: number; row: number } => ({ col: cell.last + 6, row: PATH_ROW - 1 })

function buildRows(): readonly string[] {
  const grid = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => '#'))
  const fill = (ch: string, c0: number, c1: number, r0: number, r1: number): void => {
    for (let row = r0; row <= r1; row++) for (let col = c0; col <= c1; col++) grid[row][col] = ch
  }
  for (const cell of CELLS) {
    const [h0, h1] = holeOf(cell)
    const well = cell.light === undefined ? FLOOR_ROW + 1 : FLOOR_ROW + 2
    fill('.', cell.first, cell.last, 2, FLOOR_ROW - 1)
    fill('.', cell.last + 1, h1, PATH_ROW + 1, FLOOR_ROW - 1)
    fill('.', cell.last + 1, cell.pathEnd, 3, PATH_ROW - 1)
    fill('.', h0, h1, FLOOR_ROW, well)
    fill('.', cell.chimney[0], h1, well, cell.floorRow - 1)
    fill('.', cell.chimney[0], cell.chimney[1], FLOOR_ROW + 1, well)
    fill('=', cell.chimney[0], cell.chimney[1], FLOOR_ROW, FLOOR_ROW)
    for (const row of cell.slabs) fill('=', cell.chimney[0], cell.chimney[1], row, row)
    // Rock closes the path over the gate, so the gate is the only way on.
    fill('#', gateOf(cell).col, gateOf(cell).col, 0, PATH_ROW - 4)
    grid[cell.coin.row][cell.coin.col] = 'c'
  }
  // The last coin lies on a plinth, one hop up.
  fill('#', 41, 43, 23, 23)
  fill('.', 51, COLS - 2, 2, FLOOR_ROW - 1)
  grid[FLOOR_ROW - 1][2] = 'S'
  grid[FLOOR_ROW - 1][8] = 'i'
  grid[FLOOR_ROW - 1][CELLS[1].first + 1] = 'C'
  grid[FLOOR_ROW - 1][CELLS[2].first + 1] = 'C'
  grid[FLOOR_ROW - 1][58] = 'F'
  return grid.map((row) => row.join(''))
}

/** The rows the test-room loader reads. */
export const LEVEL_ROWS = buildRows()

const WELLS: readonly GlowWellSpec[] = CELLS.map((cell) => ({
  coin: cell.coin,
  gate: gateOf(cell),
  ...(cell.light === undefined
    ? {}
    : {
        light: {
          firstCol: cell.chimney[0], lastCol: holeOf(cell)[1], floorRow: cell.floorRow,
          topY: 13 * TILE + 8, ...cell.light,
        },
      }),
}))

const ART_KIT: PrismKit = {
  name: 'prism-hollow',
  decor: [
    { kind: 'glowcaps', col: 1.6, floorRow: 10, count: 3, height: 18 },
    { kind: 'chain', col: 4.5, row: 1, length: 20, lamp: 'cyan' },
    { kind: 'chain', col: 21.5, row: 1, length: 26, lamp: 'cyan' },
    { kind: 'glowcaps', col: 25.4, floorRow: 10, count: 3, height: 16 },
    { kind: 'chain', col: 37.5, row: 1, length: 18, lamp: 'violet' },
    { kind: 'crystals', col: 41, floorRow: 10, height: 18, tint: 'cyan' },
    { kind: 'glowcaps', col: 52.6, floorRow: 10, count: 4, height: 24 },
    { kind: 'chain', col: 55.5, row: 1, length: 30, lamp: 'rose' },
    { kind: 'crystals', col: 60, floorRow: 10, height: 26, tint: 'violet' },
  ],
}

/** The room's id and name, its rules, and the look and music of World 3. */
export const LEVEL_META = {
  id: 'test-warp-well', name: 'WARP WELL', warp: true, oneEcho: true, wells: WELLS, artKit: ART_KIT, music: 'world-3',
} as const
