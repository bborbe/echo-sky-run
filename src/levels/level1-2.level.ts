// Level 1-2 "THE MILLRACE".
//
// What the player sees: a mill village cut open like a doll's house. Pip stands on the street beside
// the water wheel; right under his feet the goal flag waits in the millrace, behind a big shut sluice.
// What he tries: he goes round it. The street runs him into a granary, down a stair and up to a shut gate with
// a blue gear before it. A jump at the gear lifts the gate for a moment; an Echo left on it keeps it up. In
// the cellar the gear is over a loft and the gate down on the floor: leave the Echo, hop down, run.
// What he fails: an Echo left too low, or a dawdle. The gate drops in front of him and the gear is a
// few steps back; nothing hurts. Only the walkers cost a life, and a plank walk goes over the cellar's.
// What he enjoys: he follows the water through the cellars to its wheel, climbs beside the gearing and
// stands behind the wall he started at. The last gear lifts the big sluice up through the street, light
// falls through, and he runs under it, below his own first footsteps, to the flag.
//
// The way is one turn round the gate: over it, down past it, under it, up beyond it, and through. No
// ground is walked twice, and every storey has one way on.
//
// A door answers the switch nearest to it by column, at any height, and checkpoints are claimed in order
// from left to right. Both rules shape the plan: see SWITCH and GATE below, and the flags. The way crosses
// the columns of the last two flags on other storeys: the street runs over the cellar's flag, and the
// cellar under the loft's. Those two are `f`, claimed in their own room only. The first one lies
// behind the first gate, and that gate is the only way to it.
//
// One character per tile: '.' empty, '#' solid, '=' one-way, 'S' spawn, 'F' goal, 'C' checkpoint,
// 'f' a checkpoint claimed only from its own room, 'g' Gear-Goomba, 't' Steam-Turtle, 'n' Nimbus, 's' Echo switch, 'D' Echo door.
import type { ArtKit } from './art-kit.ts'
import { TILE } from '../physics/constants.ts'

const COLS = 57
const ROWS = 30

/** The three switches, each four tiles over the floor it is jumped from: the height of a full jump. */
export const SWITCH = {
  granary: { col: 13, row: 12 },
  cellar: { col: 17, row: 20 },
  race: { col: 46, row: 10 },
} as const
/** The gates they hold. A door tile is three rows tall and one column wide: the sluice is three abreast. */
export const GATE = {
  granary: { fromCol: 8, toCol: 8, fromRow: 13, toRow: 15 },
  cellar: { fromCol: 25, toCol: 25, fromRow: 25, toRow: 27 },
  race: { fromCol: 32, toCol: 34, fromRow: 14, toRow: 16 },
} as const
/** The attic over the granary: the wall at its left end, and its hatch, half a plank to come up by and half an opening to drop out of. */
export const ATTIC = { wallCol: 8, plankCol: 15, openCol: 16, floorRow: 8 } as const
/** The street. The walls beside it end in the top of the level: no jump off it, Echo and sprint and all, clears them. */
export const STREET_ROW = 13
export const GRANARY_ROW = 16
/** From the street down to the granary's floor: the ledge's first column, and before it a step one high and two wide. */
export const STAIR = { stepCol: 14, stepRow: GRANARY_ROW - 1, ledgeCol: 16 } as const
export const RACE_ROW = 17
/** The sluice keeper's loft, where the race starts. */
export const LOFT_ROW = 14
export const CELLAR_ROW = 28
/** The pen in the long cellar, first and last column. */
export const PEN = { fromCol: 31, toCol: 41 } as const

type Grid = string[][]

function fill(grid: Grid, c0: number, c1: number, r0: number, r1: number, ch: string): void {
  for (let row = r0; row <= r1; row++) for (let col = c0; col <= c1; col++) grid[row][col] = ch
}

function buildRows(): readonly string[] {
  const g: Grid = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => '#'))
  // The village is dug out of one block: `dig` opens a room, `build` puts something back.
  const dig = (c0: number, c1: number, r0: number, r1: number): void => fill(g, c0, c1, r0, r1, '.')
  const build = (c0: number, c1: number, r0: number, r1: number, ch = '#'): void => fill(g, c0, c1, r0, r1, ch)

  // --- over the gate: the street, level all the way into the granary
  dig(19, 38, 0, STREET_ROW - 1)
  // A kerb either side of the walker's bed.
  build(26, 26, 12, 12)
  build(31, 31, 12, 12)

  // --- the granary: the hall where the switch is learned, and the attic up through its hatch, a dead end
  // with a cloud in it: its wall shuts it off from the shaft, so the first gate opens only with its gear. The
  // street ends in a ledge and a low step. The Echo is ten pixels wider than Pip on either side: with the ledge right
  // beside the gear C was refused where running right stops him. The step stops him there now, below the Echo's way.
  dig(9, 18, 9, GRANARY_ROW - 1)
  build(STAIR.ledgeCol, 18, STREET_ROW, GRANARY_ROW - 1)
  build(STAIR.stepCol, STAIR.ledgeCol - 1, STAIR.stepRow, GRANARY_ROW - 1)
  build(18, 18, 9, 9)
  dig(1, 17, 5, 7)
  build(ATTIC.wallCol, ATTIC.wallCol, 5, 7)
  build(ATTIC.plankCol, ATTIC.plankCol, 8, 8, '=')
  // Up over the plank, and down again beside it: nobody stays shut in up there.
  dig(ATTIC.openCol, ATTIC.openCol, 8, 8)

  // --- down past it: the hoist shaft
  dig(1, 7, 5, CELLAR_ROW - 1)
  build(5, 7, 16, 16)
  build(1, 2, 19, 20)
  build(5, 7, 24, 24)
  dig(8, 8, 13, 15)

  // --- under it: the cellar with the loft, and the long cellar
  dig(8, 24, 17, CELLAR_ROW - 1)
  // The end of the millrace's floor, over the cellar's last bay.
  build(24, 24, 17, 17)
  build(12, 13, 26, 27)
  build(14, 19, 24, 27)
  dig(25, 25, 25, 27)
  dig(26, 55, 19, CELLAR_ROW - 1)
  build(27, PEN.fromCol - 1, 27, 27)
  build(34, 35, 25, 25, '=')
  build(38, 39, 24, 24, '=')
  build(PEN.toCol + 1, 45, 25, 27)
  build(46, 47, 27, 27)

  // --- up beyond it: the wheel pit. The first ledge is six up, so it takes an Echo.
  dig(51, 55, 5, 18)
  build(52, 55, 22, 22, '=')
  build(51, 52, 19, 19, '=')
  build(54, 55, 16, 16, '=')

  // --- and through: the sluice keeper's loft, the millrace, the gate, the flag
  dig(41, 50, 5, LOFT_ROW - 1)
  dig(41, 43, LOFT_ROW, RACE_ROW - 1)
  dig(24, 40, STREET_ROW + 1, RACE_ROW - 1)

  for (const s of Object.values(SWITCH)) g[s.row][s.col] = 's'
  for (const d of Object.values(GATE)) for (let col = d.fromCol; col <= d.toCol; col++) g[d.toRow][col] = 'D'

  g[12][36] = 'S'
  g[16][27] = 'F'
  g[15][6] = 'C'
  g[26][29] = 'f'
  g[13][49] = 'f'
  g[12][28] = 'g'
  g[7][11] = 'n'
  // All walk at one pace, so they keep the half turn of the pen they start with: when the turtle comes to
  // the near end, the Goombas are at the far one.
  g[27][41] = 't'
  g[27][31] = 'g'
  g[27][32] = 'g'

  return g.map((row) => row.join(''))
}

const ART_KIT: ArtKit = {
  name: 'windmill-meadows',
  horizon: { shift: -125, sink: 0.18, mill: { col: 4.5, hubRow: 11.3, footRow: 17 } },
  stone: [
    // Everything built: the granary, the mill, the race. The street and the deep ground are earth.
    { fromCol: 0, toCol: 18, fromRow: 0, toRow: 16 },
    { fromCol: 39, toCol: 56, fromRow: 0, toRow: 26 },
    { fromCol: 24, toCol: 38, fromRow: 17, toRow: 17 },
    { fromCol: 26, toCol: 26, fromRow: 12, toRow: 12 },
    { fromCol: 31, toCol: 31, fromRow: 12, toRow: 12 },
    // The cellar's own masonry and its paving.
    { fromCol: 0, toCol: 7, fromRow: 17, toRow: 24 },
    { fromCol: 12, toCol: 19, fromRow: 24, toRow: 27 },
    { fromCol: 42, toCol: 45, fromRow: 25, toRow: 27 },
    { fromCol: 25, toCol: 25, fromRow: 17, toRow: 24 },
    { fromCol: 0, toCol: 56, fromRow: 27, toRow: 28 },
  ],
  decor: [
    { kind: 'room', col: 9, floorRow: 16, tiles: 9, height: 128, style: 'calm' },
    { kind: 'room', col: 9, floorRow: 8, tiles: 9, height: 48, style: 'plaster' },
    { kind: 'room', col: 1, floorRow: 28, tiles: 24, height: 176, style: 'vault' },
    { kind: 'room', col: 26, floorRow: 28, tiles: 30, height: 144, style: 'vault' },
    { kind: 'room', col: 44, floorRow: 19, tiles: 12, height: 224, style: 'plaster' },
    { kind: 'arcade', col: 24, floorRow: 17, tiles: 19.9, height: 48 },
    // The street.
    { kind: 'cottage', col: 27, floorRow: 13, tiles: 4.1, height: 56, roof: 'slate' },
    { kind: 'winch', col: 33.5, floorRow: 13 },
    { kind: 'signpost', col: 24.4, floorRow: 13, points: 'left' },
    { kind: 'poppies', col: 37, floorRow: 13, count: 2 },
    { kind: 'poppies', col: 19.4, floorRow: 13, count: 4 },
    { kind: 'fence', col: 21.6, floorRow: 13, tiles: 1.9 },
    { kind: 'poppies', col: 24.1, floorRow: 17, count: 3 },
    { kind: 'poppies', col: 29, floorRow: 17, count: 3 },
    // The granary and the cellars.
    { kind: 'sacks', col: 16.6, floorRow: 13, count: 1 },
    { kind: 'sacks', col: 9.4, floorRow: 8, count: 1 },
    { kind: 'sacks', col: 12.8, floorRow: 8, count: 2 },
    { kind: 'barrels', col: 8.6, floorRow: 28, count: 2 },
    { kind: 'barrels', col: 21, floorRow: 28, count: 1 },
    { kind: 'barrels', col: 42.4, floorRow: 25, count: 2 },
    { kind: 'sacks', col: 48.2, floorRow: 28, count: 2 },
    { kind: 'sacks', col: 44.4, floorRow: 14, count: 1 },
  ],
  chains: [
    { door: { col: 8, row: 15 }, points: [[13.5, 12], [13.5, 9.6], [8.5, 9.6], [8.5, 13]] },
    { door: { col: 25, row: 27 }, points: [[17.5, 20], [17.5, 18.4], [25.5, 18.4], [25.5, 25]] },
    { door: { col: 34, row: 16 }, points: [[46.5, 10], [46.5, 6.5], [41.5, 6.5], [41.5, 14.5], [35.2, 14.5]] },
  ],
  cogs: [
    { col: 53.4, row: 10.6, reach: 40, turns: 'left' },
    { col: 50, row: 8.1, reach: 26, turns: 'right' },
    // The train that brings the wheel's work up the pit: the climb goes up beside it.
    { col: 52.5, row: 14.35, reach: 22, turns: 'right' },
    { col: 53.7, row: 17.1, reach: 26, turns: 'left' },
  ],
  // The millrace under the village: out of the rock by the shaft, the length of both cellars, onto the wheel.
  water: [
    { kind: 'fall', col: 2.9, tiles: 1.4, fromRow: 17, toRow: 21.8 },
    { kind: 'flume', col: 2.3, tiles: 46.3, row: 21.7, runs: 'right' },
  ],
  struts: [
    { col: 56, row: 22, reach: 34, towards: 'left' },
    { col: 56, row: 16, reach: 22, towards: 'left' },
    { col: 51, row: 19, reach: 22, towards: 'right' },
  ],
  wheels: [
    { col: 37.6, row: 9.6, flumeTo: 39 },
    { col: 48.8, row: 25.1, indoors: true },
  ],
}

/** Width of the level in tiles, asserted by the level's own test. */
export const LEVEL_1_2_COLS = COLS

/**
 * Where the level's sections end, in x pixels, each crossed from left to right on the way through the
 * cellars: past the first gate and down the shaft, through the cellar gate, and into the wheel pit. The
 * climb and the race are the last section. The run to the left at the start crosses none of them;
 * a step back there can cross the second one's x, which `recordSplits` ignores until the first is passed.
 */
export const LEVEL_1_2_SECTION_BOUNDS: readonly number[] = [
  GATE.granary.toCol * TILE,
  (GATE.cellar.toCol + 1) * TILE,
  48 * TILE,
]

/** The spot the tile view's thumbnail is framed on: the big sluice, with the street over it and the flag beside it. */
export const LEVEL_1_2_HERO = {
  x: ((GATE.race.fromCol + GATE.race.toCol + 1) / 2) * TILE,
  y: RACE_ROW * TILE,
} as const

/** Catalogue metadata: the level's id, the name the tile view draws and the set it is grouped under. */
export const LEVEL_META = {
  id: '1-2',
  name: 'THE MILLRACE',
  set: 'WORLD 1',
  // Develop: the world's second Echo use, an Echo that holds a gear and so a gate, on top of 1-1's platform.
  role: 'develop',
  hero: LEVEL_1_2_HERO,
  sectionBounds: LEVEL_1_2_SECTION_BOUNDS,
  // For a sign (`i`), of which the level has none: it teaches by the first gate. Without this line a sign
  // put here would teach 1-1's platform.
  hint: 'the gear lifts the gate — jump, press {echo} at the top to leave the Echo on it, then run through',
  // A ghost seen covering a gear presses it.
  wholeGhostPresses: true,
  artKit: ART_KIT,
} as const

/** The rows the catalogue loads. Every level module exports this name, so the loader is uniform. */
export const LEVEL_ROWS = buildRows()
export const LEVEL_1_2_ROWS = LEVEL_ROWS
