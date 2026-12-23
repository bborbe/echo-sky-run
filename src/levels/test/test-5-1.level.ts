// Test room "BORROWED TIME" — level 5-1's plain room, layout A "Four lamps": four steps joined in one
// map, each its own room with one Echo, a sign read before the room begins, a checkpoint flag at its end and its
// won place. Loaded from `?level=test-5-1`. Plain look, no scenery.
//
//   0 ONE LAMP    cols 0..30   spawn, Relic Coin over the start, a ledge 6 tiles up, a caged Royal
//                              Beetle in its wall; flag C0 at the ledge's end. Won: the ledge (the
//                              quiet stretch from the landing to the flag).
//   1 THE BAIT    cols 31..79  a switch and its gate that a jump from the plank gets over, then a
//                              13-tile pit that needs the Echo. Won: from the far side of the pit.
//                              Flag C1 (the midpoint flag: Pip grows here).
//   2 BEETLE FIRST cols 80..105 switch, a low tunnel with a Royal Beetle, gate. Spending the Echo
//                              arms the beetle, so the beetle has to go first. Won: past the gate.
//   3 THE GALLERY cols 106..138 a switch, a gallery 6 tiles up, a hatch of three Echo doors in its
//                              floor, a Relic Coin in the nook past it. Won: the chamber.
//
// All floors are row 18, the map is 22 rows; the highest standing place is row 12, so 12 rows are free
// above it. Switches and doors: each door's nearest switch is its own room's (checked in the tests).

const COLS = 139
const ROWS = 22
const F = 18

function blank(): string[][] {
  return Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => '.'))
}

function fill(g: string[][], c0: number, c1: number, r0: number, r1: number, ch = '#'): void {
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) g[r][c] = ch
}

/** Where the steps sit in the joined map: each room starts at its checkpoint's column (or 0). */
export const ROOM_5_1_COLS = {
  leftWall: 0,
  spawn: 3,
  coin1: 12,
  /** Step 1's ledge: top row 12, from col 20 to col 31; the flag C0 stands at its end. */
  ledgeFirst: 20,
  ledgeLast: 31,
  /** Step 1's caged Royal Beetle: the cage is cols 21..24, rows 14..16. */
  cageFirst: 21,
  cageLast: 24,
  cageRowFirst: 14,
  cageRowLast: 16,
  beetle1: { col: 22, row: 16 },
  checkpoint0: 31,
  /** Step 2 (base 32): switch, plank, gate wall, pit, far floor. */
  step2: 32,
  switch2: 38,
  plankFirst: 41,
  plankLast: 44,
  gate2: 48,
  /** The second plank behind the gate wall: the way back over the wall to the lamp. */
  plankBackFirst: 52,
  plankBackLast: 55,
  pitFirst: 60,
  pitLast: 72,
  farFirst: 73,
  coin2: { col: 66, row: 8 },
  checkpoint1: 80,
  /** Step 3 (base 80): switch, tunnel (floor row 17, solid above), gate. */
  step3: 80,
  switch3: 86,
  tunnelFirst: 92,
  tunnelLast: 95,
  gateWallFirst: 96,
  gateWallLast: 98,
  gate3: 97,
  beetle3: { col: 94, row: 16 },
  checkpoint2: 106,
  /** Step 4 (base 106): switch, gallery, hatch, nook, coin, chamber. The gallery's wall stays 4 tiles
   * from the switch; the hatch, nook, coin and chamber moved 3 tiles left so the shut hatch stands in
   * the picture while Pip is at rest under the switch. */
  step4: 106,
  switch4: { col: 115, row: 14 },
  galleryFirst: 119,
  galleryLast: 123,
  hatchFirst: 124,
  hatchLast: 126,
  nookFirst: 127,
  nookLast: 128,
  chamberRoofFirst: 129,
  coin4: { col: 128, row: 11 },
  goal: 135,
  rightWall: COLS - 1,
  // Each room's sign stands where Pip reads it before the room begins: the first one beside the
  // spawn, the others two tiles before the flag that opens their room.
  sign0: { col: 6, row: 17 },
  sign1: { col: 29, row: 11 },
  sign2: { col: 78, row: 17 },
  sign3: { col: 104, row: 17 },
  /** The four ghost lamps' foot tiles (floor row 18). */
  lamp0: { col: 15, row: F },
  lamp1: { col: 46, row: F },
  lamp2: { col: 89, row: F },
  lamp3: { col: 111, row: F },
} as const

function buildRows(): readonly string[] {
  const g = blank()
  const C = ROOM_5_1_COLS

  // --- the ground and the walls
  fill(g, C.leftWall, C.leftWall, 0, ROWS - 1)
  fill(g, C.rightWall, C.rightWall, 0, ROWS - 1)
  // The floor from the left wall to the pit, then the far floor to the right wall.
  fill(g, 0, C.pitFirst - 1, F, ROWS - 1)
  fill(g, C.farFirst, C.rightWall, F, ROWS - 1)

  // --- step 1: the ledge, its cage, the coin and the spawn
  fill(g, C.ledgeFirst, C.ledgeLast, F - 6, ROWS - 1)
  fill(g, C.cageFirst, C.cageLast, C.cageRowFirst, C.cageRowLast, '.')
  g[C.beetle1.row][C.beetle1.col] = 'y'
  g[17][C.spawn] = 'S'
  g[10][C.coin1] = 'c'

  // --- step 2: the switch, the one-way plank, the gate wall, the coin over the pit
  g[14][C.switch2] = 's'
  fill(g, C.plankFirst, C.plankLast, 15, 15, '=')
  fill(g, C.plankBackFirst, C.plankBackLast, 15, 15, '=')
  fill(g, C.gate2, C.gate2, 12, 14)
  g[17][C.gate2] = 'D'
  g[C.coin2.row][C.coin2.col] = 'c'

  // --- step 3: the switch, the raised tunnel floor with a Royal Beetle, solid above, the gate wall
  // The design's weak-spot note: a stone over the switch (local row 12, cols 5-7) stops the jump
  // under it, so the Echo on the switch holds for 15 frames instead of 11 with a full meter.
  fill(g, C.switch3 - 1, C.switch3 + 1, 12, 12)
  g[14][C.switch3] = 's'
  fill(g, C.tunnelFirst, C.tunnelLast, 17, 17)
  fill(g, C.tunnelFirst, C.tunnelLast, 0, 13)
  g[C.beetle3.row][C.beetle3.col] = 'y'
  fill(g, C.gateWallFirst, C.gateWallLast, 0, 14)
  g[17][C.gate3] = 'D'

  // --- step 4: the switch, the gallery, the hatch of three doors, the nook, the coin, the chamber roof
  g[C.switch4.row][C.switch4.col] = 's'
  fill(g, C.galleryFirst, C.galleryLast, 12, 17)
  for (let c = C.hatchFirst; c <= C.hatchLast; c++) g[14][c] = 'D'
  fill(g, C.nookFirst, C.nookLast, 12, 14)
  fill(g, C.chamberRoofFirst, C.rightWall, 0, 14)
  g[C.coin4.row][C.coin4.col] = 'c'

  // --- the flags: three checkpoints and the goal
  g[11][C.checkpoint0] = 'C'
  g[17][C.checkpoint1] = 'C'
  g[17][C.checkpoint2] = 'C'
  g[17][C.goal] = 'F'

  return g.map((row) => row.join(''))
}

export const LEVEL_ROWS = buildRows()

export const LEVEL_META = {
  id: 'test-5-1',
  name: 'BORROWED TIME',
  echoRooms: [
    {
      echoes: 1,
      picture: 'stands',
      sign: C_sign('sign0'),
      // Won on the ledge (the quiet stretch from the landing to the flag).
      won: [{ col: ROOM_5_1_COLS.ledgeFirst, row: 0, cols: ROOM_5_1_COLS.checkpoint0 - ROOM_5_1_COLS.ledgeFirst, rows: 12 }],
      lamp: ROOM_5_1_COLS.lamp0,
    },
    {
      echoes: 1,
      picture: 'stands',
      sign: C_sign('sign1'),
      // Won from the far side of the pit on; the quiet stretch before the flag is the tail of step 1's ledge.
      won: [{ col: ROOM_5_1_COLS.farFirst, row: 0, cols: ROOM_5_1_COLS.checkpoint1 - ROOM_5_1_COLS.farFirst, rows: 18 }],
      lamp: ROOM_5_1_COLS.lamp1,
    },
    {
      echoes: 1,
      picture: 'stands',
      sign: C_sign('sign2'),
      // Won past the gate.
      won: [{ col: ROOM_5_1_COLS.gate3 + 1, row: 0, cols: ROOM_5_1_COLS.checkpoint2 - (ROOM_5_1_COLS.gate3 + 1), rows: 18 }],
      lamp: ROOM_5_1_COLS.lamp2,
    },
    {
      echoes: 1,
      picture: 'stands',
      sign: C_sign('sign3'),
      // Won in the chamber: rows 15..17 from the hatch to the right wall.
      won: [
        {
          col: ROOM_5_1_COLS.hatchFirst,
          row: 15,
          cols: ROOM_5_1_COLS.rightWall - ROOM_5_1_COLS.hatchFirst,
          rows: 3,
        },
      ],
      lamp: ROOM_5_1_COLS.lamp3,
    },
  ],
} as const

function C_sign(key: 'sign0' | 'sign1' | 'sign2' | 'sign3'): { readonly col: number; readonly row: number } {
  return { col: ROOM_5_1_COLS[key].col, row: ROOM_5_1_COLS[key].row }
}
