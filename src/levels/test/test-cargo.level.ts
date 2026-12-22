// Test room "CARGO YARD" — moving cargo in the Brasswater Harbour look, one station per rule, loaded
// from `?level=test-cargo`.
//
//   1. the shuttle: a container crosses twelve tiles of water between two docks, level with both, so
//      Pip walks on, stands still and walks off.
//   2. the lift: a pallet goes up to a quay five tiles higher than the dock.
//   3. the hoist: a container swings high over the next gap. The gap is wider than a jump; a moving
//      Echo carries Pip across it, and there is room for both under the container.
//   4. the crab's container: a Crate-Crab patrols a deck a tile above the docks while it goes back and
//      forth.
//
// One character per tile: '.' empty, '#' solid, 'S' spawn, 'C' checkpoint, 'F' goal, 'x'
// Crate-Crab. The docks stand
// at row 11 over open water, so a fall costs a respawn at the last flag. Every flag stands left of the
// room's middle: the first one past it would make Pip Super.
import type { CargoSpec } from '../../game/cargo.ts'
import type { ArtKit } from '../art-kit.ts'

const COLS = 104
const ROWS = 14
const DOCK_ROW = 11
/** The high quay's top row, where the lift arrives. */
const QUAY_ROW = 6

/** The docks as first and last column, left to right; the quay stands between the second and third. */
export const CARGO_YARD = {
  start: [0, 9],
  second: [22, 30],
  quay: [35, 41],
  third: [42, 54],
  fourth: [69, 82],
  last: [95, 103],
} as const

/** The room's moving cargo, in station order. */
export const CARGO: readonly CargoSpec[] = [
  { look: 'container', finish: 'timber', col: 10, row: DOCK_ROW, cols: 4, rows: 2, path: { axis: 'x', tiles: 8, speed: 1, holdF: 60 } },
  { look: 'pallet', col: 31, row: DOCK_ROW, cols: 4, rows: 1, path: { axis: 'y', tiles: QUAY_ROW - DOCK_ROW, speed: 1, holdF: 60 } },
  { look: 'container', finish: 'teal', col: 57, row: 4, cols: 4, rows: 2, path: { axis: 'x', tiles: 6, speed: 1, holdF: 30 } },
  { look: 'container', finish: 'navy', col: 83, row: DOCK_ROW - 1, cols: 7, rows: 2, path: { axis: 'x', tiles: 5, speed: 0.5, holdF: 60 } },
]

function buildRows(): readonly string[] {
  const grid = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => '.'))
  const fill = ([from, to]: readonly [number, number], top: number): void => {
    for (let row = top; row <= DOCK_ROW; row++) for (let col = from; col <= to; col++) grid[row][col] = '#'
  }
  fill(CARGO_YARD.start, DOCK_ROW)
  fill(CARGO_YARD.second, DOCK_ROW)
  fill(CARGO_YARD.quay, QUAY_ROW)
  fill(CARGO_YARD.third, DOCK_ROW)
  fill(CARGO_YARD.fourth, DOCK_ROW)
  fill(CARGO_YARD.last, DOCK_ROW)
  grid[DOCK_ROW - 1][2] = 'S'
  grid[DOCK_ROW - 1][23] = 'C'
  grid[DOCK_ROW - 1][43] = 'C'
  grid[DOCK_ROW - 2][86] = 'x'
  grid[DOCK_ROW - 1][101] = 'F'
  return grid.map((row) => row.join(''))
}

/** The rows the test-room loader reads. */
export const LEVEL_ROWS = buildRows()

const ART_KIT: ArtKit = {
  name: 'brasswater-harbour',
  cargo: [{ fromCol: 35, toCol: 41, fromRow: QUAY_ROW, toRow: DOCK_ROW, finish: 'navy' }],
  decor: [
    { kind: 'piles', col: 0, row: DOCK_ROW, tiles: 10 },
    { kind: 'piles', col: 22, row: DOCK_ROW, tiles: 9 },
    { kind: 'piles', col: 42, row: DOCK_ROW, tiles: 13 },
    { kind: 'piles', col: 69, row: DOCK_ROW, tiles: 14 },
    { kind: 'piles', col: 95, row: DOCK_ROW, tiles: 9 },
    { kind: 'rope', col: 5.4, floorRow: DOCK_ROW },
    { kind: 'lamp', col: 26.2, floorRow: DOCK_ROW, height: 34 },
    { kind: 'bollard', col: 53, floorRow: DOCK_ROW },
    { kind: 'rope', col: 98, floorRow: DOCK_ROW },
  ],
}

/** The room's id and name, the momentum Echo the hoist needs, its cargo and its look. */
export const LEVEL_META = {
  id: 'test-cargo',
  name: 'CARGO YARD',
  echoMomentum: true,
  echoByRunKey: true,
  cargo: CARGO,
  artKit: ART_KIT,
  music: 'world-2',
} as const
