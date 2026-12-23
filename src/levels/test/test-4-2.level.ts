const COLS = 167
const ROWS = 34
/** Steps 1 and 2: the ground, level with the water. */
export const GROUND = 26
/** Step 3's deck and step 4's bank. */
export const DECK = 23
/** Step 4: the walk over the pool, and the floor over the switch behind it. */
export const LOFT = DECK - 4
/** Steps 5 to 7: the banks and the surface of all three streams. */
export const STREAM = 22
/** The walk over the streams of steps 5 and 7. */
export const WALK = STREAM - 3
/** The top row of the water in the pit of step 6. */
export const PIT_WATER = STREAM + 6

/** Where each stream begins and the first column behind it. */
export const FIRST = { from: 27, end: 41 } as const
export const POOL = { from: 64, end: 71, walk: 66 } as const
export const EEL_1 = { from: 84, end: 102, eel: 99, walk: 91 } as const
export const EEL_2 = { from: 108, end: 116, eel: 112 } as const
export const BRINK = { from: 125, end: 130, far: 137 } as const
export const LAST = { from: 145, end: 156, eel: 152, walk: 149 } as const
export const GATES = [73, 159] as const

function buildRows(): readonly string[] {
  const grid = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => '.'))
  /** Fill columns `from` up to, not including, `end`. */
  const fill = (from: number, end: number, fromRow: number, toRow = fromRow, ch = '#'): void => {
    for (let row = fromRow; row <= toRow; row++) for (let col = from; col < end; col++) grid[row][col] = ch
  }
  const put = (ch: string, col: number, row: number): void => {
    grid[row][col] = ch
  }
  /** The end of a stream: an updraft in its last column lifts the Echo into a pocket of the floor above. */
  const pocket = (end: number, surface: number, row: number): void => {
    fill(end - 3, end, row, surface - 1, '.')
    fill(end - 1, end, row, surface - 1, '^')
    put('s', end - 2, row)
  }
  fill(0, 1, 0, ROWS - 1)
  fill(COLS - 1, COLS, 0, ROWS - 1)

  // Step 1: down a shaft, under a wall, and the water lifts him to the far bank.
  fill(1, FIRST.end, GROUND, ROWS - 1)
  put('S', 3, GROUND - 1)
  fill(12, 16, 0, GROUND + 2)
  fill(9, 16, GROUND + 3, GROUND + 3, '.')
  fill(9, 12, GROUND, GROUND + 2, '.')
  fill(9, 20, GROUND + 4, GROUND + 4, '~')
  fill(16, 20, GROUND, GROUND + 3, '~')
  fill(14, 16, GROUND, GROUND + 1, '~')
  put('c', 14, GROUND)

  // Step 2: the first stream, under a low roof that opens before the wall at its end.
  put('i', 23, GROUND - 1)
  fill(FIRST.from, FIRST.end, GROUND, GROUND + 1, '}')
  fill(25, 27, 0, GROUND - 5)
  fill(27, 36, GROUND - 6, GROUND - 5)
  put('c', 30, GROUND - 7)
  fill(FIRST.end, POOL.from, DECK, ROWS - 1)

  // Step 3: a Crate-Crab between two posts.
  put('C', 42, DECK - 1)
  fill(45, 46, DECK - 1)
  fill(56, 57, DECK - 1)
  put('x', 52, DECK - 1)

  // Step 4: a pool under the walk. The Echo goes in under it, he goes back and up.
  fill(61, 63, DECK - 3, DECK - 1)
  fill(POOL.from, POOL.end, DECK, DECK + 1, '}')
  fill(POOL.from, POOL.end, DECK + 2, ROWS - 1)
  fill(POOL.walk, POOL.end, LOFT)
  fill(POOL.end - 3, 77, LOFT - 1)
  fill(POOL.end, 77, LOFT, ROWS - 1)
  pocket(POOL.end, DECK, LOFT)
  fill(GATES[0], GATES[0] + 1, 0, LOFT - 5)
  put('D', GATES[0], LOFT - 2)
  fill(77, 80, LOFT + 1, ROWS - 1)

  // Step 5: over the first eel on a grating, then through the second one's water.
  fill(80, BRINK.from, STREAM, ROWS - 1)
  put('C', 81, STREAM - 1)
  fill(EEL_1.from, EEL_1.end, STREAM, STREAM + 1, '}')
  put('Z', EEL_1.eel, STREAM + 1)
  fill(EEL_1.walk, EEL_1.end, WALK, WALK, '=')
  fill(EEL_1.end, EEL_1.end + 2, WALK, STREAM)
  fill(EEL_2.from, EEL_2.end, STREAM, STREAM + 1, '{')
  put('Z', EEL_2.eel, STREAM + 1)
  fill(EEL_2.from - 1, EEL_2.end + 1, 0, STREAM - 3)

  // Step 6: the stream ends over a pit, and the fan carries the Echo on.
  put('C', 121, STREAM - 1)
  fill(BRINK.from, BRINK.end, STREAM, STREAM, '}')
  fill(BRINK.from, BRINK.end, STREAM + 1, ROWS - 1)
  fill(BRINK.from, BRINK.far, 0, STREAM - 4)
  fill(BRINK.end, BRINK.far, STREAM - 3, STREAM - 1, 'E')
  fill(BRINK.end, BRINK.far, PIT_WATER + 2, ROWS - 1)
  // The pit's own stream runs back under the bank, and still water lifts him to it.
  fill(120, BRINK.end, PIT_WATER - 2, PIT_WATER - 1, '.')
  fill(120, BRINK.far, PIT_WATER, PIT_WATER + 1, '{')
  fill(118, 120, STREAM, PIT_WATER + 1, '~')

  // Step 7: the long stream under the walk, the eel, the switch and the gate.
  fill(BRINK.far, COLS, STREAM, ROWS - 1)
  put('C', 139, STREAM - 1)
  fill(LAST.from, LAST.end, STREAM, STREAM + 1, '}')
  put('Z', LAST.eel, STREAM + 1)
  fill(LAST.walk, LAST.end, WALK)
  fill(LAST.end - 4, COLS, WALK - 1)
  fill(LAST.end, COLS, WALK, ROWS - 1)
  pocket(LAST.end, STREAM, WALK)
  put('c', LAST.end - 3, WALK)
  fill(GATES[1], GATES[1] + 1, 0, WALK - 5)
  put('D', GATES[1], WALK - 2)
  put('F', 163, WALK - 2)
  return grid.map((row) => row.join(''))
}

/** The rows the test-room loader reads. */
export const LEVEL_ROWS = buildRows()

export const LEVEL_META = {
  id: 'test-4-2',
  name: 'THE SPILLWAY',
} as const
