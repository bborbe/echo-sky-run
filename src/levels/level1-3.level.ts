// Level 1-3 "ROOFTOP RUSE": through the town, left to right.
//
// What the player sees: a town of red roofs in the morning. On a roof stands a glasshouse with a
// Chaser-Bot shut in behind its low wall. It comes running to the wall when Pip lands beside it.
// What he learns there: the glasshouse is five up, so he leaves an Echo in front of it and springs onto
// the glass. He walks on over its head, and the bot does not follow: its eyes are blue, and it stands
// at the Echo. When that fades its eyes turn red, and it runs after him.
// The moment: the only way on leads under the clock tower and up through a hatch into a walled
// courtyard, and a second bot runs about in that court. It always stands right over Pip's head, so
// whoever climbs through the hatch climbs into it. Daylight falls through the planks and pale chevrons
// lead up through them: that is the way, and the bot stands on it. A trail on the cellar wall leads past
// the hatch to a blue bay with a ring in it, under a small picture of the ruse. He leaves his Echo there,
// the bot runs to it and stays, and only now do the chevrons turn red and climb, a chime sounds, and the
// trail runs back to the hatch. He slips back, up through it, out from under the porch and over
// balcony and awnings to the high roofs, with the bot running below him.
// What he fails: under the hatch the bot cannot come down to him, so he may try and think as long as he
// likes. An Echo too near the hatch does not hold the bot, and then the chevrons stay pale. A climb into
// the bot costs a hit, and the flag is on the square outside.
// Then: a Gust-Wing in the dip between two high roofs, the court behind him, and the flag.
//
// Why he comes from below: two stomps finish a Chaser-Bot, and it runs slower than Pip, so in a yard he
// drops into he can jump on it or simply outrun it. From below he can do neither: it stands over the hatch
// until the Echo draws it off. Two things keep that so. The cellar is short: from its far end the bot is
// back over the hatch as soon as he is. And the porch over the hatch stops him from jumping on at once:
// he has to step out from under it, towards the bot. The slow test searches for a way without an Echo.
//
// One character per tile: '.' empty, '#' solid, '=' one-way, 'S' spawn, 'F' goal, 'C' checkpoint, 'g'
// Gear-Goomba, 'r' Chaser-Bot, 'w' Gust-Wing, '?' ? block, 'X' secret switch, 's' Echo switch, 'D' Echo door.
import { TILE } from '../physics/constants.ts'
import type { ArtKit } from './art-kit.ts'

const COLS = 112
const ROWS = 28

/** The glasshouse, walls and all; the bot runs inside it. Its roof is five over the terrace. */
export const GLASSHOUSE = { fromCol: 26, toCol: 35, roofRow: 13, floorRow: 18 } as const
export const TERRACE_ROW = 18
/** The square before the clock tower. */
export const SQUARE_ROW = 22
/** The way under the tower and on under the hatch, a step up from the square and three below the court. */
export const PASSAGE_ROW = 21
/**
 * The guarded roof between the square and the tower. Its bot stands on a roof before a shut shutter, and the
 * gear that opens it hangs over the near end of a trench, as high as a jump off the awning before it. An Echo at the top of that jump does two
 * things at once: it holds the gear, and the bot runs to it off its roof into the trench. The wall over the
 * shutter goes up out of the map, and a stomp leaves the shutter shut, so there is no way on without one.
 */
export const GUARD = {
  fromCol: 45,
  toCol: 58,
  cloth: { fromCol: 47, toCol: 50, row: 20 },
  gear: { col: 51, row: 16 },
  trench: { fromCol: 50, toCol: 52, floorRow: 24 },
  roof: { fromCol: 53, toCol: 56, row: 20 },
  shutter: { col: 56, row: 19 },
  /** A step up behind the shutter. Bots walk through a shut shutter, and this keeps the guard from the flag beyond. */
  step: { col: 57, row: 19 },
} as const
export const TOWER = { fromCol: 59, toCol: 62 } as const
/** The courtyard, from wall to wall. Its floor is the ceiling of the way below. From `stepCol` on it lies a step higher: the bot stays off. */
export const COURT = { fromCol: 63, toCol: 76, floorRow: 18, stepCol: 71 } as const
/** The hatch: planks in the court's floor. */
export const HATCH = { fromCol: 63, toCol: 64 } as const
/** The cellar beyond the hatch, two deeper, as far as the bench at its end. */
export const CELLAR = { fromCol: 65, toCol: 73, floorRow: 23, benchCol: 72 } as const
/** The bay where the Echo goes, in tiles: Pip's middle anywhere in it, up to the bench. */
export const BAY = { from: 68.75, to: 72 } as const
/** The porch over the hatch, solid: he has to step out from under it before he can go up. */
export const PORCH = { fromCol: 63, toCol: 64, row: 15 } as const
/** Balcony and awnings over the court, left to right. */
export const AWNINGS = [
  { fromCol: 65, toCol: 67, row: 15 },
  { fromCol: 70, toCol: 72, row: 14 },
  { fromCol: 74, toCol: 76, row: 13 },
] as const
export const HIGH_ROW = 10
/** The dip between the high roofs, the Gust-Wing's home. */
export const DIP = { fromCol: 84, toCol: 98, floorRow: 14 } as const
export const FLAG = { square: { col: 44, row: SQUARE_ROW - 1 }, tower: { col: 58, row: SQUARE_ROW - 1 }, roof: { col: 80, row: HIGH_ROW - 1 } } as const
/** The alcove off the court with the secret switch, a step up: the bot stays out. */
export const ALCOVE = { fromCol: 77, toCol: 79, floorRow: 17 } as const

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
  // The kerb, and the wall under it: without that one, small Pip walks off the cloth under the roof and falls
  // out of the level.
  fill(12, 12, 16, 18)
  fill(19, 19, 16, 16)
  g[13][16] = '?'
  g[16][17] = 'g'

  // --- the terrace and the glasshouse
  const { fromCol: g0, toCol: g1, roofRow, floorRow } = GLASSHOUSE
  fill(20, g0 - 1, TERRACE_ROW, TERRACE_ROW)
  fill(g0, g1, roofRow, floorRow)
  fill(g0 + 1, g1 - 1, roofRow + 1, floorRow - 1, '.')
  // Far enough from the wall for a run up to it, near enough to see Pip at every spot that works.
  g[floorRow - 1][g0 + 3] = 'r'

  // --- down to the square
  fill(g1, g1, floorRow, ROWS - 1)
  fill(37, 39, 16, 16, '=')
  fill(g1 + 1, TOWER.toCol, SQUARE_ROW, ROWS - 1)

  // --- the guarded roof
  const { cloth, gear, trench, roof, shutter, step } = GUARD
  fill(trench.fromCol, trench.toCol, SQUARE_ROW, trench.floorRow - 1, '.')
  fill(cloth.fromCol, cloth.toCol, cloth.row, cloth.row, '=')
  fill(roof.fromCol, roof.toCol, roof.row, SQUARE_ROW - 1)
  fill(shutter.col, shutter.col, 0, shutter.row - 3)
  fill(step.col, step.col, step.row, SQUARE_ROW - 1)
  g[gear.row][gear.col] = 's'
  g[shutter.row][shutter.col] = 'D'
  g[roof.row - 1][shutter.col - 1] = 'r'

  // --- the clock tower, higher than any jump, and the way under it
  fill(TOWER.fromCol, TOWER.toCol, 0, COURT.floorRow - 1)
  fill(TOWER.toCol, TOWER.toCol, COURT.floorRow, COURT.floorRow)
  fill(TOWER.fromCol, HATCH.toCol, PASSAGE_ROW, PASSAGE_ROW)

  // --- the court over its cellar
  fill(COURT.fromCol, 83, COURT.floorRow, ROWS - 1)
  fill(COURT.stepCol, COURT.toCol, ALCOVE.floorRow, ALCOVE.floorRow)
  fill(HATCH.fromCol, HATCH.toCol, COURT.floorRow, COURT.floorRow, '=')
  fill(HATCH.fromCol, HATCH.toCol, COURT.floorRow + 1, PASSAGE_ROW - 1, '.')
  fill(CELLAR.fromCol, CELLAR.toCol, COURT.floorRow + 1, CELLAR.floorRow - 1, '.')
  // The bench at the far end keeps him a step off the wall: an Echo is refused where it would touch one.
  fill(CELLAR.benchCol, CELLAR.toCol, CELLAR.floorRow - 2, CELLAR.floorRow - 1)
  g[COURT.floorRow - 1][HATCH.toCol] = 'r'
  fill(PORCH.fromCol, PORCH.toCol, PORCH.row, PORCH.row)
  for (const a of AWNINGS) fill(a.fromCol, a.toCol, a.row, a.row, '=')

  // --- the high roofs
  fill(COURT.toCol + 1, 83, HIGH_ROW, COURT.floorRow - 1)
  fill(ALCOVE.fromCol, ALCOVE.toCol, ALCOVE.floorRow - 2, ALCOVE.floorRow - 1, '.')
  g[ALCOVE.floorRow - 1][ALCOVE.toCol] = 'X'
  fill(DIP.fromCol, DIP.toCol, DIP.floorRow, DIP.floorRow)
  fill(96, DIP.toCol, 12, 12, '=')
  g[11][94] = 'w'
  fill(DIP.toCol + 1, DIP.toCol + 1, HIGH_ROW, ROWS - 1)
  fill(DIP.toCol + 1, 104, HIGH_ROW, HIGH_ROW)
  fill(104, COLS - 2, 8, 8)
  fill(104, 104, 9, 9)
  // The house between the court and the dip is hollow, like every other: a front, a roof, two walls.
  fill(COURT.toCol + 2, 82, HIGH_ROW + 1, ALCOVE.floorRow - 4, '.')

  g[17][3] = 'S'
  g[7][108] = 'F'
  g[FLAG.square.row][FLAG.square.col] = 'C'
  // A failed lure under the court puts him back here, not before the guarded roof.
  g[FLAG.tower.row][FLAG.tower.col] = 'C'
  g[FLAG.roof.row][FLAG.roof.col] = 'C'
  return g.map((row) => row.join(''))
}

const ART_KIT: ArtKit = {
  name: 'windmill-meadows',
  horizon: { shift: -60, sink: 0.18 },
  roofs: [
    { fromCol: 20, toCol: 25, fromRow: 18, toRow: 18, colour: 'red' },
    { fromCol: 1, toCol: 8, fromRow: 18, toRow: 18, colour: 'red' },
    { fromCol: GUARD.roof.fromCol, toCol: GUARD.roof.toCol, fromRow: GUARD.roof.row, toRow: GUARD.roof.row, colour: 'slate' },
    { fromCol: 12, toCol: 19, fromRow: 17, toRow: 17, colour: 'slate' },
    { fromCol: 77, toCol: 83, fromRow: 10, toRow: 10, colour: 'red' },
    { fromCol: 84, toCol: 98, fromRow: 14, toRow: 14, colour: 'slate' },
    { fromCol: 99, toCol: 103, fromRow: 10, toRow: 10, colour: 'red' },
    { fromCol: 104, toCol: 110, fromRow: 8, toRow: 8, colour: 'red' },
  ],
  glass: [
    { fromCol: 26, toCol: 35, fromRow: 13, toRow: 13 },
    // Glass over a low wall of stone.
    { fromCol: 26, toCol: 26, fromRow: 14, toRow: 16 },
    { fromCol: 35, toCol: 35, fromRow: 14, toRow: 16 },
  ],
  stone: [
    { fromCol: 0, toCol: 35, fromRow: 0, toRow: 27 },
    // The wall over the shutter.
    { fromCol: 56, toCol: 56, fromRow: 0, toRow: 16 },
    { fromCol: 59, toCol: 75, fromRow: 0, toRow: 24 },
    { fromCol: 76, toCol: 98, fromRow: 0, toRow: 18 },
    { fromCol: 99, toCol: 111, fromRow: 0, toRow: 27 },
  ],
  awnings: [
    { fromCol: 9, toCol: 11, row: 19, colour: 'blue' },
    { fromCol: 37, toCol: 39, row: 16, colour: 'red' },
    { fromCol: GUARD.cloth.fromCol, toCol: GUARD.cloth.toCol, row: GUARD.cloth.row, colour: 'blue' },
    { fromCol: 70, toCol: 72, row: 14, colour: 'red' },
    { fromCol: 74, toCol: 76, row: 13, colour: 'blue' },
    { fromCol: 96, toCol: 98, row: 12, colour: 'blue' },
  ],
  struts: [{ col: 63, row: 15, reach: 34, towards: 'right' }],
  clocks: [{ col: 61, row: 14.4, reach: 25 }],
  // From the gear up and over to its shutter.
  chains: [{ door: { col: GUARD.shutter.col, row: GUARD.shutter.row }, points: [[51.5, 16], [51.5, 13.6], [56.5, 13.6], [56.5, 17]] }],
  // Beside its place, between the flag and the awning, with a gear of its own: the real gear hangs free on its cable,
  // and Pip is not hidden by the picture when he jumps at it.
  echoSpots: [{ col: 46.3, row: 16.9, gear: true }],
  ruseBoards: [{ col: 36.3, floorRow: 22 }],
  guardedWay: {
    col: 64,
    clear: 4.4,
    hatch: { fromCol: HATCH.fromCol, toCol: HATCH.toCol, row: COURT.floorRow, floorRow: PASSAGE_ROW },
    marks: [
      { col: 64, floorRow: PASSAGE_ROW, topRow: 16.5, plankRow: COURT.floorRow },
      // Out from under the porch and up on to the balcony.
      { col: 66.5, floorRow: COURT.floorRow, topRow: 13.5, plankRow: AWNINGS[0].row, onlyClear: true },
    ],
    trail: { col: 65.4, floorRow: CELLAR.floorRow, tiles: 3 },
    picture: { col: 65.4, row: 19.1 },
  },
  botMoods: true,
  fronts: [
    { col: 1, row: 19, tiles: 8, height: 144, wall: 'cream' },
    { col: 12, row: 18, tiles: 8, height: 160, wall: 'rose' },
    { col: 20, row: 19, tiles: 6, height: 144, wall: 'sky' },
    { col: 26, row: 19, tiles: 9, height: 144, wall: 'mint' },
    { col: 84, row: 15, tiles: 7, height: 208, wall: 'rose' },
    { col: 91, row: 15, tiles: 8, height: 208, wall: 'cream' },
    { col: 78, row: 11, tiles: 5, height: 48, wall: 'sky' },
    { col: 100, row: 11, tiles: 4, height: 272, wall: 'mint' },
    { col: 104, row: 9, tiles: 7, height: 304, wall: 'sky' },
  ],
  laundry: [{ col: 9, row: 22, tiles: 3 }],
  decor: [
    { kind: 'conservatory', col: 27, floorRow: 18, tiles: 8, height: 64 },
    { kind: 'room', col: 59, floorRow: 21, tiles: 6, height: 48, style: 'calm' },
    { kind: 'room', col: 65, floorRow: 23, tiles: 9, height: 64, style: 'calm' },
    { kind: 'echobay', col: BAY.from - 0.35, floorRow: 23, tiles: BAY.to - BAY.from + 0.35, height: 64 },
    // The court: a house across it, and its garden a step up.
    { kind: 'cottage', col: 65.6, floorRow: 18, tiles: 5, height: 56, roof: 'slate' },
    { kind: 'barrels', col: 74.6, floorRow: 17, count: 1 },
    { kind: 'planter', col: 71.3, floorRow: 17, tiles: 2.4 },
    // The first roofs.
    { kind: 'dormer', col: 5.6, floorRow: 18, roof: 'red' },
    { kind: 'chimney', col: 8, floorRow: 18, height: 24 },
    { kind: 'pinwheel', col: 1.5, floorRow: 18, height: 30 },
    { kind: 'planter', col: 4, floorRow: 18, tiles: 1.2 },
    { kind: 'dormer', col: 15.6, floorRow: 17, roof: 'slate' },
    { kind: 'chimney', col: 13.4, floorRow: 17, height: 22 },
    { kind: 'pinwheel', col: 20.5, floorRow: 18, height: 24 },
    { kind: 'poppies', col: 43.4, floorRow: 22, count: 1 },
    // The high roofs.
    { kind: 'chimney', col: 77.6, floorRow: 10, height: 26 },
    { kind: 'pinwheel', col: 82.6, floorRow: 10, height: 26 },
    { kind: 'chimney', col: 85, floorRow: 14, height: 20 },
    { kind: 'dryingline', col: 87.4, floorRow: 14, tiles: 5 },
    { kind: 'planter', col: 94, floorRow: 14, tiles: 1.5 },
    { kind: 'chimney', col: 99.4, floorRow: 10, height: 22 },
    { kind: 'dormer', col: 101.2, floorRow: 10, roof: 'red' },
    { kind: 'planter', col: 104.4, floorRow: 8, tiles: 1.4 },
    { kind: 'poppies', col: 109.2, floorRow: 8, count: 1 },
  ],
}

/** Width of the level in tiles, asserted by the level's own test. */
export const LEVEL_1_3_COLS = COLS

/**
 * Where the level's sections end, in x pixels: behind the glasshouse, at the clock tower, and on the high
 * roof over the court. The last one lies past the alcove, not at the court's wall: the alcove reaches three
 * tiles in under that roof, and a look at the switch there must not end the court's section early.
 */
export const LEVEL_1_3_SECTION_BOUNDS: readonly number[] = [
  (GLASSHOUSE.toCol + 1) * TILE,
  TOWER.fromCol * TILE,
  (ALCOVE.toCol + 1) * TILE,
]

/** The spot the tile view's thumbnail is framed on: the hatch, with the court's bot over it and the way below. */
export const LEVEL_1_3_HERO = {
  x: (HATCH.toCol + 1) * TILE,
  y: COURT.floorRow * TILE,
} as const

/** Catalogue metadata: the level's id, the name the tile view draws and the set it is grouped under. */
export const LEVEL_META = {
  id: '1-3',
  name: 'ROOFTOP RUSE',
  set: 'WORLD 1',
  // Develop: the world's third Echo use, an Echo a Chaser-Bot runs to, on top of 1-1's platform and 1-2's gear.
  role: 'develop',
  hero: LEVEL_1_3_HERO,
  sectionBounds: LEVEL_1_3_SECTION_BOUNDS,
  // For a sign (`i`), of which the level has none: it teaches by the glasshouse. Without this line a sign
  // put here would teach 1-1's platform.
  hint: 'a red-eyed bot runs to the nearest of you two — leave an Echo with {echo}, and slip past while it is there',
  artKit: ART_KIT,
  // The flag before the dip, so that the Gust-Wing's first touch is free. The one at the tower stands past the
  // middle too, but there he stays as he is.
  superFlagCol: FLAG.roof.col,
  // A ghost seen covering a gear presses it.
  wholeGhostPresses: true,
} as const

/** The rows the catalogue loads. Every level module exports this name, so the loader is uniform. */
export const LEVEL_ROWS = buildRows()
export const LEVEL_1_3_ROWS = LEVEL_ROWS
