// Test room "PISTON GYM" — every piston interaction side by side, loaded from `?level=test-piston-gym`.
//
// The room exists because six piston fixes each passed a narrow check while the mechanic still failed
// in 1-4: a full level hides a defect behind the one interaction its layout happens to use, and a unit
// test asserts one function's return value. Each column below is one interaction, left to right, and
// `src/game/piston-gym.test.ts` drives the same column through the real simulation step — never a
// prop function in isolation.
//
//   col  4  walk under a retracted piston: its head rests 48 px above the walkway
//   col  9  crushed by an extending piston, pinned against the row-6 ceiling
//   col 14  stand on the head and ride the whole 120-frame cycle, open sky above
//   col 17  ride up into a row-3 ceiling — the crush from below
//   col 22  touch its side: blocked on the retract half, walk-through at rest
//   col 27  an enemy walker crosses the crush corridor (the walker spawns at col 29)
//   col 32  the Echo ghost's one-way top crosses the stroke
//   col 37  the ceiling piston, measured across all 120 phases (Small and Super)
//   col 41  the open-floor piston, the same timing
//   col 43  a descending rod over a standing Pip — no teleport onto its head
//   col 47  two adjacent rods, flush at 47 and 49, both in phase
//   col 52  a staggered pair: 'p' (phase 0) at 52, 'q' (phase 60) at 54
//   col 57  a one-way ledge inside the stroke, and Pip standing on it — the rod scoops him (D6)
//   col 60  a checkpoint beside a rod, for the respawn-state station
//   col 66  a descending head, elevated so its rest sits clear of a standing Pip: a jump into the
//           underside is stopped and dropped, never crushed (D5 underside stop)
//   col 69  a rising head at the same height: the underside is passable, so a jump goes inside it
//           (D5 negative control — the stop must not be direction-blind)
//   col 72  a head resting on the floor: a descent with Pip standing under it squashes him against
//           the floor and kills (D5 floor crush)
//
// One character per tile: '.' empty, '#' solid, '=' one-way, 'S' spawn, 'F' goal, 'C' checkpoint,
// 'p' piston, 'P'/'q'/'Q' the same piston starting a quarter/half/three-quarter cycle later,
// 'g' Gear-Goomba. The floor is rows 10-13, so the walkway is row 9 and every prop's feet sit on it.

const COLS = 80
const ROWS = 14
/** The walkway's row: the floor's top row is one below it. */
const WALK_ROW = 9

function blank(): string[][] {
  return Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => '.'))
}

function put(grid: string[][], col: number, row: number, ch: string): void {
  grid[row][col] = ch
}

function fillSolid(grid: string[][], firstCol: number, lastCol: number, firstRow: number, lastRow: number): void {
  for (let row = firstRow; row <= lastRow; row++) {
    for (let col = firstCol; col <= lastCol; col++) grid[row][col] = '#'
  }
}

function buildRows(): readonly string[] {
  const grid = blank()

  // The floor, and both edges closed full height.
  fillSolid(grid, 0, COLS - 1, WALK_ROW + 1, ROWS - 1)
  fillSolid(grid, 0, 0, 0, ROWS - 1)
  fillSolid(grid, COLS - 1, COLS - 1, 0, ROWS - 1)

  // 1 — a piston whose retracted head hangs well above the walkway.
  put(grid, 4, 6, 'p')

  // 2 — the crush column: a rod on the floor under a row-6 ceiling. The head's stroke is clipped to
  // the 16 px between its rest top and that ceiling, so it pins Pip instead of passing through.
  put(grid, 9, WALK_ROW, 'p')
  fillSolid(grid, 8, 10, 6, 6)

  // 3 — the ride, under open sky: the full 48 px stroke, nothing to clip it.
  put(grid, 14, 7, 'p')

  // 4 — the ride into a ceiling: the same rod height, a row-3 ceiling 32 px above its rest top, so the
  // rider meets it halfway through the stroke and the rod still has travel left to crush him.
  put(grid, 17, 7, 'p')
  fillSolid(grid, 16, 18, 3, 3)

  // 5 — the side: a floor rod with no ceiling, so it blocks only on the retract half.
  put(grid, 22, WALK_ROW, 'p')

  // 6 — the enemy: the walker spawns two tiles right of the crush column and walks into it.
  put(grid, 27, WALK_ROW, 'p')
  fillSolid(grid, 26, 28, 6, 6)
  put(grid, 29, WALK_ROW, 'g')

  // 7 — the Echo: an open rod whose stroke the test crosses with a placed Echo platform.
  put(grid, 32, 7, 'p')

  // 8 — the timing pair: a ceiling rod and an open rod, measured across all 120 phases.
  put(grid, 37, WALK_ROW, 'p')
  fillSolid(grid, 36, 38, 6, 6)
  put(grid, 41, WALK_ROW, 'p')

  // 9 — the descending rod: open sky, so the retract half brings the solid body down over Pip.
  put(grid, 43, WALK_ROW, 'p')

  // 10 — adjacent rods: two machines flush at 47 and 49, both in phase. Their boxes touch at 784 and
  // never overlap, so a rider on one is carried by that one only.
  put(grid, 47, WALK_ROW, 'p')
  put(grid, 49, WALK_ROW, 'p')

  // 11 — phase offsets: the same rod a half cycle apart. At frame 0 the first is at rest and the second
  // at full reach, and every later frame keeps the 60-frame offset.
  put(grid, 52, WALK_ROW, 'p')
  put(grid, 54, WALK_ROW, 'q')

  // 12 — a one-way ledge inside the stroke: the rod passes the ledge (a one-way tile does not clip the
  // stroke), and a Pip standing on the ledge is scooped onto the head as it rises through his feet.
  put(grid, 57, WALK_ROW, 'p')
  put(grid, 56, 7, '=')
  put(grid, 57, 7, '=')
  put(grid, 58, 7, '=')

  // 13 — the respawn station: a checkpoint beside a rod, so a death can prove the piston clock does
  // not reset (the rod's own state is a function of the frame, and `respawnPlayer` leaves `frames`).
  put(grid, 60, WALK_ROW, 'C')
  put(grid, 61, WALK_ROW, 'p')

  // 14 — the descending underside stop (D5): an elevated rod (row 7) whose rest box clears the floor,
  // so a Pip who jumps into its underside is stopped and dropped, not squashed. Open sky above.
  put(grid, 66, 7, 'p')

  // 15 — the rising pass-through (D5 negative control): the same elevated rod, jumped into while it
  // rises. The underside is passable then, so Pip gets inside the head; the stop above must not leak
  // into this direction.
  put(grid, 69, 7, 'p')

  // 16 — the floor crush (D5): a rod whose rest box sits on the floor, so a descent with Pip standing
  // under it presses him into the floor. This is the "piston goes to the floor and squishes me" case.
  put(grid, 72, WALK_ROW, 'p')

  put(grid, 1, WALK_ROW, 'S')
  put(grid, COLS - 2, WALK_ROW, 'F')

  return grid.map((row) => row.join(''))
}

/** The room's id and name. */
export const LEVEL_META = { id: 'test-piston-gym', name: 'PISTON GYM' } as const

/** The rows the test-room loader reads. */
export const LEVEL_ROWS = buildRows()
