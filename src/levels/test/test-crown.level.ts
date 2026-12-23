// Test room "CROWN OF HOURS" — World 5's art kit on one long walk. Loaded from `?level=test-crown`, linked from nowhere.
//
// It is a room for looking, not a level: 220 tiles, longer than any level of World 5, so that a background that repeats
// shows it here. Every gap is a plain jump, and nothing needs more than small Pip and one Echo.
//
// One character per tile: '.' empty, '#' solid, '=' one-way board, 'S' spawn, 'F' goal, 'C' checkpoint, 'i' sign,
// 'c' Relic Coin, 's' Echo switch, 'D' its gate.
import type { CrownKit } from '../art-kit.ts'

const COLS = 220
const ROWS = 22
export const FLOOR = 18
/** Where each thing stands, for who takes its picture. */
export const PLACES = { step: [12, 18], board: [22, 26], pit: [30, 34], terrace: [40, 54], hold: 60, gate: 66, far: [76, 80], high: [90, 100] } as const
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

  // Open terraces to the end.
  fill(P.far[0], P.far[1], FLOOR, ROWS - 1, '.')
  fill(P.high[0], P.high[1], FLOOR - 3, FLOOR - 1)
  put('F', COLS - 6)
  return grid.map((row) => row.join(''))
}

/** The rows the test-room loader reads. */
export const LEVEL_ROWS = buildRows()

const ART_KIT: CrownKit = { name: 'crown-of-hours', horizon: { sink: 0.06 } }

export const LEVEL_META = { id: 'test-crown', name: 'CROWN OF HOURS', artKit: ART_KIT } as const
