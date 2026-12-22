// Test room "FAIR WARP" — the plain room for the grid's third "Prove These First" risk: *warp and
// limited Echoes feel unfair*. It exists before any World 3 or World 5 level is built on them
// (`Echo Sky Run Level Grid` § Prove These First).
//
// Four short parts, each in its own room with its own checkpoint (`C`), all in one horizontal band
// so the checkpoints stay in level order. The level opts into the warp (`warp: true`) and the Echo
// limit (`echoLimit: 2`): a room is the stretch between two checkpoints, a new checkpoint refills the
// supply, and a room whose supply is spent and whose Echoes are all gone restarts at once at its
// checkpoint when Pip can no longer finish it without an Echo.
//
// Every height is chosen against the measured sprint jump (171 px reach, 85 px apex):
//   - the ledge drop is 96 px, so the lower floor cannot be jumped back up;
//   - the door plus the solid above it is 112 px tall, so the doorway cannot be jumped over;
//   - the moving wall is 96 px tall, so it cannot be jumped over;
//   - both Echo gaps are 12 tiles (192 px) wide, 21 px wider than a sprint jump carries.
//
//   (a) TIMED DOOR, cols 1..29 — the upper ledge (row 7) holds the spawn, the checkpoint and a
//       switch-started timed door (`K`). The lower floor (row 13, cols 1..8) holds the Echo switch
//       (`s`) and is a one-way drop. Place an Echo mid-air in the doorway from the ledge's left of
//       the door, drop off the ledge, step on the switch (the door opens for 3 s), and hold C to warp
//       back to the Echo while the door is open. Too slow and the shut door refuses the warp with
//       `NO ROOM`; step off and back on the switch to re-arm it. Walking off the lower floor's right
//       end (col 9) drops out of the map and restarts the room.
//   (b) MOVING WALL, cols 29..56 — the floor (row 9) carries a moving wall (`M`, cols 34..46) that
//       sweeps left from the track's right end and back. Leave an Echo mid-air in the wall's path,
//       get back to the left of the track, and once the wall has swept over the Echo and reached its
//       left end, warp back to the Echo: it is now behind the wall, and the way on is to its right.
//       Warping while the wall covers the Echo refuses with `NO ROOM`; warping while the wall is
//       still right of the Echo lands on its near side.
//   (c) BLOCKED ECHO, cols 56..80 — a cyclic timed door (`T`, col 66) shuts for 180 of every 240
//       frames. An Echo placed in its doorway is blocked while the door is shut, so the warp is
//       refused with `NO ROOM`; the way on is to wait for the door to open and walk through.
//   (d) ECHO LIMIT, cols 80..132 — a small room with two 12-tile gaps. Each gap needs one Echo.
//       Waste one and the last is spent on the first gap; with no Echoes left and no way on, the
//       room restarts at once at its checkpoint with both Echoes back. Falling restarts the room the
//       same way. The goal flag stands on the last platform.
//
// `src/game/sim.fair-warp.test.ts` proves the room through the real `stepSim`: a scripted clear, the
// door's timing sweep, the Echo orders and the automatic restart.

const COLS = 134
const ROWS = 14

/** Part (b), (c) and (d) walk on a floor whose top surface is this row. */
const FLOOR_ROW = 9
const WALK_ROW = FLOOR_ROW - 1
/** Part (a)'s upper ledge: its floor row and the row a walker stands in on it. */
const LEDGE_ROW = 7
const LEDGE_WALK_ROW = LEDGE_ROW - 1
/** Part (a)'s lower floor is the bottom row: the drop off the ledge is 6 tiles (96 px). */
const LOWER_ROW = 13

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

/** Where everything stands, for the room's tests and the browser probe. */
export const FAIR_COLS = {
  leftWall: 0,
  rightWall: 133,
  // (a) timed door
  spawn: 3,
  checkpointA: 4,
  doorA: 8,
  switchA: 2,
  ledgeFirst: 3,
  ledgeLast: 29,
  lowerFirst: 1,
  lowerLast: 8,
  // (b) moving wall
  checkpointB: 31,
  wallFirst: 34,
  wallLast: 46,
  // (c) blocked Echo
  checkpointC: 57,
  shutterC: 66,
  // (d) Echo limit: two 12-tile gaps
  checkpointD: 82,
  gapOneFirst: 87,
  gapOneLast: 98,
  gapTwoFirst: 115,
  gapTwoLast: 126,
  goal: 130,
} as const

function buildRows(): readonly string[] {
  const grid = blank()

  fillSolid(grid, FAIR_COLS.leftWall, FAIR_COLS.leftWall, 0, ROWS - 1)
  fillSolid(grid, FAIR_COLS.rightWall, FAIR_COLS.rightWall, 0, ROWS - 1)

  // ---- (a) timed door: upper ledge, door in its column, one-way drop to the switch
  fillSolid(grid, FAIR_COLS.ledgeFirst, FAIR_COLS.ledgeLast, LEDGE_ROW, LEDGE_ROW)
  // Solid from the map top down to the doorway: the only free spot in the door's column is the door
  // itself, and the 112 px stack above the ledge is taller than a sprint jump.
  fillSolid(grid, FAIR_COLS.doorA, FAIR_COLS.doorA, 0, LEDGE_WALK_ROW - 3)
  put(grid, FAIR_COLS.spawn, LEDGE_WALK_ROW, 'S')
  put(grid, FAIR_COLS.checkpointA, LEDGE_WALK_ROW, 'C')
  put(grid, FAIR_COLS.doorA, LEDGE_WALK_ROW, 'K')
  fillSolid(grid, FAIR_COLS.lowerFirst, FAIR_COLS.lowerLast, LOWER_ROW, LOWER_ROW)
  put(grid, FAIR_COLS.switchA, LOWER_ROW - 1, 's')

  // ---- (b) moving wall: floor row 9, the wall's track (the run of M) in the row above it
  fillSolid(grid, FAIR_COLS.ledgeLast, 56, FLOOR_ROW, FLOOR_ROW)
  put(grid, FAIR_COLS.checkpointB, WALK_ROW, 'C')
  for (let col = FAIR_COLS.wallFirst; col <= FAIR_COLS.wallLast; col++) put(grid, col, WALK_ROW, 'M')

  // ---- (c) blocked Echo: the cyclic shutter in a wall across the floor
  fillSolid(grid, 56, 80, FLOOR_ROW, FLOOR_ROW)
  put(grid, FAIR_COLS.checkpointC, WALK_ROW, 'C')
  fillSolid(grid, FAIR_COLS.shutterC, FAIR_COLS.shutterC, 0, WALK_ROW - 3)
  put(grid, FAIR_COLS.shutterC, WALK_ROW, 'T')

  // ---- (d) Echo limit: two 12-tile gaps, each wider than a sprint jump and crossed with one Echo
  fillSolid(grid, 80, FAIR_COLS.gapOneFirst - 1, FLOOR_ROW, FLOOR_ROW)
  put(grid, FAIR_COLS.checkpointD, WALK_ROW, 'C')
  fillSolid(grid, FAIR_COLS.gapOneLast + 1, FAIR_COLS.gapTwoFirst - 1, FLOOR_ROW, FLOOR_ROW)
  fillSolid(grid, FAIR_COLS.gapTwoLast + 1, FAIR_COLS.rightWall - 1, FLOOR_ROW, FLOOR_ROW)
  put(grid, FAIR_COLS.goal, WALK_ROW, 'F')

  return grid.map((row) => row.join(''))
}

/** The room's id and name, and the two rules that turn the warp and the Echo limit on for it. */
export const LEVEL_META = { id: 'test-fair-warp', name: 'FAIR WARP', warp: true, echoLimit: 2 } as const

/** The rows the test-room loader reads. */
export const LEVEL_ROWS = buildRows()
