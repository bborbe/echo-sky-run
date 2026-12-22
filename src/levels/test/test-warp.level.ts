// Test room "WARP" — world 3's warp on one grey corridor, loaded from `?level=test-warp`. It exists
// so the goal's play gate 1 can be played before any world 3 level is built
// (`Echo Sky Run World 3 Lets Pip Warp Back to the Echo` § Play gates).
//
// The rule set, from `src/echo/echo.ts` and `src/game/sim.ts`:
//
//   W1  the warp target is the most recently placed live Echo, never the nearest.
//   W2  the target is consumed on the arrival frame; a plate it held would release with it.
//   W3  Pip arrives with his own velocity 0 — no carry, no inherited fall.
//   W4  a warp whose spot something has moved into is refused: Pip does not move and the bubble
//       reads `NO ROOM`. With no Echo at all the bubble reads `JUMP THEN C` instead.
//   W5  a rope is drawn while a warp is available, and only then.
//   W6  the press that leaves an Echo never warps, however long it is held; only a new press does.
//
// The beats, from the spawn:
//
//   (a) run RIGHT, jump, press C to place A at about col 12; run on, jump, place B at about col 16.
//       Hold C. Pip arrives at B's box, not A's — W1 — and B is gone afterwards — W2.
//   (b) the same warp leaves him at rest: release everything after it and he falls straight down,
//       with no horizontal drift — W3.
//   (c) while any Echo is alive a rope runs from Pip to it; once the last one is consumed the
//       rope is gone — W5.
//   (d) place an Echo in the piston column (about col 20) just above the head while the piston is
//       down, then wait for the rise. The head moves into the Echo's box, and holding C there
//       refuses with `NO ROOM` — W4.
//
// `src/levels/sim-rules.test.ts` proves the room's `warp` flag reaches the sim; the numbers are the
// browser probe's, recorded on the task page — a unit suite cannot stand in for the room being
// playable.

const COLS = 48
const ROWS = 14
/** The walkway's row: the floor's top row is one below it. */
const WALK_ROW = 9
/** The row of the floor's top surface. */
const FLOOR_ROW = 10
/** The ledge a warp is meant to land Pip on, so the arrival is a landing rather than a fall. */
const LEDGE_ROW = 6
const LEDGE_FIRST = 24
const LEDGE_LAST = 28
/** The piston's column — the blocked-spot beat stands here. */
const PISTON_COL = 20
const GOAL_COL = COLS - 3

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

  // The floor, and both edges closed full height, so an Echo can only leave by being consumed.
  fillSolid(grid, 0, COLS - 1, FLOOR_ROW, ROWS - 1)
  fillSolid(grid, 0, 0, 0, ROWS - 1)
  fillSolid(grid, COLS - 1, COLS - 1, 0, ROWS - 1)

  // The landing ledge: a warp out of the corridor lands here rather than dropping back to the floor.
  fillSolid(grid, LEDGE_FIRST, LEDGE_LAST, LEDGE_ROW, LEDGE_ROW)

  // The one moving thing: a piston whose rise is what blocks an Echo's spot for beat (d).
  put(grid, PISTON_COL, WALK_ROW, 'p')

  put(grid, 4, WALK_ROW, 'S')
  put(grid, GOAL_COL, WALK_ROW, 'F')

  return grid.map((row) => row.join(''))
}

/** The room's id and name, and the flag that turns the warp on for it. */
export const LEVEL_META = { id: 'test-warp', name: 'WARP', warp: true } as const

/** The columns the beats stand in, in reading order — the room's own map for a probe or a reader. */
export const WARP_COLS = {
  spawn: 4,
  firstPlacement: 12,
  secondPlacement: 16,
  piston: PISTON_COL,
  ledgeFirst: LEDGE_FIRST,
  ledgeLast: LEDGE_LAST,
  goal: GOAL_COL,
} as const

/** The rows the test-room loader reads. */
export const LEVEL_ROWS = buildRows()
