// Level 2-B "The Ferrier's Berth": World 2's finale, the Ferrier's room. Three short stages from left
// to right, one per round, with a wall up to the sky between them. `&x=80&y=306`, `&x=914&y=306`
// and `&x=1810&y=306` start at a round.
//
//   1. RIDE: a container waits for Pip at the quay and takes him to the moored ferry. Nimbus is here.
//   2. GLIDE: a low hall reaches out over the water, and a load hangs shut in front of the ferry. It lifts
//      once Pip has jumped off the pier: a slow Echo comes when it is up, a fast one runs into it.
//   3. CHASE: the ferry casts off as Pip jumps off the pier. Only a fast Echo catches her.
//
// The fight is `src/boss/ferry.ts`, which also owns the places both need. The pictures of the ferry, her
// boiler and what she throws are `src/render/art/ferry.ts`; the last round is set in a golden evening (`dusk`).
//
// The hall keeps every jump of round 2 low, or two jumps with a standing Echo would do. The marks lie a
// body's width past the piers' edges: a Pip who only stands at the edge and looks starts nothing. The load
// lifts five tiles, to the row nine under the top, so that nobody comes near the top of the picture.
//
// One character per tile: '.' empty, '#' solid, 'S' spawn, 'C' checkpoint, 'n' Nimbus, 'i' board, 'F' goal.
import type { CargoSpec } from '../game/cargo.ts'
import { FERRY_BERTH_COLS, FERRY_COLS, FERRY_COUGH_PX, FERRY_DOCK_ROW, FERRY_FLAG_COLS, FERRY_PUFF_PX, FERRY_WALL_COLS } from '../boss/ferry.ts'
import { TILE } from '../physics/constants.ts'
import type { ArtKit } from './art-kit.ts'

const COLS = 196
const ROWS = 24

/** The piers as first and last column, and round 2's hall and load. */
export const FERRIER_ROOM = {
  quay: [0, 19],
  pierB: [FERRY_WALL_COLS[0], 77],
  pierC: [FERRY_WALL_COLS[1], 127],
  hall: { fromCol: 62, toCol: 88, toRow: 14 },
  loadCol: 89,
} as const

/** How far past a pier's edge its mark lies, in tiles: a body's width. */
const PAST_EDGE = 12 / 16

export const FERRIER_CLOCK = {
  /** Frames after he has jumped off pier B before the load starts up. */
  loadAfterF: 66,
  loadSpeed: 2,
} as const

export const CARGO_INDEX = { container: 0, ferry: 1, load: 2 } as const

export const CARGO: readonly CargoSpec[] = [
  {
    look: 'container',
    finish: 'ferry',
    col: 20,
    row: FERRY_DOCK_ROW,
    cols: 6,
    rows: 2,
    path: { axis: 'x', tiles: 12, speed: 1.5, holdF: 0 },
    calls: { by: 'rider' },
  },
  {
    look: 'ship',
    col: FERRY_BERTH_COLS[0],
    row: FERRY_DOCK_ROW,
    cols: FERRY_COLS,
    rows: 2,
    // In the first two berths she lies still.
    voyage: { tiles: 0, speed: 1, markCol: COLS },
    berths: [
      { col: FERRY_BERTH_COLS[1], speed: 5 },
      {
        col: FERRY_BERTH_COLS[2],
        speed: 4,
        // Off with a puff, a cough, and on: never as fast as an Echo at a run.
        voyage: {
          tiles: 40,
          markCol: FERRIER_ROOM.pierC[1] + 1 + PAST_EDGE,
          legs: [{ px: FERRY_PUFF_PX, speed: 2 }, { px: FERRY_COUGH_PX, speed: 0.5 }],
          speed: 1.5,
          homeSpeed: 4,
          // Once he is aboard she only drifts: at 1.5 a jump to the boiler had to start in 16 px of her deck.
          boardedSpeed: 0.5,
        },
      },
    ],
  },
  {
    look: 'container',
    finish: 'ferry',
    col: FERRIER_ROOM.loadCol,
    row: 14,
    cols: 3,
    rows: 6,
    solid: true,
    path: { axis: 'y', tiles: -5, speed: FERRIER_CLOCK.loadSpeed, holdF: 0 },
    calls: { by: 'mark', markCol: FERRIER_ROOM.pierB[1] + 1 + PAST_EDGE, afterF: FERRIER_CLOCK.loadAfterF },
  },
]

function buildRows(): readonly string[] {
  const grid = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => '.'))
  const fill = (fromCol: number, toCol: number, fromRow: number, toRow: number): void => {
    for (let row = fromRow; row <= toRow; row++) for (let col = fromCol; col <= toCol; col++) grid[row][col] = '#'
  }
  for (const [from, to] of [FERRIER_ROOM.quay, FERRIER_ROOM.pierB, FERRIER_ROOM.pierC]) fill(from, to, FERRY_DOCK_ROW, FERRY_DOCK_ROW)
  fill(0, 0, 0, FERRY_DOCK_ROW)
  for (const col of FERRY_WALL_COLS) fill(col, col + 1, 0, FERRY_DOCK_ROW)
  fill(FERRIER_ROOM.hall.fromCol, FERRIER_ROOM.hall.toCol, 0, FERRIER_ROOM.hall.toRow)
  const put = (ch: string, col: number, row = FERRY_DOCK_ROW - 1): void => {
    grid[row][col] = ch
  }
  put('S', 2)
  for (const col of FERRY_FLAG_COLS) put('C', col)
  put('n', 8)
  put('i', 66)
  put('i', 119)
  // `createSim` needs a goal tile. The boss seals it and hides its flag: the fight ends on the third stomp.
  put('F', COLS - 1, 0)
  return grid.map((row) => row.join(''))
}

/** The rows the catalogue loads. Every level module exports this name, so the loader is uniform. */
export const LEVEL_ROWS = buildRows()

export const LEVEL_2_B_PATH_PX = COLS * TILE

/** The spot the tile view frames: the ferry in her first berth. */
export const LEVEL_2_B_HERO = {
  x: (FERRY_BERTH_COLS[0] + FERRY_COLS / 2) * TILE,
  y: FERRY_DOCK_ROW * TILE,
} as const

export const LEVEL_2_B_ART_KIT: ArtKit = {
  name: 'brasswater-harbour',
  board: 'ride',
  // Before the glide: the slow Echo (C) is the one that comes when the load is up. Before the chase: only
  // the flying Echo (the run key held) catches the ferry.
  rideMarks: [{ col: 66, lane: 'slow' }, { col: 119, lane: 'fast' }],
  winchHouses: [{ fromCol: FERRIER_ROOM.hall.fromCol, toCol: FERRIER_ROOM.hall.toCol, fromRow: 0, toRow: FERRIER_ROOM.hall.toRow, shafts: [], windows: [64, 80, 84], sign: { col: 68, text: 'FERRY LINE' } }],
  dusk: true,
  signals: [{ cargo: CARGO_INDEX.load, col: 84.5, row: FERRIER_ROOM.hall.toRow, points: 'right' }],
  decor: [
    { kind: 'piles', col: 1, row: FERRY_DOCK_ROW, tiles: 19 },
    { kind: 'lamp', col: 13, floorRow: FERRY_DOCK_ROW, height: 34 },
    { kind: 'bollard', col: 18, floorRow: FERRY_DOCK_ROW },
    { kind: 'piles', col: 56, row: FERRY_DOCK_ROW, tiles: 22 },
    { kind: 'bollard', col: 76, floorRow: FERRY_DOCK_ROW },
    { kind: 'piles', col: 112, row: FERRY_DOCK_ROW, tiles: 16 },
    { kind: 'lamp', col: 121, floorRow: FERRY_DOCK_ROW, height: 34 },
    { kind: 'bollard', col: 126, floorRow: FERRY_DOCK_ROW },
  ],
}

export const LEVEL_2_B_ID = '2-B'

/**
 * Catalogue metadata. `exam`, not `secret`: the fight is World 2's last linear level, so clearing it is
 * what finishes World 2.
 */
export const LEVEL_META = {
  id: LEVEL_2_B_ID,
  name: "THE FERRIER'S BERTH",
  set: 'WORLD 2',
  role: 'exam',
  hero: LEVEL_2_B_HERO,
  echoMomentum: true,
  echoByRunKey: true,
  cargo: CARGO,
  artKit: LEVEL_2_B_ART_KIT,
  music: 'ferrier',
  boss: true,
  bossId: 'ferry',
} as const
