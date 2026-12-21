// Test room "FIRST FLIGHT" — the candidate for the rebuilt level 1-1, loaded from `?level=test-1-1`.
//
// What the player sees, tries, fails and enjoys: Pip starts in a meadow with the goal flag on a stone
// balcony right above him and a great mill on the horizon. The balcony cannot be reached from below, so
// he runs right into a hollow where a painted board shows a key and a double. A plank hangs six tiles
// up; a jump tops out at four, falls back onto grass and costs nothing, until he leaves an Echo at the
// top of a jump and springs over. The same move then carries him across the one real pit, and the
// valley opens under the mill itself. He walks beneath its sails, climbs behind it and turns round: the
// way home starts on the far side of the turning wheel. He springs from his Echo through the sails; a
// miss lands on grass he can see before he leaps, and the stair behind the mill is a few steps away.
// Then he runs home over the old aqueduct, above everything he came through, and drops to the flag.
//
// Two storeys, two materials: the valley is earth and grass, everything above it is mill stone. The
// upper storey is one unbroken lid from the balcony to the curtain at col 36, and every roof beyond it
// stands ten tiles or more over the valley (a jump plus an Echo climbs 8.2), so the way up is the mill.
//
// One character per tile: '.' empty, '#' solid, '=' one-way, 'S' spawn, 'F' goal, 'C' checkpoint,
// 'g' Gear-Goomba, '?' ? block, 'n' Nimbus, 'm' windmill, 'i' the Echo board.
import type { ArtKit } from '../art-kit.ts'

const COLS = 80
const ROWS = 23

/** The wheel's hub cell. Everything at the mill is placed from it. */
export const MILL = { col: 61, row: 10 } as const
/** The launch ledge's grass, the grass below it that catches a missed leap, and the first roof home. */
export const LAUNCH_ROW = 12
export const CATCH_ROW = 16
export const HOME_ROW = 10
/** The deadly pit's columns, first and last. */
export const PIT = { fromCol: 39, toCol: 46 } as const

type Grid = string[][]

function fill(grid: Grid, c0: number, c1: number, r0: number, r1: number, ch = '#'): void {
  for (let row = r0; row <= r1; row++) for (let col = c0; col <= c1; col++) grid[row][col] = ch
}

/** Ground from its top row down to the bottom of the level. */
function ground(grid: Grid, c0: number, c1: number, top: number): void {
  fill(grid, c0, c1, top, ROWS - 1)
}

function buildRows(): readonly string[] {
  const g: Grid = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => '.'))
  fill(g, 0, 0, 0, ROWS - 1)
  fill(g, COLS - 1, COLS - 1, 0, ROWS - 1)

  // --- the way out: the valley, left to right
  ground(g, 1, 7, 20)
  ground(g, 8, 10, 19)
  ground(g, 11, 14, 18)
  // The hollow, and the burrow under the terrace with a ? block in its roof.
  ground(g, 15, 23, 21)
  ground(g, 24, 25, 20)
  fill(g, 12, 14, 19, 20, '.')
  g[18][13] = '?'
  // The Echo lesson: a plank six up. It starts well right of the board, so the first Echo stands in
  // open air, and it is one-way: an Echo is refused where it would overlap a solid tile.
  fill(g, 23, 25, 15, 15, '=')
  // The gallery behind it has a dip that pens a walker.
  ground(g, 26, 26, 15)
  ground(g, 27, 31, 16)
  ground(g, 32, 32, 15)
  ground(g, 33, 33, 18)
  // The checkpoint shelf and the pit. Its far bank stands two tiles higher than the shelf: that is
  // what keeps eight tiles beyond a jump without an Echo, run-up and all. Past the bank the valley
  // floor drops away under the mill.
  ground(g, 34, PIT.fromCol - 1, 20)
  ground(g, PIT.toCol + 1, 78, 21)
  ground(g, PIT.toCol + 1, PIT.toCol + 5, 18)
  ground(g, 52, 53, 20)

  // --- the mill and the stair behind it
  g[MILL.row][MILL.col] = 'm'
  // The launch tower with a grassy shoulder on its near side, and the passage beneath both.
  fill(g, 67, 71, LAUNCH_ROW, 17)
  fill(g, 64, 66, CATCH_ROW, 17)
  ground(g, 75, 78, 18)
  fill(g, 73, 76, 15, 15, '=')
  fill(g, 72, 74, 12, 12, '=')
  // The loft.
  fill(g, 75, 78, 6, 6)

  // --- the way home: the roofs, right to left
  fill(g, 46, 55, HOME_ROW, HOME_ROW)
  // The mill gate: it frames the wheel on the way in, and stops a missed leap from sailing past the
  // valley floor into the pit.
  fill(g, 54, 55, HOME_ROW, 17)
  // A hop up over the pit.
  fill(g, 40, 43, 8, 8)
  // The aqueduct, with a pen in its channel and the curtain that keeps the gallery's exit from it.
  fill(g, 9, 37, 8, 8)
  fill(g, 25, 36, 9, 10)
  fill(g, 26, 31, 8, 8, '.')
  fill(g, 36, 36, 8, 15)
  fill(g, 17, 21, 7, 7)
  // The goal tower and its balcony, over the start.
  fill(g, 9, 10, 7, 14)
  fill(g, 1, 10, 14, 14)

  g[19][2] = 'S'
  g[13][3] = 'F'
  g[20][17] = 'i'
  g[19][36] = 'C'
  g[20][58] = 'C'
  g[15][29] = 'g'
  g[8][29] = 'g'
  g[5][77] = 'n'

  return g.map((row) => row.join(''))
}

const ART_KIT: ArtKit = {
  name: 'windmill-meadows',
  // The far mill stands in the first screen's open sky, and has slid out of view before the near one
  // comes into it.
  horizon: { shift: -82, millFactor: 0.6, sink: 0.28 },
  stone: [
    // The upper storey, end to end: balcony, tower, aqueduct, curtain, the hop, the gate.
    { fromCol: 1, toCol: 10, fromRow: 7, toRow: 14 },
    { fromCol: 11, toCol: 55, fromRow: 7, toRow: 14 },
    { fromCol: 36, toCol: 36, fromRow: 15, toRow: 15 },
    { fromCol: 54, toCol: 55, fromRow: 15, toRow: 17 },
    { fromCol: 0, toCol: 0, fromRow: 0, toRow: 14 },
    // The launch tower and the loft.
    { fromCol: 67, toCol: 71, fromRow: 12, toRow: 17 },
    { fromCol: 75, toCol: 78, fromRow: 6, toRow: 6 },
    { fromCol: 79, toCol: 79, fromRow: 0, toRow: 17 },
  ],
  decor: [
    { kind: 'arch', col: 11, tiles: 7, row: 8, rightFloor: 21 },
    // The start: flowers round Pip, a fence along the terrace, the goal's own bunting of poppies.
    { kind: 'poppies', col: 1.1, floorRow: 20, count: 2 },
    { kind: 'poppies', col: 4.6, floorRow: 20, count: 4 },
    { kind: 'buttercups', col: 6.8, floorRow: 20, count: 2 },
    { kind: 'pinwheel', col: 9.4, floorRow: 19, height: 24 },
    { kind: 'poppies', col: 5.2, floorRow: 14, count: 4 },
    // The hollow and the gallery.
    { kind: 'buttercups', col: 21.2, floorRow: 21, count: 3 },
    { kind: 'poppies', col: 22.6, floorRow: 21, count: 2 },
    { kind: 'poppies', col: 24.4, floorRow: 20, count: 2 },
    { kind: 'poppies', col: 28.2, floorRow: 16, count: 4 },
    { kind: 'poppies', col: 34.2, floorRow: 20, count: 2 },
    // The bank over the pit, and the mill's own meadow.
    { kind: 'poppies', col: 48.4, floorRow: 18, count: 5 },
    { kind: 'buttercups', col: 51, floorRow: 18, count: 2 },
    { kind: 'fence', col: 54.2, floorRow: 21, tiles: 3.2 },
    { kind: 'poppies', col: 58.8, floorRow: 21, count: 2 },
    { kind: 'poppies', col: 62.8, floorRow: 21, count: 5 },
    { kind: 'buttercups', col: 65.6, floorRow: 21, count: 3 },
    // The grass that catches a missed leap: bright, so it is seen from the ledge above.
    { kind: 'poppies', col: 64, floorRow: 16, count: 4 },
    { kind: 'buttercups', col: 66.1, floorRow: 16, count: 2 },
    // Behind the mill.
    { kind: 'poppies', col: 72.4, floorRow: 21, count: 4 },
    { kind: 'fence', col: 76.2, floorRow: 18, tiles: 2.6 },
    // The roofs home.
    { kind: 'poppies', col: 48, floorRow: 10, count: 3 },
    { kind: 'pinwheel', col: 47.2, floorRow: 10, height: 26 },
    { kind: 'poppies', col: 33, floorRow: 8, count: 3 },
    { kind: 'poppies', col: 22.6, floorRow: 8, count: 4 },
    { kind: 'pinwheel', col: 12.4, floorRow: 8, height: 22 },
    { kind: 'poppies', col: 14, floorRow: 8, count: 3 },
  ],
}

/** The room's id and name, and its look. */
export const LEVEL_META = { id: 'test-1-1', name: 'FIRST FLIGHT', artKit: ART_KIT } as const

/** The rows the test-room loader reads. */
export const LEVEL_ROWS = buildRows()
