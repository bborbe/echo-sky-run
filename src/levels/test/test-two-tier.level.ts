// Test room "TWO TIER" — the known-positive control for the autopilot's ahead-checks being
// height-aware.
//
// A flat floor with a one-way catwalk four tiles above it, and a Gear-Goomba walking the catwalk.
// The floor route to the goal is clear, but the enemy on the catwalk is in the floor run's forward
// view at the same x. `enemyAhead` used to read x only, so the autopilot jumped at it, landed on the
// catwalk, and died on the very enemy it was trying to avoid. With the check bounded to Pip's lane a
// ground walker four tiles up is overhead, not ahead: the floor run passes underneath and finishes.
//
// Pre-fix this room died at frame 126 on the catwalk enemy; with the height-aware check it clears
// with 0 deaths and 0 blind jumps. A Gust-Wing is deliberately not used here: its vertical path can
// descend into the lane, so it is not overhead in the same way (see `enemyAhead`).

export const LEVEL_TWO_TIER_ROWS: readonly string[] = buildTwoTier()

/** 60 tiles wide, 14 rows — the standard test-room height. */
function buildTwoTier(): readonly string[] {
  const W = 60
  const H = 14
  const grid: string[][] = Array.from({ length: H }, () => Array.from({ length: W }, () => '.'))
  const fill = (row: number, from: number, to: number, ch = '#'): void => {
    for (let col = from; col <= to; col++) grid[row][col] = ch
  }
  fill(0, 0, W - 1)
  fill(13, 0, W - 1)
  for (let row = 0; row < H; row++) {
    grid[row][0] = '#'
    grid[row][W - 1] = '#'
  }
  // The floor, with the spawn, a checkpoint under the catwalk and the goal on it. The checkpoint is
  // the SC2 observable's "checkpoint route": the floor run passes it and still finishes.
  fill(10, 1, W - 2)
  grid[9][2] = 'S'
  grid[9][20] = 'C'
  grid[9][W - 2] = 'F'
  // A one-way catwalk four tiles above the floor, with a walker standing on it (feet on row 6's top
  // edge, so the enemy cell is row 5).
  fill(6, 14, 34, '=')
  grid[5][24] = 'g'
  return grid.map((row) => row.join(''))
}

export const LEVEL_META = { id: 'test-two-tier', name: 'TWO TIER' } as const

export const LEVEL_ROWS = LEVEL_TWO_TIER_ROWS
