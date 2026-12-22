// Test room "WINDMILL GYM" — every windmill interaction side by side, loaded from
// `?level=test-windmill-gym`.
//
// The windmill is a lift: four level treads at its sail tips are one-way tops, it turns clockwise once
// per 300 frames about a hub, and nothing on the wheel hurts. Of the shipped levels 1-1 has one; the
// retired 1-3, Windmill Rise (`?level=test-old-1-3`), was built round one. `test-props` places one only to
// prove the wiring exists — it shows none of the interactions a level uses the mill for. This room is the
// mill's own gym, and `src/game/windmill-gym.test.ts` drives every station through the real simulation
// step, never a prop function in isolation.
//
//   station 1  cols  2-11  free wheel: ride up the left side and over the crest, ride down the right
//                          side and be set on the floor, step off at the bottom, step off at the
//                          crest onto the hub, stand in the blade path, the full 300 f cycle
//   station 2  cols 17-28  mill wall: the crest tread sinks behind the wall top and sets the rider on
//                          it (the old 1-3's geometry — hub three columns short of the wall face)
//   station 3  cols 33-40  crest wall: the crest tread carries the rider into a wall, which stops him
//                          while the tread moves on beneath
//   station 4  cols 49-58  Echo wheel: an Echo platform placed on the wheel's arc (the test places it)
//
// Two of the four wheels (stations 1 and 2) also prove the single global `sim.riding` index still
// selects the right wheel's tread: a rider on station 1 reports a station-1 tread and a rider on
// station 2 reports a station-2 tread.
//
// One character per tile: '.' empty, '#' solid, 'S' spawn, 'F' goal, 'm' windmill. The floor is rows
// 10-13, so the walkway is row 9 and every wheel's hub cell sits five rows up, which puts its low
// tread half a tile over the walkway — the boarding height the old 1-3 uses.

const COLS = 88
const ROWS = 14
/** The walkway's row: the floor's top row is one below it. */
const WALK_ROW = 9
/** The row of the floor's top surface. */
const FLOOR_ROW = 10

function blank(): string[][] {
  return Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => '.'))
}

function put(grid: string[][], col: number, row: number, ch: string): void {
  grid[row][col] = ch
}

function fillSolid(grid: string[][], firstCol: number, lastCol: number, firstRow: number, lastRow: number): void {
  for (let row = firstRow; row <= lastRow; row++) {
    for (let col = firstCol; col <= lastCol; col++) grid[row][col] = '#'
  }
}

function buildRows(): readonly string[] {
  const grid = blank()

  // The floor, and both edges closed full height.
  fillSolid(grid, 0, COLS - 1, FLOOR_ROW, ROWS - 1)
  fillSolid(grid, 0, 0, 0, ROWS - 1)
  fillSolid(grid, COLS - 1, COLS - 1, 0, ROWS - 1)

  // Station 1 — the free wheel. Open sky above and open floor below, so the rider goes over the crest
  // and is set down on the floor on the far side. The hub is directly under the crest: a rider who
  // steps off at the top lands on it.
  put(grid, 6, 5, 'm')

  // Station 2 — the mill wall, the 1-3 shape: the hub three columns short of a wall whose top is one
  // row below the crest, so the crest tread sinks behind the wall top and sets the rider on it.
  put(grid, 20, 5, 'm')
  fillSolid(grid, 21, 28, 2, WALK_ROW)

  // Station 3 — the crest wall: a wall on the wheel's right at crest height. The crest tread carries
  // the rider right into it; the wall stops him and the tread moves on beneath. It stops at row 4 so
  // the low tread's boarding sweep at the bottom stays clear.
  put(grid, 36, 5, 'm')
  fillSolid(grid, 37, 39, 1, 4)

  // Station 4 — the Echo wheel. Free-standing like station 1; the test places an Echo on its arc.
  put(grid, 52, 5, 'm')

  put(grid, 1, WALK_ROW, 'S')
  put(grid, COLS - 2, WALK_ROW, 'F')

  return grid.map((row) => row.join(''))
}

/** The room's id and name. */
export const LEVEL_META = { id: 'test-windmill-gym', name: 'WINDMILL GYM' } as const

/** The rows the test-room loader reads. */
export const LEVEL_ROWS = buildRows()

/** The columns the wheels stand in, in reading order — the gym's own map for the tests. */
export const WINDMILL_GYM_COLS = [6, 20, 36, 52] as const
