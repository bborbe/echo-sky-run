// Test room "ASSEMBLY REQUIRED" — the plain layout of level 4-3. New in it are only the conveyor belt and the
// saw blade. Loaded from `?level=test-4-3`.
//
//   1. a belt over three dips. An Echo left in the air above it is pulled along, with Pip on it. Nothing can hurt.
//      The first coin hangs over the ride, out of a jump's reach.
//   2. a belt that runs against him, up to a ledge.
//   3. one saw in the floor of a low corridor, the first of the level: wait, and walk through while it is in.
//   4. calm ground with a flag, from where he watches the piston at work.
//   5. a piston and an Echo together: neither alone reaches the ledge. The floor before the piston is a belt that runs
//      back; on the ledge nothing pushes him. The second coin hangs on the piston's other side.
//   5b. a belt feeds a draft: it takes the Echo sideways into wind that hangs in the air, and the wind lifts Echo and Pip
//      up to a bank no jump gets up. Who falls lands in a trough under the belt and goes back up through its first boards.
//   6. he jumps an obstacle, and his Echo slides on through it. A post stands on the belt and a block hangs over it, with
//      a slit between them that only the Echo fits through. He rides up to it on his Echo, hops onto the block and goes
//      through the window over it. Meanwhile the Echo comes out in the open on the other side and rests where the belt
//      ends: the step up to the exit, which nobody reaches without one. The third coin hangs over the exit and shows the
//      way. Nothing hurts. Who comes to the post on foot leaves his Echo there: it fits into the slit.
//   7. a ride and a saw. The belt is two plates over a wide, deep pit. The Echo carries him over them and rests at a wall
//      no jump gets up. A saw comes out of the wall's top: he waits on the Echo until it is in, and hops over its slot.
//
// The rule behind it is the belt's pull (`spec/world-4-forces.md`): a belt carries an Echo that hangs up to four
// tiles above it, and leaves it where the belt ends.
//
// The heights of 5b: the bank is nine tiles over the belt. The wind lifts an airborne Pip only a little, so from a sprint
// his feet end more than three tiles below it. An Echo left at walking height hangs in the belt's pull and with its front in the
// wind's lowest row; left lower it stays on the belt's end, under the wind.
//
// The heights of 6: a held jump leaves the Echo 48 to 60 pixels over the belt from its thirteenth frame on, so its top is
// at most 64.2 up. The post is 48 high and the block begins at 68: the Echo, four pixels thick, passes in between, and big
// Pip with his 26 never does, neither on it nor on foot. The block is cargo because no row of tiles begins at 68. Its
// top is at 100, two to three tiles above the Echo. A sprinter's jump rises 85 pixels, so neither the block nor the
// exit, 112 up, is reached from the belt. The wall over the window goes on for two tiles behind the block, so that
// nobody jumps from there to the exit: he bumps his head and comes down.
//
// One character per tile: '.' empty, '#' solid, 'S' spawn, 'F' goal, 'C' checkpoint, 'i' sign, 'c' Relic Coin,
// '>' and '<' belts, '^' an updraft, 'z' saw blade, 'p' piston, '=' a board to jump up through.

import type { CargoSpec } from '../../game/cargo.ts'
import type { HallWindow, TempestKit } from '../art-kit.ts'

const COLS = 155
const ROWS = 34
/** The floor of steps 1, 2, 4 and 5. */
export const GROUND = 30
/** Step 3: the corridor's floor and its saw. */
export const CORRIDOR = GROUND - 3
export const CORRIDOR_SAW = [42, 43] as const
/** Step 5: the piston's left column, the wall behind it and the ledge on its top. */
export const PISTON_COL = 69
export const LEDGE_COL = 74
export const LEDGE = GROUND - 11
/** Step 5b: the boards back up, the belt, the wind over its end, the bank beside it, and the wall he goes under. */
export const RETURN = [81, 82] as const
export const FEED_BELT = [83, 90] as const
export const DRAFT = { fromCol: 90, toCol: 93, fromRow: LEDGE - 11, toRow: LEDGE - 4 } as const
export const TROUGH_FLOOR = LEDGE + 3
export const DRAFT_BANK = [94, 98] as const
export const DRAFT_BANK_ROW = LEDGE - 9
export const BAFFLE = 101
/** Where the Echo belongs: over the belt's first plates, within its pull, and high enough for the wind's lowest row. */
export const FEED_SPOT = { col: 85, row: LEDGE - 3.5 } as const
/** Step 6: its belt, the post on it, the block over the post, the wall over the window, and the exit. */
export const LONE_BELT = [103, 109] as const
export const POST = 105
export const POST_TOP = LEDGE - 3
export const BLOCK = [105, 107] as const
/** The block's top, in rows: 100 pixels over the belt. */
export const BLOCK_ROW = LEDGE - 6.25
export const HANGING = [107, 109] as const
export const EXIT = 112
export const EXIT_ROW = LEDGE - 7
/** Step 7: the floor, the belt's plates with the pit below them, the wall at the end of the ride and the saw on its top. */
export const ROW_A = LEDGE
export const BELT_A = [131, 136] as const
export const HOLES_A = [133, 135] as const
export const WALL_A = 139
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
  // One tile deep: the text at the sign leaves their bottoms in view.
  for (const col of [12, 14, 16]) put('.', col, GROUND)
  put('c', 16, GROUND - 8)

  // Step 2: a belt that runs back.
  fill(24, 31, GROUND, GROUND, '<')

  // Step 3: the corridor, closed above up to the top of the map.
  fill(32, 50, CORRIDOR, GROUND - 1)
  put('C', 35, CORRIDOR - 1)
  fill(39, 46, 0, CORRIDOR - 4)
  fill(CORRIDOR_SAW[0], CORRIDOR_SAW[1], CORRIDOR - 2, CORRIDOR - 1, 'z')

  // Step 4: calm ground. The flag stands where the piston is in the picture.
  put('C', 60, GROUND - 1)

  // Step 5: the piston before the wall, and a coin on its other side.
  fill(62, 67, GROUND, GROUND, '<')
  put('p', PISTON_COL, GROUND - 1)
  // It hangs free: from a shelf there a sprint would reach the ledge without an Echo.
  put('c', 66, GROUND - 9)
  fill(LEDGE_COL, EXIT + 3, LEDGE, ROWS - 1)
  // A lip he jumps up through: the ledge begins a tile before its wall, so an Echo has room there.
  put('=', LEDGE_COL - 1, LEDGE)
  put('C', 102, LEDGE - 1)

  // Step 5b: a trough under the belt, the boards back up, the wind over the belt's end and the bank beside it.
  fill(RETURN[0], DRAFT.toCol, LEDGE, TROUGH_FLOOR - 1, '.')
  fill(RETURN[0], RETURN[1], LEDGE, LEDGE, '=')
  fill(RETURN[0], RETURN[1], TROUGH_FLOOR - 1, TROUGH_FLOOR - 1, '=')
  fill(FEED_BELT[0], FEED_BELT[1], LEDGE, LEDGE, '>')
  fill(DRAFT.fromCol, DRAFT.toCol, DRAFT.fromRow, DRAFT.toRow, '^')
  fill(DRAFT_BANK[0], DRAFT_BANK[1], DRAFT_BANK_ROW, LEDGE - 1)
  // Down behind the bank and out under the wall: nobody jumps from the bank past the slit's flag.
  fill(BAFFLE, BAFFLE, 0, LEDGE - 4)

  // Step 6: the belt with its post, the wall over the block, and the exit with room below it. The block is cargo.
  fill(LONE_BELT[0], LONE_BELT[1], LEDGE, LEDGE, '>')
  fill(POST, POST, POST_TOP, LEDGE - 1)
  fill(HANGING[0], HANGING[1], 0, LEDGE - 9)
  fill(EXIT, EXIT + 3, EXIT_ROW)
  fill(EXIT + 2, EXIT + 3, EXIT_ROW, LEDGE - 1)
  put('c', EXIT + 1, EXIT_ROW - 4)

  // Step 7: calm ground below the exit, longer than a sprinter's jump off it, with the flag where belt, wall and saw are all in the picture.
  fill(EXIT + 4, WALL_A - 1, ROW_A, ROWS - 1)
  put('C', 128, ROW_A - 1)
  fill(HOLES_A[0], HOLES_A[1], ROW_A, ROWS - 1, '.')
  fill(BELT_A[0], BELT_A[1], ROW_A, ROW_A, '>')
  for (const col of HOLES_A) put('.', col, ROW_A)
  fill(WALL_A, COLS - 2, BANK_A, ROWS - 1)
  fill(SAW_A[0], SAW_A[1], BANK_A - 2, BANK_A - 1, 'z')
  put('F', 149, BANK_A - 1)
  return grid.map((row) => row.join(''))
}

/** The rows the test-room loader reads. */
export const LEVEL_ROWS = buildRows()

/** Step 6's block. It never moves. */
const CARGO: readonly CargoSpec[] = [
  { look: 'container', solid: true, col: BLOCK[0], row: BLOCK_ROW, cols: 3, rows: 2, path: { axis: 'y', tiles: 0, speed: 1, holdF: 1 } },
]

/** Tall arched windows: their left edges, and the row, width and height they share. */
const arches = (cols: readonly number[], row: number, tiles: number, height: number): readonly HallWindow[] =>
  cols.map((col) => ({ col, row, tiles, height, arch: true }))

/** The halls of the works. Behind the block of step 6 and the saws the wall stays plain, so that nothing there looks like a part of them. */
const ART_KIT: TempestKit = {
  name: 'tempest-works',
  board: 'belt',
  horizon: { sink: 0.1 },
  echoSpots: [FEED_SPOT],
  halls: [
    {
      fromCol: 1, toCol: COLS - 2, fromRow: 0, toRow: ROWS - 1,
      pit: { fromCol: HOLES_A[0], toCol: HOLES_A[1], fromRow: ROW_A, toRow: ROWS - 1 },
      posts: [10.6, 21.6, 52.6, 72.6, 99.6, 117.6, 137.6],
      windows: [
        ...arches([3, 13.6, 24.4], 19, 5.4, 8.4),
        ...arches([54.6], 17, 5.4, 9.4),
        ...arches([62.8], 9, 5.4, 9.6),
        ...arches([75], 7.6, 4.8, 8),
        ...arches([111.4], 0.6, 4.4, 5.4),
        ...arches([122.4], 5.4, 5.6, 9.6),
        ...arches([144], 2.4, 5.4, 8),
      ],
    },
  ],
  decor: [
    { kind: 'walllamp', col: 10.6, row: 23 },
    { kind: 'walllamp', col: 21.6, row: 23 },
    { kind: 'gauge', col: 56.6, floorRow: GROUND, height: 24 },
    { kind: 'walllamp', col: 117.6, row: 12.4 },
    { kind: 'gauge', col: 146.4, floorRow: BANK_A, height: 24 },
  ],
}

/** The room's id, name, sign, look and music. */
export const LEVEL_META = {
  id: 'test-4-3',
  name: 'ASSEMBLY REQUIRED',
  hint: 'JUMP OVER THE BELT AND LEAVE AN ECHO: THE BELT TAKES IT ALONG, AND YOU ON IT',
  cargo: CARGO,
  artKit: ART_KIT,
  music: 'world-4',
} as const
