// Test room "MINUTE HAND" — level 5-2's plain room, the first three rooms: step 1 "The shadow",
// step 1b "As slow as my ghost" and step 2 "Keep it lit", joined as the 5-2 page says (§ 3). Loaded
// from `?level=test-5-2`. Plain look, no scenery.
//
//   0 THE SHADOW          cols 0..31   spawn, Relic Coin 8 rows up, ghost lamp at col 5, a grating
//                                      (cols 8..25) over a 3-row trench with the plate (col 14) and
//                                      the Royal Chaser (col 20), the gate D (col 23) and its wall up
//                                      to row 0. Flag C at col 31. Won: cols 24..30, right of the gate.
//   1b AS SLOW AS MY GHOST cols 31..84 1b's sketch joined after col 31: sketch col k is map col 30 + k
//                                      (sketch col 1 is the flag at 31). Bank floor row 18 (cols 31..41)
//                                      with the lamp at col 35, a deadly 14-tile pit (cols 42..55), the
//                                      post (col 56), the Chaser's lane (cols 57..66, floor row 22), the
//                                      exit step (col 67, floor row 21) under a wall to row 0, the
//                                      corridor (rows 19..20, cols 67..84). Flag C at col 82. Won: cols
//                                      67..84.
//   1 KEEP IT LIT         cols 82..129 step 2's sketch: its columns shift +52 and its rows +3 (1b's
//                                      exit floor is row 21). Dock cols 85..90 (floor row 21), lamp at
//                                      col 86, picture board `i` at col 88, deadly pit cols 91..116 with
//                                      two containers (cols 93 and 111, 4 wide, 6 tiles each way), dock
//                                      cols 117..129 with the tunnel's four raised tiles (cols 120..123,
//                                      floor row 20) and the Royal Beetle at col 122, free rows 17..19,
//                                      solid above to row 0. Flag C at col 128. Won: cols 124..127.
//   2 TO THE WALL         cols 128..164 step 3's sketch: its columns shift +52 and its rows +3. Dock
//                                      cols 128..139 (floor row 21), lamp at col 132, sign at col 126,
//                                      deadly 16-tile pit cols 140..155, the Hook-Gull at (154,11), the
//                                      far wall cols 156..164 with its top row 15 (6 tiles up), open
//                                      above. Goal F at col 161 on the wall top (while this is the last
//                                      room). Won: cols 156..160.
//
// Map: 130 x 31. Highest standing place: row 18 (the bank and the grating top), so 18 free rows above.
// Lamps: the page's foot cells (5,17), 1b's (5,17) of its sketch (= map 35,17) and step 2's (34,17) of
// the old map (= map 86,21); `EchoLamp.row` is the solid floor row, as in test-5-1, and the lamp box
// stands in the two cells above it.

import type { CargoSpec } from '../../game/cargo.ts'

const COLS = 166
const ROWS = 31

/** Where the steps sit in the joined map. */
export const ROOM_5_2_COLS = {
  leftWall: 0,
  spawn: 3,
  sign0: { col: 2, row: 17 },
  lamp0: { col: 5, row: 18 },
  coin1: { col: 5, row: 10 },
  gratingFirst: 8,
  gratingLast: 25,
  plate: { col: 14, row: 21 },
  chaser1: { col: 20, row: 21 },
  gate: { col: 23, row: 17 },
  trenchFloorRow: 22,
  checkpoint0: { col: 31, row: 17 },
  /** 1b, its own sketch col k at map col 30 + k. */
  bankFirst: 31,
  bankLast: 41,
  sign1: { col: 33, row: 17 },
  lamp1: { col: 35, row: 18 },
  pit1First: 42,
  pit1Last: 55,
  post1: 56,
  laneFirst: 57,
  laneLast: 66,
  chaser2: { col: 57, row: 21 },
  exitStep: 67,
  checkpoint1b: { col: 82, row: 20 },
  wall1bLast: 84,
  /** Step 2: old columns shift +52 and old rows +3. */
  sign2: { col: 80, row: 20 },
  dockFirst: 85,
  dockLast: 90,
  lamp2: { col: 86, row: 21 },
  board: { col: 88, row: 20 },
  pit2First: 91,
  pit2Last: 116,
  containerA: { col: 93, row: 21 },
  containerB: { col: 111, row: 21 },
  dock2First: 117,
  tunnelFirst: 120,
  tunnelLast: 123,
  tunnelFloorRow: 20,
  beetle2: { col: 122, row: 19 },
  won2First: 124,
  won2Last: 127,
  checkpoint2: { col: 128, row: 20 },
  /** Step 3: old columns shift +52 and old rows +3. */
  sign3: { col: 126, row: 20 },
  lamp3: { col: 132, row: 21 },
  pit3First: 140,
  pit3Last: 155,
  gull3: { col: 154, row: 11 },
  wall3First: 156,
  wall3Last: 164,
  wall3Top: 15,
  goal3: { col: 161, row: 14 },
  rightWall: COLS - 1,
} as const

/** The room's moving cargo: the two containers over step 2's pit, 6 tiles each way, meeting every 252 f. */
export const CARGO: readonly CargoSpec[] = [
  { look: 'container', finish: 'timber', col: ROOM_5_2_COLS.containerA.col, row: ROOM_5_2_COLS.containerA.row, cols: 4, rows: 2, path: { axis: 'x', tiles: 6, speed: 1, holdF: 30 } },
  { look: 'container', finish: 'teal', col: ROOM_5_2_COLS.containerB.col, row: ROOM_5_2_COLS.containerB.row, cols: 4, rows: 2, path: { axis: 'x', tiles: -6, speed: 1, holdF: 30 } },
]

// The page's sketches, one string per row, at their own columns. Each is placed at its join point by
// `buildRows`; the comments beside each placement say how its columns and rows move.
const SKETCH_1: Readonly<Record<number, string>> = {
  8: '#......................#...........',
  9: '#......................#...........',
  10: '#....c.................#...........',
  11: '#......................#...........',
  12: '#......................#...........',
  13: '#......................#...........',
  14: '#......................#...........',
  15: '#..................................',
  16: '#..................................',
  17: '#..S...................D.......C...',
  18: '########==================#########',
  19: '########..................#########',
  20: '########..................#########',
  21: '########......s.....u.....#########',
  22: '###################################',
}
const SKETCH_1B: Readonly<Record<number, string>> = {
  13: '#....................................##################',
  14: '#....................................##################',
  15: '#....................................##################',
  16: '#....................................##################',
  17: '#C...................................##################',
  18: '############.........................##################',
  19: '############..............#............................',
  20: '############..............#.........................C..',
  21: '############..............#u.........##################',
  22: '############..............#############################',
  23: '############..............#############################',
  24: '############..............#############################',
}
const SKETCH_2: Readonly<Record<number, string>> = {
  12: '.......................................####......',
  13: '......................c................####......',
  14: '.................................................',
  15: '.................................................',
  16: '.........................................y.......',
  17: '..C....................................####....C.',
  18: '##########..........................#############',
  19: '##########..........................#############',
  20: '##########..........................#############',
}

const SKETCH_3: Readonly<Record<number, string>> = {
  6: '.....................................',
  7: '.....................................',
  8: '..........................k..........',
  9: '.....................................',
  10: '.....................................',
  11: '.................................C...',
  12: '............................#########',
  13: '............................#########',
  14: '............................#########',
  15: '............................#########',
  16: '............................#########',
  17: 'C...........................#########',
  18: '############................#########',
  19: '############................#########',
  20: '############................#########',
}

function buildRows(): readonly string[] {
  const g = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => '.'))
  const put = (col: number, row: number, ch: string, what: string): void => {
    if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return
    if (g[row][col] !== '.' && g[row][col] !== ch) throw new Error(`test-5-2: ${what} conflicts at ${col},${row}: ${g[row][col]} vs ${ch}`)
    g[row][col] = ch
  }
  // Step 1: its sketch's cols 0..34, rows 8..22, repeated above and below.
  for (let r = 0; r < ROWS; r++) {
    const sr = r < 8 ? 8 : r > 22 ? 22 : r
    const line = SKETCH_1[sr]!
    for (let c = 0; c < 35; c++) put(c, r, line[c]!, 'step 1')
  }
  // 1b: its sketch's col k at map col 30 + k (col 1 is the flag at 31), rows 13..24 repeated.
  for (let r = 0; r < ROWS; r++) {
    const sr = r < 13 ? 13 : r > 24 ? 24 : r
    const line = SKETCH_1B[sr]!
    for (let k = 1; k <= 54; k++) put(30 + k, r, line[k]!, '1b')
  }
  // Step 2: old col = k + 29, shifted +52 (1b's 52 columns) = k + 81; k = 3..48 (old cols 32..77).
  // At k = 3 (col 84, the overlap with 1b's last column) step 2 wins: its open air over the dock
  // leaves the two tiles cols 84..85 free to jump over the lamp at col 86. Old rows +3: rows 0..14
  // are old row 12, rows 15..23 old rows 12..20, rows 24..30 old row 20.
  for (let r = 0; r < ROWS; r++) {
    const sr = r <= 14 ? 12 : r <= 23 ? r - 3 : 20
    const line = SKETCH_2[sr]!
    for (let k = 3; k <= 48; k++) {
      if (k === 3) g[r]![84] = line[k]!
      else put(81 + k, r, line[k]!, 'step 2')
    }
  }
  // Step 3: old col = k + 76, shifted +52 = k + 128; k = 2..36 (old cols 78..112; its col 0 is the
  // flag at 128, shared with step 2). Old rows +3: rows 0..8 are old row 6, rows 9..23 old rows
  // 6..20, rows 24..30 old row 20.
  for (let r = 0; r < ROWS; r++) {
    const sr = r <= 8 ? 6 : r <= 23 ? r - 3 : 20
    const line = SKETCH_3[sr]!
    for (let k = 2; k <= 36; k++) put(128 + k, r, line[k]!, 'step 3')
  }
  // The picture board on the dock (page § 6 point 6: an `i` with a line of text until the board exists).
  g[ROOM_5_2_COLS.board.row]![ROOM_5_2_COLS.board.col] = 'i'
  // Step 3's end flag is the goal while it is the last room.
  g[ROOM_5_2_COLS.goal3.row]![ROOM_5_2_COLS.goal3.col] = 'F'
  // The closing wall for this test room (the full level goes on to step 2b).
  for (let r = 0; r < ROWS; r++) g[r]![COLS - 1] = '#'
  return g.map((row) => row.join(''))
}

export const LEVEL_ROWS = buildRows()

if (LEVEL_ROWS.length !== ROWS) throw new Error(`test-5-2: ${LEVEL_ROWS.length} rows, expected ${ROWS}`)
for (const row of LEVEL_ROWS) if (row.length !== COLS) throw new Error(`test-5-2: a row is ${row.length} wide, expected ${COLS}`)

export const LEVEL_META = {
  id: 'test-5-2',
  name: 'MINUTE HAND',
  // Every room has World 2's moving Echo, the run key picks its speed, and the gull rule of the
  // full level stays declared (no gull stands in these three rooms).
  echoMomentum: true,
  echoByRunKey: true,
  gullGuards: true,
  cargo: CARGO,
  // The picture board's stand-in: the Royal Beetle folds while a lamp burns and rises when it goes out.
  hint: 'lit lamp: the beetle folds — dark lamp: it rises',
  echoRooms: [
    {
      echoes: 1,
      picture: 'moves',
      sign: { col: ROOM_5_2_COLS.sign0.col, row: ROOM_5_2_COLS.sign0.row },
      // Won right of the gate, before the flag at col 31.
      won: [{ col: 24, row: 0, cols: 7, rows: ROWS }],
      lamp: { col: ROOM_5_2_COLS.lamp0.col, row: ROOM_5_2_COLS.lamp0.row },
    },
    {
      echoes: 1,
      picture: 'moves',
      sign: { col: ROOM_5_2_COLS.sign1.col, row: ROOM_5_2_COLS.sign1.row },
      // Won in the exit corridor: sketch 37,0,18,28 = map cols 67..84.
      won: [{ col: ROOM_5_2_COLS.exitStep, row: 0, cols: 18, rows: ROWS }],
      lamp: { col: ROOM_5_2_COLS.lamp1.col, row: ROOM_5_2_COLS.lamp1.row },
    },
    {
      echoes: 1,
      picture: 'moves',
      sign: { col: ROOM_5_2_COLS.sign2.col, row: ROOM_5_2_COLS.sign2.row },
      // Won on the quiet stretch past the tunnel: old 72,0,4,28 = map cols 124..127.
      won: [{ col: ROOM_5_2_COLS.won2First, row: 0, cols: 4, rows: ROWS }],
      lamp: { col: ROOM_5_2_COLS.lamp2.col, row: ROOM_5_2_COLS.lamp2.row },
    },
    {
      echoes: 1,
      picture: 'moves',
      sign: { col: ROOM_5_2_COLS.sign3.col, row: ROOM_5_2_COLS.sign3.row },
      // Won on the far wall's top: old 104,0,5,28 = map cols 156..160.
      won: [{ col: ROOM_5_2_COLS.wall3First, row: 0, cols: 5, rows: ROWS }],
      lamp: { col: ROOM_5_2_COLS.lamp3.col, row: ROOM_5_2_COLS.lamp3.row },
    },
  ],
} as const
