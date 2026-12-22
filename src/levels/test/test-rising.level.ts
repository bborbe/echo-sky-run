// Test room "RISING CONTAINER" — 2-2's moment on its own: a slow Echo carries Pip under a container
// just as it lifts clear. Loaded from `?level=test-rising`.
//
// The container hangs across the only way over the yard. Its body stops Pip and his Echo until it is
// up. Launch from a stand at the bollard as it starts to lift, place the Echo at a walking pace, and it
// is clear on arrival; at a run he meets its side, and so he does when he starts early. Either way he
// drops to the yard below — no water, no death — and the pallets on the left take him back up. The
// right dock is a sheer wall from below, so the ride is the way across.
//
// One character per tile: '.' empty, '#' solid, '=' one-way pallet, 'S' spawn, 'F' goal.
import type { CargoSpec } from '../../game/cargo.ts'
import type { ArtKit } from '../art-kit.ts'

const COLS = 36
const ROWS = 18
const DOCK_ROW = 9
/** The yard's floor, seven tiles below the docks. */
const YARD_ROW = 16

/** The docks as first and last column — the left one long enough for a full sprint — and its bollard. */
export const RISING_ROOM = { left: [0, 13], right: [25, 35], launchMark: 12.5, dockRow: DOCK_ROW, yardRow: YARD_ROW } as const

/** The container: down to a tile above dock level, up out of a rider's way, a second's rest at each end. */
export const CARGO: readonly CargoSpec[] = [
  {
    look: 'container',
    finish: 'teal',
    col: 19,
    row: 1.5,
    cols: 2,
    rows: 7,
    solid: true,
    path: { axis: 'y', tiles: -4.5, speed: 0.75, holdF: 60 },
  },
]

function buildRows(): readonly string[] {
  const grid = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => '.'))
  const fill = (from: number, to: number, top: number): void => {
    for (let row = top; row < ROWS; row++) for (let col = from; col <= to; col++) grid[row][col] = '#'
  }
  fill(0, COLS - 1, YARD_ROW)
  fill(RISING_ROOM.left[0], RISING_ROOM.left[1], DOCK_ROW)
  fill(RISING_ROOM.right[0], RISING_ROOM.right[1], DOCK_ROW)
  for (const col of [0, COLS - 1]) for (let row = 0; row < ROWS; row++) grid[row][col] = '#'
  for (let col = 14; col <= 16; col++) {
    grid[14][col] = '='
    grid[11][col] = '='
  }
  grid[DOCK_ROW - 1][2] = 'S'
  grid[DOCK_ROW - 1][32] = 'F'
  return grid.map((row) => row.join(''))
}

/** The rows the test-room loader reads. */
export const LEVEL_ROWS = buildRows()

const ART_KIT: ArtKit = {
  name: 'brasswater-harbour',
  decor: [
    { kind: 'bollard', col: RISING_ROOM.launchMark, floorRow: DOCK_ROW },
    { kind: 'rope', col: 4, floorRow: DOCK_ROW },
    { kind: 'lamp', col: 28, floorRow: DOCK_ROW, height: 34 },
  ],
}

/** The room's id and name, the momentum Echo it is about, its container and its look. */
export const LEVEL_META = {
  id: 'test-rising',
  name: 'RISING CONTAINER',
  echoMomentum: true,
  cargo: CARGO,
  artKit: ART_KIT,
} as const
