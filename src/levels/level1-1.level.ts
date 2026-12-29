// Level 1-1 "FIRST FLIGHT". Pip starts in a meadow with the goal flag on a stone balcony right above
// him and a great mill on the horizon. The balcony cannot be reached from below, so he runs right into
// a hollow where a painted board shows a key and a double. A plank hangs six tiles up; a jump tops out
// at four, falls back onto grass and costs nothing, until he leaves an Echo at the top of a jump and
// springs over. Behind the gallery he drops into a well and does it the other way round: he steps off a
// perch, leaves the Echo in the fall and springs up past the lip. The same move then carries him across the one real pit, and the valley opens under the
// mill itself. He walks beneath its sails, climbs behind it and turns round: the way home starts on
// the far side of the turning wheel. He springs from his Echo through the sails; a miss lands on grass
// he can see before he leaps, and the stair behind the mill is a few steps away. Then he runs home over
// the old aqueduct, above everything he came through, and drops to the flag.
//
// Two storeys, two materials: the valley is earth and grass, everything above it is mill stone. The
// upper storey is one unbroken lid from the balcony to the curtain at col 36, and every roof beyond it
// stands ten tiles or more over the valley (a jump plus an Echo climbs 8.2), so the way up is the mill.
//
// One character per tile: '.' empty, '#' solid, '=' one-way, 'S' spawn, 'F' goal, 'C' checkpoint,
// 'f' a checkpoint claimed from its own floor up, 'g' Gear-Goomba, '?' ? block, 'n' Nimbus, 'm' windmill, 'i' the Echo board.
import type { ArtKit } from './art-kit.ts'
import { TILE } from '../physics/constants.ts'

const COLS = 80
const ROWS = 30
/** The level's height without the well: the valley's grass and the earth under it. */
const VALLEY_ROWS = 23
/** How far the painted hills sink per px of the camera's height. */
const HILLS_SINK = 0.18

/** The wheel's hub cell. Everything at the mill is placed from it. */
export const MILL = { col: 61, row: 10 } as const
/** The launch ledge's grass, the grass below it that catches a missed leap, and the first roof home. */
export const LAUNCH_ROW = 12
export const CATCH_ROW = 16
export const HOME_ROW = 5
/**
 * The well at the gallery's end. A shaft drops him onto a perch; the grass is four below it, the plank out
 * two above it and six above the grass. So he needs an Echo either way: left in the fall off the perch,
 * or at the top of a jump from the grass. The stone lip between shaft and plank is what keeps a jump off the
 * perch from the plank. It is two thick down to its foot, a row over the plank, and two over the perch: with
 * more air under it a late jump gets round it, with less Super Pip could not leave the perch.
 */
export const WELL = { fromCol: 33, toCol: 38, perchRow: 22, floorRow: 26, plankRow: 20, plankCol: 36 } as const
/** The deadly pit's columns, first and last. */
export const PIT = { fromCol: 40, toCol: 47 } as const
/** The roof-home checkpoint's column (roof row 5, just past the big leap): small Pip comes back here. */
export const ROOF_CHECKPOINT_COL = 57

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
  // The well behind the gallery: shaft, perch, lip, grass, and the plank out to the pit's edge.
  ground(g, WELL.fromCol, WELL.toCol, WELL.floorRow)
  fill(g, 34, 35, 15, WELL.plankRow - 1)
  fill(g, WELL.fromCol, WELL.fromCol, WELL.perchRow, WELL.perchRow, '=')
  fill(g, WELL.plankCol, WELL.toCol, WELL.plankRow, WELL.plankRow, '=')
  // The checkpoint shelf and the pit. Its far bank stands two tiles higher than the shelf: that is
  // what keeps eight tiles beyond a jump without an Echo, run-up and all. Past the bank the valley
  // floor drops away under the mill.
  ground(g, WELL.toCol + 1, PIT.fromCol - 1, WELL.plankRow)
  ground(g, PIT.toCol + 1, 78, 21)
  ground(g, PIT.toCol + 1, PIT.toCol + 5, 18)
  ground(g, 52, 53, 20)

  // --- the mill and the stair behind it
  g[MILL.row][MILL.col] = 'm'
  // The launch tower with a grassy shoulder on its near side, and the passage beneath both. The hub
  // stands two rows over the ledge and the first roof seven, so a leap sprung from an Echo at the top of
  // a jump crosses the wheel at its hub and comes down on the roof from above.
  fill(g, 65, 71, LAUNCH_ROW, 17)
  fill(g, 63, 64, CATCH_ROW, 17)
  ground(g, 75, 78, 18)
  fill(g, 73, 76, 15, 15, '=')
  fill(g, 72, 74, 12, 12, '=')
  // The loft.
  fill(g, 75, 78, 6, 6)

  // --- the way home: the roofs, right to left
  // The first roof ends in a lip over the wheel, with its last tile a one-way plank: a board that carries
  // him up past the roof's end is not knocked off it. A jump without an Echo that bounces off a plank
  // still comes up under the stone; a leap from above, or a hop off a plank ridden past it, does not.
  fill(g, 46, 56, HOME_ROW, HOME_ROW)
  fill(g, 57, 57, HOME_ROW, HOME_ROW, '=')
  // The mill gate: it frames the wheel on the way in, and stops a missed leap from sailing past the
  // valley floor into the pit.
  fill(g, 54, 55, HOME_ROW, 17)
  // Down in steps over the pit, with no hole to fall through: the hard part is over.
  fill(g, 44, 46, 6, 6)
  fill(g, 41, 44, 7, 7)
  fill(g, 9, 42, 8, 8)
  // Three pens in the aqueduct's channel, a stomp's bounce apart: one, two, three, all the way home.
  // Whichever way they walk, the next one is within a bounce; the walls between them are stepping
  // stones for a player who would rather not.
  fill(g, 20, 36, 9, 9)
  for (const col of [21, 26, 31]) {
    fill(g, col, col + 3, 8, 8, '.')
    g[8][col + 1] = 'g'
  }
  // The curtain that keeps the gallery's exit from the roofs.
  fill(g, 36, 36, 8, 15)
  // The last thing before the drop: a ruined cloister to run through, with a ? block in its roof.
  fill(g, 12, 18, 4, 4)
  g[4][15] = '?'
  // The goal tower and its balcony, over the start.
  fill(g, 9, 10, 7, 14)
  fill(g, 1, 10, 14, 14)

  g[19][2] = 'S'
  g[13][3] = 'F'
  g[20][17] = 'i'
  // Claimed from its own floor up: the way through the well passes under it.
  g[19][36] = 'f'
  g[20][56] = 'C'
  // The roof-home checkpoint, just past the big leap: a small Pip knocked down on the run home
  // comes back on the roof, not at the foot of the mill. The way out passes right below it, so it is
  // the kind that claims from its own floor up, never from below.
  g[4][ROOF_CHECKPOINT_COL] = 'f'
  g[15][29] = 'g'
  g[5][77] = 'n'

  return g.map((row) => row.join(''))
}

const ART_KIT: ArtKit = {
  name: 'windmill-meadows',
  // The far mill stands in the first screen's open sky, and has slid out of view before the near one
  // comes into it. The hills sink by the camera's height over the level's floor; `rise` takes out what the rows
  // dug for the well alone would add to that.
  horizon: { shift: -82, millFactor: 0.6, sink: HILLS_SINK, rise: (ROWS - VALLEY_ROWS) * TILE * HILLS_SINK },
  stone: [
    // The upper storey, end to end: balcony, tower, aqueduct, curtain, the hop, the gate.
    { fromCol: 1, toCol: 10, fromRow: 7, toRow: 14 },
    { fromCol: 11, toCol: 57, fromRow: 4, toRow: 14 },
    { fromCol: 36, toCol: 36, fromRow: 15, toRow: 15 },
    { fromCol: 54, toCol: 55, fromRow: 15, toRow: 17 },
    { fromCol: 0, toCol: 0, fromRow: 0, toRow: 14 },
    // The launch tower and the loft.
    { fromCol: 65, toCol: 71, fromRow: 12, toRow: 17 },
    { fromCol: 75, toCol: 78, fromRow: 6, toRow: 6 },
    { fromCol: 79, toCol: 79, fromRow: 0, toRow: 17 },
  ],
  echoSpots: [{ col: 36.6, row: 23.2 }],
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
    { kind: 'poppies', col: 35.2, floorRow: 26, count: 3 },
    // The bank over the pit, and the mill's own meadow.
    { kind: 'poppies', col: 48.4, floorRow: 18, count: 5 },
    { kind: 'buttercups', col: 51, floorRow: 18, count: 2 },
    { kind: 'fence', col: 54.1, floorRow: 21, tiles: 1.6 },
    { kind: 'poppies', col: 57.2, floorRow: 21, count: 3 },
    { kind: 'poppies', col: 63.6, floorRow: 21, count: 5 },
    { kind: 'buttercups', col: 67.4, floorRow: 21, count: 3 },
    // The grass that catches a missed leap: bright, so it is seen from the ledge above.
    { kind: 'poppies', col: 63.1, floorRow: 16, count: 3 },
    { kind: 'buttercups', col: 64.4, floorRow: 16, count: 1 },
    // Behind the mill.
    { kind: 'poppies', col: 72.4, floorRow: 21, count: 4 },
    { kind: 'fence', col: 76.2, floorRow: 18, tiles: 2.6 },
    // The roofs home.
    { kind: 'poppies', col: 48, floorRow: 5, count: 3 },
    { kind: 'pinwheel', col: 47.2, floorRow: 5, height: 26 },
    { kind: 'poppies', col: 41.6, floorRow: 7, count: 3 },
    { kind: 'pinwheel', col: 36.6, floorRow: 8, height: 20 },
    { kind: 'pinwheel', col: 30.4, floorRow: 8, height: 20 },
    { kind: 'pinwheel', col: 25.4, floorRow: 8, height: 20 },
    { kind: 'poppies', col: 38, floorRow: 8, count: 4 },
    { kind: 'arcade', col: 12, floorRow: 8, tiles: 6.6, height: 48 },
    { kind: 'poppies', col: 16.4, floorRow: 4, count: 3 },
    { kind: 'pinwheel', col: 9.8, floorRow: 7, height: 20 },
  ],
}

/** Width of the level in tiles, asserted by the level's own test. */
export const LEVEL_1_1_COLS = COLS

/**
 * Where the level's sections end, in x pixels: the Echo plank's lip, the pit's lip, and the valley
 * checkpoint under the mill. The goal ends the last section. The results screen splits a run here
 * so a player reads which stretch cost the time.
 */
export const LEVEL_1_1_SECTION_BOUNDS: readonly number[] = [
  23 * TILE,
  PIT.fromCol * TILE,
  56 * TILE,
]

/**
 * The spot the tile view's thumbnail is framed on: the windmill leap, the level's set piece — the
 * launch tower, the wheel and the roof the Echo leap comes down on.
 */
export const LEVEL_1_1_HERO = {
  x: (MILL.col + 0.5) * TILE,
  y: (MILL.row + 0.5) * TILE,
} as const

/** Catalogue metadata: the level's id, the name the tile view draws and the set it is grouped under. */
export const LEVEL_META = {
  id: '1-1',
  name: 'FIRST FLIGHT',
  set: 'WORLD 1',
  role: 'intro',
  hero: LEVEL_1_1_HERO,
  sectionBounds: LEVEL_1_1_SECTION_BOUNDS,
  // The well goes seven rows deeper than the rest of the level needs, and the view would sink with it.
  // The way home passes over the first three: they hold for the valley alone.
  looks: [
    // The hollow, seen from the terrace he drops off.
    { fromCol: 8, showCol: 15, showRow: 12, showRowDown: true, rowOnly: true, belowRow: 15 },
    // From the perch down to the grass, once he is in the shaft.
    { fromCol: WELL.fromCol, showCol: WELL.fromCol + 2, showRow: 14, showRowDown: true, rowOnly: true, belowRow: 15, inAir: true },
    // The rest of the grass, under the lip: the view rests as it does anywhere, and the next look is not for here.
    { fromCol: WELL.fromCol + 2, showCol: WELL.toCol + 1, rowOnly: true, belowRow: 15 },
    // And before that down the shaft as far as the perch: from the gallery, in the jump off it, and as far as the
    // end of the lip, so that a jump across the shaft does not send the view down and up again.
    { fromCol: 26, showCol: WELL.toCol, showRow: 9, showRowDown: true, rowOnly: true, belowRow: 9, inAir: true },
    // The whole wheel, from the grass under it.
    { fromCol: PIT.toCol + 1, showCol: COLS, showRow: 9, rowOnly: true },
  ],
  artKit: ART_KIT,
} as const

/** The rows the catalogue loads. Every level module exports this name, so the loader is uniform. */
export const LEVEL_ROWS = buildRows()
export const LEVEL_1_1_ROWS = LEVEL_ROWS
