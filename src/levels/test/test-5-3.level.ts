// Test room "THE PENDULUM" — level 5-3's plain room: its seven steps joined as the 5-3 page says
// (§ 3, § 10, § 11). Plain look, no scenery. Loaded from `?level=test-5-3`.
//
// The sketches are the page's own, placed at their join points:
//   step 1  cols 0..30    spawn, fence col 14 with the pivot O in it, stone cols 17..18, coin (23,35), flag (27,47)
//   step 2  cols 25..47   deck row 48 with the hole cols 35..36, hall rows 50..53 floor row 54, switch (32,53),
//                         Chaser (40,53), gate K (43,47), flag (46,47), lamp (30,48)
//   step 3  cols 44..72   floor row 48, pivot o (56,38), strip cols 54..57, coin (60,33), ledge rows 37/36
//                         cols 65..72, flag (71,35)
//   3b      cols 70..111  inserted after col 71, +39 columns: sketch col k at map col 70+k, sketch row r at
//                         map row r+24. Left chamber cols 71..79 rows 38..51 floor rows 52..53, seed (72,51),
//                         flag (75,51), lamp col 76; fence col 80 rows 41..49 with window rows 38..40; pivot o
//                         (83,40); right chamber cols 81..95 rows 38..49 floor rows 50..51; gate col 96 rows
//                         47..49 (a glow-well gate); exit corridor cols 97..111, flag (108,49).
//                         What follows moves 14 rows down.
//   step 4  cols 112..129 step 4's sketch indices 4..21 (orig cols 73..90) at map cols 112..129, rows +14:
//                         chamber cols 112..116 rows 41..49 floor row 50, lamp (112,50); shaft cols 117..120
//                         rows 34..49, plank a row 38, bats G row 39, updraft rule cols 117..120 rows 34..49;
//                         tunnel row 37 cols 121..129 with flag (125,37).
//   4b      cols 126..163 4b's sketch cols 2..39 (col k at map col 124+k, rows +18): deck rows 38..39 cols
//                         125..130 and 133..136 with hole cols 131..132, fence col 136 rows 18..37 (20 tiles
//                         above the deck, as step 1's and step 5's), lamp col 126 foot row 38, Chaser
//                         (136,43), hall rows 40..43 floor rows 44..45, pivot o (140,34), strip cols 139..141,
//                         ledge cols 145..163 top row 34, flag (161,33). What follows moves 4 rows up.
//   step 5  cols 123..125 and 164..211: flag (125,37); bank cols 164..174 top row 34 with two lamps (166,34)
//                         and (169,34); pit cols 175..179; fence col 180 with pivot O (180,23); pit cols
//                         181..187; updraft cols 188..192 rows 19..58 (rule), coin (189,34); ledge cols
//                         193..211 top row 23, goal F (204,22).
//
// Map: 212 x 59. Pendulums: (14,36), (56,38), (83,40), (140,34), (180,23). Lamps: one per room, two in the
// last. Flags in column order: (27,47), (46,47), (71,35), (75,51), (108,49), (125,37), (161,33), then goal F.

import type { GlowWellSpec } from '../../game/glow-well.ts'
import type { UpdraftSpec } from '../../game/forces.ts'
import type { ThrowStrip } from '../../game/pendulum.ts'

const COLS = 212
const ROWS = 59

/** Where the steps sit in the joined map. */
export const ROOM_5_3_COLS = {
  leftWall: 0,
  spawn: { col: 3, row: 47 },
  // Step 1
  fence1: 14,
  pivot1: { col: 14, row: 36 },
  stoneFirst: 17,
  stoneLast: 18,
  coin1: { col: 23, row: 35 },
  lamp0: { col: 5, row: 48 },
  sign0: { col: 2, row: 47 },
  checkpoint0: { col: 27, row: 47 },
  // Step 2
  deckRow: 48,
  holeFirst: 35,
  holeLast: 36,
  switch2: { col: 32, row: 53 },
  chaser2: { col: 40, row: 53 },
  gate2: { col: 43, row: 47 },
  lamp1: { col: 30, row: 48 },
  sign1: { col: 25, row: 47 },
  checkpoint1: { col: 46, row: 47 },
  // Step 3
  floorRow: 48,
  pivot3: { col: 56, row: 38 },
  strip3First: 54,
  strip3Last: 57,
  lamp2: { col: 49, row: 48 },
  sign2: { col: 45, row: 47 },
  coin3: { col: 60, row: 33 },
  ledge3First: 65,
  ledge3Last: 72,
  ledge3Row: 37,
  checkpoint2: { col: 71, row: 35 },
  // 3b
  fence3b: 82,
  pivot3b: { col: 85, row: 40 },
  seed3b: { col: 74, row: 51 },
  flag3bLeft: { col: 77, row: 51 },
  lamp3b: { col: 78, row: 52 },
  sign3b: { col: 95, row: 49 },
  sign3b2: { col: 74, row: 51 },
  gate3b: { col: 98, row: 49 },
  right3bFirst: 83,
  right3bLast: 97,
  right3bTopRow: 38,
  exit3bFirst: 99,
  exit3bLast: 113,
  checkpoint3b: { col: 110, row: 49 },
  // Step 4
  chamber4First: 112,
  chamber4Last: 116,
  lamp4: { col: 112, row: 50 },
  sign4: { col: 106, row: 49 },
  shaftFirst: 117,
  shaftLast: 120,
  shaftRowFirst: 34,
  shaftRowLast: 49,
  plankRow: 38,
  batsRow: 39,
  tunnelRow: 37,
  tunnelFirst: 121,
  tunnelLast: 129,
  checkpoint4: { col: 125, row: 37 },
  // 4b
  deck4bRow: 38,
  deck4bFirst: 125,
  deck4bLast: 136,
  hole4bFirst: 131,
  hole4bLast: 132,
  lamp4b: { col: 126, row: 38 },
  sign4b: { col: 123, row: 37 },
  pivot4b: { col: 140, row: 34 },
  strip4bFirst: 139,
  strip4bLast: 141,
  chaser4b: { col: 136, row: 43 },
  hall4bFloorRow: 44,
  ledge4bFirst: 145,
  ledge4bLast: 163,
  ledge4bRow: 34,
  checkpoint4b: { col: 161, row: 33 },
  // Step 5
  bank5First: 164,
  bank5Last: 174,
  bank5Row: 34,
  lamp5a: { col: 166, row: 34 },
  lamp5b: { col: 169, row: 34 },
  sign5: { col: 159, row: 33 },
  pit5aFirst: 175,
  pit5aLast: 179,
  fence5: 180,
  pivot5: { col: 180, row: 23 },
  pit5bFirst: 181,
  pit5bLast: 187,
  updraft5First: 188,
  updraft5Last: 192,
  updraft5RowFirst: 19,
  updraft5RowLast: 58,
  coin5: { col: 189, row: 34 },
  ledge5First: 193,
  ledge5Last: 211,
  ledge5Row: 23,
  goal: { col: 204, row: 22 },
  rightWall: COLS - 1,
} as const

/** The page's sketches, one record per row, content only (no row numbers). */
const S1: Readonly<Record<number, string>> = {
  35: '#.............#........c.......',
  36: '#.............O................',
  37: '#.............#................',
  38: '#.............#................',
  39: '#.............#................',
  40: '#.............#................',
  41: '#.............#................',
  42: '#.............#................',
  43: '#.............#................',
  44: '#.............#................',
  45: '#.............#..##............',
  46: '#.............#..##............',
  47: '#..S..........#..##........C...',
  48: '###############################',
}
const S2: Readonly<Record<number, string>> = {
  44: '..................#....',
  45: '.......................',
  46: '.......................',
  47: '..C...............K..C.',
  48: '##########..###########',
  49: '##########..###########',
  50: '#######...........#####',
  51: '#######...........#####',
  52: '#######...........#####',
  53: '#######s.......u..#####',
  54: '#######################',
  55: '#######################',
}
const S3: Readonly<Record<number, string>> = {
  32: '.....................####....',
  33: '................c....####....',
  34: '.....................####....',
  35: '...........................C.',
  36: '..........................###',
  37: '.....................########',
  38: '............o........########',
  39: '.....................########',
  40: '.....................########',
  41: '.....................########',
  42: '.....................########',
  43: '.....................########',
  44: '.....................########',
  45: '.....................########',
  46: '.....................########',
  47: '..C..................########',
  48: '#############################',
}
const S3B: Readonly<Record<number, string>> = {
  9: '#.........................#...............',
  10: '#.........................#...............',
  11: '#C........................#...............',
  12: '###########...............#...............',
  13: '###########...............#...............',
  14: '#.........................#...............',
  15: '#.........................#...............',
  16: '#............o............#...............',
  17: '#.........#...............#...............',
  18: '#.........#...............#...............',
  19: '#.........#...............#...............',
  20: '#.........#...............#...............',
  21: '#.........#...............#...............',
  22: '#.........#...............#...............',
  23: '#.........#...............D...............',
  24: '#.........#...............D...............',
  25: '#.........#...............D...........C...',
  26: '#.........################################',
  27: '#.G.......################################',
  28: '##########################################',
  29: '##########################################',
}
const S4: Readonly<Record<number, string>> = {
  19: '..#######.............',
  20: '..#######^^^^.........',
  21: '..#######^^^^.........',
  22: '..#######^^^^.........',
  23: '..#######^^^^....C....',
  24: '..#######aaaa#########',
  25: '..#######GGGG#########',
  26: '..#######^^^^#########',
  27: '.........^^^^#########',
  28: '.........^^^^#########',
  29: '.........^^^^#########',
  30: '.........^^^^#########',
  31: '.........^^^^#########',
  32: '.........^^^^#########',
  33: '.........^^^^#########',
  34: '.........^^^^#########',
  35: '..C......^^^^#########',
  36: '.#####################',
}
const S4B: Readonly<Record<number, string>> = {
  12: '#...........#...........................',
  13: '#...........#...........................',
  14: '#...........#...........................',
  15: '#...........#........................C..',
  16: '#...........#...o....###################',
  17: '#...........#........###################',
  18: '#...........#........###################',
  19: '#C..........#........###################',
  20: '#######..####........###################',
  21: '#######..####........###################',
  22: '###..................###################',
  23: '###..................###################',
  24: '###..................###################',
  25: '###.........u........###################',
  26: '########################################',
  27: '########################################',
}
const S5: Readonly<Record<number, string>> = {
  8: '...................#..............................#',
  9: '...................#.......^^^^^..................#',
  10: '...................#.......^^^^^..................#',
  11: '...................#.......^^^^^..................#',
  12: '...................#.......^^^^^...........F......#',
  13: '...................O.......^^^^^###################',
  14: '...................#.......^^^^^###################',
  15: '...................#.......^^^^^###################',
  16: '...................#.......^^^^^###################',
  17: '...................#.......^^^^^###################',
  18: '...................#.......^^^^^###################',
  19: '...................#.......^^^^^###################',
  20: '...................#.......^^^^^###################',
  21: '...................#.......^^^^^###################',
  22: '...................#.......^^^^^###################',
  23: '..C................#.......^^^^^###################',
  24: '##############.....#.......^c^^^###################',
  25: '##############.....#.......^^^^^###################',
  26: '##############.....#.......^^^^^###################',
}

function buildRows(): readonly string[] {
  const g = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => '.'))
  const put = (col: number, row: number, ch: string, what: string, force = false): void => {
    if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return
    const at = g[row]![col]!
    if (!force && at !== '.' && at !== ch) throw new Error(`test-5-3: ${what} conflicts at ${col},${row}: ${at} vs ${ch}`)
    g[row]![col] = ch
  }
  /**
   * Place one sketch block: sketch row r at map row r + rowOffset, repeated above the first and below the
   * last row; sketch index k at map col colOffset + k.
   */
  const place = (
    sketch: Readonly<Record<number, string>>,
    firstRow: number,
    lastRow: number,
    colOffset: number,
    colFrom: number,
    colTo: number,
    rowOffset: number,
    what: string,
    skip?: (col: number, row: number) => boolean,
    force = false,
  ): void => {
    for (let r = 0; r < ROWS; r++) {
      const clamped = r - rowOffset < firstRow || r - rowOffset > lastRow
      const sr = r - rowOffset < firstRow ? firstRow : r - rowOffset > lastRow ? lastRow : r - rowOffset
      // A repeated edge row carries no entity (step 1's first row has the coin at its fence top).
      const line = clamped ? sketch[sr]!.replace(/[^#.Oo^=a]/g, '.') : sketch[sr]!
      for (let k = colFrom; k <= colTo; k++) {
        const col = colOffset + k
        if (skip !== undefined && skip(col, r)) continue
        put(col, r, line[k]!, what, force)
      }
    }
  }
  // Step 1: cols 0..30, rows 35..48, repeated above and below.
  place(S1, 35, 48, 0, 0, 30, 0, 'step 1')
  // Step 2: cols 25..47, rows 44..55.
  place(S2, 44, 55, 25, 0, 22, 0, 'step 2')
  // Step 3: cols 44..72, rows 32..48.
  place(S3, 32, 48, 44, 0, 28, 0, 'step 3')
  // Step 5: orig col 84+k; cols 84..86 at map 123..125 rows +14, cols 87..134 at map 164..211 rows +10.
  for (let k = 0; k <= 50; k++) {
    const origCol = 84 + k
    const mapCol = origCol <= 86 ? origCol + 39 : origCol + 77
    const shift = origCol <= 86 ? 14 : 10
    for (let r = 0; r < ROWS; r++) {
      // Rows above the sketch repeat row 8; rows below repeat row 26.
      const origRow = r - shift < 8 ? 8 : r - shift > 26 ? 26 : r - shift
      put(mapCol, r, S5[origRow]![k]!, 'step 5')
    }
  }
  // 3b: inserted after col 71, +39 columns; sketch col k at map col 72+k, sketch row r at map row r+24.
  // Only its own rows 33..53 are placed; above row 33 is open sky (the map's own upper rows), and its
  // last row (all solid) fills the rows below. Its exit corridor's last 3 columns (map 111..113) overlap
  // what follows and step 4 wins there.
  for (let r = 9; r <= 29; r++) {
    for (let k = 0; k <= 41; k++) put(72 + k, r + 24, S3B[r]![k]!, '3b', true)
  }
  for (let r = 54; r < ROWS; r++) for (let k = 0; k <= 41; k++) put(72 + k, r, S3B[29]![k]!, '3b', true)
  // 3b's left chamber flag at sketch (5,27) = map (77,51); the sketch's C at (1,11) is step 3's own flag
  // at (71,35), and the glow-well gate cells at map col 98 are open air.
  g[51]![77] = 'f'
  g[35]![73] = '.'
  // The seed is placed by the glow-well spec, not a `G` tile (which would spawn a Glow-Bat too).
  g[51]![74] = '.'
  // The window over the fence is one row higher (rows 37..40): a grown Pip's head clears it by a row.
  g[37]![82] = '.'
  // The ceiling top runs three tiles past the window (row 36 cols 83..85): walking off its end and
  // drifting left into the window's fence sill (row 41) is no way into the left chamber without the blow.
  for (let col = 83; col <= 85; col++) g[36]![col] = '#'
  for (let row = 47; row <= 49; row++) g[row]![98] = '.'
  // Step 4: its sketch indices 4..21 (orig cols 73..90). Cols 73..86 land at map 112..125 (rows +14);
  // cols 87..90 follow 4b and land at map 164..167 (rows +10, four rows back up). It wins over 3b's
  // corridor's last columns at 112..113.
  for (let k = 4; k <= 21; k++) {
    const origCol = 69 + k
    const mapCol = origCol <= 86 ? origCol + 39 : origCol + 77
    const shift = origCol <= 86 ? 14 : 10
    for (let r = 0; r < ROWS; r++) {
      const origRow = r - shift < 19 ? 19 : r - shift > 36 ? 36 : r - shift
      put(mapCol, r, S4[origRow]![k]!, 'step 4', mapCol >= 112 && mapCol <= 113)
    }
  }
  // 4b: sketch cols 2..39 at map cols 126..163, sketch rows 12..27 at map rows 30..45 (row +18); above is
  // open sky and its last row (all solid) fills the rows below.
  for (let r = 12; r <= 27; r++) {
    for (let k = 2; k <= 39; k++) put(124 + k, r + 18, S4B[r]![k]!, '4b', true)
  }
  for (let r = 46; r < ROWS; r++) for (let k = 2; k <= 39; k++) put(124 + k, r, S4B[27]![k]!, '4b', true)
  // 4b's fence rises as high as step 1's and step 5's (20 tiles above its deck): an Echo left at the
  // crest beside a low fence must not spring Pip onto it and over the gap to the ledge, skipping the
  // Chaser and the pendulum.
  for (let r = 18; r < 30; r++) put(136, r, '#', '4b fence')
  return g.map((row) => row.join(''))
}

export const LEVEL_ROWS = buildRows()

if (LEVEL_ROWS.length !== ROWS) throw new Error(`test-5-3: ${LEVEL_ROWS.length} rows, expected ${ROWS}`)
for (const row of LEVEL_ROWS) if (row.length !== COLS) throw new Error(`test-5-3: a row is ${row.length} wide, expected ${COLS}`)

export const LEVEL_META = {
  id: 'test-5-3',
  name: 'THE PENDULUM',
  warp: true,
  // 3b's window over the fence: its opening is outlined so it reads as a passage before the jump.
  openings: [{ fromCol: 82, toCol: 82, fromRow: 37, toRow: 40 }],
  // Step 3's bob is smooth: it throws Pip but lets Echoes pass through (no carry, no drop points).
  smoothPendulums: [ROOM_5_3_COLS.pivot3],
  // The two throw pictures: step 3's worn strip (cols 54-57), ledge lip at col 65 and three guide lights
  // on its wall at rows 40, 43, 46; 4b's strip (cols 139-141), lip at col 145 and lights at rows 37, 40, 43.
  throwStrips: [
    {
      pivot: ROOM_5_3_COLS.pivot3,
      firstCol: ROOM_5_3_COLS.strip3First,
      lastCol: ROOM_5_3_COLS.strip3Last,
      floorRow: ROOM_5_3_COLS.floorRow,
      lip: { col: ROOM_5_3_COLS.ledge3First, row: ROOM_5_3_COLS.ledge3Row },
      lights: { col: ROOM_5_3_COLS.ledge3First, rows: [40, 43, 46] },
    },
    {
      pivot: ROOM_5_3_COLS.pivot4b,
      firstCol: ROOM_5_3_COLS.strip4bFirst,
      lastCol: ROOM_5_3_COLS.strip4bLast,
      floorRow: ROOM_5_3_COLS.hall4bFloorRow,
      lip: { col: ROOM_5_3_COLS.ledge4bFirst, row: ROOM_5_3_COLS.ledge4bRow },
      lights: { col: ROOM_5_3_COLS.ledge4bFirst, rows: [37, 40, 43] },
    },
  ] satisfies readonly ThrowStrip[],
  // The two updraft columns with something else in them: step 4's plank and bats, step 5's coin.
  updrafts: [
    { col: ROOM_5_3_COLS.shaftFirst, row: ROOM_5_3_COLS.shaftRowFirst, cols: 4, rows: 16 },
    { col: ROOM_5_3_COLS.updraft5First, row: ROOM_5_3_COLS.updraft5RowFirst, cols: 5, rows: 40 },
  ] satisfies readonly UpdraftSpec[],
  // 4b's in-room lure cue: the Echo's stand spot above the deck (exact placement of room6Plan) and
  // the room whose Royal Chaser looks up at it.
  lureCue: { echo: { x: 2047.46875, y: 544.25 }, chaserRoom: 6 },
  // The usual refusal picture and sound beside a wall: a grounded press at the ledge wall shows the wall sign.
  wallSignOnGround: true,
  // 3b's glow seed opens the gate in its right wall, for good.
  wells: [{ seed: ROOM_5_3_COLS.seed3b, gate: ROOM_5_3_COLS.gate3b }] satisfies readonly GlowWellSpec[],
  echoRooms: [
    {
      echoes: 1,
      picture: 'warps',
      sign: ROOM_5_3_COLS.sign0,
      won: [{ col: 15, row: 0, cols: 12, rows: ROWS }],
      lamp: ROOM_5_3_COLS.lamp0,
    },
    {
      echoes: 1,
      picture: 'warps',
      sign: ROOM_5_3_COLS.sign1,
      won: [{ col: 44, row: 0, cols: 2, rows: ROWS }],
      lamp: ROOM_5_3_COLS.lamp1,
    },
    {
      echoes: 1,
      picture: 'throws',
      sign: ROOM_5_3_COLS.sign2,
      won: [{ col: 65, row: 0, cols: 6, rows: ROWS }],
      lamp: ROOM_5_3_COLS.lamp2,
    },
    {
      // 3b's first room: the right chamber counts as won for the room before the left-chamber flag. Its
      // board stands in the chamber and shows the way on: the ball's left arrow throws Pip left through
      // the window (no ghost, no Echo key).
      echoes: 1,
      picture: 'thrownLeft',
      sign: ROOM_5_3_COLS.sign3b,
      won: [{ col: ROOM_5_3_COLS.right3bFirst, row: ROOM_5_3_COLS.right3bTopRow, cols: 15, rows: 12 }],
      lamp: ROOM_5_3_COLS.lamp3b,
      // The right chamber (this room's won place) has no Echo and none can be had: the lamp is in the
      // left chamber, so an airborne touch by the bob says STAND ON THE GROUND — the floor under the
      // swing is thrown up, holding left through the window.
      airTouchLine: 'ground',
      // No drop-point brackets: they mark the turning points, read as a place to stand.
      dropMarksOff: true,
    },
    {
      // 3b's second room: the left chamber, where the way back is the ball's throw: only a standing Pip
      // (on his Echo) is thrown through the window. Its sign is the two-scene board that shows it.
      echoes: 1,
      picture: 'thrownStand',
      sign: ROOM_5_3_COLS.sign3b2,
      won: [{ col: ROOM_5_3_COLS.exit3bFirst, row: 33, cols: 15, rows: 19 }],
      lamp: ROOM_5_3_COLS.lamp3b,
      // The left chamber, where the lamp is at hand: an airborne touch by the bob says STAND ON YOUR
      // GHOST — standing on the Echo near the wall is thrown over the fence.
      airTouchLine: 'ghost',
      dropMarksOff: true,
    },
    {
      echoes: 1,
      picture: 'warps',
      sign: ROOM_5_3_COLS.sign4,
      won: [{ col: 117, row: 22, cols: 8, rows: 17 }],
      lamp: ROOM_5_3_COLS.lamp4,
    },
    {
      // 4b teaches the lure first: the Echo above the deck draws the Chaser away, then the bob throws Pip up.
      echoes: 1,
      picture: 'lures',
      sign: ROOM_5_3_COLS.sign4b,
      won: [{ col: ROOM_5_3_COLS.ledge4bFirst, row: 18, cols: 17, rows: 26 }],
      lamp: ROOM_5_3_COLS.lamp4b,
    },
    {
      echoes: 2,
      picture: 'warps',
      sign: ROOM_5_3_COLS.sign5,
      won: [{ col: ROOM_5_3_COLS.ledge5First, row: 0, cols: 18, rows: ROWS }],
      lamps: [ROOM_5_3_COLS.lamp5a, ROOM_5_3_COLS.lamp5b],
    },
  ],
  // The landings that lie outside the plain view (5-3 § 10 point 2): step 1 the place the ghost hangs,
  // step 3 the ledge, 3b the window and the place the ghost is brought back to, 4b the ledge, step 5 the
  // wind and the ledge from the lip.
  looks: [
    { fromCol: 8, showCol: ROOM_5_3_COLS.coin1.col + 1 },
    { fromCol: ROOM_5_3_COLS.strip3First - 1, showCol: ROOM_5_3_COLS.ledge3Last + 1 },
    // 3b's chamber: the view holds to col 98's left edge (1568, the chamber's right wall) so the chamber's
    // board at col 95 (right edge 1564) is whole in the picture from every standing place at 16:9 and 4:3.
    { fromCol: ROOM_5_3_COLS.right3bFirst, showCol: 98 },
    // 4b's strip: the same row as the deck's look, so the landing lip (row 34) stays in view while Pip waits
    // there for the bob; the look above takes the view down to row 32 from the strip on.
    { fromCol: ROOM_5_3_COLS.strip4bFirst, showCol: ROOM_5_3_COLS.ledge4bFirst + 1, showRow: 32 },
    // 4b on the deck near the ghost spot: the view shifts down 3 tiles so the Royal Chaser below the deck is in
    // view with the ghost spot above and the pendulum ball, and shifts right to the ball. The strip's look above
    // still wins from col 139 on, so the throw keeps its view.
    { fromCol: ROOM_5_3_COLS.lamp4b.col + 1, showCol: ROOM_5_3_COLS.strip4bFirst + 3, showRow: 32, showRowDown: true },
    { fromCol: ROOM_5_3_COLS.pit5aFirst - 3, showCol: ROOM_5_3_COLS.ledge5First + 2 },
  ],
} as const
