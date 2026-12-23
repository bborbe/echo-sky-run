// Test room "TEMPEST WORKS" — every machine of World 4 in the Tempest Works kit, on one walk of about 40 seconds. Loaded
// from `?level=test-tempest`; the kit's halls are `?level=test-4-1`, its roofs `?level=test-tempest-roof`.
//
// It is a room for looking, not a level. Each machine stands where it can be watched before it matters: an updraft
// beside a slab, a fan over his head, a stream, a stream with a Spark-Eel under a grating, a still pool with a coin, a
// belt each way, a low passage with a saw from its floor and one from its ceiling, a switch that an Echo has to hold for its gate, a door on its own clock, and a
// switch he touches himself for a door that stays open for three seconds. Nothing needs more than small Pip and one Echo.
//
// One character per tile: '.' empty, '#' solid, '=' grating, 'S' spawn, 'F' goal, 'C' checkpoint, 'i' sign, 'c' Relic
// Coin, '^' updraft, 'E' fan that starts to the right, '}' water that flows right, '~' still water, 'Z' Spark-Eel,
// '>' and '<' belts, 'z' saw, 's' Echo switch, 'D' its gate, 'T' timed door, 'K' switch-started door.
import type { HallWindow, TempestKit } from '../art-kit.ts'

const COLS = 160
const ROWS = 24
export const FLOOR = 18
/** Where each machine stands, for who takes its picture. */
export const PLACES = { fan: [22, 33], stream: [41, 52], eel: 65, pool: [79, 83], right: [88, 99], left: [102, 107], saw: [112, 114], hanging: [117, 119], hold: 124, gate: 129, timed: 137, touch: 143, shutter: 149 } as const
const P = PLACES

function buildRows(): readonly string[] {
  const grid = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => '.'))
  const fill = (fromCol: number, toCol: number, fromRow: number, toRow = fromRow, ch = '#'): void => {
    for (let row = fromRow; row <= toRow; row++) for (let col = fromCol; col <= toCol; col++) grid[row][col] = ch
  }
  const put = (ch: string, col: number, row = FLOOR - 1): void => {
    grid[row][col] = ch
  }
  fill(0, COLS - 1, FLOOR, ROWS - 1)
  fill(0, 0, 0, ROWS - 1)
  fill(COLS - 1, COLS - 1, 0, ROWS - 1)
  put('S', 3)
  put('i', 7)
  fill(10, 12, 11, FLOOR - 1, '^')
  fill(14, 18, 13)
  fill(P.fan[0], P.fan[1], 11, 12, 'E')
  fill(34, 38, 0, 13)

  // The stream, and the eel's stream with its grating.
  fill(P.stream[0], P.stream[1], FLOOR, FLOOR + 1, '}')
  put('C', 55)
  fill(58, 72, FLOOR, FLOOR + 1, '}')
  put('Z', P.eel, FLOOR + 1)
  fill(60, 70, FLOOR - 3, FLOOR - 3, '=')
  fill(P.pool[0], P.pool[1], FLOOR, FLOOR + 2, '~')
  put('c', 81, FLOOR + 1)

  // Two belts, and a low passage with two saws, room to stand between them. Under the one that hangs he hops over a block.
  fill(P.right[0], P.right[1], FLOOR, FLOOR, '>')
  fill(P.left[0], P.left[1], FLOOR, FLOOR, '<')
  put('C', 110)
  fill(P.saw[0] - 1, P.hanging[1] + 1, 0, FLOOR - 4)
  fill(P.saw[0], P.saw[1], FLOOR - 2, FLOOR - 1, 'z')
  fill(P.hanging[0], P.hanging[1], FLOOR - 3, FLOOR - 2, 'z')
  put('#', P.hanging[0] + 1)

  // Two switches with their gates, and the door on its own clock between them.
  put('s', P.hold)
  for (const col of [P.gate, P.timed, P.shutter]) fill(col, col, 0, FLOOR - 4)
  put('D', P.gate)
  put('T', P.timed)
  put('s', P.touch)
  put('K', P.shutter)
  put('F', 155)
  return grid.map((row) => row.join(''))
}

/** The rows the test-room loader reads. */
export const LEVEL_ROWS = buildRows()

const arches = (cols: readonly number[]): readonly HallWindow[] => cols.map((col) => ({ col, row: 9.4, tiles: 6, height: 7, arch: true }))

const ART_KIT: TempestKit = {
  name: 'tempest-works',
  horizon: { sink: 0.06 },
  halls: [
    {
      fromCol: 1, toCol: COLS - 2, fromRow: 0, toRow: ROWS - 1,
      posts: [11.6, 20.4, 39.8, 56.4, 74.4, 87, 100.8, 111.4, 122, 134, 141],
      windows: arches([2.6, 13, 24, 43, 49.4, 59, 66.6, 77.6, 90, 103.2, 151]),
    },
  ],
  wheels: [{ col: 36.5, row: 9.4, reach: 28 }],
  signals: [{ col: 35, row: 11.8 }],
  decor: [
    { kind: 'pipe', points: [[1, 7.6], [34, 7.6]] },
    { kind: 'pipe', points: [[39, 7.6], [113, 7.6]], leaks: [56.4, 87] },
    { kind: 'walllamp', col: 20.4, row: 12 },
    { kind: 'walllamp', col: 39.8, row: 12 },
    { kind: 'walllamp', col: 56.4, row: 12 },
    { kind: 'walllamp', col: 74.4, row: 12 },
    { kind: 'walllamp', col: 87, row: 12 },
    { kind: 'walllamp', col: 100.8, row: 12 },
    { kind: 'emblem', col: 125.6, row: 10.4, reach: 30 },
    { kind: 'walllamp', col: 134, row: 12 },
    { kind: 'dial', col: 145.4, row: 10.4, reach: 24 },
  ],
}

export const LEVEL_META = { id: 'test-tempest', name: 'TEMPEST WORKS', artKit: ART_KIT, music: 'world-4' } as const
