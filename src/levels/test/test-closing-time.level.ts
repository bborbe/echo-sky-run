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
//   3  a Glow-Bat hangs in front of a low wall, in the way of the jump, and there is no door: the ghost
//      is bait, left where Pip is not. Before it, a first look: the way on is a ledge seven rows up on the
//      left, so the ghost is left in the shaft as a step. A second Glow-Bat hangs in a cave on the right,
//      dives down at that ghost and crashes against the one-tile wall beside it, while Pip stands on the
//      ledge on the other side. Then the way leads over the cave's roof.
//   4  a wall of crystal sweeps back and forth along a ledge, from floor to ceiling, and there is no door:
//      the ghost is left in its path, and once it has gone over the ghost, Pip warps to the other side.
//   5  the switch hangs over a bottomless drop at the far end of a long run: leap for it and warp back
//      before the fall ends.
//
// Steps 2 and 5 are the only two with "door, switch, warp back".
//
// Two ways on are one-way here. A hole one tile wide and six or more deep: no Echo fits inside it (32 px
// in 16), and a jump from under it falls short of the top. And the moving wall: it is taller than its
// tunnel, and Pip can get to the other side of it only by being there already. That holds only while three
// things hold, each with a test of its own: at least a tile of room past the wall's left end (or it pins
// him against rock and passes through him), a tunnel no taller than the wall (8 rows), and a flat floor
// with no dip under the track.

import type { PrismKit } from '../art-kit.ts'

/** The columns the first look takes: everything from step 3 on stands this much further right. */
const LOOK_COLS = 17
const COLS = 120 + LOOK_COLS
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
  // The first look: a ledge (its top in lookLedgeRow) over the way in, the shaft beside it where the ghost
  // is left, the one-tile wall, and the cave behind it with the bat. The way on is the cave's roof.
  lookFirst: 48,
  shaftFirst: 51,
  lookWall: 53,
  lookLedgeRow: FLOOR_ROW - 7,
  lookRoofRow: FLOOR_ROW - 9,
  lookBat: 56,
  lookBatRow: FLOOR_ROW - 6,
  caveLast: 62,
  caveFloorRow: FLOOR_ROW + 5,
  // Step 3: the low wall and the bat in front of it.
  checkpoint3: 49 + LOOK_COLS,
  wallFirst: 61 + LOOK_COLS,
  wallLast: 62 + LOOK_COLS,
  bat: 60 + LOOK_COLS,
  // The far side of the wall, and the tunnel it leads into.
  downFirst: 63 + LOOK_COLS,
  tunnelLast: 68 + LOOK_COLS,
  // Step 4: slabs up to a long ledge, and the moving wall's track across it (the leftmost and rightmost
  // cells the wall's left edge visits). Left of the track is the pocket, from the ledge's face.
  checkpoint4: 69 + LOOK_COLS,
  ledgeFace: 72 + LOOK_COLS,
  sweepFirst: 76 + LOOK_COLS,
  sweepLast: 87 + LOOK_COLS,
  // Relic Coin 2 hangs high in the wall's path, Relic Coin 3 over a shelf on the far side of it.
  coinWall: 81 + LOOK_COLS,
  coinShelf: 93 + LOOK_COLS,
  ledgeLast: 104 + LOOK_COLS,
  ledgeRow: FLOOR_ROW - 7,
  // Step 5: the drop with the switch in it, the long gallery, the door and the flag.
  dropFirst: 99 + LOOK_COLS,
  dropLast: 101 + LOOK_COLS,
  switch5Row: FLOOR_ROW + 7,
  checkpoint5: 105 + LOOK_COLS,
  door5: 109 + LOOK_COLS,
  goal: 116 + LOOK_COLS,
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

  // ---- the first look: the way in under the ledge, the shaft, and the way over the cave. The ledge is out of
  // reach from the floor (a sprint jump rises 5.5 rows); the cave's roof is reachable from a sprinting ghost,
  // which is harmless, since the roof is solid and the way on is the ledge.
  open(C.lookFirst, C.shaftFirst - 1, C.lookLedgeRow + 1, F - 1)
  open(C.lookFirst, C.shaftFirst - 1, C.lookRoofRow - 3, C.lookLedgeRow - 1)
  open(C.shaftFirst, C.lookWall - 1, C.lookRoofRow - 3, F - 1)
  open(C.lookWall, C.caveLast + 3, C.lookRoofRow - 3, C.lookRoofRow - 1)
  // The cave has no way in: rock all round, one tile of it (lookWall) between the bat and the ghost. The bat's
  // 16 px box fits through no gap that Pip's 12 px box does not, so only a closed wall keeps the two apart.
  open(C.lookWall + 1, C.caveLast, C.lookRoofRow + 1, C.caveFloorRow - 1)
  open(C.caveLast + 1, C.caveLast + 3, F + 2, C.caveFloorRow - 1)
  put('G', C.lookBat, C.lookBatRow)

  // ---- step 3: a low wall across the way, the bat hanging in front of it, in the way of the jump
  open(C.door2 + 4 + LOOK_COLS, C.wallFirst - 1, F - 10, F - 1)
  // Two rows of room over the wall, rock above: there is no way round it.
  open(C.wallFirst, C.wallLast, F - 5, F - 4)
  put('C', C.checkpoint3, F - 1)
  put('G', C.bat, F - 4)
  // Behind the wall the way goes on through a tunnel, so that no jump leads from the wall onto step 4's ledge.
  open(C.downFirst, C.downFirst + 1, F - 5, F - 1)
  open(C.downFirst + 2, C.tunnelLast, F - 3, F - 1)

  // ---- step 4: slabs up to the ledge, a pocket where the wall never comes, its track, and the way on
  open(C.tunnelLast + 1, C.ledgeFace - 1, F - 13, F - 1)
  open(C.ledgeFace, C.ledgeLast, C.ledgeRow - 6, C.ledgeRow - 1)
  put('C', C.checkpoint4, F - 1)
  put('=', C.ledgeFace - 3, F - 3)
  fill('=', C.ledgeFace - 2, C.ledgeFace - 1, F - 5, F - 5)
  fill('j', C.sweepFirst, C.sweepLast, C.ledgeRow - 1, C.ledgeRow - 1)
  put('c', C.coinWall, C.ledgeRow - 5)
  put('=', C.coinShelf, C.ledgeRow - 3)
  put('c', C.coinShelf, C.ledgeRow - 4)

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
  put('K', C.door5, F - 1)

  return grid.map((row) => row.join(''))
}

/**
 * The cave's look for this room. Brass is what runs on a clock: doors, switches and the wires between them.
 * Cut crystal in the slabs' own violet is what is solid: the sweeping wall, and the pane the first bat flies
 * into. Amber light says where the way is: over the ledge at the first look, and out of the hole that has ground
 * under it. The drop that has none is black in a broken floor. Rose light leads from the ledge on towards the last
 * door, where the great clock sleeps in the dark until that door's clock runs. No glowcaps anywhere: beside a high ledge they pass for something to bounce on.
 */
const ART_KIT: PrismKit = {
  name: 'prism-hollow',
  board: 'door',
  superSign: true,
  clockDoors: true,
  slabWalls: true,
  batCrash: true,
  gemCoins: true,
  bareShore: true,
  // The step over the second flag hangs clear of it.
  flagPx: 30,
  // On the bat's side alone: from the other, a smooth bright wall was taken for one to climb.
  crystalPanes: [{ col: CLOSING.lookWall, side: 'right', fromRow: CLOSING.lookRoofRow + 2, toRow: FLOOR_ROW }],
  shafts: [
    { fromCol: CLOSING.chute2, toCol: CLOSING.chute2, fromRow: FLOOR_ROW, toRow: CLOSING.lower2Row - 1, end: 'lit' },
    { fromCol: CLOSING.dropFirst, toCol: CLOSING.dropLast, fromRow: FLOOR_ROW, toRow: ROWS - 1, end: 'void' },
  ],
  greatClock: { col: CLOSING.door5 - 2.8, row: FLOOR_ROW - 5.8, reach: 44, door: CLOSING.door5 },
  decor: [
    // Step 1: cool and plain, so the brass is the only warm thing in it.
    { kind: 'sling', col: 7, row: 11, tiles: 3 },
    { kind: 'chain', col: 4, row: 7, length: 12, lamp: 'cyan' },
    { kind: 'chain', col: 12, row: 7, length: 8, lamp: 'cyan' },
    { kind: 'crystals', col: 1.8, floorRow: 14, height: 18, tint: 'cyan', muted: true },
    { kind: 'crystals', col: 11, floorRow: 14, height: 14, tint: 'violet', muted: true },
    { kind: 'crystals', col: 16.5, floorRow: 14, height: 14, tint: 'cyan', muted: true },

    // Step 2: the walkway, the stairs back up, the passage under the hole.
    { kind: 'chain', col: 25, row: 4, length: 6, lamp: 'cyan' },
    { kind: 'crystals', col: 27.5, floorRow: 8, height: 13, tint: 'violet', muted: true },
    { kind: 'sling', col: 20, row: 8, tiles: 3 },
    { kind: 'sling', col: 20, row: 11, tiles: 3 },
    { kind: 'sling', col: 20, row: 14, tiles: 3 },
    { kind: 'sling', col: 20, row: 17, tiles: 3 },
    { kind: 'sling', col: 20, row: 20, tiles: 3 },
    { kind: 'sling', col: 38, row: 8, tiles: 2 },
    { kind: 'chain', col: 42, row: 4, length: 10, lamp: 'violet' },
    { kind: 'crystals', col: 25, floorRow: 23, height: 13, tint: 'cyan', muted: true },
    { kind: 'crystals', col: 31, floorRow: 23, height: 11, tint: 'violet', muted: true },

    // The first look: a dim shaft with its one warm light on the ledge, which is the way up, and the bat's cave.
    { kind: 'crystals', col: 46, floorRow: 14, height: 12, tint: 'cyan', muted: true },
    { kind: 'chain', col: 49.5, row: 1, length: 50, lamp: 'amber' },
    { kind: 'crystals', col: 48.6, floorRow: 7, height: 13, tint: 'amber', muted: true },
    { kind: 'crystals', col: 55.5, floorRow: 19, height: 26, tint: 'violet' },
    { kind: 'crystals', col: 59.5, floorRow: 19, height: 38, tint: 'cyan' },
    { kind: 'crystals', col: 63.5, floorRow: 19, height: 18, tint: 'violet' },
    { kind: 'chain', col: 60, row: 5, length: 22 },

    // Step 3: the bat's stretch.
    { kind: 'crystals', col: 68.5, floorRow: 14, height: 16, tint: 'cyan', muted: true },
    { kind: 'chain', col: 70, row: 3, length: 24, lamp: 'cyan' },
    { kind: 'crystals', col: 74.5, floorRow: 14, height: 13, tint: 'violet', muted: true },
    { kind: 'crystals', col: 82, floorRow: 14, height: 11, tint: 'cyan', muted: true },

    // Step 4: every step up hangs from its chains. Nothing grows in the slab's way.
    { kind: 'sling', col: 86, row: 11, tiles: 1 },
    { kind: 'sling', col: 87, row: 9, tiles: 2 },
    { kind: 'crystals', col: 90, floorRow: 7, height: 12, tint: 'cyan', muted: true },
    { kind: 'sling', col: 110, row: 4, tiles: 1 },
    { kind: 'crystals', col: 107.5, floorRow: 7, height: 16, tint: 'violet', muted: true },

    // Step 5: rose light, brighter the nearer the last door.
    { kind: 'crystals', col: 113, floorRow: 7, height: 20, tint: 'rose', muted: true },
    { kind: 'chain', col: 115, row: 0, length: 26, lamp: 'rose' },
    { kind: 'crystals', col: 117.5, floorRow: 7, height: 14, tint: 'violet', muted: true },
    { kind: 'chain', col: 119.5, row: 7, length: 16, lamp: 'rose' },
    { kind: 'crystals', col: 120.8, floorRow: 14, height: 18, tint: 'rose', muted: true },
    { kind: 'crystals', col: 128.6, floorRow: 14, height: 18, tint: 'rose', muted: true },
    { kind: 'chain', col: 130.5, row: 7, length: 12, lamp: 'rose' },
    { kind: 'crystals', col: 131, floorRow: 14, height: 26, tint: 'violet', muted: true },
    { kind: 'crystals', col: 135, floorRow: 14, height: 20, tint: 'rose', muted: true },
  ],
}

/** The room's id and name, its rules, its sign text, and the dark cave look and music of World 3. */
export const LEVEL_META = {
  id: 'test-closing-time',
  name: 'CLOSING TIME',
  warp: true,
  oneEcho: true,
  artKit: ART_KIT,
  music: 'world-3',
  hint: SIGN_TEXT,
  // Door 2 is what the line is about: through it, the text goes (at the Glow-Bat the ghost is bait).
  hintGoneAtCol: CLOSING.door2 + 1,
  // And a ghost that stands there has done what it says.
  hintGoneAtGhost: { fromCol: CLOSING.walkLast + 1, toCol: CLOSING.door2, fromRow: FLOOR_ROW - 9, toRow: FLOOR_ROW - 1 },
} as const

/** The rows the test-room loader reads. */
export const LEVEL_ROWS = buildRows()
