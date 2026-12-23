// Test room "THE SPILLWAY" — World 4's flowing water and the Spark-Eel on their own. Loaded from
// `?level=test-current`.
//
// Three streams in a row, each on a bank level with the water's surface:
//   1. a stream flowing right, ending at a wall with an Echo switch and a door: an Echo placed in the
//      water floats up and drifts with the current, comes to rest on the switch at the wall and holds
//      the door open until it fades;
//   2. a stream flowing right with one Spark-Eel: its stretch is dark in the calm, flickers in the
//      announcement and fires white-blue in the shock; Pip floating through is hit by the shock;
//   3. a stream flowing left with a pier in the middle: the current carries an Echo left, and the
//      pier stops it.
//
// Its only purpose is to try the rules by hand.
//
// One character per tile: '.' empty, '#' solid, 'S' spawn, 'F' goal, 's' Echo switch, 'D' Echo door,
// '}' flowing water right, '{' flowing water left, 'Z' Spark-Eel.
const COLS = 64
const ROWS = 14
/** The water row: its top is the bank top, so the stream's surface is level with the banks. */
const WATER_ROW = 10
const FLOOR_ROW = 11

function buildRows(): readonly string[] {
  const grid = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => '.'))
  const put = (col: number, row: number, ch: string): void => {
    grid[row][col] = ch
  }
  // The floor under everything, and the bank at the water's level.
  for (let row = FLOOR_ROW; row < ROWS; row++) for (let col = 0; col < COLS; col++) grid[row][col] = '#'
  for (let col = 0; col < COLS; col++) grid[WATER_ROW][col] = '#'
  // Stream 1: flowing right, to the switch wall.
  for (let col = 6; col <= 22; col++) put(col, WATER_ROW, '}')
  // Stream 2: flowing right, with the Spark-Eel mid-stream.
  for (let col = 28; col <= 40; col++) put(col, WATER_ROW, '}')
  put(34, WATER_ROW, 'Z')
  // Stream 3: flowing left, with the pier in the middle.
  for (let col = 44; col <= 51; col++) put(col, WATER_ROW, '{')
  for (let col = 54; col <= 60; col++) put(col, WATER_ROW, '{')
  // Walls that stop an Echo on the surface: the switch wall at the end of stream 1, and the pier.
  for (let row = 9; row <= 10; row++) {
    put(23, row, '#')
    put(52, row, '#')
    put(53, row, '#')
  }
  put(22, 9, 's')
  put(24, 9, 'D')
  put(1, 9, 'S')
  put(62, 9, 'F')
  return grid.map((row) => row.join(''))
}

/** The rows the test-room loader reads. */
export const LEVEL_ROWS = buildRows()

/** The room's id and name. */
export const LEVEL_META = {
  id: 'test-current',
  name: 'THE SPILLWAY',
} as const
