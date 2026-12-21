// Test room "THE MILLRACE" (b) — a candidate for the rebuilt level 1-2, loaded from `?level=test-1-2-b`.
//
// What the player sees: a mill village cut open like a doll's house. Pip stands on the street beside
// the water wheel; right under his feet the goal flag waits in the millrace, behind a big shut sluice.
// What he tries: he goes round it. In the granary a blue gear hangs over the floor; jumping through it
// twitches a gate, and an Echo left on it holds the gate up. In the cellar the gear is up on a loft and
// the gate is down on the floor: leave the Echo, hop down, run.
// What he fails: an Echo left too low, or a dawdle. The gate drops in front of him and the gear is a
// few steps back; nothing hurts. Only the penned walkers in the long cellar cost a life, and a plank
// walk goes over their heads.
// What he enjoys: he climbs the wheel pit and stands behind the wall he started at. The last gear lifts
// the big sluice, the wheel spins up, and he runs under it, below his own first footsteps, to the flag.
//
// The way is one turn round the gate: over it, down past it, under it, up beyond it, and through. No
// ground is walked twice, and every storey has one way on.
//
// A door answers the switch nearest to it by column, at any height, and checkpoints are claimed by
// column from left to right. Both rules shape the plan: see SWITCH and GATE below, and the flag at col 6,
// which keeps the later ones from being claimed from the street above them.
//
// One character per tile: '.' empty, '#' solid, '=' one-way, 'S' spawn, 'F' goal, 'C' checkpoint,
// 'g' Gear-Goomba, 't' Steam-Turtle, 'n' Nimbus, 's' Echo switch, 'D' Echo door.
import type { ArtKit } from '../art-kit.ts'

const COLS = 57
const ROWS = 30

/** The three switches, each four tiles over the floor it is jumped from: the height of a full jump. */
export const SWITCH = {
  granary: { col: 13, row: 11 },
  cellar: { col: 17, row: 20 },
  race: { col: 46, row: 10 },
} as const
/** The gates they hold. A door tile is three rows tall and one column wide: the sluice is three abreast. */
export const GATE = {
  granary: { fromCol: 8, toCol: 8, fromRow: 12, toRow: 14 },
  cellar: { fromCol: 25, toCol: 25, fromRow: 25, toRow: 27 },
  race: { fromCol: 32, toCol: 34, fromRow: 14, toRow: 16 },
} as const
/** The street. The walls beside it end in the top of the level: no jump off it, Echo and sprint and all, clears them. */
export const STREET_ROW = 13
export const GRANARY_ROW = 15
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

  // --- over the gate: the street, and two steps down to the granary
  dig(24, 38, 0, STREET_ROW - 1)
  dig(22, 23, 0, STREET_ROW)
  dig(19, 21, 0, GRANARY_ROW - 1)
  // A kerb either side of the walker's bed.
  build(26, 26, 12, 12)
  build(31, 31, 12, 12)

  // --- the granary: the hall where the switch is learned, and the attic up through its hatch
  dig(9, 18, 9, GRANARY_ROW - 1)
  build(18, 18, 9, 11)
  dig(1, 17, 5, 7)
  build(15, 16, 8, 8, '=')

  // --- down past it: the hoist shaft
  dig(1, 7, 5, CELLAR_ROW - 1)
  build(5, 7, 15, 16)
  build(1, 2, 19, 20)
  build(5, 7, 24, 24)
  dig(8, 8, 12, 14)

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
  build(53, 55, 22, 22, '=')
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
  g[14][6] = 'C'
  g[26][29] = 'C'
  g[13][49] = 'C'
  g[12][28] = 'g'
  g[7][11] = 'n'
  g[27][36] = 't'
  g[27][38] = 'g'
  g[27][40] = 'g'

  return g.map((row) => row.join(''))
}

const ART_KIT: ArtKit = {
  name: 'windmill-meadows',
  horizon: { shift: -125, millFactor: 0.6, sink: 0.18 },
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
    // The taller wall behind it shows in the hatch.
    { kind: 'room', col: 9, floorRow: 15, tiles: 9, height: 112, style: 'plaster' },
    { kind: 'room', col: 9, floorRow: 15, tiles: 9, height: 96, style: 'plaster' },
    { kind: 'room', col: 9, floorRow: 8, tiles: 9, height: 48, style: 'plaster' },
    { kind: 'room', col: 1, floorRow: 28, tiles: 24, height: 176, style: 'vault' },
    { kind: 'room', col: 26, floorRow: 28, tiles: 30, height: 144, style: 'vault' },
    { kind: 'room', col: 44, floorRow: 19, tiles: 12, height: 224, style: 'plaster' },
    { kind: 'arcade', col: 24, floorRow: 17, tiles: 19.9, height: 48 },
    // The street.
    { kind: 'cottage', col: 24.4, floorRow: 13, tiles: 5, height: 56, roof: 'slate' },
    { kind: 'winch', col: 33.5, floorRow: 13 },
    { kind: 'signpost', col: 35, floorRow: 13, points: 'left' },
    { kind: 'poppies', col: 37, floorRow: 13, count: 2 },
    { kind: 'poppies', col: 19.4, floorRow: 15, count: 3 },
    { kind: 'poppies', col: 24.1, floorRow: 17, count: 3 },
    { kind: 'poppies', col: 29, floorRow: 17, count: 3 },
    // The granary and the cellars.
    { kind: 'sacks', col: 16.2, floorRow: 15, count: 1 },
    { kind: 'sacks', col: 9.4, floorRow: 8, count: 1 },
    { kind: 'sacks', col: 12.8, floorRow: 8, count: 2 },
    { kind: 'barrels', col: 8.6, floorRow: 28, count: 2 },
    { kind: 'barrels', col: 21, floorRow: 28, count: 1 },
    { kind: 'barrels', col: 42.4, floorRow: 25, count: 2 },
    { kind: 'sacks', col: 48.2, floorRow: 28, count: 2 },
    { kind: 'sacks', col: 44.4, floorRow: 14, count: 1 },
  ],
  chains: [
    { door: { col: 8, row: 14 }, points: [[13.5, 11], [13.5, 9.5], [8.9, 9.5]] },
    { door: { col: 25, row: 27 }, points: [[17.5, 20], [17.5, 18.4], [24.6, 18.4], [24.6, 25]] },
    { door: { col: 34, row: 16 }, points: [[46.5, 10], [46.5, 6.5], [41.5, 6.5], [41.5, 14.5], [35, 14.5]] },
  ],
  cogs: [
    { col: 53.4, row: 10.6, reach: 40, turns: 'left' },
    { col: 50, row: 8.1, reach: 26, turns: 'right' },
    { col: 21.7, row: 20.4, reach: 32, turns: 'right' },
  ],
  wheels: [{ col: 37.6, row: 9.6, flumeTo: 39 }],
}

/** The room's id and name, and its look. */
export const LEVEL_META = { id: 'test-1-2-b', name: 'THE MILLRACE', artKit: ART_KIT } as const

/** The rows the test-room loader reads. */
export const LEVEL_ROWS = buildRows()
