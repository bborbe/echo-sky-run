// Test room "EYE OF THE STORM" — the plain layout of level 4-4, World 4's exam. Nothing in it is new; every
// step puts two known things together. Loaded from `?level=test-4-4`.
//
//   1. updraft and saw: three blades stand out of the shaft's left wall. The Echo has to pass them while they
//      are in, with Pip on its right end. The first coin lies in a pocket over the blades.
//   2. belt and timed door: a first door on solid ground, then a hole down to a belt that runs into a pit, with
//      the second door behind the pit. The first door is in the picture and shuts as the second one opens. He
//      walks against the belt until then. An Echo left over the belt is carried out over the pit and waits there.
//   3. a Chaser-Bot on a belt that runs back, and a Gust-Wing over it. An Echo draws the bot away with the belt.
//   4. fan and timed door: a pit under a low roof. The fan carries the Echo out while the door at the far end is
//      shut, stops as it is open, and brings him back if he does not get off. The second coin is a hop up from
//      the ride.
//   5. stream, eel and still water: he leaves an Echo in the stream, and a flooded tube lifts him to the gate
//      while it passes the eel and comes to lie on the switch.
//   6. a quiet hall with the third coin.
//   7. out through the roof on one Echo, onto the rim, and down the flood on a second one. A bar stops who
//      swims and lets the Echo through: he hops over it, rides on past the eel and leaps from the brink.
//
// Why the bar: Pip swims faster than the flood and nothing would keep him from passing the eel on his own. Who
// floats cannot jump, so he needs the Echo before the bar. It is cargo that stands still, as in 4-3's room,
// because it has to end eight pixels over the water, and narrow, because standing on cargo gives a new Echo.
//
// Why the gatehouses over the flood: from the rim a sprinter would jump over the bar, and from the bar to the
// flag. Under their low roofs there is no room for that.
//
// Why the pit of step 4 has a low roof: under the open sky a jump and an Echo without the fan reach as far. One
// tile more would leave the fan as the only way for who does not sprint, but too short a moment for the press.
//
// The first door and the hole over the belt, the kerbs under the hanging walls of the yard, and the hole beside
// the gallery each have one job: a clock to read, two enemies that stay where they are, and a way back down for
// who floats up the tube before he has sent an Echo.
//
// One character per tile: '.' empty, '#' solid, 'S' spawn, 'F' goal, 'C' checkpoint, 'f' one that
// counts only at its own height, 'i' sign, 'c' Relic Coin, '^' updraft, 'z' saw blade, '>' and '<' belts, 'T', 'U' and 'W' timed doors a quarter of their clock apart,
// 'r' Chaser-Bot, 'w' Gust-Wing, 'E' fan that starts to the right, '}' water that flows right, '~' still water,
// 'Z' Spark-Eel, 's' Echo switch, 'D' its gate.
import type { CargoSpec } from '../../game/cargo.ts'

const COLS = 143
const ROWS = 42
/** Step 1: the floor of the first shaft, and the ledge at its top. */
export const FOOT = 39
export const LOFT = 26
/** Steps 3 and 5: the yard, the sills of both timed doors, and the stream's bank and surface. */
export const FLOOR = 31
/** The belt of step 2, a step below the sill he jumps to. */
export const LOW = FLOOR + 1
/** Steps 5 and 6: the gallery over the stream, and the hall behind its gate. */
export const HALL = 27
/** Step 7: the roof, the rim, the flood's surface and the bank with the flag. */
export const RIM = 14

/** Each step's first column and the first one behind it, with what stands in between. */
export const SHAFT = { from: 13, end: 18, saw: 31, sawEnd: 16 } as const
export const BELT = { from: 29, end: 35, door: 37, first: 25 } as const
export const YARD = { from: 38, end: 63, in: 43, out: 61 } as const
export const PIT = { from: 71, end: 80 } as const
export const TUBE = { from: 86, end: 88 } as const
export const STREAM = { from: 90, end: 100, eel: 95 } as const
export const GATE = 89
/** The hole that leads from the gallery back to the bank. */
export const DROP = 83
export const ROOF_SHAFT = { from: 111, end: 116 } as const
export const FLOOD = { from: 122, bar: 126, eel: 128, end: 131, far: 136 } as const

function buildRows(): readonly string[] {
  // The works are one block, and every room is cut out of it.
  const grid = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => '#'))
  /** Fill columns `from` up to, not including, `end`, from row `top` down to row `bottom`. */
  const fill = (from: number, end: number, top: number, bottom: number, ch: string): void => {
    for (let row = top; row <= bottom; row++) for (let col = from; col < end; col++) grid[row][col] = ch
  }
  /** A room over the floor in row `floor`. */
  const room = (from: number, end: number, top: number, floor: number): void => fill(from, end, top, floor - 1, '.')
  const put = (ch: string, col: number, row: number): void => {
    grid[row][col] = ch
  }

  // Step 1: a shaft with three blades in its left wall, a coin in a pocket over them.
  room(1, SHAFT.from, FOOT - 5, FOOT)
  put('S', 3, FOOT - 1)
  put('i', 6, FOOT - 1)
  room(10, SHAFT.from, SHAFT.saw - 3, SHAFT.saw)
  put('c', 10, SHAFT.saw - 1)
  fill(SHAFT.from, SHAFT.end, LOFT, FOOT - 1, '^')
  fill(SHAFT.from - 2, SHAFT.from, FOOT - 5, FOOT - 1, '^')
  room(SHAFT.from, SHAFT.end, LOFT - 5, LOFT)
  fill(SHAFT.from, SHAFT.sawEnd, SHAFT.saw, SHAFT.saw, 'z')
  put('#', SHAFT.end - 1, FOOT - 1)

  // Step 2: down a hole onto a belt that runs into a pit, and a timed door behind the pit.
  room(SHAFT.end, BELT.from + 2, LOFT - 5, LOFT)
  put('C', 21, LOFT - 1)
  // The first door is met on solid ground, and shuts as the second one opens.
  fill(BELT.first, BELT.first + 1, LOFT - 5, LOFT - 4, '#')
  put('U', BELT.first, LOFT - 1)
  room(BELT.from, BELT.from + 2, LOFT, LOW)
  room(BELT.from, BELT.door, LOW - 4, LOW)
  fill(BELT.from, BELT.end, LOW, LOW, '>')
  fill(BELT.end, BELT.door, LOW, ROWS - 1, '.')
  room(BELT.door, BELT.door + 1, FLOOR - 3, FLOOR)
  put('T', BELT.door, FLOOR - 1)

  // Step 3: a yard with a Chaser-Bot on a belt that runs back, and a Gust-Wing over it. Kerbs and low gates keep both in.
  room(YARD.from, YARD.end, FLOOR - 9, FLOOR)
  put('C', 39, FLOOR - 1)
  for (const col of [YARD.in, YARD.out]) {
    put('#', col, FLOOR - 1)
    fill(col, col + 1, FLOOR - 9, FLOOR - 6, '#')
  }
  fill(YARD.in + 3, YARD.out - 2, FLOOR, FLOOR, '<')
  put('r', 53, FLOOR - 1)
  put('w', 55, FLOOR - 7)

  // Step 4: a pit under a low roof, crossed on the fan, with a timed door at its far end.
  room(YARD.end, PIT.from, FLOOR - 3, FLOOR)
  put('C', 65, FLOOR - 1)
  fill(PIT.from, PIT.end, FLOOR - 3, ROWS - 1, '.')
  fill(PIT.from, PIT.end, FLOOR - 3, FLOOR + 4, 'E')
  room(PIT.end - 6, PIT.end - 3, FLOOR - 6, FLOOR - 3)
  put('c', PIT.end - 4, FLOOR - 5)
  room(PIT.end, STREAM.end, FLOOR - 3, FLOOR)
  put('W', PIT.end, FLOOR - 1)

  // Step 5: a stream with an eel and a switch at its end, and a flooded tube up to the gate.
  put('C', 82, FLOOR - 1)
  fill(STREAM.from, STREAM.end, FLOOR, FLOOR + 1, '}')
  put('Z', STREAM.eel, FLOOR + 1)
  put('s', STREAM.end - 1, FLOOR - 1)
  room(DROP, GATE, HALL - 5, HALL)
  // Nobody sinks in the tube, so whoever comes up too early leaves over a block and down a hole.
  room(DROP, DROP + 1, HALL, FLOOR)
  fill(DROP + 1, DROP + 2, HALL - 2, HALL - 1, '#')
  fill(TUBE.from, TUBE.end, HALL, FLOOR - 1, '~')
  room(GATE, GATE + 1, HALL - 3, HALL)
  put('D', GATE, HALL - 1)

  // Step 6: the quiet hall.
  room(GATE + 1, ROOF_SHAFT.from - 2, HALL - 11, HALL)
  // Over the stream, so it must not be claimed by who swims below it.
  put('f', 95, HALL - 1)
  put('c', 103, HALL - 9)

  // Step 7: up through the roof, onto the rim, and down the flood.
  room(ROOF_SHAFT.from - 2, ROOF_SHAFT.from, HALL - 3, HALL)
  fill(ROOF_SHAFT.from - 2, ROOF_SHAFT.from, HALL - 3, HALL - 1, '^')
  fill(ROOF_SHAFT.from, ROOF_SHAFT.end, RIM, HALL - 1, '^')
  fill(ROOF_SHAFT.end - 2, ROOF_SHAFT.end, HALL - 1, HALL - 1, '#')
  room(98, COLS - 1, 0, RIM)
  // The gatehouse over the rim: nobody jumps out over the flood.
  fill(119, FLOOD.from + 3, 0, RIM - 3, '#')
  // And a second one over the eel, so nobody leaps from the bar straight to the flag.
  fill(FLOOD.bar + 2, FLOOD.end, 0, RIM - 3, '#')
  put('C', 117, RIM - 1)
  fill(FLOOD.from, FLOOD.end, RIM, RIM + 1, '}')
  put('Z', FLOOD.eel, RIM + 1)
  fill(FLOOD.end, FLOOD.far, RIM, ROWS - 1, '.')
  put('F', 138, RIM - 1)
  return grid.map((row) => row.join(''))
}

/** The rows the test-room loader reads. */
export const LEVEL_ROWS = buildRows()

/** The bar across the flood: it stops Pip in any size, and an Echo slips through under it. */
export const BAR = { col: FLOOD.bar, row: RIM - 1.5, cols: 0.25, rows: 1 } as const
const CARGO: readonly CargoSpec[] = [
  { look: 'container', solid: true, ...BAR, path: { axis: 'y', tiles: 0, speed: 1, holdF: 60 } },
]

/** The room's id and name, its bar and its sign. */
export const LEVEL_META = {
  id: 'test-4-4',
  name: 'EYE OF THE STORM',
  music: 'world-4',
  cargo: CARGO,
  hint: 'THE BLADES CUT YOUR ECHO: PASS THEM WHILE THEY ARE IN',
} as const
