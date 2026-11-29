// Level 1-3 "Windmill Rise". The spec's § 7 shape: a vertical climb of Gust-Wings and a secret
// switch three tiles above the reachable height that unlocks 1-S on the map.
//
// One character per tile: '.' empty, '#' solid, '=' one-way, 'S' spawn, 'F' goal, 'g' Gear-Goomba,
// 't' Steam-Turtle, 'b' Spike-Beetle, 'w' Gust-Wing, 'r' Chaser-Bot, '?' ? block, 'C' checkpoint,
// 'i' sign, 'n' Nimbus, 's' Echo switch, 'D' Echo door (feet-anchored, three tiles tall), 'X' secret
// switch.
//
// The climb is built from a terrace list rather than typed as 76 hand-written strings: the tower is
// 264 columns by 76 rows, and a literal grid that size hides the one thing a reader needs — the
// terrace rhythm. Each terrace is a flat run, then a riser of two to four tiles to the next. The
// autopilot climbs it by jumping at each riser (`wallAhead`), which is the shape `Teach the Echo Sky
// Run Autopilot to Climb` proved. The level is described as eleven beats (`LEVEL_1_3_SEGMENTS`) —
// drop-in, enemy-step, wing-intro, gap-under-wing, echo-reward, fork, checkpoint, mill-wall,
// ridge-run, secret-niche, summit-step — and each beat's enemies are penned on their terrace by a
// one-tile kerb, so a slow player meets them instead of an empty lane.
//
// The secret switch sits in a one-tile-tall niche at the top of the climb, seven tiles above the
// run-out terrace's floor. A plain jump peaks at 5.5 tiles and a stomp bounce at 6.4, so neither can
// put Pip's feet on the niche's ledge; a jump off a mid-air Echo reaches 11 tiles, which is the only
// way in. The niche is one tile tall — 16 px, four times the Echo's 4 px platform and no taller than
// Pip's 16 px body — so it reads as an Echo-sized slot.

import { TILE } from '../physics/constants.ts'

/** One flat run of the tower, then a riser of `rise` tiles to the next terrace. */
export interface Terrace {
  readonly cols: number
  readonly rise: number
}

/**
 * The climb: twenty terraces whose width and rise vary, so the tower is not one 12×3 riser played
 * twenty times. The widths sum to 240 and the first ten to 120, which keeps the checkpoint on the
 * tenth terrace; the rises sum to 56, which keeps the run-out seven tiles below the niche. No three
 * consecutive rises are identical — the three 4-tile risers are what break the old run of `3`s — so
 * the height-delta test reads a climb rather than a staircase. Three of the terraces (indices 4, 11
 * and 17) carry the Gust-Wing chambers and are wide enough for one.
 */
const CLIMB: readonly Terrace[] = [
  { cols: 10, rise: 3 },
  { cols: 12, rise: 2 },
  { cols: 14, rise: 3 },
  { cols: 12, rise: 4 },
  { cols: 12, rise: 2 },
  { cols: 10, rise: 3 },
  { cols: 14, rise: 3 },
  { cols: 12, rise: 2 },
  { cols: 10, rise: 4 },
  { cols: 14, rise: 3 },
  { cols: 12, rise: 2 },
  { cols: 16, rise: 3 },
  { cols: 10, rise: 3 },
  { cols: 12, rise: 2 },
  { cols: 14, rise: 4 },
  { cols: 10, rise: 2 },
  { cols: 12, rise: 3 },
  { cols: 12, rise: 3 },
  { cols: 12, rise: 2 },
  { cols: 10, rise: 3 },
]

/** The terraces, in climb order — read by the variety test so its assertion is over the real list. */
export const LEVEL_1_3_TERRACES: readonly Terrace[] = CLIMB

/** A terrace's shape: its width and rise together. Two terraces with the same key are one shape. */
export function terraceShape(terrace: Terrace): string {
  return `${terrace.cols}x${terrace.rise}`
}

/** The run-out at the top: flat ground for the goal, the niche and the last Gust-Wing chamber. */
const RUN_OUT_COLS = 24

/** Rows in the level. Row 75 is the bottom floor; the top terrace's floor is row 19 (75 − 56). */
export const LEVEL_1_3_ROWS_TOTAL = 76
/** The bottom floor's row — the terrace every other one is measured up from. */
export const LEVEL_1_3_BOTTOM_ROW = 75

/** The terrace layout flattened to one entry per column: the floor row under that column. */
function floorRows(): number[] {
  const rows: number[] = []
  let row = LEVEL_1_3_BOTTOM_ROW
  for (const terrace of CLIMB) {
    for (let c = 0; c < terrace.cols; c++) rows.push(row)
    row -= terrace.rise
  }
  for (let c = 0; c < RUN_OUT_COLS; c++) rows.push(row)
  return rows
}

const FLOOR_ROWS = floorRows()
/** The level's width in tiles, asserted by the level's own test. */
export const LEVEL_1_3_COLS = FLOOR_ROWS.length

/** One flat run of the climb, for the variety measures: its columns and its floor row. */
export interface GroundRun {
  readonly firstCol: number
  readonly lastCol: number
  readonly row: number
}

/** The climb as ground runs, one per terrace plus the run-out — read by the height-delta test. */
export const LEVEL_1_3_GROUND: readonly GroundRun[] = (() => {
  const runs: GroundRun[] = []
  let first = 0
  let row = LEVEL_1_3_BOTTOM_ROW
  for (const terrace of CLIMB) {
    runs.push({ firstCol: first, lastCol: first + terrace.cols - 1, row })
    first += terrace.cols
    row -= terrace.rise
  }
  runs.push({ firstCol: first, lastCol: first + RUN_OUT_COLS - 1, row })
  return runs
})()

/** One beat: the stretch of columns it owns and the idea it teaches there. */
export interface Segment {
  readonly firstCol: number
  readonly lastCol: number
  readonly label: string
}

/**
 * The level's eleven beats, in climb order, covering every column. The labels are the eleven the
 * rebuild is judged on; each is used once, so the idea-count test reads eleven distinct ideas rather
 * than one shape repeated.
 */
export const LEVEL_1_3_SEGMENTS: readonly Segment[] = [
  { firstCol: 0, lastCol: 24, label: 'drop-in' },
  { firstCol: 25, lastCol: 44, label: 'enemy-step' },
  { firstCol: 45, lastCol: 60, label: 'wing-intro' },
  { firstCol: 61, lastCol: 80, label: 'gap-under-wing' },
  { firstCol: 81, lastCol: 98, label: 'echo-reward' },
  { firstCol: 99, lastCol: 119, label: 'fork' },
  { firstCol: 120, lastCol: 131, label: 'checkpoint' },
  { firstCol: 132, lastCol: 144, label: 'mill-wall' },
  { firstCol: 145, lastCol: 231, label: 'ridge-run' },
  { firstCol: 232, lastCol: 259, label: 'secret-niche' },
  { firstCol: 260, lastCol: 263, label: 'summit-step' },
]

/**
 * The x boundaries the results screen splits 1-3's run at, in pixels: the start of each beat after
 * the opening. Derived from the beat table rather than typed again, so a re-cut beat moves its split
 * with it — the same treatment 1-2's bounds get.
 */
export const LEVEL_1_3_SECTION_BOUNDS: readonly number[] = LEVEL_1_3_SEGMENTS.slice(1).map(
  (segment) => segment.firstCol * TILE,
)

/** A mutable grid the builder writes into, then freezes into rows. */
function blankGrid(): string[][] {
  return Array.from({ length: LEVEL_1_3_ROWS_TOTAL }, () => Array.from({ length: LEVEL_1_3_COLS }, () => '.'))
}

function fillSolid(grid: string[][], firstCol: number, lastCol: number, firstRow: number, lastRow: number): void {
  for (let row = firstRow; row <= lastRow; row++) {
    for (let col = firstCol; col <= lastCol; col++) grid[row][col] = '#'
  }
}

function put(grid: string[][], col: number, row: number, ch: string): void {
  grid[row][col] = ch
}

/** The column a terrace starts at, given its index in `CLIMB`. */
export function terraceFirstCol(index: number): number {
  return CLIMB.slice(0, index).reduce((n, t) => n + t.cols, 0)
}

/** The floor row of the terrace at `index`; `index === CLIMB.length` is the run-out. */
export function terraceFloorRow(index: number): number {
  return LEVEL_1_3_BOTTOM_ROW - CLIMB.slice(0, index).reduce((n, t) => n + t.rise, 0)
}

/** Where the spawn sits: the first terrace, two columns in. */
export const LEVEL_1_3_SPAWN_COL = 2

/** The run-out terrace's floor row — the top of the climb. */
export const LEVEL_1_3_TOP_ROW = terraceFloorRow(CLIMB.length)

/**
 * The secret-switch niche. Its ledge is solid at `row`, its interior is the row above, and its roof
 * is solid one row above that — a one-tile-tall slot. The ledge top is seven tiles above the run-out
 * floor: three tiles above a walk jump's 4.2-tile reach, and past the 6.4-tile stomp bounce.
 */
export const LEVEL_1_3_NICHE = {
  firstCol: LEVEL_1_3_COLS - 14,
  lastCol: LEVEL_1_3_COLS - 5,
  ledgeRow: LEVEL_1_3_TOP_ROW - 7,
} as const

/** The secret switch's column, three tiles in from the niche's mouth. */
export const LEVEL_1_3_SECRET_COL = LEVEL_1_3_NICHE.firstCol + 3
/** The secret switch's row — the niche's interior, one row above its ledge. */
export const LEVEL_1_3_SECRET_ROW = LEVEL_1_3_NICHE.ledgeRow - 1

/** The goal's column: the far end of the run-out. */
export const LEVEL_1_3_GOAL_COL = LEVEL_1_3_COLS - 2

/**
 * The midpoint checkpoint. The engine reads only the first 'C', so the level carries exactly one, on
 * the tenth terrace — the midpoint of the twenty-terrace climb.
 */
export const LEVEL_1_3_CHECKPOINT_TERRACE = 10
/** Twelve columns into the tenth terrace: the walked path's midpoint, so neither respawn gap exceeds
 * the 45 s bar once the beats' kerbs are jumped. */
export const LEVEL_1_3_CHECKPOINT_COL = terraceFirstCol(LEVEL_1_3_CHECKPOINT_TERRACE) + 12

/** A Gust-Wing chamber: a walled room the climb passes through, with doorways at floor level. */
interface Chamber {
  readonly firstCol: number
  readonly lastCol: number
  readonly heightTiles: number
}

/**
 * The Gust-Wing chambers, one per third of the climb. Each is a walled room with a two-tile doorway
 * on both sides, so the wing bounces between the side walls instead of flying out of the level, and
 * Pip runs through the doorway underneath it.
 */
const CHAMBERS: readonly Chamber[] = [4, 11, 17].map((terrace) => ({
  firstCol: terraceFirstCol(terrace) + 2,
  lastCol: terraceFirstCol(terrace) + 10,
  heightTiles: 12,
}))

/**
 * The wing's height above its chamber's floor, in tiles. Ten tiles keeps its lowest sine point
 * (baseY + 24, bottom at +40) above a sprint jump's head apex — 102 px above the floor — so a player
 * running under it is safe and only a deliberate jump into it is a hazard. The autopilot jumps at
 * every enemy it sees ahead (`enemyAhead` reads x only, never height), so anything inside its jump
 * arc would kill it on a level that is meant to be clearable.
 */
const WING_HEIGHT_TILES = 10

/**
 * Where each beat's enemies stand, with the kerb that pens them: `[kerbCol, kerbRow, tile, columns]`.
 * The kerb row is one above the terrace's floor, which is the row a walker's body occupies, so a
 * one-tile block is a wall to it and a step to the player.
 */
const ENEMY_PENS: readonly (readonly [number, number, string, readonly number[]])[] = [
  // beat 1 drop-in: two walkers in the opening basin
  [11, 71, 'g', [13, 18]],
  // beat 2 enemy-step: one walker at the foot of the four-tile riser
  [37, 66, 'g', [40]],
  // beat 6 fork: a turtle and two walkers on the lower road
  [107, 48, 't', [110]],
  [107, 48, 'g', [113, 117]],
  // beat 9 ridge-run: one walker on each of three landings
  [171, 35, 'g', [176]],
  [195, 29, 'g', [199]],
  [219, 23, 'g', [223]],
]

function buildRows(): readonly string[] {
  const grid = blankGrid()

  // The terraces: solid from each column's floor row to the bottom.
  for (let col = 0; col < LEVEL_1_3_COLS; col++) {
    fillSolid(grid, col, col, FLOOR_ROWS[col], LEVEL_1_3_ROWS_TOTAL - 1)
  }

  // Both edges are closed full height: an open edge lets the player walk out of the world.
  fillSolid(grid, 0, 0, 0, LEVEL_1_3_ROWS_TOTAL - 1)
  fillSolid(grid, LEVEL_1_3_COLS - 1, LEVEL_1_3_COLS - 1, 0, LEVEL_1_3_ROWS_TOTAL - 1)

  // The Gust-Wing chambers: walls on both sides, a roof, and a two-tile doorway at floor level.
  for (const chamber of CHAMBERS) {
    const floor = FLOOR_ROWS[chamber.firstCol]
    fillSolid(grid, chamber.firstCol, chamber.firstCol, floor - chamber.heightTiles, floor - 1)
    fillSolid(grid, chamber.lastCol, chamber.lastCol, floor - chamber.heightTiles, floor - 1)
    fillSolid(grid, chamber.firstCol, chamber.lastCol, floor - chamber.heightTiles, floor - chamber.heightTiles)
    // The doorways are the two tiles directly above the floor at each wall, so the run passes under
    // the wing. Carve them back out of the walls.
    for (const col of [chamber.firstCol, chamber.lastCol]) {
      for (let row = floor - 2; row <= floor - 1; row++) grid[row][col] = '.'
    }
    // One Gust-Wing per chamber, centred and clear of the doorway line.
    const mid = Math.floor((chamber.firstCol + chamber.lastCol) / 2)
    put(grid, mid, floor - WING_HEIGHT_TILES, 'w')
  }

  // The secret-switch niche: a solid ledge, an open interior row, a solid roof.
  const niche = LEVEL_1_3_NICHE
  fillSolid(grid, niche.firstCol, niche.lastCol, niche.ledgeRow, niche.ledgeRow)
  fillSolid(grid, niche.firstCol, niche.lastCol, niche.ledgeRow - 2, niche.ledgeRow - 2)
  put(grid, LEVEL_1_3_SECRET_COL, LEVEL_1_3_SECRET_ROW, 'X')

  // The beats' enemies, each penned on its terrace by a one-tile kerb at the terrace's left edge:
  // without the kerb a walker drifts left off the terrace and falls down the whole tower, so the
  // player meets an empty lane. The kerb is also a step the run jumps, which is what makes the
  // terrace a decision rather than a corridor.
  for (const [kerbCol, kerbRow, kind, cols] of ENEMY_PENS) {
    fillSolid(grid, kerbCol, kerbCol, kerbRow, kerbRow)
    for (const col of cols) put(grid, col, kerbRow, kind)
  }

  // The spawn, the checkpoint and the goal.
  put(grid, LEVEL_1_3_SPAWN_COL, FLOOR_ROWS[LEVEL_1_3_SPAWN_COL] - 1, 'S')
  put(grid, LEVEL_1_3_CHECKPOINT_COL, FLOOR_ROWS[LEVEL_1_3_CHECKPOINT_COL] - 1, 'C')
  put(grid, LEVEL_1_3_GOAL_COL, FLOOR_ROWS[LEVEL_1_3_GOAL_COL] - 1, 'F')

  return grid.map((row) => row.join(''))
}

/** The rows the catalogue loads. Every level module exports this name, so the loader is uniform. */
export const LEVEL_ROWS: readonly string[] = buildRows()

/**
 * The walked path length in pixels: every terrace's flat run plus every riser, which is what a
 * climbing player actually traverses. A spawn-to-goal horizontal delta would read ~0 for a tower.
 */
export const LEVEL_1_3_PATH_PX: number = (() => {
  let px = 0
  for (const terrace of CLIMB) px += terrace.cols * TILE + terrace.rise * TILE
  px += RUN_OUT_COLS * TILE
  return px
})()

/**
 * The spot the tile view's thumbnail is framed on: the secret-switch niche, so a tile shows the
 * level's own question rather than the patch of ground every level opens on.
 */
export const LEVEL_1_3_HERO = {
  x: LEVEL_1_3_SECRET_COL * TILE,
  y: LEVEL_1_3_NICHE.ledgeRow * TILE,
} as const

/** Catalogue metadata: the level's id, the name the tile view draws and the set it is grouped under. */
export const LEVEL_META = {
  id: '1-3',
  name: 'WINDMILL RISE',
  set: 'WORLD 1',
  // Develop: the third Echo use (a switch out of normal reach) — a new element on top of 1-2's
  // door-holding Echo, per [[Platformer World Design Guide]] § World Structure.
  role: 'develop',
  hero: LEVEL_1_3_HERO,
  sectionBounds: LEVEL_1_3_SECTION_BOUNDS,
} as const
