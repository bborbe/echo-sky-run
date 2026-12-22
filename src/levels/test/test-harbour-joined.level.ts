// Test room "NETS AND CARGO" — climbable nets beside moving cargo, one station per rule, loaded from
// `?level=test-harbour-joined`. It has the harbour look and no decoration.
//
//   1. deck to net: a container passes under a net that ends exactly at its top. Hold up to grab the net
//      from the moving deck and climb to the first quay.
//   2. net to deck: a second net hangs beside that quay over the next container, one tile
//      taller than the quay so that he can grab it standing. Climb down, wait at the last rung and step onto
//      the deck when it is there.
//   3. the lift beside a net: a solid container goes up and down through the column of a net. It passes a
//      climber in both directions; ride it or climb.
//   4. Echo to net: a net in the middle of a gap too wide to jump. Ride a moving Echo to it, let go with a
//      jump to the last dock.
//
// One character per tile: '.' empty, '#' solid, 'R' net, 'S' spawn, 'C' checkpoint, 'F' goal. The docks
// stand over open water. The flag stands left of the room's middle, so it does not make Pip Super.
import type { CargoSpec } from '../../game/cargo.ts'
import type { ArtKit } from '../art-kit.ts'

const COLS = 76
/** Open sky on top: nine rows over the highest net, so that the view shows them above Pip there. */
export const SKY_ROWS = 7
const ROWS = SKY_ROWS + 14
const DOCK_ROW = SKY_ROWS + 11

/** Where the parts stand: a block as [first col, last col, top row, bottom row], a net as [col, top row, bottom row]. */
export const JOINED = {
  start: [0, 7, DOCK_ROW, DOCK_ROW],
  firstQuay: [15, 20, SKY_ROWS + 5, SKY_ROWS + 5],
  middle: [32, 37, DOCK_ROW, DOCK_ROW],
  highQuay: [42, 47, SKY_ROWS + 7, DOCK_ROW],
  last: [62, 75, SKY_ROWS + 8, DOCK_ROW],
} as const
export const JOINED_NETS = {
  up: [14, SKY_ROWS + 5, DOCK_ROW - 1],
  down: [21, SKY_ROWS + 4, DOCK_ROW - 1],
  lift: [40, SKY_ROWS + 7, DOCK_ROW - 1],
  echo: [57, SKY_ROWS + 2, SKY_ROWS + 9],
} as const

/** The room's moving cargo, in station order. */
export const CARGO: readonly CargoSpec[] = [
  { look: 'container', finish: 'timber', col: 8, row: DOCK_ROW, cols: 4, rows: 2, path: { axis: 'x', tiles: 6, speed: 1, holdF: 60 } },
  { look: 'container', finish: 'teal', col: 20, row: DOCK_ROW, cols: 4, rows: 2, path: { axis: 'x', tiles: 8, speed: 1, holdF: 60 } },
  { look: 'container', finish: 'navy', col: 38, row: DOCK_ROW, cols: 4, rows: 2, solid: true, path: { axis: 'y', tiles: SKY_ROWS + 7 - DOCK_ROW, speed: 0.5, holdF: 60 } },
]

function buildRows(): readonly string[] {
  const grid = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => '.'))
  for (const [from, to, top, bottom] of Object.values(JOINED)) {
    for (let row = top; row <= bottom; row++) for (let col = from; col <= to; col++) grid[row][col] = '#'
  }
  for (const [col, top, bottom] of Object.values(JOINED_NETS)) {
    for (let row = top; row <= bottom; row++) grid[row][col] = 'R'
  }
  grid[DOCK_ROW - 1][2] = 'S'
  grid[DOCK_ROW - 1][33] = 'C'
  grid[SKY_ROWS + 7][73] = 'F'
  return grid.map((row) => row.join(''))
}

/** The rows the test-room loader reads. */
export const LEVEL_ROWS = buildRows()

const ART_KIT: ArtKit = { name: 'brasswater-harbour', decor: [] }

/** The room's id and name, the momentum Echo the last station needs, its cargo and its look. */
export const LEVEL_META = {
  id: 'test-harbour-joined',
  name: 'NETS AND CARGO',
  echoMomentum: true,
  echoByRunKey: true,
  cargo: CARGO,
  artKit: ART_KIT,
  music: 'world-2',
} as const
