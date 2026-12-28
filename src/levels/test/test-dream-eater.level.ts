// Test room "DREAM-EATER" — The Thirteenth Hour's new enemy on one flat, safe screen, loaded from
// `?level=test-dream-eater`.
//
// It is a debut room, not a level: no pit, no timer, nothing else chasing. One Dream-Eater walks the
// floor. Leave an Echo low (one tile above the floor) and its eyes open, the closing ring closes over
// 30 frames and it eats the Echo; leave one high (three tiles up) and it is out of reach: the eater
// walks under it and nothing happens to it. One stomp from above defeats the eater.
//
// One character per tile: '.' empty, '#' solid, 'S' spawn, 'v' Dream-Eater, 'F' goal.
import type { ThirteenthHourKit } from '../art-kit.ts'

const COLS = 40
const ROWS = 14
/** The floor's top row. */
const FLOOR = 10

function buildRows(): readonly string[] {
  const grid = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => '.'))
  for (let row = FLOOR; row < ROWS; row++) for (let col = 0; col < COLS; col++) grid[row]![col] = '#'
  for (let row = 0; row < ROWS; row++) {
    grid[row]![0] = '#'
    grid[row]![COLS - 1] = '#'
  }
  grid[FLOOR - 1]![2] = 'S'
  grid[FLOOR - 1]![20] = 'v'
  grid[FLOOR - 1]![COLS - 3] = 'F'
  return grid.map((row) => row.join(''))
}

/** The rows the test-room loader reads. */
export const LEVEL_ROWS: readonly string[] = buildRows()

/** The room's id, name and look: the plain room, so the Dream-Eater's own colours carry the picture. */
export const LEVEL_META = { id: 'test-dream-eater', name: 'DREAM-EATER', artKit: { name: 'thirteenth-hour' } as ThirteenthHourKit } as const
