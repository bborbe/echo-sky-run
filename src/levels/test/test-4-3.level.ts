// Test room "ASSEMBLY REQUIRED" — the plain layout of level 4-3. New in it are only the conveyor belt and the
// saw blade. Loaded from `?level=test-4-3`.
//
//   1. a belt over three dips. An Echo left in the air above it is pulled along, with Pip on it. Nothing can hurt.
//      The first coin hangs over the ride, out of a jump's reach.
//   2. a belt that runs against him, up to a ledge.
//   3. one saw in the floor of a low corridor, the first of the level: wait, and walk through while it is in.
//   4. a Chaser-Bot on a wide floor.
//   5. a piston and an Echo together: neither alone reaches the ledge. The floor before the piston and the
//      ledge's first tiles are belts that run back. The second coin hangs on the piston's other side.
//   6. he jumps an obstacle, and his Echo slides on below it. A wall hangs over the belt, with a window in it. Its sill
//      is a block at the height of his body: he rides up to it on his Echo, hops onto it and goes through the window.
//      Meanwhile the Echo passes below, comes out in the open on the other side and rests where the belt ends: the
//      step up to the exit, which nobody reaches without one. The third coin hangs over the exit and shows the way.
//      Nothing hurts. Who falls is carried to the belt's end, where he can leave a fresh Echo and go up from it.
//   7. a ride and a saw. The belt has two holes over a pit. The Echo carries him over them and rests at a wall no jump
//      gets up. A saw comes out of the wall's top: he waits on the Echo until it is in, and hops over its slot.
//
// The rule behind it is the belt's pull (`spec/world-4-forces.md`): a belt carries an Echo that hangs up to four
// tiles above it, and leaves it where the belt ends.
//
// The heights of 6: a held jump leaves the Echo up to 60 pixels over the belt, so its top is at most 64 up. The block
// begins at 80 and ends at 96: Super he does not fit under it on an Echo from the ordinary part of a jump, and its top
// is two to three tiles above the Echo. A sprinter's jump rises 85 pixels, so neither the block nor the exit, 96 and
// 112 up, is reached from the belt. The wall over the window goes on for two tiles behind the block, so that nobody
// jumps from there to the exit: he bumps his head and comes down.
//
// The run-up of 6: five tiles of belt before the block. The belt adds its speed to a jump from it, and whoever took off
// closer was under the block before his head was high enough to meet it, and rode through below.
//
// One character per tile: '.' empty, '#' solid, 'S' spawn, 'F' goal, 'C' checkpoint, 'i' sign, 'c' Relic Coin,
// '>' and '<' belts, 'z' saw blade, 'r' Chaser-Bot, 'p' piston, '=' a board to jump up through.

import type { HallWindow, TempestKit } from '../art-kit.ts'

const COLS = 152
const ROWS = 34
/** The floor of steps 1, 2, 4 and 5. */
export const GROUND = 30
/** Step 3: the corridor's floor and its saw. */
export const CORRIDOR = GROUND - 3
export const CORRIDOR_SAW = [42, 43] as const
/** Step 5: the piston's left column, the wall behind it and the ledge on its top. */
export const PISTON_COL = 81
export const LEDGE_COL = 86
export const LEDGE = GROUND - 11
/** Step 6: its belt, the block, the wall that hangs over it with the window between, and the exit. */
export const LONE_BELT = [91, 100] as const
export const BLOCK = [96, 98] as const
export const BLOCK_ROW = LEDGE - 6
export const HANGING = [98, 100] as const
export const EXIT = 103
export const EXIT_ROW = LEDGE - 7
/** Step 7: the floor, the belt with its holes, the wall at the end of the ride and the saw on its top. */
export const ROW_A = 22
export const BELT_A = [129, 133] as const
export const HOLES_A = [130, 132] as const
export const WALL_A = 136
export const BANK_A = ROW_A - 6
export const SAW_A = [WALL_A, WALL_A + 1] as const

function buildRows(): readonly string[] {
  const grid = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => '.'))
  const fill = (fromCol: number, toCol: number, fromRow: number, toRow = fromRow, ch = '#'): void => {
    for (let row = fromRow; row <= toRow; row++) for (let col = fromCol; col <= toCol; col++) grid[row][col] = ch
  }
  const put = (ch: string, col: number, row: number): void => {
    grid[row][col] = ch
  }
  fill(0, 0, 0, ROWS - 1)
  fill(COLS - 1, COLS - 1, 0, ROWS - 1)

  // Step 1: a belt with three dips.
  fill(1, LEDGE_COL - 1, GROUND, ROWS - 1)
  put('S', 3, GROUND - 1)
  put('i', 5, GROUND - 1)
  fill(9, 19, GROUND, GROUND, '>')
  for (const col of [12, 14, 16]) fill(col, col, GROUND, GROUND + 1, '.')
  put('c', 16, GROUND - 8)

  // Step 2: a belt that runs back.
  fill(24, 31, GROUND, GROUND, '<')

  // Step 3: the corridor, closed above up to the top of the map.
  fill(32, 50, CORRIDOR, GROUND - 1)
  put('C', 35, CORRIDOR - 1)
  fill(39, 46, 0, CORRIDOR - 4)
  fill(CORRIDOR_SAW[0], CORRIDOR_SAW[1], CORRIDOR - 2, CORRIDOR - 1, 'z')

  // Step 4: a wide floor. The kerb keeps the bot from the piston.
  put('r', 63, GROUND - 1)
  fill(72, 72, GROUND - 1)

  // Step 5: the piston before the wall, and a coin on its other side.
  fill(74, 79, GROUND, GROUND, '<')
  put('p', PISTON_COL, GROUND - 1)
  // It hangs free: from a shelf there a sprint would reach the ledge without an Echo.
  put('c', 78, GROUND - 9)
  fill(LEDGE_COL, 105, LEDGE, ROWS - 1)
  fill(LEDGE_COL, LEDGE_COL + 2, LEDGE, LEDGE, '<')
  // A lip he jumps up through: the ledge begins a tile before its wall, so an Echo has room there.
  put('=', LEDGE_COL - 1, LEDGE)
  put('C', 90, LEDGE - 1)

  // Step 6: the belt, the block, the wall over it, and the exit with room below it.
  fill(LONE_BELT[0], LONE_BELT[1], LEDGE, LEDGE, '>')
  fill(BLOCK[0], BLOCK[1], BLOCK_ROW)
  fill(HANGING[0], HANGING[1], 0, BLOCK_ROW - 3)
  fill(EXIT, 105, EXIT_ROW)
  fill(105, 105, EXIT_ROW, ROWS - 1)
  put('c', EXIT, EXIT_ROW - 4)

  // Down again on belts, with nothing in the way.
  for (let i = 0; i < 4; i++) {
    fill(106 + 3 * i, 108 + 3 * i, EXIT_ROW + 2 + 2 * i, ROWS - 1)
    fill(106 + 3 * i, 108 + 3 * i, EXIT_ROW + 2 + 2 * i, EXIT_ROW + 2 + 2 * i, '>')
  }

  // Step 7: calm ground, with the flag where belt, wall and saw are all in the picture.
  fill(118, WALL_A - 1, ROW_A, ROWS - 1)
  put('C', 126, ROW_A - 1)
  fill(BELT_A[0], BELT_A[1], ROW_A, ROW_A, '>')
  for (const col of HOLES_A) fill(col, col, ROW_A, ROWS - 1, '.')
  fill(WALL_A, COLS - 2, BANK_A, ROWS - 1)
  fill(SAW_A[0], SAW_A[1], BANK_A - 2, BANK_A - 1, 'z')
  put('F', 146, BANK_A - 1)
  return grid.map((row) => row.join(''))
}

/** The rows the test-room loader reads. */
export const LEVEL_ROWS = buildRows()

/** Tall arched windows: their left edges, and the row, width and height they share. */
const arches = (cols: readonly number[], row: number, tiles: number, height: number): readonly HallWindow[] =>
  cols.map((col) => ({ col, row, tiles, height, arch: true }))

/** The halls of the works. Behind the block of step 6 and the saws the wall stays plain, so that nothing there looks like a part of them. */
const ART_KIT: TempestKit = {
  name: 'tempest-works',
  board: 'belt',
  horizon: { sink: 0.1 },
  halls: [
    {
      fromCol: 1, toCol: COLS - 2, fromRow: 0, toRow: ROWS - 1,
      pit: { fromCol: HOLES_A[0], toCol: HOLES_A[1], fromRow: ROW_A, toRow: ROWS - 1 },
      posts: [10.6, 21.6, 52.6, 62.6, 72.6, 116.6, 127.6],
      windows: [
        ...arches([3, 13.6, 24.4], 19, 5.4, 8.4),
        ...arches([54.6, 64.6], 19, 5.4, 8.4),
        ...arches([74.6], 9, 5.4, 11),
        ...arches([87.6], 7.6, 4.8, 8),
        ...arches([107.4], 5.6, 5, 8.6),
        ...arches([119.4], 9.4, 5.6, 9.6),
        ...arches([141], 5.4, 5.4, 8),
      ],
    },
  ],
  decor: [
    { kind: 'walllamp', col: 10.6, row: 23 },
    { kind: 'walllamp', col: 21.6, row: 23 },
    { kind: 'walllamp', col: 62.6, row: 23 },
    { kind: 'gauge', col: 73.4, floorRow: GROUND, height: 24 },
    { kind: 'walllamp', col: 116.6, row: 15.4 },
    { kind: 'gauge', col: 143.4, floorRow: BANK_A, height: 24 },
  ],
}

/** The room's id, name, sign, look and music. */
export const LEVEL_META = {
  id: 'test-4-3',
  name: 'ASSEMBLY REQUIRED',
  hint: 'JUMP OVER THE BELT AND LEAVE AN ECHO: THE BELT TAKES IT ALONG, AND YOU ON IT',
  artKit: ART_KIT,
  music: 'world-4',
} as const
