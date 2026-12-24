// Test room "BORROWED TIME" — level 5-1's plain room, layout A "Four lamps" with the three paper rooms
// built in: seven steps joined in one map, each its own room with one Echo, a ghost lamp, a checkpoint
// flag at its end and its won place. Loaded from `?level=test-5-1`. Plain look, no scenery.
//
//   0 ONE LAMP    cols 0..30   spawn, Relic Coin over the start, a ledge 6 tiles up, a caged Royal
//                              Beetle in its wall; flag C0 at the ledge's end. Won: the ledge.
//   1 THE BAIT    cols 32..79  a switch and its gate that a jump from the plank gets over, then a
//                              19-tile pit that needs the Echo. Won: from the far side of the pit.
//                              Flag C1.
//   2 BEETLE FIRST cols 80..105 switch, a low tunnel with a Royal Beetle, gate. Won: past the gate.
//                              Flag C2.
//   3 MAKE IT BIG  cols 104..128 a closed glass case one row lower with a Royal Beetle and a switch 16 px
//                              over its floor that only the raised beetle presses, and the gate it
//                              holds. Folded, he bumps it: the switch jolts, the gate twitches.
//                              Won: behind the gate. Flag C3.
//   4 TWO JUMPS    cols 127..148 a switch 9 tiles up, a ledge 6 tiles up, a switch-started door K on
//                              it, and the drop behind the flag. Won: on the ledge past the door. Flag C4.
//   5 THE SHELL    cols 148..182 a pen with a turtle, a low wall, a switch with a stone over it and
//                              two gates, an armed Royal Beetle between two notches and the pit behind.
//                              Won: behind the second gate. Flag C5.
//   6 THE GALLERY  cols 183..215 a switch, a gallery 6 tiles up, a hatch of three Echo doors in its
//                              floor, a Relic Coin in the nook past it. Won: the chamber.
//
// All floors are row 18, the map is 22 rows; the highest standing place is the stone over step 5's switch, row 11, so 11 rows
// are free above it. Switches and doors: each door's nearest switch is its own room's (checked in the tests).
// The three new rooms' sketches show rows 7/10/12 down; the walls that stand above a door or a switch
// run on to the map's top so nobody gets over them.

const COLS = 216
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
  pitFirst: 57,
  pitLast: 75,
  farFirst: 76,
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
  /** Step 3b "Make it big" (sketch base 104, its start flag at 106): cage cols 112..118, roof row 15,
   * its floor one row lower (row 19); switch (117,17) 16 px over the cage floor; gate wall 123. */
  step3b: 104,
  cage3bFirst: 112,
  cage3bLast: 118,
  cage3bRoofRow: 15,
  switch3b: { col: 117, row: 17 },
  beetle3b: { col: 113, row: 18 },
  gate3b: 123,
  checkpoint3: 129,
  /** Step 3c "Two jumps" (sketch base 127, its start flag at 129): switch (135,9), pillar above the
   * door 141, ledge cols 139..149 (top row 12), switch-started door K (141,11), flag C4 (149,11). */
  step3c: 127,
  switch3c: { col: 135, row: 9 },
  ledge3cFirst: 139,
  ledge3cLast: 149,
  doorK: 141,
  checkpoint4: 149,
  /** Step 3d "The shell" (sketch base 148, its start flag at 149): the pen cols 150..156 stands two
   * tiles above the room's floor (row 16) so its turtle is in the picture from the ledge's edge, the
   * turtle (154,15), low wall 157, switch (161,14) with a stone over it, gates d 165 and D 173,
   * beetle (168,17), notches 166 and 171, pit 175..176, flag C5 183. */
  step3d: 148,
  pen3dFirst: 150,
  pen3dLast: 156,
  penFloorRow: 16,
  turtle3d: { col: 154, row: 15 },
  lowWall3d: 157,
  switch3d: { col: 161, row: 14 },
  stone3dFirst: 160,
  stone3dLast: 162,
  gateD3d: 165,
  notch3dFirst: 166,
  beetle3d: { col: 168, row: 17 },
  notch3dLast: 171,
  gateDD3d: 173,
  pit3dFirst: 175,
  pit3dLast: 176,
  checkpoint5: 183,
  /** Step 4 (base 183, moved 77 tiles right with the three new rooms): switch, gallery, hatch, nook,
   * coin, chamber. The gallery's wall stays 4 tiles from the switch; the hatch, nook, coin and chamber
   * stand three tiles left so the shut hatch is in the picture while Pip rests under the switch. */
  step4: 183,
  switch4: { col: 192, row: 14 },
  galleryFirst: 196,
  galleryLast: 200,
  hatchFirst: 201,
  hatchLast: 203,
  nookFirst: 204,
  nookLast: 205,
  chamberRoofFirst: 206,
  coin4: { col: 205, row: 11 },
  goal: 212,
  rightWall: COLS - 1,
  // Each room's sign stands where Pip reads it before the room begins: the first one beside the
  // spawn, the others two tiles before the flag that opens their room.
  sign0: { col: 6, row: 17 },
  sign1: { col: 29, row: 11 },
  sign2: { col: 78, row: 17 },
  sign3b: { col: 104, row: 17 },
  sign3c: { col: 127, row: 17 },
  sign3d: { col: 147, row: 11 },
  sign4: { col: 181, row: 17 },
  /** The seven ghost lamps' foot tiles (floor row 18). Room 2's and room 3's stand left of their
   * switches, so the way through never passes them with the ghost out on the switch. */
  lamp0: { col: 15, row: F },
  lamp1: { col: 35, row: F },
  lamp2: { col: 83, row: F },
  lamp3b: { col: 109, row: F },
  lamp3c: { col: 131, row: F },
  lamp3d: { col: 159, row: F },
  lamp3: { col: 188, row: F },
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

  // --- step 3b "Make it big": the glass cage one row lower, its roof row 15, the switch inside at
  // its right wall, the gate wall to the map's top.
  fill(g, C.cage3bFirst, C.cage3bLast, C.cage3bRoofRow, C.cage3bRoofRow)
  fill(g, C.cage3bFirst, C.cage3bFirst, C.cage3bRoofRow, F)
  fill(g, C.cage3bLast, C.cage3bLast, C.cage3bRoofRow, F)
  fill(g, C.cage3bFirst + 1, C.cage3bLast - 1, F, F, '.')
  g[C.switch3b.row][C.switch3b.col] = 's'
  g[C.beetle3b.row][C.beetle3b.col] = 'y'
  fill(g, C.gate3b, C.gate3b, 0, 14)
  g[17][C.gate3b] = 'D'

  // --- step 3c "Two jumps": the switch, the pillar above the door to the map's top, the ledge block
  // up to the flag's column, the switch-started door K on the ledge.
  g[C.switch3c.row][C.switch3c.col] = 's'
  fill(g, C.doorK, C.doorK, 0, 8)
  fill(g, C.ledge3cFirst, C.ledge3cLast, F - 6, F - 1)
  g[11][C.doorK] = 'K'

  // --- step 3d "The shell": the raised pen (two tiles above the floor, so its turtle is in the
  // picture from the ledge's edge at the camera's rest line), the low wall, the switch with a stone
  // over it, the gates d and D under their wall to the map's top, the notches that keep the beetle
  // at home, the pit.
  fill(g, C.pen3dFirst, C.pen3dLast, C.penFloorRow, ROWS - 1)
  fill(g, C.lowWall3d, C.lowWall3d, C.penFloorRow - 2, F - 1)
  g[C.turtle3d.row][C.turtle3d.col] = 't'
  g[C.switch3d.row][C.switch3d.col] = 's'
  fill(g, C.stone3dFirst, C.stone3dLast, 11, 11)
  fill(g, C.gateD3d, C.gateDD3d, 0, 14)
  g[17][C.gateD3d] = 'd'
  g[17][C.gateDD3d] = 'D'
  fill(g, C.notch3dFirst, C.notch3dFirst, F, F, '.')
  fill(g, C.notch3dLast, C.notch3dLast, F, F, '.')
  g[C.beetle3d.row][C.beetle3d.col] = 'y'
  fill(g, C.pit3dFirst, C.pit3dLast, F, ROWS - 2, '.')

  // --- step 4: the switch, the gallery, the hatch of three doors, the nook, the coin, the chamber roof
  g[C.switch4.row][C.switch4.col] = 's'
  fill(g, C.galleryFirst, C.galleryLast, 12, 17)
  for (let c = C.hatchFirst; c <= C.hatchLast; c++) g[14][c] = 'D'
  fill(g, C.nookFirst, C.nookLast, 12, 14)
  fill(g, C.chamberRoofFirst, C.rightWall, 0, 14)
  g[C.coin4.row][C.coin4.col] = 'c'

  // --- the flags: six checkpoints and the goal
  g[11][C.checkpoint0] = 'C'
  g[17][C.checkpoint1] = 'C'
  g[17][C.checkpoint2] = 'C'
  g[17][C.checkpoint3] = 'C'
  g[11][C.checkpoint4] = 'C'
  g[17][C.checkpoint5] = 'C'
  g[17][C.goal] = 'F'

  return g.map((row) => row.join(''))
}

export const LEVEL_ROWS = buildRows()

export const LEVEL_META = {
  id: 'test-5-1',
  name: 'BORROWED TIME',
  // Step 1's beetle behind its window, and step 3b's case with the beetle and the switch only he can press.
  glassCases: [
    { col: ROOM_5_1_COLS.cageFirst, row: ROOM_5_1_COLS.cageRowFirst, cols: 4, rows: 3, framed: false },
    { col: ROOM_5_1_COLS.cage3bFirst, row: ROOM_5_1_COLS.cage3bRoofRow, cols: 7, rows: 4, framed: true },
  ],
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
      // Won from the far side of the pit on.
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
      sign: C_sign('sign3b'),
      // Won behind the cage's gate, up to the flag.
      won: [{ col: ROOM_5_1_COLS.gate3b + 1, row: 17, cols: ROOM_5_1_COLS.checkpoint3 - (ROOM_5_1_COLS.gate3b + 1), rows: 1 }],
      lamp: ROOM_5_1_COLS.lamp3b,
    },
    {
      echoes: 1,
      picture: 'stands',
      sign: C_sign('sign3c'),
      // Won on the ledge past the door K, up to the flag.
      won: [{ col: ROOM_5_1_COLS.doorK + 1, row: 11, cols: ROOM_5_1_COLS.checkpoint4 - (ROOM_5_1_COLS.doorK + 1), rows: 1 }],
      lamp: ROOM_5_1_COLS.lamp3c,
    },
    {
      echoes: 1,
      picture: 'stands',
      sign: C_sign('sign3d'),
      // Won behind the second gate, across the pit, up to the flag.
      won: [{ col: ROOM_5_1_COLS.gateDD3d + 1, row: 17, cols: ROOM_5_1_COLS.checkpoint5 - (ROOM_5_1_COLS.gateDD3d + 1), rows: 1 }],
      lamp: ROOM_5_1_COLS.lamp3d,
    },
    {
      echoes: 1,
      picture: 'stands',
      sign: C_sign('sign4'),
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
  music: 'world-5',
} as const

function C_sign(
  key: 'sign0' | 'sign1' | 'sign2' | 'sign3b' | 'sign3c' | 'sign3d' | 'sign4',
): { readonly col: number; readonly row: number } {
  return { col: ROOM_5_1_COLS[key].col, row: ROOM_5_1_COLS[key].row }
}
