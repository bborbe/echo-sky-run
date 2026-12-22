// Test room "GLOW-BAT" — world 3's Glow-Bat beside the warp, loaded from `?level=test-glow-bat`. The
// room runs with `warp: true` so the bat's dive can be played against the warp hold.
//
// Two beats, left to right:
//
//   (a) WATCH — a bat hangs over the first stretch of floor. Jump under it and tap C at the top of
//       the jump to place an Echo mid-air (the game refuses an Echo at Pip's feet on the floor); the
//       bat locks the Echo's spot, announces, dives to it and returns. Pip has already run on, so
//       the dive is free to watch. Without an Echo in range the bat only hangs.
//   (b) BAIT AND WAIT — steps climb to the high platform. Jump and tap C to place an Echo on the
//       platform under the second bat, then walk back off the dive spot. The bat locks the Echo's
//       spot the moment it is placed, announces, and flies a straight line to it. While it announces
//       or dives it cannot be stomped and touching it hurts, so warping back then drops Pip onto the
//       bat and hurts; warping back during its pause to a high enough Echo lands Pip on the resting bat and stomps it; and
//       waiting for the bat to return to its place makes the same warp land Pip safely on the
//       platform, beside the goal. Nothing is a dead end: the steps climb back up, and a death
//       respawns Pip at the start to try again.
//
// The exact columns are exported in `GLOW_BAT_ROOM_COLS` so the room's own test and the browser
// probe read the same map the level draws.

const COLS = 60
const ROWS = 14
/** The row of the floor's top surface. */
const FLOOR_ROW = 11
/** The row the first bat hangs in, over the opening stretch of floor. */
const WATCH_BAT_ROW = 4
const WATCH_BAT_COL = 10
/** The two steps up to the platform: (first, last) columns and the top row of each. */
const STEP_A = { first: 20, last: 21, top: 9 } as const
const STEP_B = { first: 22, last: 23, top: 7 } as const
/** The high platform: where the Echo is placed and where the second bat guards. */
const PLATFORM = { first: 24, last: 38, top: 5 } as const
/** The second bat, hanging above the platform's right half. */
const PLATFORM_BAT_COL = 35
const PLATFORM_BAT_ROW = 2
const SPAWN_COL = 3
const GOAL_COL = 37
const GOAL_ROW = 4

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

  // The floor and both closed edges, so the room has no way out but the goal.
  fillSolid(grid, 0, COLS - 1, FLOOR_ROW, ROWS - 1)
  fillSolid(grid, 0, 0, 0, ROWS - 1)
  fillSolid(grid, COLS - 1, COLS - 1, 0, ROWS - 1)

  // Two steps and the high platform.
  fillSolid(grid, STEP_A.first, STEP_A.last, STEP_A.top, FLOOR_ROW - 1)
  fillSolid(grid, STEP_B.first, STEP_B.last, STEP_B.top, FLOOR_ROW - 1)
  fillSolid(grid, PLATFORM.first, PLATFORM.last, PLATFORM.top, FLOOR_ROW - 1)

  // The two bats, the spawn and the goal (which sits on the platform's top row, one row above it).
  put(grid, WATCH_BAT_COL, WATCH_BAT_ROW, 'G')
  put(grid, PLATFORM_BAT_COL, PLATFORM_BAT_ROW, 'G')
  put(grid, SPAWN_COL, FLOOR_ROW - 1, 'S')
  put(grid, GOAL_COL, GOAL_ROW, 'F')

  return grid.map((row) => row.join(''))
}

/** The room's id and name, and the flag that turns the warp on for it. */
export const LEVEL_META = { id: 'test-glow-bat', name: 'GLOW-BAT', warp: true } as const

/** The columns and rows the beats stand in, in reading order — the room's own map for a probe. */
export const GLOW_BAT_ROOM_COLS = {
  spawn: SPAWN_COL,
  watchBat: WATCH_BAT_COL,
  stepAFirst: STEP_A.first,
  stepBLast: STEP_B.last,
  platformFirst: PLATFORM.first,
  platformLast: PLATFORM.last,
  platformTopRow: PLATFORM.top,
  platformBat: PLATFORM_BAT_COL,
  goal: GOAL_COL,
  floorRow: FLOOR_ROW,
} as const

/** The rows the test-room loader reads. */
export const LEVEL_ROWS = buildRows()
