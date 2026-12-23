// Test room "EYE OF THE STORM" — the layout of level 4-4, World 4's exam. Nothing in it is new. Loaded from
// `?level=test-4-4`.
//
//   1. updraft and saw: one saw comes out of the shaft's right wall and cuts an Echo from the middle of the shaft.
//      From below he sees it cut and go in. Without his Echo he only drops back to the floor. The first coin lies on
//      the ledge at the other side.
//   2. belt and timed door: the floor before the door runs back, so he walks on the spot until it opens.
//   3. one Echo, handed from force to force: the updraft lifts him out of the chimney, the wind blows him over the gap,
//      and the belt pulls him on to the ledge with the saw. Who is up there in the wrong wind waits on the chimney's
//      wall for the next, and leaves a second Echo. Who falls walks back below the wall to the updraft.
//   4. two steps down to a stream: it takes him and his Echo under a wall, and the updraft behind it lifts both out of
//      the water, up to the next bank. Who swims through leaves his Echo from the two dry tiles there.
//   5. the fan carries the Echo over a pit in a high hall. Who falls climbs back to the bank over a step. The second
//      coin hangs over the ride.
//   6. stream, eel, switch and gate, all in the picture from the flag on, with a pipe from the switch to the gate: the
//      Echo goes off alone to the right, under a wall and past the eel to the switch, and he races back to the left, onto
//      the gallery he came in under, and through the gate.
//   7. a quiet hall with the third coin, and stairs out to the rim.
//   8. down the flood on an Echo. A block at the height of his body stops him; he hops onto it while the Echo slides on
//      below, steps down on it again, rides past the eel under a low roof and leaps from the brink to the flag. Who
//      falls there is carried back under the flood and floats up at the rim.
//
// The saw reaches 14 pixels out of the wall. The kerb beside it stops who runs in, and there his Echo sticks out far
// enough to be cut and he himself does not.
//
// Why step 5 has no roof, and a ledge two tiles high on its far side: he leaves the Echo in the air as everywhere, and
// jumps on from up there, so whatever hung over him would cut the one jump or the other. The pit is eleven wide: with
// less a sprint with the wind at his back gets over it without an Echo. From its floor two jumps lead back to the bank he
// came from, and none to the far side.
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

const COLS = 152
const ROWS = 43
/** Step 1: the room's floor. The shaft's is a step lower. */
export const FOOT = 40
/** Steps 2 to 6: every floor up to the stream, and the stream's surface. */
export const FLOOR = 30
/** Step 6: the bank and the stream, two steps up from his way in, and the gallery with the gate two more up over that way. Step 7: the hall over it. */
export const POOL = FLOOR - 2
export const GALLERY = POOL - 2
export const HALL = 21
/** Step 8: the roof, the rim, the flood's surface and the bank with the flag. */
export const RIM = 15

/** Each step's first column and the first one behind it, with what stands in between. */
export const SHAFT = { from: 13, end: 16, sawTop: 32, sawFoot: 34 } as const
export const BELT = { from: 22, end: 27, door: 27 } as const
/** Step 3: up the chimney, over the gap on the wind, along the belt to the ledge. `top` is where the updraft ends, `foot` the top of the chimney's wall and `run` the belt's, each six rows over where he could jump from, `low` the floor below it all. */
export const LIFT = { from: 33, top: 23, wall: 36, gap: 37, belt: 39, foot: FLOOR - 6, run: FLOOR - 4, ledge: 43, saw: 48, sawEnd: 50, down: 53, low: FLOOR + 3 } as const
export const LEDGE = 20
/** Step 4: the stairs down, the bank, the stream, the wall over it, and the updraft that lifts out of it up to the next bank. */
export const LOCH = { second: 55, bank: 57, from: 62, wall: 64, lift: 67, beach: 68, end: 70, level: 36 } as const
export const PIT = { from: 76, end: 87, floor: FLOOR + 6, ledge: FLOOR - 2, wall: 92 } as const
export const STREAM = { edge: 101, from: 104, wall: 107, eel: 109, button: 112, end: 114 } as const
export const GATE = 99
/** The room behind the gate: its floor, its step, and where the hall's floor begins over it. */
export const STAIR = { from: 93, end: 97, hall: GATE } as const
/** The stairs from the hall out to the rim. */
export const STEPS = { from: 119, second: 122, rim: 125 } as const
export const TUBE = { from: 130, end: 132 } as const
export const FLOOD = { from: 132, block: 134, blockEnd: 135, eel: 138, end: 140, far: 145 } as const
/** The roof over the flood ends here: from this column on he can leap. */
export const OPEN_SKY = 140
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

  // Step 3: up a chimney, across a gap on the wind, and on over a belt to a ledge with a saw. The chimney's right wall
  // hangs down to three tiles over the floor: who falls into the gap walks back below it.
  room(BELT.door + 1, LIFT.from, LIFT.top, FLOOR)
  put('C', 29, FLOOR - 1)
  // Two tiles wider over the bank: an Echo that is left too early still gets up past the corner.
  room(LIFT.from - 2, LIFT.from, LEDGE - 6, LIFT.top)
  room(LIFT.from, LIFT.belt, LEDGE - 6, LIFT.low)
  fill(LIFT.from, LIFT.wall, LIFT.top, LIFT.low - 1, '^')
  fill(LIFT.wall, LIFT.gap, LIFT.foot, FLOOR - 1)
  room(LIFT.belt, LIFT.ledge, LEDGE - 6, LIFT.run)
  fill(LIFT.belt, LIFT.ledge, LIFT.run, LIFT.run, '>')
  fill(LIFT.from - 1, LIFT.belt + 1, LEDGE - 4, LIFT.top - 1, 'E')
  room(LIFT.ledge, LIFT.down, LEDGE - 6, LEDGE)
  // Who runs into the saw does not lose the ride: his flag stands where he lands.
  put('f', LIFT.ledge, LEDGE - 1)
  fill(LIFT.saw, LIFT.sawEnd, LEDGE - 1, LEDGE - 1, 'z')

  // Step 4: two steps down to a stream. The wall over it lets him pass on his Echo and swimming. Who comes without one
  // stands on two dry tiles behind it, in the updraft.
  room(LIFT.down, LOCH.second, LEDGE - 6, LEDGE + 6)
  room(LOCH.second, LOCH.bank, LEDGE - 6, LEDGE + 11)
  room(LOCH.bank, LOCH.from, LOCH.level - 8, LOCH.level)
  put('C', LOCH.bank + 2, LOCH.level - 1)
  room(LOCH.from, LOCH.lift, LOCH.level - 8, LOCH.level)
  room(LOCH.wall + 1, LOCH.end, FLOOR - 7, FLOOR)
  room(LOCH.wall + 1, LOCH.end, FLOOR, LOCH.level)
  fill(LOCH.wall, LOCH.wall + 1, LOCH.level - 8, LOCH.level - 3)
  fill(LOCH.from, LOCH.beach, LOCH.level, LOCH.level + 1, '}')
  fill(LOCH.lift, LOCH.end, FLOOR, LOCH.level - 1, '^')

  // Step 5: a pit in a high hall, crossed on the fan, with steps up its near side.
  room(LOCH.end, PIT.wall, HALL - 6, FLOOR)
  fill(PIT.from, PIT.end, FLOOR, PIT.floor - 1, '.')
  fill(PIT.from, PIT.end, FLOOR - 6, FLOOR - 1, 'E')
  fill(PIT.from, PIT.from + 2, PIT.floor - 3, PIT.floor - 1)
  fill(PIT.end, PIT.end + 2, PIT.ledge, FLOOR - 1)
  put('c', PIT.from + 6, FLOOR - 9)

  // Step 6: in below the gallery, and two low steps up to the stream. The gate stands on the gallery, the switch at the
  // stream's end, behind a wall that stops him one tile over the water: the flag in the low way in has made him Super.
  room(PIT.wall, STREAM.edge, GALLERY + 1, FLOOR)
  put('C', 97, FLOOR - 1)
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

  // Step 7: behind the gate up into the quiet hall, on two wide boards he jumps up through. Its flag must not be claimed
  // by who is below it.
  room(STAIR.from, STEPS.from, HALL - 6, HALL)
  fill(STAIR.from, STAIR.hall, HALL, GALLERY - 3, '.')
  fill(STAIR.end, STAIR.hall, GALLERY - 2, GALLERY - 1, '.')
  fill(STAIR.end, STAIR.hall, GALLERY - 2, GALLERY - 2, '=')
  fill(STAIR.end - 2, STAIR.hall, HALL + 1, HALL + 1, '=')
  put('f', 105, HALL - 1)
  put('c', 112, HALL - 6)

  // Step 8: stairs out to the rim, below its canopy.
  room(STEPS.from, STEPS.second, RIM - 6, HALL - 3)
  room(STEPS.second, STEPS.rim, RIM - 6, HALL - 6)
  room(STEPS.rim, STEPS.rim + 2, RIM - 6, RIM)
  room(STEPS.rim + 3, COLS - 1, 0, CANOPY)
  room(STEPS.rim + 2, COLS - 1, CANOPY + 1, RIM)
  put('C', 127, RIM - 1)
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
      fromCol: 1, toCol: PIT.wall - 1, fromRow: 14, toRow: ROWS - 1,
      posts: [10, 60.6],
      windows: [
        ...arches([2, 6.4], 36, 2.6, 3.4),
        ...arches([37.4, 46.6], 14.6, 3.4, 4.8),
        ...arches([53.3], 17.4, 3.4, 5),
        ...arches([57.6], 29.6, 2.4, 3.4),
        ...arches([71.4, 77.4, 83.4], 15.4, 3.4, 4.8),
      ],
    },
    {
      fromCol: PIT.wall, toCol: STEPS.from - 1, fromRow: 14, toRow: FLOOR + 1,
      windows: [
        ...arches([96.4, 102.4, 108, 114], 15.4, 3.4, 4.8),
        ...arches([108.4], 23.8, 2.4, 3.2),
      ],
    },
    { fromCol: STEPS.from, toCol: STEPS.rim + 1, fromRow: RIM - 6, toRow: HALL - 1 },
    { fromCol: TUBE.from, toCol: FLOOD.end - 1, fromRow: RIM + 2, toRow: RIM + 6 },
  ],
  wheels: [{ col: 34.5, row: 16, reach: 22 }, { col: 82, row: 24, reach: 22 }],
  signals: [{ col: 29.6, row: 24.4 }, { col: 72.9, row: 27.4 }],
  decor: [
    { kind: 'walllamp', col: 10, row: 36.6 },
    { kind: 'walllamp', col: 28.6, row: 25.6 },
    { kind: 'walllamp', col: 60.6, row: 32.6 },
    // The line from the switch to its gate.
    { kind: 'pipe', points: [[STREAM.button + 0.5, POOL - 1.4], [STREAM.button + 0.5, HALL + 1.6], [GATE + 0.5, HALL + 1.6], [GATE + 0.5, HALL + 2]] },
    { kind: 'gauge', col: 117.4, floorRow: HALL, height: 24 },
  ],
}

/** The room's id, name, sign, look and music. */
export const LEVEL_META = {
  id: 'test-4-4',
  name: 'EYE OF THE STORM',
  hint: 'THE SAW CUTS YOUR ECHO: WAIT UNTIL IT IS IN',
  hintGoneAtCol: SHAFT.end,
  // Gone as his Echo is up with the saw: the line lay over it.
  hintGoneAtGhost: { fromCol: SHAFT.from - 1, toCol: SHAFT.end, fromRow: FLOOR, toRow: SHAFT.sawFoot + 2 },
  artKit: ART_KIT,
  music: 'world-4',
} as const
