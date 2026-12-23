// Test room "ECHO ROOMS" — World 5's per-room Echo supply in three short rooms in a row, loaded from
// `?level=test-echo-rooms`. It exists only to show the feature, not as a designed level:
//
//   (0) cols 1..15, level start to the first checkpoint: ONE Echo, and the whole room is a won place,
//       so a spent supply leaves Pip outside no won place; its sign shows the Echo key and a backward
//       clock hand, the room's rewind picture.
//   (1) cols 17..34, first checkpoint to the second: ONE Echo and an 8-tile gap whose far floor is 7
//       tiles (112 px) higher, above the 85 px sprint-jump apex. The far platform is the room's won
//       place: with no Echoes left Pip standing before the gap is outside the won place, so the
//       spent outline pulses while he holds the Echo key to turn time back.
//   (2) cols 36..62, second checkpoint to the goal: NO limit. Nothing is counted, refused or shown.
//
// The two checkpoints (`C`) sit on the walk row above their floors. Each room's sign is drawn from
// the rule at its declared tile; the room with no limit has no sign.

const COLS = 64
const ROWS = 14
/** The left rooms' floor top row and the row Pip stands in on it. */
const FLOOR_ROW = 12
const WALK_ROW = FLOOR_ROW - 1
/** The far platform's top row (7 tiles = 112 px above the left floor) and its walk row. */
const HIGH_ROW = FLOOR_ROW - 7
const HIGH_WALK_ROW = HIGH_ROW - 1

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

export const ECHO_ROOMS_COLS = {
  leftWall: 0,
  rightWall: COLS - 1,
  spawn: 2,
  checkpointA: 16,
  gapFirst: 23,
  gapLast: 30,
  farFirst: 31,
  checkpointB: 35,
  goal: 60,
  signA: 5,
  signB: 18,
  // Two tiles before the checkpoint that begins room 2, so the sign is read before the room begins.
  signC: 33,
} as const

function buildRows(): readonly string[] {
  const grid = blank()
  // Both walls run the full height, so nothing leaves the room sideways.
  fillSolid(grid, ECHO_ROOMS_COLS.leftWall, ECHO_ROOMS_COLS.leftWall, 0, ROWS - 1)
  fillSolid(grid, ECHO_ROOMS_COLS.rightWall, ECHO_ROOMS_COLS.rightWall, 0, ROWS - 1)
  // Room 0 and the near side of room 1: the left floor, ending at the gap's near lip.
  fillSolid(grid, 1, ECHO_ROOMS_COLS.gapFirst - 1, FLOOR_ROW, ROWS - 1)
  // Room 1's far platform, and room 2's floor, 6 tiles higher, running to the right wall.
  fillSolid(grid, ECHO_ROOMS_COLS.farFirst, ECHO_ROOMS_COLS.rightWall - 1, HIGH_ROW, ROWS - 1)

  put(grid, ECHO_ROOMS_COLS.spawn, WALK_ROW, 'S')
  put(grid, ECHO_ROOMS_COLS.checkpointA, WALK_ROW, 'C')
  put(grid, ECHO_ROOMS_COLS.checkpointB, HIGH_WALK_ROW, 'C')
  put(grid, ECHO_ROOMS_COLS.goal, HIGH_WALK_ROW, 'F')

  return grid.map((row) => row.join(''))
}

export const LEVEL_META = {
  id: 'test-echo-rooms',
  name: 'ECHO ROOMS',
  echoRooms: [
    {
      echoes: 1,
      picture: 'rewinds',
      sign: { col: ECHO_ROOMS_COLS.signA, row: WALK_ROW },
      // The whole room counts as won: with the supply spent the outline does not pulse here.
      won: [{ col: 0, row: 0, cols: ECHO_ROOMS_COLS.checkpointA, rows: ROWS }],
    },
    {
      echoes: 1,
      picture: 'rises',
      sign: { col: ECHO_ROOMS_COLS.signB, row: WALK_ROW },
      // Only the far platform counts as won.
      won: [{ col: ECHO_ROOMS_COLS.farFirst, row: 0, cols: ECHO_ROOMS_COLS.checkpointB - ECHO_ROOMS_COLS.farFirst, rows: ROWS }],
    },
    {
      echoes: null,
      picture: 'warps',
      sign: { col: ECHO_ROOMS_COLS.signC, row: HIGH_WALK_ROW },
      won: [],
    },
  ],
} as const

/** The rows the test-room loader reads. */
export const LEVEL_ROWS = buildRows()
