// Test room "ASSEMBLY REQUIRED" — the plain layout of level 4-3. New in it are only the conveyor belt and the
// saw blade. Loaded from `?level=test-4-3`.
//
//   1. a belt over three dips. An Echo left in the air above it is pulled along, with Pip on it. Nothing can hurt.
//      The first coin hangs over the ride, out of a jump's reach.
//   2. a hanging plate beside a hatch: an Echo left from it lies on the belt, goes in under the hatch and is cut
//      by the saw behind it. Pip has to stay outside. The way on leads over the chamber's roof, down to a belt
//      that runs against him.
//   3. one saw in a low corridor: wait, and walk through while it is in.
//   4. a Chaser-Bot on a wide floor.
//   5. a piston and an Echo together: neither alone reaches the ledge. The floor before the piston and the
//      ledge's first tiles are belts that run back. The second coin hangs on the piston's other side.
//   6. a slot under a wall: the belt takes his Echo through it, he walks underneath. It comes to rest across a
//      shaft one tile wide, where he cannot leave one himself, and is his step up and out.
//   7. the saw rows. The belt pulls his Echo over a bed of blades where nobody walks.
//      a) one saw: the ride ends at a wall no jump gets up, with a tall blade on its edge. He waits on the Echo
//         until the blade is in, and hops up.
//      b) two saws on one Echo. The first blade begins a tile above the Echo, which slides under it; he hops the
//         blade and lands on a board behind it, as high as the blade. A post at the board's end holds him if he keeps running. The Echo
//         comes out below, he hops over the post onto it, and off it over the second, tall blade to the flag.
//         Who misses it leaves a fresh Echo in the air over the board and gets across from there. The third coin
//         hangs high over the board, for a jump while he waits there; small he needs the post for it.
//
// The rule behind it is the belt's pull (`spec/world-4-forces.md`): a belt carries an Echo that hangs up to four
// tiles above it. An Echo that lies on a belt lifts Pip four pixels only, and needs 47 frames to pass a blade that
// is in for 45. So in 7 it hangs, and the blades it has to pass begin above it.
//
// The bank before 7b lies a tile lower than its belt. A jump from it leaves the Echo at most 48 pixels over the
// belt, a tile below the first blade; from the belt's own height it would touch the blade at the top of the jump.
//
// The plates, the hatch and the wall over the slot are cargo that stands still. An Echo fits through the hatch and
// the slot only if it lies on the belt, and it does if Pip's feet are four pixels above it: out of a jump that is
// a single frame, from a plate it is every press.
//
// One character per tile: '.' empty, '#' solid, 'S' spawn, 'F' goal, 'C' checkpoint, 'i' sign, 'c' Relic Coin,
// '>' and '<' belts, 'z' saw blade, 'r' Chaser-Bot, 'p' piston, '=' a board to jump up through.
import type { CargoSpec } from '../../game/cargo.ts'

const COLS = 184
const ROWS = 34
/** The floor of steps 1, 2, 4 and 5. */
export const GROUND = 30
/** Step 2: the chamber's roof, and the columns of its hatch and its saw. */
export const CHAMBER_ROOF = GROUND - 3
export const HATCH_COL = 25
export const CHAMBER_SAW = [29, 30] as const
/** Step 3: the corridor's floor and its saw. */
export const CORRIDOR = GROUND - 3
export const CORRIDOR_SAW = [54, 55] as const
/** Step 5: the piston's left column, the wall behind it and the ledge on its top. */
export const PISTON_COL = 93
export const LEDGE_COL = 98
export const LEDGE = GROUND - 11
/** Step 6: the belt's row over the ledge, the wall with the slot, the shaft behind it, and the floor above. */
export const SLOT_BELT = LEDGE - 3
export const SLOT = [111, 112] as const
export const SHAFT = 113
export const SHAFT_TOP = LEDGE - 7
/** Step 7: the floor of the first row, and the bank at its end. */
export const ROW_A = 22
export const BANK_A = ROW_A - 6
/** The first bed of blades, and the column of the wall behind it. */
export const BED_A = [138, 145] as const
export const WALL_A = 146
/** The second row: its belt, which is the last bank's floor too, its bed, its two saws, the board and the last bank. */
export const ROW_B = BANK_A - 1
export const BELT_B = [154, 171] as const
export const BED_B = [156, 171] as const
export const SAWS_B = [160, 171] as const
export const BOARD = [161, 164] as const
export const BOARD_ROW = ROW_B - 5
/** The last bank stands a tile over the belt, so that he sees its floor from the board. */
export const LAST_BANK = 172
export const LAST_ROW = ROW_B - 1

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
  fill(1, 97, GROUND, ROWS - 1)
  put('S', 3, GROUND - 1)
  put('i', 5, GROUND - 1)
  fill(9, 32, GROUND, GROUND, '>')
  for (const col of [12, 14, 16]) fill(col, col, GROUND, GROUND + 1, '.')
  put('c', 16, GROUND - 8)

  // Step 2: the chamber. Its hatch is cargo.
  fill(HATCH_COL, 33, CHAMBER_ROOF)
  fill(33, 33, CHAMBER_ROOF, GROUND - 1)
  fill(CHAMBER_SAW[0], CHAMBER_SAW[1], GROUND - 2, GROUND - 1, 'z')
  fill(36, 43, GROUND, GROUND, '<')

  // Step 3: the corridor, closed above up to the top of the map.
  fill(44, 62, CORRIDOR, GROUND - 1)
  put('C', 47, CORRIDOR - 1)
  fill(51, 58, 0, CORRIDOR - 4)
  fill(CORRIDOR_SAW[0], CORRIDOR_SAW[1], CORRIDOR - 3, CORRIDOR - 1, 'z')

  // Step 4: a wide floor. The kerb keeps the bot from the piston.
  put('r', 75, GROUND - 1)
  fill(84, 84, GROUND - 1)

  // Step 5: the piston before the wall, and a coin on its other side.
  fill(86, 91, GROUND, GROUND, '<')
  put('p', PISTON_COL, GROUND - 1)
  // It hangs free: from a shelf there a sprint would reach the ledge without an Echo.
  put('c', 90, GROUND - 9)
  fill(LEDGE_COL, SHAFT, LEDGE, ROWS - 1)
  fill(LEDGE_COL, LEDGE_COL + 2, LEDGE, LEDGE, '<')
  // A lip he jumps up through: the ledge begins a tile before its wall, so an Echo has room there.
  put('=', LEDGE_COL - 1, LEDGE)
  put('C', 102, LEDGE - 1)

  // Step 6: a step up to the plate, the belt under the wall, the shaft and the floor at its top.
  fill(106, 107, LEDGE - 1)
  fill(110, SLOT[0], SLOT_BELT, SLOT_BELT, '>')
  put('#', SLOT[1], SLOT_BELT)
  fill(SLOT[0], SLOT[1], 0, SLOT_BELT - 2)
  fill(SHAFT + 1, 117, SHAFT_TOP, ROWS - 1)

  // Down again on belts, with nothing in the way.
  for (let i = 0; i < 4; i++) {
    fill(118 + 3 * i, 120 + 3 * i, SHAFT_TOP + 2 + 2 * i, ROWS - 1)
    fill(118 + 3 * i, 120 + 3 * i, SHAFT_TOP + 2 + 2 * i, SHAFT_TOP + 2 + 2 * i, '>')
  }
  fill(130, 145, ROW_A, ROWS - 1)

  // Step 7a: the belt into the blades, and the wall with the tall one.
  put('C', 133, ROW_A - 1)
  fill(136, 145, ROW_A, ROW_A, '>')
  fill(BED_A[0], BED_A[1], ROW_A - 2, ROW_A - 1, 'z')
  fill(WALL_A, 153, BANK_A, ROWS - 1)
  fill(WALL_A, WALL_A, BANK_A - 5, BANK_A - 1, 'z')

  // Step 7b: the belt a tile above the bank, the bed, the first saw with its board and post, and the second saw.
  put('C', 149, BANK_A - 1)
  fill(BELT_B[0], COLS - 2, ROW_B, ROWS - 1)
  fill(BELT_B[0], BELT_B[1], ROW_B, ROW_B, '>')
  fill(BED_B[0], BED_B[1], ROW_B - 1, ROW_B - 1, 'z')
  // The board is as high as the blade's top, five tiles over the belt: whoever steps into the bed while the blades
  // are in jumps four, and does not get up there.
  put('z', SAWS_B[0], BOARD_ROW)
  fill(BOARD[0], BOARD[1], BOARD_ROW, BOARD_ROW, '=')
  put('#', BOARD[1], BOARD_ROW - 1)
  put('c', BOARD[1] - 1, BOARD_ROW - 6)
  fill(SAWS_B[1], SAWS_B[1], ROW_B - 5, ROW_B - 1, 'z')
  fill(LAST_BANK, COLS - 2, LAST_ROW)
  put('F', 180, LAST_ROW - 1)
  return grid.map((row) => row.join(''))
}

/** The rows the test-room loader reads. */
export const LEVEL_ROWS = buildRows()

/** The plates of steps 2 and 6: their tops are an Echo's height over the belt. */
export const PLATE = { col: 21, cols: 2, row: GROUND - 0.25 } as const
export const SLOT_PLATE = { col: 110, cols: 1, row: SLOT_BELT - 0.25 } as const
const STILL = { axis: 'y', tiles: 0, speed: 1, holdF: 60 } as const
const CARGO: readonly CargoSpec[] = [
  { look: 'pallet', ...PLATE, rows: 1, path: STILL },
  { look: 'pallet', ...SLOT_PLATE, rows: 1, path: STILL },
  // The hatch and the wall over the slot end eight pixels over the belt: an Echo passes, Pip does not, in any size.
  { look: 'container', solid: true, col: HATCH_COL, row: CHAMBER_ROOF + 0.5, cols: 1, rows: 2, path: STILL },
  { look: 'container', solid: true, col: SLOT[0], row: SLOT_BELT - 1.5, cols: 2, rows: 1, path: STILL },
]

/** The room's id and name, its standing cargo and its sign. */
export const LEVEL_META = {
  id: 'test-4-3',
  name: 'ASSEMBLY REQUIRED',
  cargo: CARGO,
  hint: 'JUMP OVER THE BELT AND LEAVE AN ECHO: THE BELT TAKES IT ALONG, AND YOU ON IT',
} as const
