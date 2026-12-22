// Test room "CLOSING TIME" — level 3-2's plain room. Loaded from `?level=test-closing-time`; never on the
// map and never in the level list.
//
// Every door is a switch-started one (`K`): Pip's touch on its switch (`s`) opens it for 3 s. A door
// answers the switch with the nearest column, so the switches of neighbouring steps are kept further
// from a door than its own. Five steps, left to right, each with a question of its own:
//
//   1  switch and door close together: the switch starts a clock. On foot is enough.
//   2  the switch lies down a one-tile hole beside the door, too deep to climb back: the ghost has to be
//      left beside the door before Pip goes. The way back on foot goes round by a long passage and stairs.
//   3  a Glow-Bat hangs in front of a low wall, in the way of the jump, and there is no door: the ghost is bait, left where
//      Pip is not.
//   4  the door stands on a ledge too high to jump: the one ghost is first the step up and then, once
//      that one has faded, the mark to come back to. The switch lies down a hole in the ledge.
//   5  the switch hangs over a bottomless drop at the far end of a long run: leap for it and warp back
//      before the fall ends.
//
// A hole one tile wide and six or more deep is the room's one-way: no Echo fits inside it (32 px in 16),
// and a jump from under it falls short of the top.

const COLS = 120
const ROWS = 43

/** The main floor's row: Pip stands in the row above it. */
export const FLOOR_ROW = 14

/** Where everything stands, for the room's tests and scripted players. Columns, then rows. */
export const CLOSING = {
  spawn: 3,
  // Step 1.
  shelfFirst: 7,
  shelfLast: 9,
  switch1: 8,
  door1: 14,
  // Step 2: the hole, the door beside it, the walkway over the gallery and the stairs back up.
  walkFirst: 20,
  walkLast: 39,
  stair2First: 20,
  stair2Last: 22,
  // A pocket past the stairs, far below every door: Relic Coin 1.
  pocket2First: 16,
  coin1: 17,
  chute2: 38,
  door2: 44,
  lower2Row: FLOOR_ROW + 9,
  // Step 3.
  checkpoint3: 49,
  // The low wall, and the bat in front of it.
  wallFirst: 61,
  wallLast: 62,
  bat: 60,
  // The far side of the wall, and the tunnel it leads into.
  downFirst: 63,
  tunnelLast: 68,
  // Step 4: the high ledge, its hole and door, and the passage and stairs under the floor.
  checkpoint4: 69,
  // A shelf as high as the ledge and across the gap from it: Relic Coin 2.
  coinShelf: 69,
  stair4First: 63,
  stair4Last: 64,
  ledgeFace: 72,
  chute4: 82,
  door4: 88,
  ledgeLast: 104,
  ledgeRow: FLOOR_ROW - 7,
  lower4Row: FLOOR_ROW + 3,
  // Step 5: the drop with the switch in it, the long gallery, the door and the flag.
  dropFirst: 99,
  dropLast: 101,
  switch5Row: FLOOR_ROW + 7,
  checkpoint5: 105,
  door5: 109,
  goal: 116,
} as const

/** The sign's line, shown once when Pip walks past the sign on step 2's walkway. */
export const SIGN_TEXT = 'LEAVE YOUR GHOST BY THE DOOR'

function buildRows(): readonly string[] {
  const C = CLOSING
  const F = FLOOR_ROW
  // All rock, and the rooms cut out of it.
  const grid = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => '#'))
  const fill = (ch: string, c0: number, c1: number, r0: number, r1: number): void => {
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) grid[r][c] = ch
  }
  const open = (c0: number, c1: number, r0: number, r1: number): void => fill('.', c0, c1, r0, r1)
  const put = (ch: string, col: number, row: number): void => fill(ch, col, col, row, row)

  // ---- step 1: a corridor with the switch on a shelf behind the way to the door
  open(1, C.door1 - 1, F - 6, F - 1)
  open(C.door1, C.door1, F - 3, F - 1)
  open(C.door1 + 1, C.door1 + 3, F - 6, F - 1)
  fill('=', C.shelfFirst, C.shelfLast, F - 3, F - 3)
  put('S', C.spawn, F - 1)
  put('s', C.switch1, F - 4)
  // Two steps of three rows up to step 2's walkway.
  open(C.door1 + 4, C.walkFirst - 1, F - 9, F - 4)
  open(C.walkFirst, C.walkLast, F - 9, F - 7)

  // ---- step 2: the walkway, the room under its end, the door, and the hole beside the door. The room is
  // five rows high, so that no ghost left by a jump pins Pip against the walkway's underside. The hole lies
  // against the room's left wall: a Pip who hops off his ghost and runs on is stopped there, and drops in.
  open(C.chute2, C.walkLast, F - 5, F - 1)
  // The walkway's end is thin: a Pip still up on his ghost walks past it instead of being held against it.
  fill('=', C.walkLast - 1, C.walkLast, F - 6, F - 6)
  open(C.walkLast + 1, C.door2 - 1, F - 9, F - 1)
  // The wall over door 2 stands one column back, so that a ghost left right in front of the door (32 px wide,
  // Pip 12) sticks in no rock.
  open(C.door2, C.door2, F - 9, F - 4)
  open(C.door2, C.door2 + 3, F - 3, F - 1)
  // On the walkway, where Pip has to pass: beside the door its painted board hid the doorway, and on the
  // floor under the walkway's end it is jumped over by a Pip who drops down.
  put('i', C.walkLast - 5, F - 7)
  // The hole beside the door, six rows of rock with no room for an Echo, and the passage under it.
  open(C.chute2, C.chute2, F, C.lower2Row - 3)
  open(C.stair2First, C.chute2, C.lower2Row - 2, C.lower2Row - 1)
  put('s', C.chute2, C.lower2Row - 1)
  open(C.pocket2First, C.stair2First - 1, C.lower2Row - 2, C.lower2Row - 1)
  put('c', C.coin1, C.lower2Row - 1)
  // The stairs back up: one-way slabs every three rows, up to the walkway, whose floor lets him up through.
  open(C.stair2First, C.stair2Last, F - 6, C.lower2Row - 3)
  for (const row of [F - 6, F - 3, F, F + 3, F + 6]) fill('=', C.stair2First, C.stair2Last, row, row)

  // ---- step 3: a low wall across the way, the bat hanging in front of it, in the way of the jump
  open(C.door2 + 4, C.wallFirst - 1, F - 10, F - 1)
  // Two rows of room over the wall, rock above: there is no way round it.
  open(C.wallFirst, C.wallLast, F - 5, F - 4)
  put('C', C.checkpoint3, F - 1)
  put('G', C.bat, F - 4)
  // Behind the wall the way goes on through a tunnel, so that no jump leads from the wall onto step 4's ledge.
  open(C.downFirst, C.downFirst + 1, F - 5, F - 1)
  open(C.downFirst + 2, C.tunnelLast, F - 3, F - 1)

  // ---- step 4: the ledge, too high to jump
  open(C.tunnelLast + 1, C.ledgeFace - 1, F - 11, F - 1)
  open(C.ledgeFace, C.door4 - 1, C.ledgeRow - 4, C.ledgeRow - 1)
  open(C.door4, C.door4, C.ledgeRow - 3, C.ledgeRow - 1)
  open(C.door4 + 1, C.ledgeLast, C.ledgeRow - 4, C.ledgeRow - 1)
  put('C', C.checkpoint4, F - 1)
  put('=', C.coinShelf, C.ledgeRow)
  put('c', C.coinShelf, C.ledgeRow - 1)
  // The hole in the ledge, the passage under the floor, and the way up through the floor.
  open(C.chute4, C.chute4, C.ledgeRow, F)
  open(C.stair4First, C.chute4 + 3, F + 1, C.lower4Row - 1)
  fill('=', C.stair4First, C.stair4Last, F, F)
  put('s', C.chute4, C.lower4Row - 1)
  put('c', C.chute4 + 3, C.lower4Row - 1)

  // ---- step 5: the long gallery, the drop, the door and the flag
  open(C.ledgeLast + 1, C.door5 - 1, C.ledgeRow - 4, F - 1)
  open(C.dropLast + 1, C.ledgeLast, F - 6, F - 1)
  open(C.dropFirst, C.dropLast, F - 6, ROWS - 1)
  put('s', C.dropFirst, C.switch5Row)
  put('C', C.checkpoint5, F - 1)
  open(C.door5, C.door5, F - 3, F - 1)
  open(C.door5 + 1, COLS - 2, F - 6, F - 1)
  put('F', C.goal, F - 1)

  // The doors: three tiles tall, placed by their bottom cell.
  put('K', C.door1, F - 1)
  put('K', C.door2, F - 1)
  put('K', C.door4, C.ledgeRow - 1)
  put('K', C.door5, F - 1)

  return grid.map((row) => row.join(''))
}

/** The room's id and name, its rules, its sign text, and the dark cave look and music of World 3. */
export const LEVEL_META = {
  id: 'test-closing-time',
  name: 'CLOSING TIME',
  warp: true,
  oneEcho: true,
  artKit: { name: 'prism-hollow' },
  music: 'world-3',
  hint: SIGN_TEXT,
  // Door 2 is what the line is about: through it, the text goes (at the Glow-Bat the ghost is bait).
  hintGoneAtCol: CLOSING.door2 + 1,
} as const

/** The rows the test-room loader reads. */
export const LEVEL_ROWS = buildRows()
