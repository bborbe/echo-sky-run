// Test room "RIDING ROOM" — riding a moving Echo, with nothing in it but what the rides need. Loaded
// from `?level=test-riding`.
//
//   1. two launches: a bollard marks the take-off, from a stand beside it or with a run-up. The run key
//      at the Echo's press picks its speed: without it the Echo walks, with it it is as fast as Pip.
//      Either carries him over a gap of twelve tiles. On foot only a full sprint makes it, and only with
//      the jump pressed in the last two frames of grace after the dock's edge.
//   2. the change: a longer gap with a container going back and forth in its far half, out of a jump's
//      reach. The Echo takes him to the container, the container's far end to the dock.
//   3. the ship: she leaves her berth as Pip passes the flagpole. She is slower than a sprinting Echo
//      and faster than a running one, and her stern is too far ahead for a jump, so only a sprinting
//      Echo catches her. She puts him down at the quay with the goal.
//
// Water is under every gap. A miss costs the run from the dock's own flag, and a death puts the ship
// back in her berth. Every flag stands left of the room's middle: one past it would make Pip Super.
//
// One character per tile: '.' empty, '#' solid, 'S' spawn, 'C' checkpoint, 'F' goal.
import type { CargoSpec } from '../../game/cargo.ts'
import type { ArtKit } from '../art-kit.ts'

const COLS = 163
const ROWS = 14
const DOCK_ROW = 11

/** The docks as first and last column, and the marks on them. */
export const RIDING_ROOM = {
  launchDock: [0, 15],
  /** The bollard both launches take off from. */
  launchMark: 14,
  changeDock: [28, 43],
  /** The bollard the change's launch takes off from. */
  changeMark: 43,
  shipDock: [70, 89],
  /** The flagpole the ship sails on. */
  shipMark: 87,
  quay: [152, 162],
} as const

/** The container of the second gap and the ship, in that order. */
export const CARGO: readonly CargoSpec[] = [
  { look: 'container', finish: 'timber', col: 59, row: DOCK_ROW, cols: 8, rows: 2, path: { axis: 'x', tiles: 3, speed: 0.75, holdF: 30 } },
  { look: 'ship', col: 95, row: DOCK_ROW, cols: 8, rows: 2, voyage: { tiles: 49, speed: 2.375, markCol: RIDING_ROOM.shipMark } },
]

function buildRows(): readonly string[] {
  const grid = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => '.'))
  for (const [from, to] of [RIDING_ROOM.launchDock, RIDING_ROOM.changeDock, RIDING_ROOM.shipDock, RIDING_ROOM.quay]) {
    for (let col = from; col <= to; col++) grid[DOCK_ROW][col] = '#'
  }
  grid[DOCK_ROW - 1][2] = 'S'
  grid[DOCK_ROW - 1][31] = 'C'
  grid[DOCK_ROW - 1][72] = 'C'
  grid[DOCK_ROW - 1][159] = 'F'
  return grid.map((row) => row.join(''))
}

/** The rows the test-room loader reads. */
export const LEVEL_ROWS = buildRows()

const ART_KIT: ArtKit = {
  name: 'brasswater-harbour',
  decor: [
    { kind: 'bollard', col: RIDING_ROOM.launchMark, floorRow: DOCK_ROW },
    { kind: 'bollard', col: RIDING_ROOM.changeMark, floorRow: DOCK_ROW },
    { kind: 'flagpole', col: RIDING_ROOM.shipMark, floorRow: DOCK_ROW, height: 48 },
  ],
}

/** The room's id and name, the momentum Echo it is about, its cargo and its look. */
export const LEVEL_META = {
  id: 'test-riding',
  name: 'RIDING ROOM',
  echoMomentum: true,
  echoByRunKey: true,
  cargo: CARGO,
  artKit: ART_KIT,
  music: 'world-2',
} as const
