// Level 1-3 "ROOFTOP RUSE", layout A: through the town, left to right.
//
// What the player sees: a town of red roofs in the morning. On a roof stands a glasshouse with a
// Chaser-Bot shut in behind its low wall. The bot runs wherever Pip goes.
// What he learns there: the glasshouse is five up, so he leaves an Echo in front of it and springs onto
// the glass. He walks on, and for the first time the bot does not: it stands staring at the Echo.
// The moment: the only way on leads under the clock tower and up through a hatch into a walled
// courtyard, and a second bot runs about in that court. It always stands right over Pip's head, so
// whoever climbs through the hatch climbs into it. He leaves his Echo in the cellar at the far end; the
// bot rushes there and stays, and Pip slips back, up through the hatch and over balcony and awnings to
// the high roofs, with the bot running below him from wall to wall.
// What he fails: under the hatch the bot cannot come down to him, so he may try and think as long as he
// likes. A climb into the bot costs a hit, and the flag is on the square outside.
// Then: a Gust-Wing in the dip between two high roofs, the court behind him, and the flag.
//
// Why he comes from below: two stomps finish a Chaser-Bot, and it runs slower than Pip, so in a yard he
// drops into he can jump on it or simply outrun it. From below he can do neither: it stands over the hatch
// until the Echo draws it off. The cellar is as long as that holds. One tile more, or no beam to duck
// under, and he outruns the bot (the slow test searches for a way without an Echo).
//
// One character per tile: '.' empty, '#' solid, '=' one-way, 'S' spawn, 'F' goal, 'C' checkpoint, 'g'
// Gear-Goomba, 'r' Chaser-Bot, 'w' Gust-Wing, '?' ? block, 'X' secret switch.
import { TILE } from '../../physics/constants.ts'
import type { ArtKit } from '../art-kit.ts'

const COLS = 98
const ROWS = 28

/** The glasshouse, walls and all; the bot runs inside it. Its roof is five over the terrace. */
export const GLASSHOUSE = { fromCol: 26, toCol: 35, roofRow: 13, floorRow: 18 } as const
export const TERRACE_ROW = 18
/** The square before the clock tower, the way under the tower and the floor below the hatch. */
export const SQUARE_ROW = 22
export const TOWER = { fromCol: 45, toCol: 48 } as const
/** The courtyard, from wall to wall. Its floor is the ceiling of the way below. */
export const COURT = { fromCol: 49, toCol: 62, floorRow: 18 } as const
/** The hatch: planks in the court's floor. */
export const HATCH = { fromCol: 49, toCol: 50 } as const
/** The cellar beyond the hatch, a step deeper, its beam and its far end, where the Echo goes. */
export const CELLAR = { fromCol: 51, toCol: 58, floorRow: 23, beamCol: 52, benchCol: 57 } as const
/** Balcony and awnings over the court, left to right. */
export const AWNINGS = [
  { fromCol: 49, toCol: 52, row: 15 },
  { fromCol: 55, toCol: 57, row: 14 },
  { fromCol: 60, toCol: 62, row: 13 },
] as const
export const HIGH_ROW = 10
/** The dip between the high roofs, the Gust-Wing's home. */
export const DIP = { fromCol: 70, toCol: 84, floorRow: 14 } as const
export const FLAG = { square: { col: 43, row: SQUARE_ROW - 1 }, roof: { col: 66, row: HIGH_ROW - 1 } } as const
/** The alcove off the court with the secret switch, a step up: the bot stays out. */
export const ALCOVE = { fromCol: 63, toCol: 65, floorRow: 17 } as const

type Grid = string[][]

function buildRows(): readonly string[] {
  const g: Grid = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => '.'))
  const fill = (c0: number, c1: number, r0: number, r1: number, ch = '#'): void => {
    for (let row = r0; row <= r1; row++) for (let col = c0; col <= c1; col++) g[row][col] = ch
  }
  fill(0, 0, 0, ROWS - 1)
  fill(COLS - 1, COLS - 1, 0, ROWS - 1)

  // --- the first roofs. The lane between them has an awning over it: a missed jump lands on cloth.
  fill(1, 8, 18, 18)
  fill(9, 11, 19, 19, '=')
  fill(12, 19, 17, 17)
  fill(12, 12, 16, 16)
  fill(19, 19, 16, 16)
  g[13][16] = '?'
  g[16][17] = 'g'

  // --- the terrace and the glasshouse
  fill(20, GLASSHOUSE.fromCol - 1, TERRACE_ROW, TERRACE_ROW)
  const { fromCol: g0, toCol: g1, roofRow, floorRow } = GLASSHOUSE
  fill(g0, g1, roofRow, TERRACE_ROW)
  fill(g0 + 1, g1 - 1, roofRow + 1, floorRow - 1, '.')
  // Close enough to the wall to see him land on the terrace.
  g[floorRow - 1][g0 + 2] = 'r'

  // --- down to the square
  fill(g1, g1, TERRACE_ROW, ROWS - 1)
  fill(37, 39, 16, 16, '=')
  fill(g1 + 1, TOWER.toCol, SQUARE_ROW, ROWS - 1)

  // --- the clock tower, higher than any jump, and the way under it
  fill(TOWER.fromCol, TOWER.toCol, 0, COURT.floorRow - 1)
  fill(TOWER.toCol, TOWER.toCol, COURT.floorRow, COURT.floorRow)

  // --- the court over its cellar
  fill(COURT.fromCol, 69, COURT.floorRow, ROWS - 1)
  fill(HATCH.fromCol, HATCH.toCol, COURT.floorRow, COURT.floorRow, '=')
  fill(HATCH.fromCol, HATCH.toCol, COURT.floorRow + 1, SQUARE_ROW - 1, '.')
  fill(CELLAR.fromCol, CELLAR.toCol, COURT.floorRow + 1, CELLAR.floorRow - 1, '.')
  // The beam: whoever comes back has to duck under it, which costs the time the bot needs.
  fill(CELLAR.beamCol, CELLAR.beamCol, COURT.floorRow + 1, COURT.floorRow + 2)
  // The bench at the far end keeps him a step off the wall: an Echo is refused where it would touch one.
  fill(CELLAR.benchCol, CELLAR.toCol, CELLAR.floorRow - 2, CELLAR.floorRow - 1)
  g[COURT.floorRow - 1][HATCH.toCol] = 'r'
  for (const a of AWNINGS) fill(a.fromCol, a.toCol, a.row, a.row, '=')

  // --- the high roofs
  fill(COURT.toCol + 1, 69, HIGH_ROW, COURT.floorRow - 1)
  fill(ALCOVE.fromCol, ALCOVE.toCol, ALCOVE.floorRow - 2, ALCOVE.floorRow - 1, '.')
  g[ALCOVE.floorRow - 1][ALCOVE.toCol] = 'X'
  fill(DIP.fromCol, DIP.toCol, DIP.floorRow, DIP.floorRow)
  fill(82, DIP.toCol, 12, 12, '=')
  g[11][80] = 'w'
  fill(DIP.toCol + 1, DIP.toCol + 1, HIGH_ROW, ROWS - 1)
  fill(DIP.toCol + 1, 90, HIGH_ROW, HIGH_ROW)
  fill(90, COLS - 2, 8, 8)
  fill(90, 90, 9, 9)
  // The house between the court and the dip is hollow, like every other: a front, a roof, two walls.
  fill(COURT.toCol + 2, 68, HIGH_ROW + 1, ALCOVE.floorRow - 4, '.')

  g[17][3] = 'S'
  g[7][94] = 'F'
  g[FLAG.square.row][FLAG.square.col] = 'C'
  g[FLAG.roof.row][FLAG.roof.col] = 'C'
  return g.map((row) => row.join(''))
}

const ART_KIT: ArtKit = {
  name: 'windmill-meadows',
  horizon: { shift: -60, sink: 0.18 },
  roofs: [
    { fromCol: 1, toCol: 8, fromRow: 18, toRow: 18, colour: 'red' },
    { fromCol: 12, toCol: 19, fromRow: 17, toRow: 17, colour: 'slate' },
    { fromCol: 20, toCol: 25, fromRow: 18, toRow: 18, colour: 'red' },
    { fromCol: 63, toCol: 69, fromRow: 10, toRow: 10, colour: 'red' },
    { fromCol: 70, toCol: 84, fromRow: 14, toRow: 14, colour: 'slate' },
    { fromCol: 85, toCol: 89, fromRow: 10, toRow: 10, colour: 'red' },
    { fromCol: 90, toCol: 96, fromRow: 8, toRow: 8, colour: 'red' },
  ],
  glass: [
    { fromCol: 26, toCol: 35, fromRow: 13, toRow: 13 },
    // Glass over a low wall of stone.
    { fromCol: 26, toCol: 26, fromRow: 14, toRow: 16 },
    { fromCol: 35, toCol: 35, fromRow: 14, toRow: 16 },
  ],
  stone: [
    { fromCol: 0, toCol: 35, fromRow: 0, toRow: 27 },
    { fromCol: 45, toCol: 60, fromRow: 0, toRow: 24 },
    { fromCol: 61, toCol: 84, fromRow: 0, toRow: 18 },
    { fromCol: 85, toCol: 97, fromRow: 0, toRow: 27 },
  ],
  awnings: [
    { fromCol: 9, toCol: 11, row: 19, colour: 'blue' },
    { fromCol: 37, toCol: 39, row: 16, colour: 'red' },
    { fromCol: 55, toCol: 57, row: 14, colour: 'red' },
    { fromCol: 60, toCol: 62, row: 13, colour: 'blue' },
    { fromCol: 82, toCol: 84, row: 12, colour: 'blue' },
  ],
  struts: [{ col: 49, row: 15, reach: 30, towards: 'right' }],
  clocks: [{ col: 47, row: 14.6, reach: 25 }],
  ruseBoards: [{ col: 37, floorRow: 22 }],
  fronts: [
    { col: 1, row: 19, tiles: 8, height: 144, wall: 'cream' },
    { col: 12, row: 18, tiles: 8, height: 160, wall: 'rose' },
    { col: 20, row: 19, tiles: 6, height: 144, wall: 'sky' },
    { col: 26, row: 19, tiles: 9, height: 144, wall: 'mint' },
    { col: 70, row: 15, tiles: 7, height: 208, wall: 'rose' },
    { col: 77, row: 15, tiles: 8, height: 208, wall: 'cream' },
    { col: 64, row: 11, tiles: 5, height: 48, wall: 'sky' },
    { col: 86, row: 11, tiles: 4, height: 272, wall: 'mint' },
    { col: 90, row: 9, tiles: 7, height: 304, wall: 'sky' },
  ],
  laundry: [
    { col: 9, row: 22, tiles: 3 },
  ],
  decor: [
    { kind: 'conservatory', col: 27, floorRow: 18, tiles: 8, height: 64 },
    { kind: 'room', col: 45, floorRow: 22, tiles: 6, height: 48, style: 'calm' },
    { kind: 'room', col: 51, floorRow: 23, tiles: 8, height: 64, style: 'calm' },
    { kind: 'uparrow', col: 50, floorRow: 22 },
    { kind: 'echomark', col: 55, floorRow: 23 },
    // The court: a house across it, and its garden.
    { kind: 'cottage', col: 53.2, floorRow: 18, tiles: 6.4, height: 60, roof: 'slate' },
    { kind: 'poppies', col: 51.2, floorRow: 18, count: 3 },
    { kind: 'barrels', col: 60.4, floorRow: 18, count: 2 },
    // The first roofs.
    { kind: 'chimney', col: 6.6, floorRow: 18, height: 26 },
    { kind: 'pinwheel', col: 1.6, floorRow: 18, height: 30 },
    { kind: 'chimney', col: 13.6, floorRow: 17, height: 22 },
    { kind: 'pinwheel', col: 20.6, floorRow: 18, height: 24 },
    { kind: 'poppies', col: 40.8, floorRow: 22, count: 1 },
    { kind: 'poppies', col: 36.1, floorRow: 22, count: 2 },
    // The high roofs.
    { kind: 'chimney', col: 64.4, floorRow: 10, height: 26 },
    { kind: 'pinwheel', col: 68.6, floorRow: 10, height: 26 },
    { kind: 'chimney', col: 71.4, floorRow: 14, height: 20 },
    { kind: 'chimney', col: 78, floorRow: 14, height: 24 },
    { kind: 'pinwheel', col: 86.4, floorRow: 10, height: 24 },
    { kind: 'poppies', col: 91, floorRow: 8, count: 4 },
  ],
}

export const LEVEL_COLS = COLS

/** Where the sections end, in x pixels: the glasshouse, the tower, the court. */
export const LEVEL_SECTION_BOUNDS: readonly number[] = [36 * TILE, TOWER.fromCol * TILE, (COURT.toCol + 1) * TILE]

export const LEVEL_META = {
  id: 'test-1-3-a',
  name: 'ROOFTOP RUSE A',
  artKit: ART_KIT,
} as const

export const LEVEL_ROWS = buildRows()
