// Test room "ASSEMBLY REQUIRED" — the plain layout of level 4-3. New in it are only the conveyor belt and the
// saw blade. Loaded from `?level=test-4-3`.
//
//   1. a belt. A hanging plate beside its start holds Pip still; an Echo left from it lies on the belt and
//      travels off with him, over three dips. The first coin hangs over the belt, out of a jump's reach.
//   2. the belt goes on under a hatch into a glass chamber with a saw. Pip has to stay outside; his Echo goes
//      in and is cut. The way on leads over the chamber's roof, down to a belt that runs against him.
//   3. one saw in a low corridor: wait, and walk through while it is in.
//   4. a Chaser-Bot on a wide floor.
//   5. a piston and an Echo together: neither alone reaches the ledge. The floor before the piston and the
//      ledge's first tiles are belts that run back. The second coin hangs on the piston's other side.
//   6. a slot under a wall: the belt takes his Echo through it, he walks underneath. It comes to rest across a
//      shaft one tile wide, where he cannot leave one himself, and is his step up and out.
//   7. the saw rows. Both end at a wall no jump gets up, with a tall blade on its edge.
//      a) a belt runs into a bed of blades. Pip leaves his Echo in the air over them. It stays where it is; he
//         waits on it until the tall blade is in, and hops up.
//      b) the bed is twice as wide. He rides the Echo over it on the fan, and hops the tall blade from its top.
//         The third coin hangs over the middle of the ride: a hop, and down on the travelling Echo.
//
// Why Pip never needs to ride an Echo on a belt: a belt takes an Echo along only while the Echo lies on it, and
// then Pip stands four pixels higher than on the belt itself. Whatever he can hop from there he can hop on foot,
// too. An Echo also needs 47 frames to pass a blade one tile wide and the blade is in for 45, so no Echo comes
// through a saw. What gets him over a saw row is an Echo in the air; only a fan moves that one.
//
// The plate and the hatch are cargo that stands still, because an Echo lands on a belt only if Pip's feet are
// four pixels above it. Out of a jump that is a single frame. From the plate it is every press.
//
// One character per tile: '.' empty, '#' solid, 'S' spawn, 'F' goal, 'C' checkpoint, 'i' sign, 'c' Relic Coin,
// '>' and '<' belts, 'z' saw blade, 'r' Chaser-Bot, 'p' piston, 'E' fan that starts to the right,
// '=' a board to jump up through.
import type { CargoSpec } from '../../game/cargo.ts'

const COLS = 175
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
/** Step 7: the floor of the first row, and the banks at the end of both. */
export const ROW_A = 22
export const BANK_A = ROW_A - 6
export const BANK_B = BANK_A - 6
/** The first bed of blades, and the column of the wall behind it. */
export const BED_A = [141, 145] as const
export const WALL_A = 146
/** The second bed, below the bank, and its wall. */
export const BED_B = [154, 163] as const
export const WALL_B = 164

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

  // Step 1: a step up, the plate behind it, and the belt with three dips.
  fill(1, 97, GROUND, ROWS - 1)
  put('S', 3, GROUND - 1)
  put('i', 4, GROUND - 1)
  // Only a thin board beside the plate: an Echo left at the plate's end would stick in a block there.
  fill(6, 7, GROUND - 1)
  put('=', 8, GROUND - 1)
  fill(9, 32, GROUND, GROUND, '>')
  for (const col of [14, 16, 18]) fill(col, col, GROUND, GROUND + 1, '.')
  put('c', 21, GROUND - 8)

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

  // Step 7b: the wide bed, with a belt under it that runs back to the bank.
  put('C', 149, BANK_A - 1)
  fill(BED_B[0], BED_B[1], BANK_A + 2, ROWS - 1)
  fill(BED_B[0], BED_B[1], BANK_A + 2, BANK_A + 2, '<')
  fill(BED_B[0], BED_B[1], BANK_A, BANK_A + 1, 'z')
  // The fan's air ends before the ride does: there the Echo comes to rest, and is not blown back.
  fill(152, 159, BANK_A - 6, BANK_A - 1, 'E')
  fill(WALL_B, COLS - 2, BANK_B, ROWS - 1)
  fill(WALL_B, WALL_B, BANK_B - 5, BANK_B - 1, 'z')
  put('c', 158, BANK_A - 8)
  put('F', 170, BANK_B - 1)
  return grid.map((row) => row.join(''))
}

/** The rows the test-room loader reads. */
export const LEVEL_ROWS = buildRows()

/** The plates of steps 1 and 6: their tops are an Echo's height over the belt. */
export const PLATE = { col: 9, cols: 3, row: GROUND - 0.25 } as const
export const SLOT_PLATE = { col: 110, cols: 1, row: SLOT_BELT - 0.25 } as const
const STILL = { axis: 'y', tiles: 0, speed: 1, holdF: 60 } as const
const CARGO: readonly CargoSpec[] = [
  { look: 'pallet', ...PLATE, rows: 1, path: STILL },
  { look: 'pallet', ...SLOT_PLATE, rows: 1, path: STILL },
  // The hatch and the wall over the slot end eight pixels over the belt: an Echo passes, Pip does not, in any size.
  { look: 'container', solid: true, col: HATCH_COL, row: CHAMBER_ROOF + 0.5, cols: 1, rows: 2, path: STILL },
  { look: 'container', solid: true, col: SLOT[0], row: SLOT_BELT - 1.5, cols: 2, rows: 1, path: STILL },
]

/** The room's id and name, its two pieces of standing cargo and its sign. */
export const LEVEL_META = {
  id: 'test-4-3',
  name: 'ASSEMBLY REQUIRED',
  cargo: CARGO,
  hint: 'STAND ON THE PLATE AND LEAVE AN ECHO: THE BELT TAKES IT ALONG',
} as const
