// Test room "MOMENTUM ECHO" — the world 2 momentum Echo's four rules on one grey corridor, loaded
// from `?level=test-momentum-echo`. It exists so the goal's play gate 1 can be played before any
// world 2 level is built (`Echo Sky Run World 2 Teaches the Echo to Carry Momentum` § Play gates).
//
// The rule set, from `src/game/sim.ts` `stepMomentumEchoes` and `src/echo/echo.ts`:
//
//   (a) a placed Echo keeps Pip's horizontal speed and has NO friction — it travels by that speed
//       every frame until it vanishes at `ECHO_LIFE_F` 240 or a wall zeroes it. So the beat is
//       *distance travelled*, not "where it stops": sprint (3.0 px/f) covers ~45 tiles and walk
//       (~1.25) ~19, which is why the corridor is far wider than the design guide's "one screen or
//       two" — a room narrower than ~19 tiles lets both Echoes reach the far wall and proves nothing.
//   (b) a wall zeroes the speed and the Echo never passes the wall's near edge.
//   (c) a Pip standing on it is carried by its own per-frame delta.
//   (d) the room is short: the goal tile `F` is reachable on foot in well under 30 s.
//
// One character per tile: '.' empty, '#' solid, 'S' spawn, 'F' goal. The floor is rows 10-13, so the
// walkway is row 9. Both edges are closed full height, so an Echo can only leave the room by expiring.
//
// The beats are taken from the spawn, in the direction named below — the spawn is the marked spot
// both placements share, and the probe reads every number back through `window.__echoSkyRun`:
//
//   beat (a)  run RIGHT from `S` to sprint (the P-meter needs 112, +2/frame at RUN_MAX), jump, place;
//             repeat at walk speed. The Echoes run out their 240 frames against open sky.
//   beat (b)  run LEFT from `S`, jump, place; the Echo meets the left wall ~2 tiles away.
//   beat (c)  place at walk speed as in (a), land on the Echo, release every key, ride 60 frames.
//   beat (d)  run RIGHT from `S` to `F` with no Echo at all.
//
// `src/levels/sim-rules.test.ts` proves the room's `echoMomentum` reaches the sim; the numbers
// themselves are the browser probe's, recorded on the task page — a unit suite cannot stand in for
// the room being playable.

const COLS = 72
const ROWS = 14
/** The walkway's row: the floor's top row is one below it. */
const WALK_ROW = 9
/** The row of the floor's top surface. */
const FLOOR_ROW = 10
/** The goal's column. One clear column to the right wall, so the flag is not drawn inside it. */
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

  // The floor, and both edges closed full height. Nothing else is solid: every beat needs open sky,
  // and a mid-corridor pillar would stop the sprint Echo before its 240 frames were spent.
  fillSolid(grid, 0, COLS - 1, FLOOR_ROW, ROWS - 1)
  fillSolid(grid, 0, 0, 0, ROWS - 1)
  fillSolid(grid, COLS - 1, COLS - 1, 0, ROWS - 1)

  put(grid, 4, WALK_ROW, 'S')
  put(grid, GOAL_COL, WALK_ROW, 'F')

  return grid.map((row) => row.join(''))
}

/** The room's id and name, and the flag that turns the momentum Echo on for it. */
export const LEVEL_META = { id: 'test-momentum-echo', name: 'MOMENTUM ECHO', echoMomentum: true } as const

/** The columns the beats stand in, in reading order — the room's own map for a probe or a reader. */
export const MOMENTUM_ECHO_COLS = {
  spawn: 4,
  goal: GOAL_COL,
  rightWall: COLS - 1,
} as const

/** The rows the test-room loader reads. */
export const LEVEL_ROWS = buildRows()
