// Test room "DESCENT" — the known-positive control for the camera lead being speed-independent.
//
// A grey-box descending route: four shelves, each two-to-three tiles lower and to the right of the
// last, with the goal on the low floor. The autopilot jumps at each lip, and every jump lands on a
// shelf below, so each arc is a long one. That is the shape the 1-4 variety work needs and the shape
// the speed-scaled camera lead used to break: on a slower body the lead shrank, and the landing fell
// a few pixels outside the no-lead view the toolkit measured, so the blind-jump check (E) flagged a
// jump the game itself showed.
//
// Pre-fix (speed-scaled lead, toolkit framing with no lead) this room produced two blind jumps — one
// 12 px and one 18 px past the view edge. With the speed-independent lead and the autopilot passing
// Pip's `vx`, `blindJumps` is empty and the room clears with 0 deaths. The room carries no Echo beat:
// every drop is inside a sprint jump's reach.

export const LEVEL_DESCENT_ROWS: readonly string[] = buildDescent()

/** 60 tiles wide, 14 rows — the standard test-room height. */
function buildDescent(): readonly string[] {
  const W = 60
  const H = 14
  const grid: string[][] = Array.from({ length: H }, () => Array.from({ length: W }, () => '.'))
  const fill = (row: number, from: number, to: number): void => {
    for (let col = from; col <= to; col++) grid[row][col] = '#'
  }
  fill(0, 0, W - 1)
  fill(13, 0, W - 1)
  for (let row = 0; row < H; row++) {
    grid[row][0] = '#'
    grid[row][W - 1] = '#'
  }
  // Four descending shelves, each lower and further right than the last.
  fill(4, 1, 12)
  fill(7, 13, 24)
  fill(10, 25, 38)
  fill(12, 39, W - 2)
  grid[3][2] = 'S'
  grid[11][W - 2] = 'F'
  return grid.map((row) => row.join(''))
}

export const LEVEL_META = { id: 'test-descent', name: 'DESCENT' } as const

export const LEVEL_ROWS = LEVEL_DESCENT_ROWS
