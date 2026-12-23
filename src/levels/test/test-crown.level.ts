// Test room "CROWN OF HOURS" — World 5's art kit on one long walk. Loaded from `?level=test-crown`, linked from nowhere.
//
// It is a room for looking, not a level: 220 tiles, longer than any level of World 5, so that a background that repeats
// shows it here. Every gap is a plain jump, and nothing needs more than small Pip and one Echo.
//
// One character per tile: '.' empty, '#' solid, '=' one-way board, 'S' spawn, 'F' goal, 'C' checkpoint, 'i' sign,
// 'c' Relic Coin, 's' Echo switch, 'D' its gate.
import type { CrownKit, HallWindow } from '../art-kit.ts'

const COLS = 220
const ROWS = 22
export const FLOOR = 18
/** Where each thing stands, for who takes its picture. */
export const PLACES = { step: [12, 18], board: [22, 26], pit: [30, 34], terrace: [40, 54], hold: 60, gate: 66, far: [76, 80], high: [90, 100], hatch: [93, 95], hall: [108, 150], fence: 131, drop: [142, 145], last: [172, 177], lane: [154, 160] } as const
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

  // A step, a one-way board, a pit, a terrace two steps up.
  fill(P.step[0], P.step[1], FLOOR - 2, FLOOR - 1)
  fill(P.board[0], P.board[1], FLOOR - 3, FLOOR - 3, '=')
  put('c', 24, FLOOR - 6)
  fill(P.pit[0], P.pit[1], FLOOR, ROWS - 1, '.')
  fill(P.terrace[0], P.terrace[1], FLOOR - 1)
  fill(P.terrace[0] + 3, P.terrace[1], FLOOR - 2)
  put('C', 47, FLOOR - 3)

  // An Echo holds the switch, its gate stands under a wall.
  put('s', P.hold)
  fill(P.gate, P.gate, 0, FLOOR - 4)
  put('D', P.gate)

  // Open terraces, and between them a hall of the palace: a fence that leaves the way under it free, and a pit.
  fill(P.far[0], P.far[1], FLOOR, ROWS - 1, '.')
  fill(P.high[0], P.high[1], FLOOR - 3, FLOOR - 1)
  // Three gates side by side in the high floor are a hatch: an Echo on the switch over them opens it.
  for (let col = P.hatch[0]; col <= P.hatch[1]; col++) {
    fill(col, col, FLOOR - 3, FLOOR - 1, '.')
    put('D', col)
  }
  put('s', 99, FLOOR - 6)
  fill(P.hall[0], P.hall[1], 0, FLOOR - 12)
  for (const col of P.hall) fill(col, col, 0, FLOOR - 5)
  fill(P.fence, P.fence, FLOOR - 11, FLOOR - 5)
  fill(P.drop[0], P.drop[1], FLOOR, ROWS - 1, '.')
  put('C', 152)
  fill(162, 171, FLOOR - 2, FLOOR - 1)
  fill(P.last[0], P.last[1], FLOOR, ROWS - 1, '.')
  fill(P.last[0] + 1, P.last[1] - 1, FLOOR - 4, FLOOR - 4, '=')
  fill(190, 199, FLOOR - 1)
  // A lane one tile deep: enough to hold who cannot jump.
  fill(P.lane[0], P.lane[1], FLOOR, FLOOR, '.')
  put('F', COLS - 6)
  return grid.map((row) => row.join(''))
}

/** The rows the test-room loader reads. */
export const LEVEL_ROWS = buildRows()

const arch = (col: number, tiles = 4): HallWindow => ({ col, row: FLOOR - 9.4, tiles, height: 6.2, arch: true })
const ART_KIT: CrownKit = {
  name: 'crown-of-hours',
  horizon: { sink: 0.06 },
  halls: [
    {
      fromCol: P.hall[0], toCol: P.hall[1], fromRow: FLOOR - 11, toRow: ROWS - 1,
      posts: [111, 118, 125, 138, 147.6],
      windows: [arch(112.5), arch(119.5), arch(126.4, 3.4), arch(133, 3.6), arch(140.6, 5)],
    },
  ],
  fences: [{ fromCol: P.fence, toCol: P.fence, fromRow: FLOOR - 11, toRow: FLOOR - 5 }],
  decor: [
    { kind: 'banner', col: 118, row: FLOOR - 10.4, height: 44 },
    { kind: 'banner', col: 138, row: FLOOR - 10.4, height: 44 },
    { kind: 'clock', col: 129.2, row: FLOOR - 8.6, reach: 13 },
    { kind: 'plaque', col: 121.5, row: FLOOR - 2.4 },
    { kind: 'hourglass', col: 116.4, floorRow: FLOOR },
    { kind: 'hourglass', col: 91.4, floorRow: FLOOR - 3 },
    { kind: 'hourglass', col: 188.4, floorRow: FLOOR },
  ],
  strips: [{ fromCol: 121, toCol: 125, floorRow: FLOOR }],
  shown: [
    { kind: 'pendulum', col: 123, floorRow: FLOOR - 10, hang: 24 },
    { kind: 'lamp', look: 'lit', col: 82.5, floorRow: FLOOR },
    { kind: 'lamp', look: 'dark', col: 86.5, floorRow: FLOOR },
    { kind: 'lamp', look: 'taken', col: 181.5, floorRow: FLOOR },
    { kind: 'lamp', look: 'coming', col: 184.5, floorRow: FLOOR },
    { kind: 'beetle', look: 'folded', col: 191.5, floorRow: FLOOR - 1 },
    { kind: 'beetle', look: 'shaking', col: 194, floorRow: FLOOR - 1 },
    { kind: 'beetle', look: 'spiked', col: 196.5, floorRow: FLOOR - 1 },
    { kind: 'chaser', look: 'lookUp', col: 159.4, floorRow: FLOOR + 1 },
    { kind: 'chaser', look: 'stand', col: 68.5, floorRow: FLOOR },
    { kind: 'chaser', look: 'turn', col: 70.8, floorRow: FLOOR },
    { kind: 'chaser', look: 'reach', col: 73, floorRow: FLOOR },
    { kind: 'chaser', look: 'ghost', col: 103, floorRow: FLOOR },
    { kind: 'chaser', look: 'rolls', tiles: 7, col: 202, floorRow: FLOOR },
    { kind: 'beetle', look: 'turns', col: 199, floorRow: FLOOR - 1 },
  ],
}

export const LEVEL_META = { id: 'test-crown', name: 'CROWN OF HOURS', artKit: ART_KIT } as const
