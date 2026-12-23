// Test room "EYE OF THE STORM" — the layout of level 4-4, World 4's exam. Nothing in it is new. Loaded from
// `?level=test-4-4`.
//
//   1. updraft and saw: one saw comes out of the shaft's right wall and cuts an Echo from the middle of the shaft.
//      From below he sees it cut and go in. Without his Echo he only drops back to the floor. The first coin lies on
//      the ledge at the other side.
//   2. belt and timed door: the floor before the door runs back, so he walks on the spot until it opens.
//   3. a Chaser-Bot on a wide floor: one jump, and a breath.
//   4. the fan carries the Echo over a pit under a roof. Who falls climbs out again on the steps at its near side. The
//      second coin hangs over the ride.
//   5. stream, eel, switch and gate, all in one picture: the Echo goes off alone, past the eel to the switch, and he
//      races back, up the step and through the gate over his head.
//   6. a quiet hall with the third coin.
//   7. up through the roof on one Echo, and down the flood on a second one. A block at the height of his body stops
//      him; he hops onto it while the Echo slides on below, steps down on it again, rides past the eel and leaps from
//      the brink to the flag. Who falls there is carried back under the flood and floats up at the rim.
//
// The saw reaches 14 pixels out of the wall. The kerb beside it stops who runs in, and there his Echo sticks out far
// enough to be cut and he himself does not.
//
// Why the flood is as long as it is: from the block a jump, an Echo in the air and a second jump must not be an easier
// way to the flag than the ride.
//
// One character per tile: '.' empty, '#' solid, 'S' spawn, 'F' goal, 'C' checkpoint, 'f' one that counts only at its
// own height, 'i' sign, 'c' Relic Coin, '^' updraft, 'z' saw blade, '<' belt, 'T' timed door, 'r' Chaser-Bot, 'E' fan
// that starts to the right, '}' and '{' water that flows right and left, '~' still water, 'Z' Spark-Eel, 's' Echo
// switch, 'D' its gate.
import type { HallWindow, TempestKit } from '../art-kit.ts'

const COLS = 121
const ROWS = 38
/** Step 1: the room's floor. The shaft's is a step lower. */
export const FOOT = 35
/** Steps 2 to 5: every floor up to the stream, and the stream's surface. */
export const FLOOR = 25
/** Steps 5 and 6: the gallery with the gate, and the hall behind it. */
export const HALL = 21
/** Step 7: the roof, the rim, the flood's surface and the bank with the flag. */
export const RIM = 12

/** Each step's first column and the first one behind it, with what stands in between. */
export const SHAFT = { from: 13, end: 16, sawTop: 27, sawFoot: 29 } as const
export const BELT = { from: 22, end: 27, door: 27 } as const
export const YARD = { in: 32, bot: 39, out: 46 } as const
export const PIT = { from: 53, end: 60, floor: FLOOR + 9 } as const
export const STREAM = { step: 65, from: 68, eel: 73, end: 78 } as const
export const GATE = 70
export const ROOF_SHAFT = { from: 87, end: 91 } as const
export const TUBE = { from: 94, end: 96 } as const
export const FLOOD = { from: 98, block: 100, blockEnd: 102, eel: 106, end: 109, far: 114 } as const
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

  // Step 3: a Chaser-Bot between two kerbs.
  room(BELT.door + 1, 49, FLOOR - 8, FLOOR)
  put('C', 29, FLOOR - 1)
  put('#', YARD.in, FLOOR - 1)
  put('#', YARD.out, FLOOR - 1)
  put('r', YARD.bot, FLOOR - 1)

  // Step 4: a pit under a roof, crossed on the fan, with steps up its near side.
  room(49, STREAM.step, FLOOR - 4, FLOOR)
  fill(PIT.from, PIT.end, FLOOR - 4, PIT.floor - 1, '.')
  fill(PIT.from, PIT.end, FLOOR - 4, FLOOR + 3, 'E')
  fill(PIT.from, PIT.from + 2, PIT.floor - 3, PIT.floor - 1)
  fill(PIT.from, PIT.from + 1, PIT.floor - 6, PIT.floor - 4)
  room(PIT.from + 2, PIT.from + 5, FLOOR - 6, FLOOR - 4)
  put('c', PIT.from + 3, FLOOR - 6)

  // Step 5: the stream under the gallery, and the hole and the step that lead up to the gate.
  room(STREAM.step, STREAM.end, FLOOR - 3, FLOOR)
  put('C', 62, FLOOR - 1)
  fill(STREAM.step, STREAM.step + 2, FLOOR - 2, FLOOR - 1)
  fill(STREAM.from, STREAM.end, FLOOR, FLOOR + 1, '}')
  put('Z', STREAM.eel, FLOOR + 1)
  put('s', STREAM.end - 1, FLOOR - 1)
  room(STREAM.step - 1, STREAM.from, HALL - 4, FLOOR - 2)
  room(STREAM.from, GATE, HALL - 4, HALL)
  room(GATE, GATE + 1, HALL - 3, HALL)
  put('D', GATE, HALL - 1)

  // Step 6: the quiet hall. Its flag must not be claimed by who swims below it.
  room(GATE + 1, ROOF_SHAFT.from - 2, HALL - 7, HALL)
  put('f', 73, HALL - 1)
  put('c', 79, HALL - 7)

  // Step 7: up through the roof and onto the rim.
  room(ROOF_SHAFT.from - 2, ROOF_SHAFT.from, HALL - 3, HALL)
  fill(ROOF_SHAFT.from, ROOF_SHAFT.end, RIM, HALL - 1, '^')
  fill(ROOF_SHAFT.from - 1, ROOF_SHAFT.from, HALL - 3, HALL - 1, '^')
  put('#', ROOF_SHAFT.end - 1, HALL - 1)
  room(76, COLS - 1, 0, RIM)
  put('C', 92, RIM - 1)
  // The flood, the block over it, and the leap.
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
      fromCol: 1, toCol: 63, fromRow: 14, toRow: ROWS - 1,
      posts: [10, 30.6, 48.4],
      windows: [
        ...arches([2, 6.4], 31, 2.6, 3.4),
        ...arches([33.4, 40], 18, 5, 6),
        ...arches([54, 57.4], 28.6, 2.2, 4),
      ],
    },
    {
      fromCol: 64, toCol: ROOF_SHAFT.end - 1, fromRow: 13, toRow: FLOOR + 1,
      windows: [...arches([74.6, 81], 14.6, 3.4, 5.6)],
    },
    { fromCol: TUBE.from, toCol: FLOOD.end - 1, fromRow: RIM + 2, toRow: RIM + 6 },
  ],
  wheels: [{ col: 56.5, row: 26.6, reach: 22 }],
  signals: [{ col: 51, row: 22.4 }],
  decor: [
    { kind: 'walllamp', col: 10, row: 31.6 },
    { kind: 'walllamp', col: 30.6, row: 21 },
    { kind: 'walllamp', col: 48.4, row: 22.4 },
    { kind: 'gauge', col: 83.4, floorRow: HALL, height: 24 },
  ],
}

/** The room's id, name, sign, look and music. */
export const LEVEL_META = {
  id: 'test-4-4',
  name: 'EYE OF THE STORM',
  hint: 'THE SAW CUTS YOUR ECHO: START WHEN IT HAS GONE IN',
  artKit: ART_KIT,
  music: 'world-4',
} as const
