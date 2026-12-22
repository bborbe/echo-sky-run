// Test room "RISING CONTAINER" — 2-2's moment on its own: a slow Echo carries Pip under a container
// just as it lifts clear. Loaded from `?level=test-rising`.
//
// A loading shed: a hoist drops a container into the yard between two docks, lets it stand a moment and
// pulls it up again. Its body fills the hatch in the roof, so while it is down nothing gets past. The
// thud is the cue: jump from the bollard as it lands and place an Echo without the run key. The Echo
// goes at a walk, and the container is up as it arrives. With the run key the Echo goes at Pip's speed,
// meets the container's side and stops there, too far from the next dock for a jump. So does a start
// that is too early. Either way he drops to the yard — no water, no death — and the pallets on the left
// take him back up. The right dock is a sheer wall from below.
//
// What the room claims is that one fast Echo from a run-up never crosses on the cue. Two other ways over
// are left in. From a stand with the run key held some presses cross (the test lists them): the early
// ones are barely faster than a walk, and with the late ones Pip runs off the dock first and arrives
// after the lift. That late way is easy, so a level that must rule it out needs another shape. And a
// Pip the container has stopped may send a second Echo, which takes skill.
//
// The roof holds every jump low enough that no Echo reaches the container's height in time.
//
// One character per tile: '.' empty, '#' solid, '=' one-way pallet, 'S' spawn, 'F' goal.
import type { CargoSpec } from '../../game/cargo.ts'
import type { ArtKit } from '../art-kit.ts'

const COLS = 41
const ROWS = 18
const DOCK_ROW = 9
const ROOF_ROW = 4
/** The yard's floor, seven tiles below the docks. */
const YARD_ROW = 16
/** The hatch the container goes through, two tiles wide. */
const HATCH_COL = 19

/** The docks as first and last column — the left one long enough for a full sprint — and its bollard. */
export const RISING_ROOM = { left: [0, 13], right: [29, 40], launchMark: 12.5, dockRow: DOCK_ROW, yardRow: YARD_ROW } as const

/**
 * The container: from the yard's floor to above the roof's edge. It stays up longer than an Echo lives,
 * so nobody can wait beside the hatch and jump up through it as it comes back down over him.
 */
export const CARGO: readonly CargoSpec[] = [
  {
    look: 'container',
    finish: 'teal',
    col: HATCH_COL,
    row: ROOF_ROW + 1,
    cols: 2,
    rows: YARD_ROW - ROOF_ROW - 1,
    solid: true,
    path: { axis: 'y', tiles: -11.5, speed: 4, holdF: 40, farHoldF: 240 },
  },
]

function buildRows(): readonly string[] {
  const grid = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => '.'))
  const fill = (from: number, to: number, top: number, bottom = ROWS - 1): void => {
    for (let row = top; row <= bottom; row++) for (let col = from; col <= to; col++) grid[row][col] = '#'
  }
  fill(0, COLS - 1, YARD_ROW)
  fill(RISING_ROOM.left[0], RISING_ROOM.left[1], DOCK_ROW)
  fill(RISING_ROOM.right[0], RISING_ROOM.right[1], DOCK_ROW)
  fill(0, 0, 0)
  fill(COLS - 1, COLS - 1, 0)
  fill(0, HATCH_COL - 1, ROOF_ROW, ROOF_ROW)
  fill(HATCH_COL + 2, RISING_ROOM.right[0] + 1, ROOF_ROW, ROOF_ROW)
  for (let col = 14; col <= 16; col++) {
    grid[14][col] = '='
    grid[11][col] = '='
  }
  grid[DOCK_ROW - 1][2] = 'S'
  grid[DOCK_ROW - 1][37] = 'F'
  return grid.map((row) => row.join(''))
}

/** The rows the test-room loader reads. */
export const LEVEL_ROWS = buildRows()

const ART_KIT: ArtKit = {
  name: 'brasswater-harbour',
  decor: [
    { kind: 'bollard', col: RISING_ROOM.launchMark, floorRow: DOCK_ROW },
    { kind: 'rope', col: 4, floorRow: DOCK_ROW },
    { kind: 'lamp', col: 33, floorRow: DOCK_ROW, height: 34 },
  ],
}

/** The room's id and name, the momentum Echo it is about, its container and its look. */
export const LEVEL_META = {
  id: 'test-rising',
  name: 'RISING CONTAINER',
  echoMomentum: true,
  echoByRunKey: true,
  cargo: CARGO,
  artKit: ART_KIT,
  music: 'world-2',
} as const
