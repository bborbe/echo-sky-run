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
//   - the ledge drop is 208 px, and the lower floor lies 176 px under part (b)'s floor: taller than
//     one Echo used as a step (85 + 85 px), so one Echo never climbs back out;
//   - the door plus the solid above it runs from the ledge to the map-top ceiling (96 px), so the
//     doorway cannot be jumped over;
//   - the moving wall is 128 px tall (reaching the ceiling), so it cannot be jumped over, even from
//     the part (a) ledge or from an Echo step;
//   - both Echo gaps have their far floor 6 tiles (96 px) higher than the near floor — above the
//     85 px apex of a full-meter sprint jump, so no jump from the near side reaches the far floor at
//     any width — and are 8 tiles (128 px) wide; one Echo placed mid-jump, landed on, paused on and
//     jumped from again clears it.
//
//   (a) TIMED DOOR, cols 1..29 — the upper ledge (row 7) holds the spawn, the checkpoint and a
//       switch-started timed door (`K`). The lower floor (row 20, cols 1..8) holds the Echo switch
//       (`s`) and is a one-way drop. Place an Echo mid-air in the doorway from the ledge's left of
//       the door, drop off the ledge, step on the switch (the door opens for 3 s), and hold C to warp
//       back to the Echo while the door is open. Too slow and the shut door refuses the warp with
//       `NO ROOM`; step off and back on the switch to re-arm it. Walking off the lower floor's right
//       end (col 9) drops out of the map and restarts the room. The warp is the intended way; both
//       Echoes used as a ladder from the switch floor also reach the ledge, without a warp.
//   (b) MOVING WALL, cols 29..56 — the floor (row 9) carries a moving wall (`j`, cols 34..46) that
//       sweeps left from the track's right end and back. Leave an Echo mid-air in the wall's path,
//       get back to the left of the track, and once the wall has swept over the Echo and reached its
//       left end, warp back to the Echo: it is now behind the wall, and the way on is to its right.
//       Warping while the wall covers the Echo refuses with `NO ROOM`; warping while the wall is
//       still right of the Echo lands on its near side.
//   (c) BLOCKED ECHO, cols 56..80 — a cyclic timed door (`T`, col 66) shuts for 180 of every 240
//       frames. An Echo placed in its doorway (while it is open) is blocked while the door is shut,
//       so the warp is refused with `NO ROOM`; the way on is to wait for the door to open and walk
//       through. An Echo whose end only touches the shut door still takes Pip back beside it.
//   (d) ECHO LIMIT, cols 80..134 — a small room with two step-up gaps: an 8-tile pit (128 px) whose
//       far floor is 6 tiles (96 px) higher, above any jump's reach from the near side. Each gap
//       needs one Echo: jump from the lip, place the Echo mid-jump, land on it (it is 32 px wide
//       and holds a stopped Pip), pause as long as you like, then jump again from the Echo onto the
//       higher floor. Between the gaps the middle platform (row 3) drops 96 px to the floor before
//       the second gap. Waste one Echo and the last is spent on the first gap; with no Echoes left
//       and no way on, the room restarts at once at its checkpoint with both Echoes back. Falling
//       restarts the room the same way. The goal flag stands on the last platform.
//
// `src/game/sim.fair-warp.test.ts` proves the room through the real `stepSim`: a scripted clear, the
// door's timing sweep, the Echo orders and the automatic restart.

const COLS = 136
const ROWS = 21

/** Part (b), (c) and (d) walk on a floor whose top surface is this row. */
const FLOOR_ROW = 9
/** Part (d)'s two raised far floors: 6 tiles (96 px) above `FLOOR_ROW`, above the 85 px jump apex. */
const HIGH_ROW = 3
const WALK_ROW = FLOOR_ROW - 1
/** Part (a)'s upper ledge: its floor row and the row a walker stands in on it. */
const LEDGE_ROW = 7
const LEDGE_WALK_ROW = LEDGE_ROW - 1
/** Part (a)'s lower floor is the bottom row. It is 13 tiles (208 px) under the ledge and 11 (176 px)
 * under part (b)'s floor, both more than one Echo used as a step can climb (85 + 85 px): with one Echo
 * left down here the room is lost and restarts. Two can still make a ladder back, with a full P-meter. */
const LOWER_ROW = 20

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
  rightWall: 135,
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
  // (d) Echo limit: two 8-tile step-up gaps (far floor 6 tiles higher)
  checkpointD: 82,
  gapOneFirst: 87,
  gapOneLast: 94,
  middleFirst: 95,
  middleLast: 102,
  dropFirst: 103,
  dropLast: 110,
  gapTwoFirst: 111,
  gapTwoLast: 118,
  goalSideFirst: 119,
  goal: 132,
} as const

function buildRows(): readonly string[] {
  const grid = blank()

  fillSolid(grid, FAIR_COLS.leftWall, FAIR_COLS.leftWall, 0, ROWS - 1)
  fillSolid(grid, FAIR_COLS.rightWall, FAIR_COLS.rightWall, 0, ROWS - 1)

  // A solid ceiling along the map top over parts (a), (b) and (c) (cols 0..80): above it the map is
  // open sky, so without it a jump from an Echo step rises past the map top and flies over the door
  // stack or the wall. Part (d)'s top stays open, because its Echo jumps need the full apex.
  fillSolid(grid, 0, 80, 0, 0)

  // ---- (a) timed door: upper ledge, door in its column, one-way drop to the switch
  fillSolid(grid, FAIR_COLS.ledgeFirst, FAIR_COLS.ledgeLast, LEDGE_ROW, LEDGE_ROW)
  // Solid from the ceiling down to the doorway: the only free spot in the door's column is the door
  // itself, and the 96 px stack above the ledge (112 to the ceiling's underside at 16) is taller than
  // a sprint jump's 85 px apex.
  fillSolid(grid, FAIR_COLS.doorA, FAIR_COLS.doorA, 1, LEDGE_WALK_ROW - 3)
  put(grid, FAIR_COLS.spawn, LEDGE_WALK_ROW, 'S')
  put(grid, FAIR_COLS.checkpointA, LEDGE_WALK_ROW, 'C')
  put(grid, FAIR_COLS.doorA, LEDGE_WALK_ROW, 'K')
  fillSolid(grid, FAIR_COLS.lowerFirst, FAIR_COLS.lowerLast, LOWER_ROW, LOWER_ROW)
  put(grid, FAIR_COLS.switchA, LOWER_ROW - 1, 's')

  // ---- (b) moving wall: floor row 9, the wall's track (the run of j) in the row above it; the wall
  // is 8 tiles tall (rows 1..8) and reaches the ceiling at row 0
  fillSolid(grid, FAIR_COLS.ledgeLast, 56, FLOOR_ROW, FLOOR_ROW)
  put(grid, FAIR_COLS.checkpointB, WALK_ROW, 'C')
  for (let col = FAIR_COLS.wallFirst; col <= FAIR_COLS.wallLast; col++) put(grid, col, WALK_ROW, 'j')

  // ---- (c) blocked Echo: the cyclic shutter in a wall across the floor
  fillSolid(grid, 56, 80, FLOOR_ROW, FLOOR_ROW)
  put(grid, FAIR_COLS.checkpointC, WALK_ROW, 'C')
  fillSolid(grid, FAIR_COLS.shutterC, FAIR_COLS.shutterC, 0, WALK_ROW - 3)
  put(grid, FAIR_COLS.shutterC, WALK_ROW, 'T')

  // ---- (d) Echo limit: two step-up gaps — near floor row 9, far floor row 3 (6 tiles = 96 px
  // higher, above the 85 px sprint-jump apex) and 8 tiles (128 px) wide; the middle platform drops
  // 96 px to the row 9 floor before the second gap. One Echo crosses each gap.
  fillSolid(grid, 80, FAIR_COLS.gapOneFirst - 1, FLOOR_ROW, FLOOR_ROW)
  put(grid, FAIR_COLS.checkpointD, WALK_ROW, 'C')
  fillSolid(grid, FAIR_COLS.middleFirst, FAIR_COLS.middleLast, HIGH_ROW, HIGH_ROW)
  fillSolid(grid, FAIR_COLS.dropFirst, FAIR_COLS.dropLast, FLOOR_ROW, FLOOR_ROW)
  fillSolid(grid, FAIR_COLS.goalSideFirst, FAIR_COLS.rightWall - 1, HIGH_ROW, HIGH_ROW)
  put(grid, FAIR_COLS.goal, HIGH_ROW - 1, 'F')

  return grid.map((row) => row.join(''))
}

/** The room's id and name, and the two rules that turn the warp and the Echo limit on for it. */
export const LEVEL_META = { id: 'test-fair-warp', name: 'FAIR WARP', warp: true, echoLimit: 2 } as const

/** The rows the test-room loader reads. */
export const LEVEL_ROWS = buildRows()
