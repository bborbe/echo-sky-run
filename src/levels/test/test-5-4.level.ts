// Test room "THE ELEVENTH HOUR" — level 5-4's plain room: its five steps joined as the 5-4 page says
// (§ 3, § 10, § 11), with 3b inserted after col 103 (+41 columns). Plain look, no scenery. Loaded from
// `?level=test-5-4`.
//
// The sketches are the page's own, placed at their join points:
//   step 1  cols 0..46    spawn (3,37), windmill m (15,36), coin (16,28), pit cols 10..40, pillar col 24
//                         with the Royal Beetle y (24,35), far bank cols 41..46 top row 36, flag (44,35)
//   step 2  cols 42..78   chamber cols 46..58 floor row 36 with a two-tile threshold cols 59..60 at the same
//                         row, hall cols 59..75 floor row 37, Chaser u (61,36), net R cols 63..64 rows 28..35,
//                         deck cols 65..78 top row 28, flag (67,27). The threshold (cols 59..60 row 36 solid) puts
//                         the Chaser's floor left edge at col 61, two tiles further right than the chamber's end
//                         (col 59 before), so Pip has two more tiles to land and stop before he touches him.
//   step 3  cols 65..101  floor row 28, slime M (72,24) on shelf cols 71..73 row 25, coin (71,24), plate s
//                         (84,27), gate D (94,27), wall col 94 rows 20..24, wall cols 99..101 rows 26..27;
//                         the ring on the floor cols 76..79 where the slime's first leap reaches, the slime's
//                         mark on the plate and the wire from the plate to the gate (roomPictures)
//   3b      cols 104..144 inserted after col 103, +41 columns: sketch col k at map col 104+k, sketch row r at
//                         map row r+6. Stair cols 102..107 rising 6 tiles (tops rows 23, 21, 19, 18..18) up
//                         to the deck: lamps (105,18) and (107,18), flag (106,17), boards cols 108..126 row 18,
//                         lane floor row 24 cols 104..144 with the Chaser u (120,23), hanging wall cols
//                         129..139 rows 0..18 with col 129 rows 19..20, step cols 132..139 row 23, beetle
//                         tunnel cols 135..139 floor row 22 with the beetle y (137,21), exit corridor cols
//                         140..144, flag (144,23). The old midpoint flag C (103,23) moves to (103,20) on the
//                         stair's second step (same column).
//   step 4  cols 97..103 and 145..170 (old 104..129): bank cols 145..150 top row 24, lamp (147,24), stream
//                         cols 151..163 rows 24..25 with the Spark-Eel Z (156,25), walk cols 156..163 floor
//                         row 21, switch s (160,23), coin (158,23), gate D (163,20), wall col 163 rows 4..17;
//                         the wire from the switch to the gate (roomPictures)
//   step 5  cols 162..198 (old 121..157): two steps up at cols 169..172 (top row 19) and cols 172..182 (top
//                         row 17), flag (173,16), lamp (177,17), pit cols 183..197, crown plank `=` cols
//                         187..189 row 10, goal F (188,9), pendulum pivot o (188,5)
//
// Map: 199 x 52. Pendulums: (188,5). Lamps: one per room, two in 3b. Flags in column order: (44,35),
// (67,27), (103,20), (106,17), (144,23), (173,16), then goal F (188,9). Step 2's jump picture: the worn
// strip on the chamber floor at cols 47..53 and a clear right arrow over its middle (`jumpStrips`).

import type { JumpStrip } from '../../game/echo-rooms.ts'
import type { LaunchStrip } from '../../game/pendulum.ts'
import type { PlateSpec } from '../../game/switches.ts'

const OLD_COLS = 158
const COLS = 199
const ROWS = 52
/** The old columns (steps 1 to 5) before 3b is inserted after col 103. */
const INSERT_AFTER = 103
const INSERT_COLS = 41
/** 3b's sketch row 9 sits at map row 15: sketch row 18 (its floor) is the old bank row 24. */
const SKETCH_3B_ROW = 6
const SKETCH_3B_COL = 104
/** Step 2's moving ghost speed cap: three quarters of a sprint (SPRINT_MAX is 3.0 px/f). */
const STEP2_ECHO_RUN_SPEED = 2.25

/** Where the steps sit in the joined map. */
export const ROOM_5_4_COLS = {
  leftWall: 0,
  spawn: { col: 3, row: 37 },
  // Step 1
  windmill: { col: 15, row: 36 },
  coin1: { col: 16, row: 28 },
  pit1First: 10,
  pit1Last: 40,
  pillar: 24,
  beetle1: { col: 24, row: 35 },
  bank1First: 41,
  bank1Last: 46,
  lamp0: { col: 5, row: 38 },
  sign0: { col: 2, row: 37 },
  checkpoint0: { col: 44, row: 35 },
  // Step 2
  chamberFirst: 46,
  chamberLast: 58,
  chamberFloorRow: 36,
  /** The columns step 2's jump strip marks: the jump columns the runs take off from. */
  jumpFirst: 47,
  jumpLast: 53,
  /** The two-tile threshold at the chamber's floor row that carries the chamber floor into the doorway. */
  thresholdFirst: 59,
  thresholdLast: 60,
  hallFirst: 59,
  hallLast: 75,
  hallFloorRow: 37,
  chaser2: { col: 61, row: 36 },
  netFirst: 63,
  netLast: 64,
  netRowFirst: 28,
  deckFirst: 65,
  deckLast: 78,
  deckRow: 28,
  lamp1: { col: 49, row: 36 },
  // The step-2 sign stands inside the chamber, before the threshold (2026-12-29): from every place the
  // operator stood asking (col 48.9 to 58.9) it is whole in the picture at 16:9 and 4:3, where the old
  // board at col 42 was out of the picture from col 56 on. It no longer stands beside checkpoint0's flag.
  sign1: { col: 56, row: 35 },
  checkpoint1: { col: 67, row: 27 },
  // Step 3
  floorRow: 28,
  shelfFirst: 71,
  shelfLast: 73,
  shelfRow: 25,
  coin3: { col: 71, row: 24 },
  slime3: { col: 72, row: 24 },
  // Step 3's lamp at col 82 (was 80): the ring at cols 76..79 is the place to warp from, and a
  // grounded warp from the ring's right part (up to col 79.75) must not touch the dark lamp and recall
  // the ghost: at col 82 the lamp's box (1312..1328) clears the ring's right edge (1280) by two tiles.
  lamp2: { col: 82, row: 28 },
  sign2: { col: 65, row: 27 },
  plate3: { col: 84, row: 27 },
  gate3: { col: 94, row: 27 },
  /** The ring on the floor at cols 76..79: the slime's first leap reaches here, and the plate is in reach from here. */
  slimeRingFirst: 76,
  slimeRingLast: 79,
  gate3WallRowLast: 24,
  step3WallFirst: 99,
  step3WallLast: 101,
  step3WallRow: 26,
  // 3b
  stairFirst: 102,
  stairStep2: 103,
  stairStep3: 104,
  deck3bFirst: 105,
  deck3bLast: 107,
  deck3bRow: 18,
  boards3bFirst: 108,
  boards3bLast: 126,
  lamp3bBack: { col: 105, row: 18 },
  lamp3bFront: { col: 107, row: 18 },
  flag3bDeck: { col: 106, row: 17 },
  sign3bStair: { col: 99, row: 25 },
  sign3b: { col: 109, row: 17 },
  laneFirst: 104,
  laneLast: 144,
  laneFloorRow: 24,
  chaser3b: { col: 120, row: 23 },
  wall3bFirst: 129,
  wall3bLast: 139,
  wall3bTop: 0,
  wall3bBottom: 18,
  step3bFirst: 132,
  step3bLast: 139,
  step3bRow: 23,
  tunnelFirst: 135,
  tunnelLast: 139,
  tunnelRow: 22,
  beetle3b: { col: 137, row: 21 },
  exit3bFirst: 140,
  exit3bLast: 144,
  checkpoint3b: { col: 144, row: 23 },
  // Step 4
  bank4First: 145,
  bank4Last: 150,
  bank4Row: 24,
  lamp4: { col: 147, row: 24 },
  sign4: { col: 142, row: 23 },
  streamFirst: 151,
  streamLast: 163,
  streamRow: 24,
  eel4: { col: 156, row: 25 },
  walkFirst: 156,
  walkLast: 163,
  walkRow: 21,
  switch4: { col: 160, row: 23 },
  coin4: { col: 158, row: 23 },
  gate4: { col: 163, row: 20 },
  gate4WallRowLast: 17,
  // Step 5
  step5aFirst: 169,
  step5aLast: 171,
  step5aRow: 19,
  terraceFirst: 172,
  terraceLast: 182,
  terraceRow: 17,
  checkpoint4: { col: 173, row: 16 },
  lamp5: { col: 177, row: 17 },
  sign5: { col: 171, row: 18 },
  pit5First: 183,
  pit5Last: 197,
  crownFirst: 187,
  crownLast: 189,
  crownRow: 10,
  pivot5: { col: 188, row: 5 },
  goal: { col: 188, row: 9 },
  rightWall: COLS - 1,
} as const

/** The page's sketches, one record per row, content only (no row numbers). */
const S1: Readonly<Record<number, string>> = {
  26: '#.............................................#',
  27: '#.............................................#',
  28: '#...............c.............................#',
  29: '#.............................................#',
  30: '#.............................................#',
  31: '#.............................................#',
  32: '#.............................................#',
  33: '#..............................................',
  34: '#..............................................',
  35: '#.......................y...................C..',
  36: '#..............m........#.................#####',
  37: '#..S....................#.................#####',
  38: '##########..............#.................#####',
  39: '##########..............#.................#####',
}
const S2: Readonly<Record<number, string>> = {
  26: '....#################................',
  27: '....#################....C...........',
  28: '....#################RR##############',
  29: '....#################RR##############',
  30: '....#################RR##############',
  31: '....#################RR##############',
  32: '....#################RR##############',
  33: '.................####RR##############',
  34: '.....................RR...........###',
  35: '..C..................RR...........###',
  36: '#################.u...............###',
  37: '#####################################',
  38: '#####################################',
}
const S3: Readonly<Record<number, string>> = {
  20: '.............................#.......',
  21: '.............................#.......',
  22: '.............................#.......',
  23: '.............................#.......',
  24: '......cM.....................#.......',
  25: '......###............................',
  26: '..................................###',
  27: '..C................s.........D....###',
  28: '#####################################',
  29: '#####################################',
}
const S3B: Readonly<Record<number, string>> = {
  9: '#........................###########.......#',
  10: '#........................###########.......#',
  11: '#.C......................###########.......#',
  12: '####===================..###########.......#',
  13: '####.....................#.................#',
  14: '####.....................#.................#',
  15: '####.............................y.........#',
  16: '####...........................#####.......#',
  17: '####............u...........########....C..#',
  18: '############################################',
}
const S4: Readonly<Record<number, string>> = {
  17: '.........................#.......',
  18: '.................................',
  19: '...............................##',
  20: '.........................D.....##',
  21: '..................###############',
  22: '..........................#######',
  23: '......C.............c.s...#######',
  24: '.....########}}}}}}}}}}}}}#######',
  25: '.....########}}}}}Z}}}}}}}#######',
  26: '..###############################',
  27: '..###############################',
  28: '#################################',
}
const S5: Readonly<Record<number, string>> = {
  4: '.#..................................#',
  5: '.#........................o.........#',
  6: '.#..................................#',
  7: '.#..................................#',
  8: '.#..................................#',
  9: '.#........................F.........#',
  10: '.#.......................===........#',
  11: '.#..................................#',
  12: '.#..................................#',
  13: '.#..................................#',
  14: '.#..................................#',
  15: '.#..................................#',
  16: '.#.........C........................#',
  17: '.#........###########...............#',
  18: '..........###########...............#',
  19: '.......##############...............#',
  20: '.D.....##############...............#',
  21: '#####################...............#',
}

/**
 * Place one sketch into a grid: its own rows first (over another sketch's rows where they meet, as the
 * page's sketches agree there), then its first row repeated above and its last row repeated below —
 * only into cells no sketch's own rows placed, so a neighbour's open hall or stream is never filled in.
 */
function place(
  g: string[][],
  owner: number[][],
  id: number,
  sketch: Readonly<Record<number, string>>,
  colOffset: number,
  colFrom: number,
  colTo: number,
  firstRow: number,
  lastRow: number,
  rowOffset: number,
): void {
  for (let r = 0; r < g.length; r++) {
    const sr = r - rowOffset < firstRow ? firstRow : r - rowOffset > lastRow ? lastRow : r - rowOffset
    const own = sr >= firstRow && sr <= lastRow && r - rowOffset >= firstRow && r - rowOffset <= lastRow
    const line = sketch[sr]!
    for (let k = colFrom; k <= colTo; k++) {
      const ch = line[k]
      if (ch === undefined) continue
      const c = colOffset + k
      if (!own && owner[r]![c]! !== -1 && owner[r]![c]! !== id) continue
      g[r]![c] = ch
      if (own) owner[r]![c] = id
    }
  }
}

function buildRows(): readonly string[] {
  // Steps 1 to 5 in their old columns, before 3b is inserted after col 103.
  const old = Array.from({ length: ROWS }, () => Array.from({ length: OLD_COLS }, () => '.'))
  const owner = Array.from({ length: ROWS }, () => Array.from({ length: OLD_COLS }, () => -1))
  place(old, owner, 0, S1, 0, 0, 46, 26, 39, 0)
  place(old, owner, 1, S2, 42, 0, 36, 26, 38, 0)
  place(old, owner, 2, S3, 65, 0, 36, 20, 29, 0)
  place(old, owner, 3, S4, 97, 0, 32, 17, 28, 0)
  place(old, owner, 4, S5, 121, 0, 36, 4, 21, 0)

  const g = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => '.'))
  // Old cols 0..103 stay.
  for (let r = 0; r < ROWS; r++) for (let c = 0; c <= INSERT_AFTER; c++) g[r]![c] = old[r]![c]!
  // 3b: sketch col k at map col 104+k (cols 104..144), sketch row r at map row r+6 (rows 15..24),
  // its first row repeated upward and its floor row repeated down to row 51.
  for (let r = 0; r < ROWS; r++) {
    const sr = r - SKETCH_3B_ROW < 9 ? 9 : r - SKETCH_3B_ROW > 18 ? 18 : r - SKETCH_3B_ROW
    const line = S3B[sr]!
    for (let k = 0; k <= INSERT_COLS - 1; k++) g[r]![SKETCH_3B_COL + k] = line[k]!
  }
  // Old cols 104..157 move to 145..198 (what follows wins over 3b's last three sketch columns).
  for (let r = 0; r < ROWS; r++) {
    for (let c = INSERT_AFTER + 1; c < OLD_COLS; c++) g[r]![c + INSERT_COLS] = old[r]![c]!
  }
  // The stair of 6 tiles up to 3b's deck, in the sketch's left block and the old bank before it:
  // col 102 top row 23, col 103 top row 21, col 104 top row 19, cols 105..107 top row 18 (the landing).
  for (let r = 0; r < ROWS; r++) {
    g[r]![102] = r >= 23 ? '#' : '.'
    g[r]![103] = r >= 21 ? '#' : '.'
    g[r]![104] = r >= 19 ? '#' : '.'
    for (let c = 105; c <= 107; c++) g[r]![c] = r >= 18 ? '#' : '.'
  }
  // The midpoint flag stands on the stair's second step, still at col 103 (the old (103,23) was on the
  // bank the stair replaces), and 3b's deck flag stands on the landing at sketch (2,11) = map (106,17).
  g[20]![103] = 'C'
  g[17]![106] = 'C'
  // Step 2's flag on the deck is claimed on the deck or the net above the hall, never from the hall floor
  // underneath: an `f` flag, so the net climb is the way out of the room (5-4 § 4: won on the net and deck).
  g[27]![67] = 'f'
  // Step 2's landing: the chamber floor runs two tiles further right into the doorway (row 36, cols 59..60),
  // so the Chaser's floor starts at col 61 instead of col 59: two more tiles to land and brake on. His start
  // cell moves with it, from (60,36) to (61,36) — the first hall-floor cell right of the threshold.
  g[36]![59] = '#'
  g[36]![60] = '#'
  g[36]![61] = 'u'
  // Step 1's far bank comes one tile closer (2026-12-29, the first gap's repair): col 41 is solid from the
  // bank's top row 36 down to the map's floor row 51, so the stomp, Echo, jump line the players try lands.
  // The flag stays at (44,35); the pit is cols 10..40.
  for (let r = 36; r < ROWS; r++) g[r]![ROOM_5_4_COLS.bank1First] = '#'
  return g.map((row) => row.join(''))
}

export const LEVEL_ROWS = buildRows()

if (LEVEL_ROWS.length !== ROWS) throw new Error(`test-5-4: ${LEVEL_ROWS.length} rows, expected ${ROWS}`)
for (const row of LEVEL_ROWS) if (row.length !== COLS) throw new Error(`test-5-4: a row is ${row.length} wide, expected ${COLS}`)

export const LEVEL_META = {
  id: 'test-5-4',
  name: 'THE ELEVENTH HOUR',
  // A shut gate standing on a floor pushes a Pip below it out of its column to the left: step 4's
  // stream runs under the gate at (163,18..20), and a player who ends at the stream's end under the
  // shut gate is pushed out to its left (col 162.25) so he can walk back.
  shutGatePush: true,
  // The lamp hint (5-4's own): after a wasted ghost, a player who waits is shown the way back.
  lampHint: true,
  // The Royal Beetle's visible fold in 3b's tunnel (drawing only): the sim folds it at once.
  beetleFold: true,
  // The chaser gaze is lifted only onto a real deck: the step 2 Chaser's hall lies under the room 2 bank's rock.
  gazeDeckOnly: true,
  // The ghost's behaviour changes at a flag (§ 11): stands, moves, warps, warps, warps, drifts, stands.
  // Each sign's picture shows what really solves its room (the page's § 2): the ghost a step across the
  // pit (stands), running ahead to draw the Chaser (moves), warping back to bring the slime to the plate
  // (warps), the way up the stair (rises), keeping one ghost in hand and warping back to the one left at
  // the exit (warps), drifting in the stream past the switch while Pip waits at the gate (drifts).
  echoRooms: [
    {
      // Step 1 the wheel: the sign shows the whole move in two pictures — Pip bounces off the Royal Beetle
      // with the Jump key held, then the still Echo stands in the gap (Echo key) with an arrow from it up
      // and over to the far bank. The ghost is left in the air and stands there as Pip's step to the bank.
      echoes: 1,
      picture: 'stompStep',
      sign: ROOM_5_4_COLS.sign0,
      // The room's won box on the bank: cols 41..43, the first landing tiles behind the lip (the flag
      // stands at col 44).
      won: [{ col: ROOM_5_4_COLS.bank1First, row: 0, cols: 3, rows: ROWS }],
      lamp: ROOM_5_4_COLS.lamp0,
      enemiesReturn: true,
    },
    {
      // Step 2 after him: the ghost moves out ahead and the Chaser follows it. It goes at three quarters
      // of a sprint (2.25 px/f, `echoRunSpeed`): a slightly slower ghost, so the doorway and the net stay
      // in reach of the timing (with the two-tile threshold: about two thirds of the jump/leave runs out).
      // The sign shows the move in two pictures, both low as it really works: Pip in a small hop, running,
      // taps the Echo key and the ghost leaves just below his feet; then the ghost at the king's head
      // height flying ahead, the king close behind it past the net, and Pip already on the net, climbing
      // up. The keycap is the Echo key alone: plain C works better here than SHIFT+C (no SHIFT on the sign).
      echoes: 1,
      picture: 'leads',
      momentumEcho: true,
      echoByRunKey: true,
      echoRunSpeed: STEP2_ECHO_RUN_SPEED,
      missMark: true,
      sign: ROOM_5_4_COLS.sign1,
      won: [{ col: ROOM_5_4_COLS.netFirst, row: 0, cols: 4, rows: 34 }],
      lamp: ROOM_5_4_COLS.lamp1,
    },
    {
      // Step 3 two leaps: each warp brings the slime to where Pip warped from, the second onto the plate.
      // Its sign is the three-scene board: the slime leaps to where Pip stands, Pip stands on the gear
      // plate and warps back to the Echo at the door, and the slime on the gear opens the gate.
      echoes: 1,
      picture: 'leapStep',
      warp: true,
      sign: ROOM_5_4_COLS.sign2,
      won: [{ col: 95, row: 0, cols: 8, rows: ROWS }],
      lamp: ROOM_5_4_COLS.lamp2,
      enemiesReturn: true,
    },
    {
      // 3b's stair up to the deck: no lamp and no Echo limit, the ghost's rule already 3b's (warps); the
      // picture shows the way up, the stair (rises), since no ghost solves this room.
      echoes: null,
      picture: 'rises',
      warp: true,
      sign: ROOM_5_4_COLS.sign3bStair,
      won: [{ col: ROOM_5_4_COLS.stairStep3, row: 0, cols: 4, rows: 20 }],
    },
    {
      // 3b: the deck with its two lamps, the Chaser below, the lane, the step, the beetle's tunnel and
      // the exit corridor. Two ways: warp or lure. The warp way keeps one ghost in hand (leave one at
      // the exit, lure the Chaser left, warp back to it); the lure way takes both lamps, leaves both
      // ghosts on the deck (the Chaser parks under the newest), drops and runs out — see the page § 3b.
      echoes: 2,
      picture: 'warps',
      warp: true,
      sign: ROOM_5_4_COLS.sign3b,
      won: [{ col: ROOM_5_4_COLS.exit3bFirst, row: 6, cols: 8, rows: 26 }],
      lamps: [ROOM_5_4_COLS.lamp3bBack, ROOM_5_4_COLS.lamp3bFront],
      enemiesReturn: true,
    },
    {
      // Step 4 be there first: the ghost drifts in the stream past the switch while Pip waits at the gate.
      echoes: 1,
      picture: 'drifts',
      sign: ROOM_5_4_COLS.sign4,
      won: [{ col: 164, row: 0, cols: 9, rows: ROWS }],
      lamp: ROOM_5_4_COLS.lamp4,
    },
    {
      // Step 5 (the crown, the pendulum room): stands, and no warp — after the rooms that warp, holding the
      // Echo key says NO WARP HERE (the tap still says NO ECHOES).
      echoes: 1,
      picture: 'stands',
      warpOffCue: true,
      sign: ROOM_5_4_COLS.sign5,
      won: [{ col: ROOM_5_4_COLS.crownFirst, row: 8, cols: 3, rows: 3 }],
      lamp: ROOM_5_4_COLS.lamp5,
    },
  ],
  // Step 3's plate at (84,27) answers only the Mirror-Slime: the plate wears the slime's mark (its
  // roomPicture) and a ghost on it is refused with the usual bubble and sound (`sim.plateRefused`),
  // so the slime brought there by the warp is the only way through. A narrow slot at the cell was
  // tried and rejected: the walls would stand between the plate and the lamp at col 80, and the hop
  // over the lamp from the slot cannot reach the ring within the slime's 128 px leap.
  plates: [{ col: ROOM_5_4_COLS.plate3.col, row: ROOM_5_4_COLS.plate3.row, slimeOnly: true }] satisfies readonly PlateSpec[],
  // Step 5's launch mark: the worn strip on the terrace at cols 179..181 (3 tiles before the lip at
  // col 183) with a right arrow that lights while the beat allows the run to start: from the strike at
  // the pendulum's left end for 32 f (the page: start running 0 to 32 f after the strike). Drawing only;
  // the window is the game's own. The mark shows the moment so the last beat of the level reads.
  launchStrips: [{ firstCol: 179, lastCol: 181, floorRow: 17, dir: 'right', windowF: 32 }] satisfies readonly LaunchStrip[],
  // Step 2's jump picture: the worn strip on the chamber floor at the jump columns (cols 47..53) and
  // one clear arrow above its middle showing the ghost's travel direction (right, the run key's way),
  // bright while Pip is in the room with the ghost in hand and dim otherwise. Drawing only.
  jumpStrips: [
    {
      firstCol: ROOM_5_4_COLS.jumpFirst,
      lastCol: ROOM_5_4_COLS.jumpLast,
      floorRow: ROOM_5_4_COLS.chamberFloorRow,
      dir: 'right',
      room: 1,
    },
  ] satisfies readonly JumpStrip[],
  // The plain pictures of steps 3 and 4 (5-4 § 10 point 5, § 11): the ring on the floor at cols 76..79
  // where the slime's leap reaches (so where the first warp must be made), the slime's own mark on the
  // plate it must sit on, and the wires joining each plate to its gate, so cause and gate read as one
  // picture from the walk.
  roomPictures: [
    {
      kind: 'slime-ring',
      col: ROOM_5_4_COLS.slimeRingFirst,
      cols: ROOM_5_4_COLS.slimeRingLast - ROOM_5_4_COLS.slimeRingFirst + 1,
      row: ROOM_5_4_COLS.floorRow,
    },
    { kind: 'slime-mark', col: ROOM_5_4_COLS.plate3.col, row: ROOM_5_4_COLS.plate3.row },
    { kind: 'wire', plate: ROOM_5_4_COLS.plate3, gate: ROOM_5_4_COLS.gate3 },
    { kind: 'wire', plate: ROOM_5_4_COLS.switch4, gate: ROOM_5_4_COLS.gate4 },
  ],
  // The landings that lie outside the plain view (5-4 § 10 point 5): step 1 the far bank from the
  // wheel (the old 15 → 43 look, kept: with the bank now at col 41 it is in view before the stomp on
  // the pillar at col 24 at 16:9 and 4:3, and a 10 → 44 look pushed Pip out of the left edge for up
  // to 24 frames just before the stomp; its `holdMargin` keeps the view's left edge at its 16 px
  // margin on Pip, which the shift's own ease did not — a jump from a standstill let it run off with
  // Pip for 6 frames at 4:3), step 2 the net and the way out from the chamber, step 3 plate and gate
  // from the first warp spot, 3b the deck's end and the wall from the front lamp.
  looks: [
    { fromCol: ROOM_5_4_COLS.windmill.col, showCol: ROOM_5_4_COLS.checkpoint0.col - 1, holdMargin: true },
    { fromCol: ROOM_5_4_COLS.chamberFirst, showCol: ROOM_5_4_COLS.checkpoint1.col + 1 },
    { fromCol: 76, showCol: ROOM_5_4_COLS.gate3.col + 1 },
    // 3b: the deck's end is in view by the time Pip stands at the front lamp (the choice is made
    // there): the look starts at the stair's bottom (col 102) so the view has glided over by the lamp
    // (col 107) — the same shift as 5-3 4b's look, which starts at the launch strip, not the ledge.
    { fromCol: 102, showCol: 128 },
    // Step 4: the stream's gate is in view while Pip waits on the bank at the narrower width too:
    // from the corridor before the bank (col 136) the view glides to keep the gate's column (163).
    { fromCol: 136, showCol: ROOM_5_4_COLS.gate4.col + 1 },
  ],
} as const
