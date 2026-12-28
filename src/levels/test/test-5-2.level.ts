// Test room "MINUTE HAND" — level 5-2's plain room, its six steps joined as the 5-2 page says
// (§ 3) and its section 10: step 2 is two rooms (the crossing on the crates, then the far bank with its
// lamp) and step 4 is two rooms (the ride and the throw), so eight rooms in one map. Loaded from
// `?level=test-5-2`. Plain look, no scenery.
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
//   1 KEEP IT LIT (the crossing) cols 82..119 step 2's sketch, its columns +52 and rows +3 (1b's exit
//                                      floor is row 21). Dock cols 85..90 (floor row 21), deadly pit
//                                      cols 91..116 with two containers (cols 93
//                                      and 111, 5 wide, 6 tiles each way, 0.75 px/f, 45 f at each end);
//                                      they meet one tile apart at cols 99..103 and 105..109. No lamp, no
//                                      ghost: the way there. Flag C at col 119, the far bank's first
//                                      quiet tiles (117..120). Won: cols 85..123.
//   1b KEEP IT LIT (the far bank) cols 119..143 the far bank grown by 4 quiet tiles: its sign at 117,
//                                      the flag at 119, the lamp at 121 (floor row 21), the picture board
//                                      `i` at col 122 (the beetle is in the picture there), then the tunnel's
//                                      four raised tiles (cols 124..127, floor row 20) with the Royal
//                                      Beetle at col 126, free rows 17..19, ceiling to row 0 over cols
//                                      125..127 (col 124 open above, so the hop from the bank clears
//                                      it). Behind it the gate chamber, cols 128..138: a niche (cols
//                                      128..133, ceiling row 15) with the hanging plate (cols 130..133,
//                                      row 17) that only a ghost can hold, a corridor two rows high,
//                                      the gate D at col 137. Won: behind the gate (cols 138..142).
//   From here on the columns are the joined map's own: the page's columns plus G, the 11 columns the
//   gate chamber behind step 2's tunnel adds, and B, the 4 the far bank grows by. The sketches'
//   columns below are map columns.
//   2b THE BAIT IS ME     cols 143..183 2b's sketch inserted after step 2: sketch col k is map col 127 + k
//                                      before G and B, so col G + B + 127 + k here, its rows shift +3. Deck
//                                      cols 142..165 (top row 17) with the hole at cols 147..148, the stair
//                                      of four tiles up to it (cols 139..142), wall col 165 up to row 0,
//                                      the Chaser's lane cols 146..171 (floor row 23) with the lift at cols
//                                      158..159 (a chaser-called pallet over the open shaft rows 24..28;
//                                      the deck over cols 156..162 is one row thin), lamp at col 166, exit
//                                      ledge cols 172..183 (top row 17). Flags C at (143,16) and (181,16).
//                                      Won: cols 172..183, rows 3..16.
//   3 TO THE WALL         cols 181..218 step 3's sketch: its columns shift +91 and its rows +3, plus G
//                                      and B. Dock cols 183..193 (floor row 21), lamp at col 186, sign at
//                                      col 179, deadly 16-tile pit cols 194..209, the Hook-Gull at
//                                      (208,13) (two tiles nearer the bank than the sketch's row 11), the
//                                      far wall cols 210..218 with its top row 15 (6 tiles up), open
//                                      above. Flag C at col 215 on the wall top. Won: cols 210..214.
//   4 MINUTE HAND         cols 213..282 step 4's sketch: its columns shift +91 and its rows +3, plus G
//                                      and B. Two rooms over one floor with one Chaser and one lamp each:
//                                      the ride to the island, then the throw from it. The shoulder cols
//                                      213..232 (top row 15) with its sign at 213 and lamp at 218,
//                                      deadly 14-tile pit cols 233..246, the post col 247 (top row 16),
//                                      the Chaser's lane cols 248..262 (floor row 20) with the Relic
//                                      Coin at 251 and the Chaser at 257, the island cols 256..262
//                                      (rows 15..16) with the second lamp at 259 and its flag f at 261
//                                      (claimed from the island only, not from the lane under it), the
//                                      wall cols 263..282 up to row 0, the exit step col 263 (floor
//                                      row 19). Goal F at col 276. Won: the island's top; then cols
//                                      263..282.
//
// Map: 283 x 31. Highest standing place: row 18 (the bank and the grating top), so 18 free rows above.
// Lamps: the page's foot cells (5,17), 1b's (5,17) of its sketch (= map 35,17), the far bank's (121,21)
// and the rest as § 3 and § 10 place them; `EchoLamp.row` is the solid floor row, as in test-5-1, and
// the lamp box stands in the two cells above it.

import type { CargoSpec } from '../../game/cargo.ts'

/** Columns the gate chamber behind step 2's tunnel adds. Everything after it lies this much further right. */
const G = 11
/**
 * Columns step 2's far bank grows by: the quiet bank with the flag and the lamp, before the beetle's step.
 * Everything from the tunnel on (the chamber, 2b, step 3, step 4 and the map's width) lies this much further right.
 */
const B = 4
const COLS = 268 + G + B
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
  /** Step 2: old columns shift +52 and old rows +3. Its sign stands before 1b's flag, so it is the crossing room's. */
  sign2: { col: 80, row: 20 },
  dockFirst: 85,
  dockLast: 90,
  /** The picture board on the far bank, just behind the lamp: the beetle is in the picture there. */
  board: { col: 122, row: 20 },
  pit2First: 91,
  pit2Last: 116,
  containerA: { col: 93, row: 21 },
  containerB: { col: 111, row: 21 },
  /**
   * The far bank, grown by B quiet tiles: the far-bank room's sign, then the flag that ends the crossing, then
   * the lamp that gives the tunnel's ghost, then the beetle's step. The crossing itself has no lamp and no ghost.
   */
  farBankFirst: 117,
  sign2a: { col: 117, row: 20 },
  checkpoint2a: { col: 119, row: 20 },
  lamp2: { col: 121, row: 21 },
  farBankLast: 123,
  dock2First: 117,
  dock2Row: 21,
  /** Everything from here on lies B columns further right than the old map. */
  tunnelFirst: 120 + B,
  tunnelLast: 123 + B,
  /** The ceiling over the beetle's step begins one tile right of the step, so the hop from the bank clears it. */
  tunnelCeilingFirst: 121 + B,
  tunnelCeilingLastRow: 16,
  tunnelFloorRow: 20,
  beetle2: { col: 122 + B, row: 19 },
  /**
   * The gate chamber: a niche in the ceiling, as high as a jump, with the plate hanging at its right end, then a corridor
   * two rows high to the gate. The corridor's lintel stops a ghost that flies right, so he hangs at the plate as well.
   */
  chamberFirst: 124 + B,
  nicheLast: 129 + B,
  nicheCeilingRow: 15,
  lintelRow: 18,
  plate2: { col: 126 + B, row: 17, tiles: 4 },
  gate2: { col: 133 + B, row: 20 },
  won2First: 134 + B,
  won2Last: G + 127 + B,
  stairFirst: G + 124 + B,
  /** Step 2b: its sketch col k is map col 127 + k; its rows shift +3. */
  checkpoint2b: { col: G + 128 + B, row: 16 },
  sign2b: { col: G + 129 + B, row: 16 },
  deckFirst: G + 127 + B,
  deckLast: G + 150 + B,
  deckRow: 17,
  holeFirst: G + 132 + B,
  holeLast: G + 133 + B,
  wall2b: G + 150 + B,
  lane2bFirst: G + 131 + B,
  lane2bLast: G + 156 + B,
  lane2bFloorRow: 23,
  chaser2b: { col: G + 137 + B, row: 22 },
  lift: { col: G + 143 + B, row: 23, cols: 2, tiles: 6 },
  shaftFirst: G + 143 + B,
  shaftLast: G + 144 + B,
  /** Over the shaft the deck is one row thin, so that a jump over it has five rows to rise in. */
  highFirst: G + 141 + B,
  highLast: G + 147 + B,
  lamp2b: { col: G + 151 + B, row: 23 },
  exitLedgeFirst: G + 157 + B,
  exitLedgeLast: G + 168 + B,
  exitLedgeRow: 17,
  checkpoint2bEnd: { col: G + 166 + B, row: 16 },
  /** Step 3: old columns shift +91 (1b's 52 and 2b's 39) and old rows +3. */
  sign3: { col: G + 164 + B, row: 16 },
  lamp3: { col: G + 171 + B, row: 21 },
  pit3First: G + 179 + B,
  pit3Last: G + 194 + B,
  /** The Hook-Gull over step 3's pit (the page's (204,11) plus G and B). */
  gull3: { col: G + 193 + B, row: 11 },
  wall3First: G + 195 + B,
  wall3Last: G + 203 + B,
  wall3Top: 15,
  checkpoint3: { col: G + 200 + B, row: 14 },
  /** Step 4: old columns shift +91 and old rows +3. */
  sign4: { col: G + 198 + B, row: 14 },
  lamp4a: { col: G + 203 + B, row: 15 },
  lamp4b: { col: G + 244 + B, row: 15 },
  shoulderFirst: G + 198 + B,
  shoulderLast: G + 217 + B,
  pit4First: G + 218 + B,
  pit4Last: G + 231 + B,
  post4: G + 232 + B,
  lane4First: G + 233 + B,
  lane4Last: G + 247 + B,
  chaser4: { col: G + 242 + B, row: 19 },
  coin4: { col: G + 236 + B, row: 19 },
  islandFirst: G + 241 + B,
  islandLast: G + 247 + B,
  islandTopRow: 15,
  /**
   * The ride's ledge: the island's underside runs on left to the post, one tile above the island top, leaving
   * only the one-tile drop slot at `islandFirst - 1`. It closes the easy way off the ride's slow ghost: a jump
   * off it over the pit used to land in the lane and run under the island to the goal, skipping the island's flag
   * and the throw (the slow ghost leaked 67 of 108); now it lands on the ledge and comes down on the island. One
   * frame-exact shortcut is still known (2338 f, the throw skipped; test-5-2.slow.test.ts).
   */
  rideLedgeFirst: G + 233 + B,
  rideLedgeLast: G + 239 + B,
  rideLedgeTopRow: 14,
  wall4: G + 248 + B,
  exitFloorRow: 19,
  /** The island's own flag: it ends the ride and begins the throw. */
  checkpoint4: { col: G + 246 + B, row: 14 },
  // Moved aside from 260 to 256: the board (44 wide, 4082..4126) clears the lamp at col 259 (drawn from 4141) and the flag at 261.
  sign4b: { col: G + 241 + B, row: 14 },
  goal4: { col: G + 261 + B, row: 18 },
  rightWall: COLS - 1,
} as const

// The room's moving cargo: the two containers over step 2's pit. 5 tiles wide, 0.75 px/f, 45 f at each end; they meet
// one tile apart, every 346 f, and stand still there 45 f.
export const CARGO: readonly CargoSpec[] = [
  { look: 'container', finish: 'timber', col: ROOM_5_2_COLS.containerA.col, row: ROOM_5_2_COLS.containerA.row, cols: 5, rows: 2, path: { axis: 'x', tiles: 6, speed: 0.75, holdF: 45 } },
  { look: 'container', finish: 'teal', col: ROOM_5_2_COLS.containerB.col, row: ROOM_5_2_COLS.containerB.row, cols: 5, rows: 2, path: { axis: 'x', tiles: -6, speed: 0.75, holdF: 45 } },
  // Step 2b's lift: two tiles wide in the Chaser's floor, sinks 6 tiles when he has been on it for 14
  // frames, carries him down and stays down until a restart (4 px/f: 24 frames to sink). Rolling all the
  // way across takes him 16 frames, so it also sinks when Pip stands further right, up to the wall.
  {
    look: 'pallet',
    col: ROOM_5_2_COLS.lift.col,
    row: ROOM_5_2_COLS.lift.row,
    cols: ROOM_5_2_COLS.lift.cols,
    rows: 1,
    path: { axis: 'y', tiles: ROOM_5_2_COLS.lift.tiles, speed: 4, holdF: 0 },
    calls: { by: 'chaser', standF: 14 },
  },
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

const SKETCH_2B: Readonly<Record<number, string>> = {
  11: '#......................#..................',
  12: '#......................#..................',
  13: '#C.....................#...............C..',
  14: '#####..#################......############',
  15: '#####..#######.......###......############',
  16: '####..........................############',
  17: '####..........................############',
  18: '####..........................############',
  19: '####......u...................############',
  20: '################LL########################',
  21: '################..########################',
  22: '################..########################',
  23: '################..########################',
  24: '################..########################',
  25: '################..########################',
  26: '##########################################',
}
const SKETCH_4: Readonly<Record<number, string>> = {
  8: '..................................................####################',
  9: '..................................................####################',
  10: '..................................................####################',
  11: '..C.............................................f.####################',
  12: '####################.......................###########################',
  13: '####################..............#........###########################',
  14: '####################..............#..................................#',
  15: '####################..............#............................F.....#',
  16: '####################..............#...c.....u.....####################',
  17: '####################..............####################################',
  18: '####################..............####################################',
  19: '####################..............####################################',
  20: '####################..............####################################',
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
  // leaves the tiles cols 84..85 free to jump over the lamp-less dock. Old rows +3: rows 0..14
  // are old row 12, rows 15..23 old rows 12..20, rows 24..30 old row 20. From the far bank on
  // (k >= 36, old cols 117..129) the sketch lies B columns further right; the B new quiet tiles
  // (cols 117..120) are floor row 21 down, open sky above.
  for (let r = 0; r < ROWS; r++) {
    const sr = r <= 14 ? 12 : r <= 23 ? r - 3 : 20
    const line = SKETCH_2[sr]!
    for (let k = 3; k <= 48; k++) {
      const col = k < 36 ? 81 + k : 81 + k + B
      if (k === 3) g[r]![84] = line[k]!
      else put(col, r, line[k]!, 'step 2')
    }
  }
  for (let c: number = ROOM_5_2_COLS.farBankFirst; c < ROOM_5_2_COLS.farBankFirst + B; c++) {
    for (let r = ROOM_5_2_COLS.dock2Row; r < ROWS; r++) put(c, r, '#', 'far bank')
  }
  // The flag that ends the crossing and begins the far-bank room.
  g[ROOM_5_2_COLS.checkpoint2a.row]![ROOM_5_2_COLS.checkpoint2a.col] = 'C'
  // The ceiling over the beetle's step begins one tile right of the step: the hop from the bank clears it.
  for (let r = 0; r <= ROOM_5_2_COLS.tunnelCeilingLastRow; r++) g[r]![ROOM_5_2_COLS.tunnelFirst] = '.'
  // The gate chamber behind the tunnel, one step below its raised floor: floor row 21, the niche with
  // five free rows (as high as a jump), the corridor with two, the gate, one tile of floor behind it.
  for (let c: number = ROOM_5_2_COLS.chamberFirst; c < ROOM_5_2_COLS.stairFirst; c++) {
    const gate: number = ROOM_5_2_COLS.gate2.col
    const top = c <= ROOM_5_2_COLS.nicheLast ? ROOM_5_2_COLS.nicheCeilingRow : c < gate ? ROOM_5_2_COLS.lintelRow : c === gate ? ROOM_5_2_COLS.gate2.row - 3 : -1
    for (let r = 0; r < ROWS; r++) g[r]![c] = r <= top || r >= 21 ? '#' : '.'
  }
  g[ROOM_5_2_COLS.gate2.row]![ROOM_5_2_COLS.gate2.col] = 'D'
  // Step 2b: inserted after step 2's old col 75 (map col 127 + B); its sketch col k is map col 127 + B + k,
  // k = 1..41 (its col 40 and 41 replace old cols 76 and 77, the exit block). Old rows +3: rows 0..13
  // are old row 11, rows 14..29 old rows 11..26, row 30 old row 26. `L` is the lift, which is cargo: the
  // map has the open shaft there. Then the stair of four tiles up to the deck: cols 124..127 + B, tops
  // rows 20, 19, 18, 17.
  for (let r = 0; r < ROWS; r++) {
    const sr = r <= 13 ? 11 : r <= 29 ? r - 3 : 26
    const line = SKETCH_2B[sr]!
    for (let k = 1; k <= 41; k++) {
      const ch = line[k] === 'L' ? '.' : line[k]!
      g[r]![G + 127 + B + k] = ch
    }
  }
  for (let i = 0; i < 4; i++) {
    for (let r = 20 - i; r < ROWS; r++) g[r]![ROOM_5_2_COLS.stairFirst + i] = '#'
  }
  // Step 3: old col = k + 76, shifted +52 (1b) + 39 (2b) = k + 167; k = 2..36 (old cols 78..112;
  // old cols 76 and 77 are 2b's exit block). Old rows +3: rows 0..8 are old row 6, rows 9..23 old
  // rows 6..20, rows 24..30 old row 20.
  for (let r = 0; r < ROWS; r++) {
    const sr = r <= 8 ? 6 : r <= 23 ? r - 3 : 20
    const line = SKETCH_3[sr]!
    for (let k = 2; k <= 36; k++) put(G + 167 + B + k, r, line[k]!, 'step 3')
  }
  // Step 4: old col = k + 107, shifted +91 = k + 198; k = 2..69 (old cols 109..176). Old rows +3:
  // rows 0..10 are old row 8, rows 11..23 old rows 8..20, rows 24..30 old row 20.
  for (let r = 0; r < ROWS; r++) {
    const sr = r <= 10 ? 8 : r <= 23 ? r - 3 : 20
    const line = SKETCH_4[sr]!
    for (let k = 2; k <= 69; k++) put(G + 198 + B + k, r, line[k]!, 'step 4')
  }
  // The ride's ledge (cols lane4First..islandFirst-2, rows 14..16): the island's underside runs on left to the
  // post, one tile above the island top, so only the drop slot at col islandFirst-1 (255) is open over the lane's
  // left approach. The lane itself stays open (rows 17..19) under it: the throw still drops into it and runs under
  // the island, and the Chaser still has his floor. A jump off the ride's slow ghost over the pit now lands on the
  // ledge instead of in the lane, and comes down on the island, where the flag and the throw wait; the easy way
  // under the island is closed. One frame-exact shortcut is still known (2338 f, the throw skipped;
  // test-5-2.slow.test.ts).
  for (let r: number = ROOM_5_2_COLS.rideLedgeTopRow; r <= ROOM_5_2_COLS.islandTopRow + 1; r++) {
    for (let c: number = ROOM_5_2_COLS.rideLedgeFirst; c <= ROOM_5_2_COLS.rideLedgeLast; c++) put(c, r, '#', 'ride ledge')
  }
  // The picture board on the far bank, just behind the lamp (page § 6 point 6: an `i` with a line of
  // text until the board exists): read where the beetle stands ahead in the tunnel, not over the crossing.
  g[ROOM_5_2_COLS.board.row]![ROOM_5_2_COLS.board.col] = 'i'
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
  // full level is declared (step 3's Hook-Gull guards the wall).
  echoMomentum: true,
  echoByRunKey: true,
  gullGuards: true,
  cargo: CARGO,
  // Step 2's plate hangs in the air: Pip only brushes it in a jump, his ghost stays there.
  plates: [{ ...ROOM_5_2_COLS.plate2, hangs: true }],
  // The pits too wide for the plain view: from the edge Pip sees where the ghost has to take him. From the
  // far bank of step 2 he sees the beetle, the hanging plate and the gate in one picture. On step 3's bank the
  // look also lifts the view to row 10, so the Hook-Gull at row 11 and its warning square are in the picture
  // before its dive: its dive and its warning stay as they are.
  looks: [
    { fromCol: ROOM_5_2_COLS.pit1First - 5, showCol: ROOM_5_2_COLS.post1 + 6 },
    { fromCol: ROOM_5_2_COLS.farBankFirst, showCol: ROOM_5_2_COLS.gate2.col + 3 },
    { fromCol: ROOM_5_2_COLS.pit3First - 10, showCol: ROOM_5_2_COLS.wall3First + 4, showRow: 10 },
    { fromCol: ROOM_5_2_COLS.pit4First - 5, showCol: ROOM_5_2_COLS.post4 + 6 },
  ],
  // The picture board's stand-in, read just behind the lamp: what the ghost in Pip's hand is worth.
  hint: 'ghost with you: the beetle folds — ghost let go: it rises',
  // The line goes down once the beetle is dead, and at the latest once Pip has passed the tunnel (col 127): the
  // beetle it speaks of is behind him then. It also goes down back at the crossing's bank (col 117): the look
  // that keeps the beetle in the picture starts at the far bank's first tile, and over the crossing it is not seen.
  hintGoneAtCol: 127,
  hintGoneBeforeCol: ROOM_5_2_COLS.farBankFirst,
  hintGoneAtEnemy: 'royal-beetle',
  echoRooms: [
    {
      // The shadow: a laid Echo left over the plate holds the Chaser still; only a laid (standing) Echo
      // does the job, so the sign shows the Echo key alone (C).
      echoes: 1,
      picture: 'stands',
      key: 'echo',
      sign: { col: ROOM_5_2_COLS.sign0.col, row: ROOM_5_2_COLS.sign0.row },
      // Won right of the gate, before the flag at col 31.
      won: [{ col: 24, row: 0, cols: 7, rows: ROWS }],
      lamp: { col: ROOM_5_2_COLS.lamp0.col, row: ROOM_5_2_COLS.lamp0.row },
    },
    {
      // As slow as my ghost: only the slow Echo (no run key) carries him over the pit, so the sign shows
      // the slow-move picture and the Echo key alone (C).
      echoes: 1,
      picture: 'movesSlow',
      key: 'echo',
      sign: { col: ROOM_5_2_COLS.sign1.col, row: ROOM_5_2_COLS.sign1.row },
      // Won in the exit corridor: sketch 37,0,18,28 = map cols 67..84.
      won: [{ col: ROOM_5_2_COLS.exitStep, row: 0, cols: 18, rows: ROWS }],
      lamp: { col: ROOM_5_2_COLS.lamp1.col, row: ROOM_5_2_COLS.lamp1.row },
    },
    {
      // The crossing on the crates: the way there, not a riddle. No lamp, no ghost (`echoes: 0`), never restarts.
      // No Echo in the room, so the sign shows the crates and no key.
      echoes: 0,
      picture: 'crates',
      sign: { col: ROOM_5_2_COLS.sign2.col, row: ROOM_5_2_COLS.sign2.row },
      won: [{ col: ROOM_5_2_COLS.dockFirst, row: 0, cols: ROOM_5_2_COLS.farBankLast - ROOM_5_2_COLS.dockFirst + 1, rows: ROWS }],
    },
    {
      // The far bank: the flag ends the crossing, the lamp gives the tunnel's ghost; won behind the gate.
      // The laid Echo over the hanging plate does the job, so the sign shows the Echo key alone (C).
      echoes: 1,
      picture: 'stands',
      key: 'echo',
      sign: { col: ROOM_5_2_COLS.sign2a.col, row: ROOM_5_2_COLS.sign2a.row },
      won: [{ col: ROOM_5_2_COLS.won2First, row: 0, cols: ROOM_5_2_COLS.won2Last - ROOM_5_2_COLS.won2First + 1, rows: ROWS }],
      lamp: { col: ROOM_5_2_COLS.lamp2.col, row: ROOM_5_2_COLS.lamp2.row },
    },
    {
      // The bait is me: the laid Echo is the step up to the exit ledge; the sign shows the Echo key alone (C).
      echoes: 1,
      picture: 'stands',
      key: 'echo',
      sign: { col: ROOM_5_2_COLS.sign2b.col, row: ROOM_5_2_COLS.sign2b.row },
      // Won on the exit ledge: sketch 30,0,12,14 = map cols 157..168, rows 3..16.
      won: [{ col: ROOM_5_2_COLS.exitLedgeFirst, row: 3, cols: 12, rows: 14 }],
      lamp: { col: ROOM_5_2_COLS.lamp2b.col, row: ROOM_5_2_COLS.lamp2b.row },
    },
    {
      // To the wall: only the flying Echo does the job (the run key held at the cast), so the sign shows
      // the moves picture with the run key and the Echo key together.
      echoes: 1,
      picture: 'moves',
      key: 'run-echo',
      sign: { col: ROOM_5_2_COLS.sign3.col, row: ROOM_5_2_COLS.sign3.row },
      // Won on the far wall's top: old 104,0,5,28 = map cols 195..199.
      won: [{ col: ROOM_5_2_COLS.wall3First, row: 0, cols: 5, rows: ROWS }],
      lamp: { col: ROOM_5_2_COLS.lamp3.col, row: ROOM_5_2_COLS.lamp3.row },
    },
    {
      // The ride: over the pit and the lane to the island, with the Chaser running along below. The ride's
      // canonical Echo flies, so the sign shows the run key with the Echo key.
      echoes: 1,
      picture: 'moves',
      key: 'run-echo',
      sign: { col: ROOM_5_2_COLS.sign4.col, row: ROOM_5_2_COLS.sign4.row },
      // Won on the island's top (his feet at row 15), not in the lane under it.
      won: [{ col: ROOM_5_2_COLS.islandFirst, row: 0, cols: ROOM_5_2_COLS.wall4 - ROOM_5_2_COLS.islandFirst, rows: ROOM_5_2_COLS.islandTopRow + 1 }],
      lamp: { col: ROOM_5_2_COLS.lamp4a.col, row: ROOM_5_2_COLS.lamp4a.row },
    },
    {
      // The throw: the same Chaser, still awake, and the island's own lamp. The ghost is thrown to the
      // left, so the sign shows the left-moving picture; the Echo key alone (C) does the job.
      echoes: 1,
      picture: 'movesLeft',
      key: 'echo',
      keepsChaser: true,
      sign: { col: ROOM_5_2_COLS.sign4b.col, row: ROOM_5_2_COLS.sign4b.row },
      // Won past the wall on the exit side: old 157,0,20,28 = map cols 248..267.
      won: [{ col: ROOM_5_2_COLS.wall4, row: 0, cols: COLS - ROOM_5_2_COLS.wall4, rows: ROWS }],
      lamp: { col: ROOM_5_2_COLS.lamp4b.col, row: ROOM_5_2_COLS.lamp4b.row },
    },
  ],
} as const
