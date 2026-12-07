// Test room "ECHO GYM" — every Echo interaction side by side, loaded from `?level=test-echo-gym`.
//
// The Echo is the game's core verb and it had no gym: `test-props` is a piston-and-windmill room with
// no Echo at all, `test-echo-door` shows the switch and door but no platform, and `test-piston-gym`
// col 32 places one Echo across a stroke to prove the wiring. None of the three shows the nine
// interactions a level relies on together, so a full level or a narrow unit test hid every Echo defect
// — the piston fixes each passed a check while the mechanic still failed on 1-4. This room is the
// Echo's own gym, and `src/game/test-echo-gym.test.ts` drives every station through the real
// simulation step, never an Echo function in isolation.
//
//   station 1  col   6  place an Echo in mid-air and land on it — the core verb
//   station 2  col  18  ride an Echo while moving (today: NOT carried — the world-2 momentum gap)
//   station 3  col  30  the Echo expires under a standing Pip — the exact frame, no snap-back
//   station 4  col  42  the one-Echo cap — a second placement while one is alive is refused
//   station 5  col  55  an Echo above a piston stops the rod at the Echo's underside
//   station 6  col  66  an Echo holds a switch (the door at col 70) — the multi-frame press window
//   station 7  col  78  an Echo holds a door open (the door at col 82) — state follows its life, and
//                       the door cue fires
//   station 8  col  90  every Echo sound on the right event: place, expire, refuse
//   station 9  col 100  the 360-frame assist lifetime end to end
//
// One character per tile: '.' empty, '#' solid, 'S' spawn, 'F' goal, 'p' piston, 's' Echo switch,
// 'D' Echo door (bottom cell; the door is three tiles tall). The floor is rows 10-13, so the walkway
// is row 9 and every prop's feet sit on it.

const COLS = 108
const ROWS = 14
/** The walkway's row: the floor's top row is one below it. */
const WALK_ROW = 9
/** The row of the floor's top surface. */
const FLOOR_ROW = 10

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

  // The floor, and both edges closed full height. Every station is open sky above the walkway, so
  // nothing but the floor and the two named props is solid.
  fillSolid(grid, 0, COLS - 1, FLOOR_ROW, ROWS - 1)
  fillSolid(grid, 0, 0, 0, ROWS - 1)
  fillSolid(grid, COLS - 1, COLS - 1, 0, ROWS - 1)

  // Station 5 — the Echo-over-piston station. The rod is on the floor under open sky, so its stroke
  // is the full 48 px and only a placed Echo can narrow it.
  put(grid, ECHO_GYM_COLS.piston, WALK_ROW, 'p')

  // Station 6 — the switch/door pair: the plate sits one row above the walkway, and the door three
  // columns to its right (the door answers the nearest plate).
  put(grid, ECHO_GYM_COLS.switchA, WALK_ROW - 1, 's')
  put(grid, ECHO_GYM_COLS.doorA, WALK_ROW, 'D')

  // Station 7 — a second switch/door pair, so the door cue has its own station.
  put(grid, ECHO_GYM_COLS.switchB, WALK_ROW - 1, 's')
  put(grid, ECHO_GYM_COLS.doorB, WALK_ROW, 'D')

  put(grid, 1, WALK_ROW, 'S')
  put(grid, COLS - 2, WALK_ROW, 'F')

  return grid.map((row) => row.join(''))
}

/** The room's id and name. */
export const LEVEL_META = { id: 'test-echo-gym', name: 'ECHO GYM' } as const

/** The columns each station stands in, in reading order — the gym's own map for the tests. */
export const ECHO_GYM_COLS = {
  station1: 6,
  station2: 18,
  station3: 30,
  station4: 42,
  piston: 55,
  switchA: 66,
  doorA: 70,
  switchB: 78,
  doorB: 82,
  station8: 90,
  station9: 100,
} as const

/** The rows the test-room loader reads. */
export const LEVEL_ROWS = buildRows()
