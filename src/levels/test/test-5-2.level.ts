// Test room "MINUTE HAND" — level 5-2's plain room, the first two rooms: step 1 "The shadow" and
// step 1b "As slow as my ghost", joined as the 5-2 page says (§ 3). Loaded from `?level=test-5-2`.
// Plain look, no scenery.
//
//   0 THE SHADOW          cols 0..31   spawn, Relic Coin 8 rows up, ghost lamp at col 5, a grating
//                                      (cols 8..25) over a 3-row trench with the plate (col 14) and
//                                      the Royal Chaser (col 20), the gate D (col 23) and its wall up
//                                      to row 0. Flag C0 at col 31. Won: cols 24..30, right of the gate.
//   1b AS SLOW AS MY GHOST cols 31..84 1b's sketch joined after col 31: col 31 is sketch col 0 (the
//                                      flag that ends room 0), sketch cols 2..53 are map cols 32..83
//                                      (52 columns), sketch col 54 is map col 84, and a closing wall
//                                      at col 85. Bank floor row 18 (cols 31..41) with the lamp at
//                                      map col 35, a deadly 14-tile pit (cols 42..55), the post
//                                      (col 56), the Chaser's lane (cols 57..66, floor row 22), the
//                                      exit step (col 67, floor row 21) under a wall to row 0, the
//                                      corridor (rows 19..20, cols 67..84). Goal F at 1b's flag cell
//                                      (sketch 52,20 = map 82,20), because 1b is the last room of this
//                                      test room. Won: sketch 37,0,18,28 = map cols 67..84.
//
// Map: 86 x 25. Highest standing place: row 18 (the bank and the grating top), so 18 free rows above.
// Lamps: the page's foot cells (5,17) and 1b's (5,17) of its sketch; `EchoLamp.row` is the solid
// floor row (18), as in test-5-1, and the lamp box stands in the two cells above it (rows 16..17).

const COLS = 86
const ROWS = 25

/** Where the steps sit in the joined map. Sketch column k of 1b is map column 30 + k. */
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
  /** 1b, its own sketch col 0 at map col 31. */
  bankFirst: 31,
  bankLast: 41,
  sign1: { col: 33, row: 17 },
  lamp1: { col: 35, row: 18 },
  pitFirst: 42,
  pitLast: 55,
  post: 56,
  laneFirst: 57,
  laneLast: 66,
  chaser2: { col: 57, row: 21 },
  exitStep: 67,
  goal: { col: 82, row: 20 },
  wallLast: 84,
  rightWall: 85,
} as const

/**
 * The joined rows: step 1's sketch (rows 8..22, repeated above and below), then 1b's sketch (rows
 * 13..24, repeated above) with its col 0 at map col 31, its cols 2..53 at map cols 32..83 and its
 * col 54 at map col 84; a closing wall at col 85. 1b's ending flag is the goal F (last room here).
 */
export const LEVEL_ROWS: readonly string[] = [
  '#......................#...........................................###################',
  '#......................#...........................................###################',
  '#......................#...........................................###################',
  '#......................#...........................................###################',
  '#......................#...........................................###################',
  '#......................#...........................................###################',
  '#......................#...........................................###################',
  '#......................#...........................................###################',
  '#......................#...........................................###################',
  '#......................#...........................................###################',
  '#....c.................#...........................................###################',
  '#......................#...........................................###################',
  '#......................#...........................................###################',
  '#......................#...........................................###################',
  '#......................#...........................................###################',
  '#..................................................................###################',
  '#..................................................................###################',
  '#..S...................D.......C...................................###################',
  '########==================################.........................###################',
  '########..................################..............#............................#',
  '########..................################..............#.........................F..#',
  '########......s.....u.....################..............#u.........###################',
  '##########################################..............##############################',
  '##########################################..............##############################',
  '##########################################..............##############################',
]

if (LEVEL_ROWS.length !== ROWS) throw new Error(`test-5-2: ${LEVEL_ROWS.length} rows, expected ${ROWS}`)
for (const row of LEVEL_ROWS) if (row.length !== COLS) throw new Error(`test-5-2: a row is ${row.length} wide, expected ${COLS}`)

export const LEVEL_META = {
  id: 'test-5-2',
  name: 'MINUTE HAND',
  // Every room has World 2's moving Echo, the run key picks its speed, and the gull rule of the
  // full level stays declared (no gull stands in these two rooms).
  echoMomentum: true,
  echoByRunKey: true,
  gullGuards: true,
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
  ],
} as const
