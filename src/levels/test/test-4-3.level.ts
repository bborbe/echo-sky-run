// Test room "ASSEMBLY REQUIRED" — the plain layout of level 4-3. New in it are only the conveyor belt and the
// saw blade. Loaded from `?level=test-4-3`.
//
//   1. a belt over three dips. An Echo left in the air above it is pulled along, with Pip on it. Nothing can hurt.
//      The first coin hangs over the ride, out of a jump's reach.
//   2. a belt that runs against him, up to a ledge.
//   3. one saw in a low corridor, the first of the level: wait, and walk through while it is in.
//   4. a Chaser-Bot on a wide floor.
//   5. a piston and an Echo together: neither alone reaches the ledge. The floor before the piston and the
//      ledge's first tiles are belts that run back. The second coin hangs on the piston's other side.
//   6. the Echo goes on alone. A belt runs in under a hanging wall, and a row of blades hangs in the passage. The
//      Echo he leaves over the belt slides on between the blades and the wall, where he would hit his head; he
//      walks below, under the blades. It comes to rest across a shaft one tile wide, too narrow to leave one
//      himself, and is his step up and out. He sees all of it from the flag. The blades keep him from walking
//      through without an Echo; they are three tiles long, because two let a sprinter over them while they are in.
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
// Why the passage of 6 is five tiles high: a jump leaves the Echo up to 64.2 pixels over the belt, a hair above four
// tiles, so under a lower wall the top of the jump would be the one wrong moment. Super, as the flag makes him, he
// does not fit between the Echo and the wall, but for the first and the last frame of the press; small he does. The
// blades and the lip before them hang 32 to 48 pixels up. Pip walks below them in any size. The lip stops an Echo
// left too low before the blades, so that a wrong press costs him nothing but the time, and he stays Super.
//
// One character per tile: '.' empty, '#' solid, 'S' spawn, 'F' goal, 'C' checkpoint, 'i' sign, 'c' Relic Coin,
// '>' and '<' belts, 'z' saw blade, 'r' Chaser-Bot, 'p' piston, '=' a board to jump up through.

const COLS = 177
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
/** Step 6: its belt, the hanging wall over the belt's end with the blades below it, the shaft and the floor above. */
export const LONE_BELT = [94, 100] as const
export const PASSAGE = [97, 100] as const
export const PASSAGE_ROOF = LEDGE - 6
export const PASSAGE_SAWS = LEDGE - 3
export const SHAFT = 101
export const SHAFT_TOP = LEDGE - 7
/** Step 7: the floor of the first row, and the bank at its end. */
export const ROW_A = 22
export const BANK_A = ROW_A - 6
/** The first bed of blades, and the column of the wall behind it. */
export const BED_A = [131, 138] as const
export const WALL_A = 139
/** The second row: its belt, which is the last bank's floor too, its bed, its two saws, the board and the last bank. */
export const ROW_B = BANK_A - 1
export const BELT_B = [147, 164] as const
export const BED_B = [149, 164] as const
export const SAWS_B = [153, 164] as const
export const BOARD = [154, 157] as const
export const BOARD_ROW = ROW_B - 5
/** The last bank stands a tile over the belt, so that he sees its floor from the board. */
export const LAST_BANK = 165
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
  fill(CORRIDOR_SAW[0], CORRIDOR_SAW[1], CORRIDOR - 3, CORRIDOR - 1, 'z')

  // Step 4: a wide floor. The kerb keeps the bot from the piston.
  put('r', 63, GROUND - 1)
  fill(72, 72, GROUND - 1)

  // Step 5: the piston before the wall, and a coin on its other side.
  fill(74, 79, GROUND, GROUND, '<')
  put('p', PISTON_COL, GROUND - 1)
  // It hangs free: from a shelf there a sprint would reach the ledge without an Echo.
  put('c', 78, GROUND - 9)
  fill(LEDGE_COL, SHAFT, LEDGE, ROWS - 1)
  fill(LEDGE_COL, LEDGE_COL + 2, LEDGE, LEDGE, '<')
  // A lip he jumps up through: the ledge begins a tile before its wall, so an Echo has room there.
  put('=', LEDGE_COL - 1, LEDGE)
  put('C', 90, LEDGE - 1)

  // Step 6: the belt under the hanging wall (it begins a tile behind the lip, so that he can leave the Echo further
  // on and the ride is shorter), the blades in the passage, the shaft and the floor at its top.
  fill(LONE_BELT[0], LONE_BELT[1], LEDGE, LEDGE, '>')
  fill(PASSAGE[0] + 1, PASSAGE[1], 0, PASSAGE_ROOF)
  fill(PASSAGE[0] + 1, PASSAGE[1], PASSAGE_SAWS, PASSAGE_SAWS, 'z')
  // The lip: an Echo left too low bumps into it with Pip on it, and he does not ride into the blades.
  put('#', PASSAGE[0], PASSAGE_SAWS)
  fill(SHAFT + 1, 105, SHAFT_TOP, ROWS - 1)

  // Down again on belts, with nothing in the way.
  for (let i = 0; i < 4; i++) {
    fill(106 + 3 * i, 108 + 3 * i, SHAFT_TOP + 2 + 2 * i, ROWS - 1)
    fill(106 + 3 * i, 108 + 3 * i, SHAFT_TOP + 2 + 2 * i, SHAFT_TOP + 2 + 2 * i, '>')
  }

  // Step 7a: calm ground, with the flag where bed, wall and tall blade are all in the picture, the belt into the blades, and the wall with the tall one.
  fill(118, 138, ROW_A, ROWS - 1)
  put('C', 126, ROW_A - 1)
  fill(129, 138, ROW_A, ROW_A, '>')
  fill(BED_A[0], BED_A[1], ROW_A - 2, ROW_A - 1, 'z')
  fill(WALL_A, BELT_B[0] - 1, BANK_A, ROWS - 1)
  fill(WALL_A, WALL_A, BANK_A - 5, BANK_A - 1, 'z')

  // Step 7b: the belt a tile above the bank, the bed, the first saw with its board and post, and the second saw.
  put('C', 142, BANK_A - 1)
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
  put('F', 173, LAST_ROW - 1)
  return grid.map((row) => row.join(''))
}

/** The rows the test-room loader reads. */
export const LEVEL_ROWS = buildRows()

/** The room's id and name, and its sign. */
export const LEVEL_META = {
  id: 'test-4-3',
  name: 'ASSEMBLY REQUIRED',
  hint: 'JUMP OVER THE BELT AND LEAVE AN ECHO: THE BELT TAKES IT ALONG, AND YOU ON IT',
} as const
