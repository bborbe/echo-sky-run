// Level 2-2 "HEAVY LIFTING": the whole level lies on one low dock, and every new step begins with a lift
// that brings Pip up. It is the accepted room `?level=test-2-2` (layout B, The Lift) as a shipped level:
// the same map, the same cargo and the same calls, with its catalogue entry, its medal table, its route,
// its replay and its tests.
//
//   1. the first lift, up to a stack of goods too high for a jump. It waits for Pip and stays up while
//      he stands on it. A Crate-Crab rides a container over the dock behind it, with a coin above: he
//      walks below it in safety, or steps onto it on purpose.
//   2. open water with a shuttle, the one place that costs a life, then one crab in a pen.
//   3. the switch and the gate, for one Echo.
//   4. a stack of containers that fills the way: it blocks, it lifts, he walks under it on its own clock.
//   5. the practice lift: it waits for him, and he jumps off it, leaves an Echo, rides to the next
//      goods. Slow and fast both work.
//   6. the moment: the lift waits for him, rises, and stays up as long as he stands there while the
//      signal lights and rings. He jumps, leaves a slow Echo and glides under the great stack, which
//      starts up soon after he has left the lift: early enough for a slow Echo from any jump, a run-up
//      included. A fast Echo is there too early and stops at it. A miss drops him to the dock beside
//      the lift, where the lift comes back for him and the stack lifts again.
//
// The moment's distances hang together, to the frame; `level2-2.test.ts` pins them. Three things about
// its place are deliberate. The far dock stands twelve tiles from the lift, so its edge is in the
// picture at the launch. The stack stands half a tile into a shaft three wide: half a tile nearer to
// the dock and an Echo that it has stopped is close enough for a jump, half a tile further left and the
// launch gets tight. And the roof runs on over the gap up to the dock, which keeps that same jump flat.
//
// The map is 38 rows high. The top eight are open sky, so that nine rows are free over the highest place in
// it, the top of the walk-under stack once it has lifted. The walls and the roof go on up through them.
// Nobody stands above row 26, so a jump never reaches the picture's top.
//
// One character per tile: '.' empty, '#' solid, 'S' spawn, 'F' goal, 'C' checkpoint, 'i' sign, '?'
// block, 'c' Relic Coin, 'x' Crate-Crab, 's' Echo switch, 'D' gate, 't' Steam-Turtle.
import type { CargoSpec, HungCargo } from '../game/cargo.ts'
import { TILE } from '../physics/constants.ts'
import type { ArtKit } from './art-kit.ts'

export const COLS = 195
/** Open sky on top. Every row below is counted from under it. */
export const SKY_ROWS = 8
const ROWS = SKY_ROWS + 30
/** The low dock, and the goods and quays the lifts lead up to. */
export const DOCK_ROW = SKY_ROWS + 29
export const GOODS_ROW = SKY_ROWS + 23
export const HIGH_ROW = SKY_ROWS + 18
/** The last row of the roof over the second half. */
const ROOF_ROW = SKY_ROWS + 15

/** The moment's places, in tiles. */
export const MOMENT = {
  lift: { col: 150, cols: 4, tiles: 4 },
  /** The roof's shaft, and the stack that stands in the middle of it. */
  shaft: { from: 160, to: 162 },
  stackCol: 160.5,
  farDock: { from: 166, to: 176 },
} as const

/**
 * The moment's calls, in frames. The lift waits for Pip and stays up while he stands on it. The stack
 * starts `stackAfterF` frames after he has left the lift at its far end. Measured: at 45 only a jump from a
 * standstill got a slow Echo through, at 16 a fast one with a run-up slips in; 22 lets the slow one through
 * from every jump and no fast one that had a run-up. That is for a fresh lift:
 * a hop on it opens the stack as well, and then a fast Echo can get through too.
 */
export const CLOCK = {
  /** The lift's way up. */
  liftSpeed: 4,
  /** Frames Pip may be off the lift before it starts back down. */
  returnAfterF: 60,
  /** Frames after he leaves the lift at its far end before the stack starts to rise. */
  stackAfterF: 22,
  /** How long the stack stays up, and its speed. */
  stackStands: 120,
  stackSpeed: 4,
} as const

/** Where each piece stands in `CARGO`. */
export const CARGO_INDEX = { firstLift: 0, crab: 1, shuttle: 2, walkUnder: 3, practiceLift: 4, lift: 5, stack: 6 } as const

const LIFT: HungCargo = {
  look: 'pallet',
  col: MOMENT.lift.col,
  row: DOCK_ROW,
  cols: MOMENT.lift.cols,
  rows: 1,
  path: { axis: 'y', tiles: -MOMENT.lift.tiles, speed: CLOCK.liftSpeed, holdF: 0 },
  calls: { by: 'rider', returnAfterF: CLOCK.returnAfterF },
}
const STACK: HungCargo = {
  look: 'container',
  finish: 'navy',
  col: MOMENT.stackCol,
  row: SKY_ROWS + 14,
  cols: 2,
  rows: 15,
  solid: true,
  path: {
    axis: 'y',
    tiles: -13,
    speed: CLOCK.stackSpeed,
    holdF: 0,
    farHoldF: CLOCK.stackStands,
  },
  // Who passes under it and does not jump off the Echo drops in front of the far dock, which is too high from
  // there. The stack lifts for him again, and he walks back to the lift.
  calls: { by: 'leaving', cargo: CARGO_INDEX.lift, afterF: CLOCK.stackAfterF, letsOut: { fromCol: 163, toCol: 165 } },
}

/** The level's moving cargo. The lifts rest inside the floor, flush with it, over solid tiles. */
export const CARGO: readonly CargoSpec[] = [
  {
    look: 'pallet',
    col: 13,
    row: DOCK_ROW,
    cols: 4,
    rows: 1,
    path: { axis: 'y', tiles: -6, speed: 2, holdF: 0 },
    calls: { by: 'rider', returnAfterF: CLOCK.returnAfterF },
  },
  { look: 'container', finish: 'teal', col: 31, row: GOODS_ROW + 1, cols: 6, rows: 2, path: { axis: 'x', tiles: 8, speed: 0.5, holdF: 60 } },
  { look: 'container', finish: 'timber', col: 53, row: DOCK_ROW, cols: 6, rows: 2, path: { axis: 'x', tiles: 6, speed: 1, holdF: 45 } },
  { look: 'container', finish: 'timber', col: 110, row: SKY_ROWS + 16, cols: 3, rows: 13, solid: true, path: { axis: 'y', tiles: -13, speed: 4, holdF: 60, farHoldF: 120 } },
  {
    look: 'pallet',
    col: 117,
    row: DOCK_ROW,
    cols: 4,
    rows: 1,
    path: { axis: 'y', tiles: -6, speed: 2, holdF: 0 },
    calls: { by: 'rider', returnAfterF: CLOCK.returnAfterF },
  },
  LIFT,
  STACK,
]

function buildRows(): readonly string[] {
  const grid = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => '.'))
  const fill = (fromCol: number, toCol: number, fromRow: number, toRow = fromRow, ch = '#'): void => {
    for (let row = fromRow; row <= toRow; row++) for (let col = fromCol; col <= toCol; col++) grid[row][col] = ch
  }
  fill(0, 0, 0, ROWS - 1)
  fill(COLS - 1, COLS - 1, 0, ROWS - 1)
  // The low dock, with open water after the first flag.
  fill(1, 51, DOCK_ROW)
  fill(70, COLS - 2, DOCK_ROW)
  // The first goods.
  fill(17, 27, GOODS_ROW, DOCK_ROW)
  // The crab's pen.
  fill(75, 75, DOCK_ROW - 1)
  fill(83, 83, DOCK_ROW - 1)
  // The crates after the switch, the turtle's far end, and the wall over the gate.
  fill(93, 94, DOCK_ROW - 3, DOCK_ROW - 1)
  fill(101, 101, DOCK_ROW - 1)
  fill(104, 104, 0, DOCK_ROW - 4)
  // The roof, with a shaft for each stack.
  fill(105, MOMENT.farDock.from, 0, ROOF_ROW)
  fill(110, 112, 0, ROOF_ROW, '.')
  fill(MOMENT.shaft.from, MOMENT.shaft.to, 0, ROOF_ROW, '.')
  // The practice ride's goods, the far dock and the step down from it.
  fill(134, 140, GOODS_ROW, DOCK_ROW)
  fill(MOMENT.farDock.from, MOMENT.farDock.to, HIGH_ROW, DOCK_ROW)
  fill(177, 181, GOODS_ROW, DOCK_ROW)

  const put = (ch: string, col: number, row: number): void => {
    grid[row][col] = ch
  }
  put('S', 2, DOCK_ROW - 1)
  put('i', 6, DOCK_ROW - 1)
  put('x', 33, GOODS_ROW)
  put('c', 42, SKY_ROWS + 20)
  put('C', 48, DOCK_ROW - 1)
  put('?', 72, DOCK_ROW - 4)
  put('x', 79, DOCK_ROW - 1)
  put('C', 86, DOCK_ROW - 1)
  put('s', 91, DOCK_ROW - 3)
  put('t', 98, DOCK_ROW - 1)
  put('D', 104, DOCK_ROW - 1)
  put('c', 127, SKY_ROWS + 16)
  put('C', 143, DOCK_ROW - 1)
  // The ride board again, right before the lift of the moment.
  put('i', 146, DOCK_ROW - 1)
  put('c', 159, SKY_ROWS + 16)
  put('F', 190, DOCK_ROW - 1)
  return grid.map((row) => row.join(''))
}

/** The rows the catalogue loads. Every level module exports this name, so the loader is uniform. */
export const LEVEL_ROWS: readonly string[] = buildRows()
export const LEVEL_2_2_ROWS = LEVEL_ROWS

/** The flags, each right before a hard spot: the water, the switch and gate, and the moment. */
export const FLAG = { water: 48, gate: 86, moment: 143 } as const
export const FLAG_COLS: readonly number[] = [FLAG.water, FLAG.gate, FLAG.moment]

/** Where the level's sections end, in x pixels: on the dock past the water, past the gate, and at the last flag. */
export const LEVEL_2_2_SECTION_BOUNDS: readonly number[] = [70 * TILE, 105 * TILE, FLAG.moment * TILE]

/** The spot the tile view's thumbnail is framed on: the great stack in its shaft, and the far dock beside it. */
export const LEVEL_2_2_HERO = { x: (MOMENT.stackCol + 0.5) * TILE, y: HIGH_ROW * TILE } as const

const ART_KIT: ArtKit = {
  name: 'brasswater-harbour',
  board: 'ride',
  // The board before the moment: the slow Echo (C) is the one that glides under the great stack.
  rideMarks: [{ col: 146, lane: 'slow' }],
  cargo: [
    // The first goods, the pen, the crates after the switch and the practice ride's goods.
    { fromCol: 17, toCol: 21, fromRow: GOODS_ROW, toRow: DOCK_ROW - 1, finish: 'timber' },
    { fromCol: 22, toCol: 27, fromRow: GOODS_ROW, toRow: DOCK_ROW - 1, finish: 'teal' },
    { fromCol: 75, toCol: 75, fromRow: DOCK_ROW - 1, toRow: DOCK_ROW - 1, finish: 'timber' },
    { fromCol: 83, toCol: 83, fromRow: DOCK_ROW - 1, toRow: DOCK_ROW - 1, finish: 'timber' },
    { fromCol: 93, toCol: 94, fromRow: DOCK_ROW - 3, toRow: DOCK_ROW - 1, finish: 'navy' },
    { fromCol: 101, toCol: 101, fromRow: DOCK_ROW - 1, toRow: DOCK_ROW - 1, finish: 'timber' },
    { fromCol: 134, toCol: 140, fromRow: GOODS_ROW, toRow: DOCK_ROW - 1, finish: 'timber' },
    { fromCol: 177, toCol: 181, fromRow: GOODS_ROW, toRow: DOCK_ROW - 1, finish: 'teal' },
  ],
  signals: [
    { cargo: CARGO_INDEX.practiceLift, col: 121.5, row: ROOF_ROW, points: 'right' },
    { cargo: CARGO_INDEX.lift, col: 154.5, row: ROOF_ROW, points: 'right' },
  ],
  // The winch house over the yard: the shed the two stacks are lifted through, with a shaft for each.
  winchHouses: [
    {
      fromCol: 105,
      toCol: MOMENT.farDock.from,
      fromRow: 0,
      toRow: ROOF_ROW,
      shafts: [
        { fromCol: 110, toCol: 112 },
        { fromCol: MOMENT.shaft.from, toCol: MOMENT.shaft.to },
      ],
    },
  ],
  // A hatch in the dock where each lift rests, so the lift is seen sitting in the floor.
  hatches: [
    { fromCol: 13, toCol: 16, row: DOCK_ROW },
    { fromCol: 117, toCol: 120, row: DOCK_ROW },
    { fromCol: MOMENT.lift.col, toCol: MOMENT.lift.col + MOMENT.lift.cols - 1, row: DOCK_ROW },
  ],
  // The yard's ground is a low dock at low tide: under the winch house, and on to the goal.
  lowDock: [
    { fromCol: 105, toCol: MOMENT.farDock.from - 1, row: DOCK_ROW },
    { fromCol: 177, toCol: COLS - 2, row: DOCK_ROW },
  ],
  // Water pours off the great stack's underside as it is lifted, and splashes as Pip glides through.
  sprays: [{ cargo: CARGO_INDEX.stack }],
  decor: [
    { kind: 'piles', col: 1, row: DOCK_ROW, tiles: 51 },
    { kind: 'lamp', col: 4, floorRow: DOCK_ROW, height: 34 },
    { kind: 'rope', col: 9, floorRow: DOCK_ROW },
    { kind: 'bollard', col: 50.4, floorRow: DOCK_ROW },
    { kind: 'piles', col: 70, row: DOCK_ROW, tiles: 124 },
    { kind: 'rope', col: 88, floorRow: DOCK_ROW },
    { kind: 'rope', col: 145, floorRow: DOCK_ROW },
    // On the far dock, right at its edge: the first of it he sees.
    { kind: 'lamp', col: MOMENT.farDock.from, floorRow: HIGH_ROW, height: 30 },
    { kind: 'flagpole', col: 188, floorRow: DOCK_ROW, height: 58 },
  ],
}

/** Catalogue metadata: the level's id, the name the tile view draws and the set it is grouped under. */
export const LEVEL_META = {
  id: '2-2',
  name: 'HEAVY LIFTING',
  set: 'WORLD 2',
  role: 'develop',
  hero: LEVEL_2_2_HERO,
  sectionBounds: LEVEL_2_2_SECTION_BOUNDS,
  hint: 'a lift rises while you stand on it — jump, leave a slow Echo with {echo}, and it glides under the crane’s stack',
  echoMomentum: true,
  echoByRunKey: true,
  wholeGhostPresses: true,
  music: 'heavy-lifting',
  cargo: CARGO,
  artKit: ART_KIT,
} as const
