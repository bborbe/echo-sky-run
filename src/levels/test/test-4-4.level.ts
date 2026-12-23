// Test room "EYE OF THE STORM" — the layout of level 4-4, World 4's exam. Nothing in it is new. Loaded from
// `?level=test-4-4`.
//
//   1. updraft and saw: one saw comes out of the shaft's right wall and cuts an Echo from the middle of the shaft.
//      From below he sees it cut and go in. Without his Echo he only drops back to the floor. The first coin lies on
//      the ledge at the other side.
//   2. belt and timed door: the floor before the door runs back, so he walks on the spot until it opens.
//   3. a hall with windows: a breath.
//   4. the fan carries the Echo over a pit under a roof. Who falls climbs out again on the step at its near side. The
//      second coin hangs over the ride.
//   5. stream, eel, switch and gate, all in the picture from the flag on, with a pipe from the switch to the gate: the
//      Echo goes off alone to the right, under a wall and past the eel to the switch, and he races back to the left, onto
//      the gallery he came in under, and through the gate.
//   6. a quiet hall with the third coin, and stairs out to the rim.
//   7. down the flood on an Echo. A block at the height of his body stops him; he hops onto it while the Echo slides on
//      below, steps down on it again, rides past the eel under a low roof and leaps from the brink to the flag. Who
//      falls there is carried back under the flood and floats up at the rim.
//
// The saw reaches 14 pixels out of the wall. The kerb beside it stops who runs in, and there his Echo sticks out far
// enough to be cut and he himself does not.
//
// Why the pit of step 4 is nine wide: with less a sprint gets over it without an Echo. The ride takes who jumps off up to
// four tiles before the ledge over it all the same.
//
// Why the rim has a canopy, and still water between it and the flood: from the rim nobody jumps onto the block, so he
// needs the Echo; and a floating Pip cannot jump. Why the roof goes on over the block and comes down over the eel: he
// has a fresh Echo on the block, and with it he would jump to the flag past the ride. In the water behind the block a
// fresh Echo still carries him; nothing in the game takes it from who stands on the ground.
//
// One character per tile: '.' empty, '#' solid, '=' a board to jump up through, 'S' spawn, 'F' goal, 'C' checkpoint, 'f' one that counts only at its
// own height, 'i' sign, 'c' Relic Coin, '^' updraft, 'z' saw blade, '<' belt, 'T' timed door, 'E' fan
// that starts to the right, '}' and '{' water that flows right and left, '~' still water, 'Z' Spark-Eel, 's' Echo
// switch, 'D' its gate.
import type { HallWindow, TempestKit } from '../art-kit.ts'

const COLS = 117
const ROWS = 43
/** Step 1: the room's floor. The shaft's is a step lower. */
export const FOOT = 40
/** Steps 2 to 5: every floor up to the stream, and the stream's surface. */
export const FLOOR = 30
/** Step 5: the bank and the stream, two steps up from his way in, and the gallery with the gate two more up over that way. Step 6: the hall over it. */
export const POOL = FLOOR - 2
export const GALLERY = POOL - 2
export const HALL = 21
/** Step 7: the roof, the rim, the flood's surface and the bank with the flag. */
export const RIM = 15

/** Each step's first column and the first one behind it, with what stands in between. */
export const SHAFT = { from: 13, end: 16, sawTop: 32, sawFoot: 34 } as const
export const BELT = { from: 22, end: 27, door: 27 } as const
export const PIT = { from: 51, end: 60, floor: FLOOR + 6 } as const
export const STREAM = { edge: 66, from: 69, wall: 72, eel: 74, button: 77, end: 79 } as const
export const GATE = 64
/** The room behind the gate: its floor, its step, and where the hall's floor begins over it. */
export const STAIR = { from: 58, end: 62, hall: GATE } as const
/** The stairs from the hall out to the rim. */
export const STEPS = { from: 84, second: 87, rim: 90 } as const
export const TUBE = { from: 95, end: 97 } as const
export const FLOOD = { from: 97, block: 99, blockEnd: 100, eel: 103, end: 105, far: 110 } as const
/** The roof over the flood ends here: from this column on he can leap. */
export const OPEN_SKY = 105
/** The canopy over the rim: below it he cannot jump onto the block. */
export const CANOPY = RIM - 3
/** The top of the block over the flood. */
export const BLOCK_ROW = RIM - 2

function buildRows(): readonly string[] {
  // The works are one block, and every room is cut out of it.
  const grid = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => '#'))
  /** Fill columns `from` up to, not including, `end`, from row `top` down to row `bottom`. */
  const fill = (from: number, end: number, top: number, bottom = top, ch = '#'): void => {
    for (let row = top; row <= bottom; row++) for (let col = from; col < end; col++) grid[row][col] = ch
  }
  /** A room over the floor in row `floor`. */
  const room = (from: number, end: number, top: number, floor: number): void => fill(from, end, top, floor - 1, '.')
  const put = (ch: string, col: number, row: number): void => {
    grid[row][col] = ch
  }

  // Step 1: a shaft with a saw in its right wall, and a ledge on both sides of its top.
  room(1, SHAFT.from, FOOT - 5, FOOT)
  put('S', 3, FOOT - 1)
  put('i', 6, FOOT - 1)
  fill(SHAFT.from, SHAFT.end, FLOOR, FOOT, '^')
  fill(SHAFT.from - 1, SHAFT.from, FOOT - 5, FOOT - 1, '^')
  room(SHAFT.from - 3, SHAFT.end, FLOOR - 5, FLOOR)
  put('#', SHAFT.end - 1, FOOT)
  fill(SHAFT.end - 1, SHAFT.end, SHAFT.sawTop, SHAFT.sawFoot, 'z')
  put('c', SHAFT.from - 3, FLOOR - 1)

  // Step 2: a belt that runs back, up to the door.
  room(SHAFT.end, BELT.end, FLOOR - 5, FLOOR)
  fill(BELT.from, BELT.end, FLOOR, FLOOR, '<')
  room(BELT.door, BELT.door + 1, FLOOR - 3, FLOOR)
  put('T', BELT.door, FLOOR - 1)

  // Step 3: a hall with tall windows, and nothing in the way.
  room(BELT.door + 1, 48, FLOOR - 8, FLOOR)

  // Step 4: a pit under a roof, crossed on the fan, with steps up its near side.
  room(48, PIT.end + 1, FLOOR - 4, FLOOR)
  fill(PIT.from, PIT.end, FLOOR - 4, PIT.floor - 1, '.')
  fill(PIT.from, PIT.end, FLOOR - 4, FLOOR + 3, 'E')
  fill(PIT.from, PIT.from + 1, PIT.floor - 3, PIT.floor - 1)
  // Lower over the first tiles, or a sprint with the wind at his back gets over without an Echo.
  fill(PIT.from, PIT.from + 3, FLOOR - 4)
  room(PIT.from + 3, PIT.from + 6, FLOOR - 6, FLOOR - 4)
  put('c', PIT.from + 4, FLOOR - 6)

  // Step 5: in below the gallery, and two low steps up to the stream. The gate stands on the gallery, the switch at the
  // stream's end, behind a wall that stops him one tile over the water: the flag in the low way in has made him Super.
  room(PIT.end + 1, STREAM.edge, GALLERY + 1, FLOOR)
  put('C', 62, FLOOR - 1)
  room(STREAM.edge, STREAM.edge + 1, HALL + 1, FLOOR - 1)
  room(STREAM.edge + 1, STREAM.end, HALL + 1, POOL)
  fill(STREAM.wall, STREAM.wall + 1, HALL + 1, POOL - 2)
  fill(STREAM.from, STREAM.end, POOL, POOL + 1, '}')
  put('Z', STREAM.eel, POOL + 1)
  put('s', STREAM.button, POOL - 1)
  room(STAIR.end, STREAM.edge, HALL + 1, GALLERY)
  // The gate is three tiles tall: a stone over it, so nobody slips across.
  fill(GATE, GATE + 1, HALL + 1, GALLERY - 4)
  put('D', GATE, GALLERY - 1)

  // Step 6: behind the gate up into the quiet hall, on two wide boards he jumps up through. Its flag must not be claimed
  // by who is below it.
  room(STAIR.from, STEPS.from, HALL - 6, HALL)
  fill(STAIR.from, STAIR.hall, HALL, GALLERY - 3, '.')
  fill(STAIR.end, STAIR.hall, GALLERY - 2, GALLERY - 1, '.')
  fill(STAIR.end, STAIR.hall, GALLERY - 2, GALLERY - 2, '=')
  fill(STAIR.end - 2, STAIR.hall, HALL + 1, HALL + 1, '=')
  put('f', 70, HALL - 1)
  put('c', 77, HALL - 6)

  // Step 7: stairs out to the rim, below its canopy.
  room(STEPS.from, STEPS.second, RIM - 6, HALL - 3)
  room(STEPS.second, STEPS.rim, RIM - 6, HALL - 6)
  room(STEPS.rim, STEPS.rim + 2, RIM - 6, RIM)
  room(STEPS.rim + 3, COLS - 1, 0, CANOPY)
  room(STEPS.rim + 2, COLS - 1, CANOPY + 1, RIM)
  put('C', 92, RIM - 1)
  // The flood, the block over it, and the leap. The roof goes up over the block and is low over the eel.
  fill(FLOOD.block - 1, COLS - 1, CANOPY, CANOPY, '.')
  fill(FLOOD.from, FLOOD.from + 1, RIM - 6, CANOPY)
  fill(FLOOD.from, FLOOD.blockEnd + 1, RIM - 6)
  fill(FLOOD.blockEnd, FLOOD.blockEnd + 2, RIM - 5)
  fill(FLOOD.blockEnd + 2, FLOOD.blockEnd + 3, RIM - 5, RIM - 3)
  fill(FLOOD.blockEnd + 2, OPEN_SKY, RIM - 3)
  fill(FLOOD.from, FLOOD.end, RIM, RIM + 1, '}')
  put('Z', FLOOD.eel, RIM + 1)
  fill(FLOOD.block, FLOOD.blockEnd, BLOCK_ROW)
  fill(FLOOD.end, FLOOD.far, RIM, RIM + 6, '.')
  put('F', FLOOD.far + 2, RIM - 1)
  // The way back below it, and up at the rim.
  fill(TUBE.from, FLOOD.end, RIM + 3, RIM + 4, '.')
  fill(TUBE.end, FLOOD.far, RIM + 5, RIM + 6, '{')
  fill(TUBE.from, TUBE.end, RIM, RIM + 6, '~')
  return grid.map((row) => row.join(''))
}

/** The rows the test-room loader reads. */
export const LEVEL_ROWS = buildRows()

/** Tall arched windows: their left edges, and the row, width and height they share. */
const arches = (cols: readonly number[], row: number, tiles: number, height: number): readonly HallWindow[] =>
  cols.map((col) => ({ col, row, tiles, height, arch: true }))

/** The halls of the works. Beside the saw the wall stays plain. From the roof on he is outside, in the storm. */
const ART_KIT: TempestKit = {
  name: 'tempest-works',
  horizon: { sink: 0.1 },
  halls: [
    {
      fromCol: 1, toCol: PIT.end - 1, fromRow: 14, toRow: ROWS - 1,
      posts: [10, 30.6, 45],
      windows: [
        ...arches([2, 6.4], 36, 2.6, 3.4),
        ...arches([32.6, 39.4], 23, 5, 6),
        ...arches([55], 31.9, 2.2, 3.4),
      ],
    },
    {
      fromCol: PIT.end, toCol: STEPS.from - 1, fromRow: 14, toRow: FLOOR + 1,
      windows: [
        ...arches([61.4, 67.4, 73, 79], 15.4, 3.4, 4.8),
        ...arches([73.4], 23.8, 2.4, 3.2),
      ],
    },
    { fromCol: STEPS.from, toCol: STEPS.rim + 1, fromRow: RIM - 6, toRow: HALL - 1 },
    { fromCol: TUBE.from, toCol: FLOOD.end - 1, fromRow: RIM + 2, toRow: RIM + 6 },
  ],
  wheels: [{ col: 56.6, row: 29, reach: 22 }],
  signals: [{ col: 47.9, row: 27.4 }],
  decor: [
    { kind: 'walllamp', col: 10, row: 36.6 },
    { kind: 'walllamp', col: 30.6, row: 26 },
    { kind: 'walllamp', col: 45, row: 26 },
    // The line from the switch to its gate.
    { kind: 'pipe', points: [[STREAM.button + 0.5, POOL - 1.4], [STREAM.button + 0.5, HALL + 1.6], [GATE + 0.5, HALL + 1.6], [GATE + 0.5, HALL + 2]] },
    { kind: 'gauge', col: 82.4, floorRow: HALL, height: 24 },
  ],
}

/** The room's id, name, sign, look and music. */
export const LEVEL_META = {
  id: 'test-4-4',
  name: 'EYE OF THE STORM',
  hint: 'THE SAW CUTS YOUR ECHO: WAIT UNTIL IT IS IN',
  hintGoneAtCol: SHAFT.end,
  artKit: ART_KIT,
  music: 'world-4',
} as const
