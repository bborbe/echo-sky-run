// Level 1-4 "Piston Works". Built from the settled grey-box layout
// ([[Design the Echo Sky Run 1-4 Piston Works Funnel and Grey-Box Pick]] § Grey-Box Layout, candidate A).
//
// A flat floor carries the toolkit autopilot's route and the decoy gauntlet at the spacing
// `test-piston-trap` proves: a Chaser-Bot ahead, two piston columns whose waits let it close in, and a
// gap where the Echo is placed to park it. The two intro pistons have no ceiling, so they cannot crush
// (`crushedByPiston` needs solid within reach above Pip's head) — they are timing walls, solid only on
// the retract half. Above the lead-in sits an open one-way shelf.
//
// The back half reprises the level's one question — "can you leave your Echo where the Chaser-Bot will
// chase it instead of you?" — as a floor gauntlet rather than a second decoy: a drop shelf puts a bot
// on the runner's head, two crush corridors pin him under a ceiling, and two pits break the flat tail.
// The Echo is spent once, in the intro; a second placement is toolkit work, so nothing past col 147
// may depend on one.
//
// The shelf IS in the autopilot's first jump arc, so the run is not the shelf-free one — measured:
// 1588 f with the open shelf and the back-half gauntlet.
//
// One character per tile: '.' empty, '#' solid, '=' one-way, 'S' spawn, 'F' goal, 'g' Gear-Goomba,
// 't' Steam-Turtle, 'b' Spike-Beetle, '?' ? block, 'C' checkpoint, 'r' Chaser-Bot, 'p' piston.
// Both edges are closed full height.

import { TILE } from '../physics/constants.ts'

const COLS = 292
const ROWS = 14
/** The floor's top row. */
const FLOOR_ROW = 11
/** The one-way catwalk's row — four tiles above the floor. */
const CATWALK_ROW = 7
/** The lead-in shelf's row — above the floor lane, below the catwalk. */
const SHELF_ROW = 8
/**
 * The crush ceilings' row. `solidAbove` probes the 48 px band above a standing Pip's head, so a solid
 * row here is what turns a piston column into a crush rather than a hazard he brushes past.
 */
const CEILING_ROW = SHELF_ROW

function blank(): string[][] {
  return Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => '.'))
}

function fillSolid(grid: string[][], firstCol: number, lastCol: number, firstRow: number, lastRow: number): void {
  for (let row = firstRow; row <= lastRow; row++) {
    for (let col = firstCol; col <= lastCol; col++) grid[row][col] = '#'
  }
}

function put(grid: string[][], col: number, row: number, ch: string): void {
  grid[row][col] = ch
}

/** The decoy gauntlet on the floor: a bot ahead, two pistons, then the gap. */
export const LEVEL_1_4_BOT_COL = 10
export const LEVEL_1_4_PISTONS = [16, 28] as const
export const LEVEL_1_4_GAP = { firstCol: 32, lastCol: 34 } as const
/**
 * The open shelf over the lead-in. The autopilot's first jump (forced by the spawn-pocket wall)
 * rises through it and comes down on it.
 *
 * It once carried a caged Chaser-Bot — a no-fail decoy intro walled into its own lidded cell. Played,
 * that read as an unreachable enemy trapped in an alcove above the spawn (the operator's 2026-12-06
 * report), so the cage is gone and the shelf is empty. A Gear-Goomba on it was tried and dropped:
 * it walks into the spawn jump, and the jitter check dies at frame 41 with the jump 2 frames late.
 */
export const LEVEL_1_4_SHELF = { firstCol: 1, lastCol: 8, row: SHELF_ROW } as const
/** The first catwalk tier. The back half is a floor gauntlet, so the second tier is gone. */
export const LEVEL_1_4_CATWALK = [{ firstCol: 56, lastCol: 96 }] as const
/** The reward on the first catwalk's upper tier, so taking the high line pays. */
export const LEVEL_1_4_CATWALK_REWARD_COL = 66
/**
 * The back half's drop shelf: a one-way ledge with a Chaser-Bot on it. The bot reads as *above* Pip,
 * which `chaserBehind` excludes, so it never spends the Echo — it drops onto the runner's head instead.
 */
export const LEVEL_1_4_DROP_SHELF = { firstCol: 139, lastCol: 144, row: SHELF_ROW } as const
export const LEVEL_1_4_DROP_BOT_COL = 142
/**
 * The crush corridors: a piston under a solid ceiling, so a pinned Pip is crushed rather than brushed.
 * The ceiling spans the piston's whole reach so there is no gap to squeeze through.
 *
 * Measured (2026-12-06): the crush fires only while Pip stands inside the column in the first part of
 * the extend stroke — t 0–16 Small, t 0–31 Super. The ceiling sits flush on the piston's rest top, so
 * the moving box overlaps the ceiling tile on 118 of 120 frames and its full-reach box (y 96..128)
 * sits above the ceiling: the engine does not stop the stroke at terrain. No ceiling can both crush
 * and clear the stroke — the crush probe reaches 48 px above Pip's head, which is inside the stroke —
 * so the visible pass-through is engine work, not a misplaced tile here.
 */
export const LEVEL_1_4_CEILINGS = [
  { firstCol: 174, lastCol: 193 },
  { firstCol: 222, lastCol: 233 },
] as const
/** The back half's pistons. The first two sit under a ceiling; the exit one is open, a timing gate. */
export const LEVEL_1_4_BACK_PISTONS = [178, 226, 269] as const
/** The two back-half pits that break the flat tail. Both are three tiles, the intro gap's width. */
export const LEVEL_1_4_BACK_PITS = [
  { firstCol: 208, lastCol: 210 },
  { firstCol: 247, lastCol: 249 },
] as const
/** The single checkpoint. The engine reads only the first `C` (`sim.ts:220`), so the layout's second
 * checkpoint at col 196 is not written — it would be inert until the engine supports more than one. */
export const LEVEL_1_4_CHECKPOINT_COL = 146
/** The one ? block: on the floor run before the checkpoint, three rows above the floor. */
export const LEVEL_1_4_POWER_UP_COL = 124
export const LEVEL_1_4_GOAL_COL = 288

function buildRows(): readonly string[] {
  const grid = blank()

  // The flat floor, cut by the decoy gap and the two back-half pits.
  fillSolid(grid, 0, COLS - 1, FLOOR_ROW, ROWS - 1)
  for (const hole of [LEVEL_1_4_GAP, ...LEVEL_1_4_BACK_PITS]) {
    for (let col = hole.firstCol; col <= hole.lastCol; col++) {
      for (let row = FLOOR_ROW; row < ROWS; row++) grid[row][col] = '.'
    }
  }

  // Both edges closed full height.
  fillSolid(grid, 0, 0, 0, ROWS - 1)
  fillSolid(grid, COLS - 1, COLS - 1, 0, ROWS - 1)

  // A spawn pocket: a one-tile wall the bot cannot cross, so retreating left is safe, not a corner.
  put(grid, 2, FLOOR_ROW - 1, '#')

  // The decoy gauntlet on the floor.
  put(grid, LEVEL_1_4_BOT_COL, FLOOR_ROW - 1, 'r')
  for (const col of LEVEL_1_4_PISTONS) put(grid, col, FLOOR_ROW - 1, 'p')

  // The open one-way shelf over the lead-in.
  for (let col = LEVEL_1_4_SHELF.firstCol; col <= LEVEL_1_4_SHELF.lastCol; col++) {
    put(grid, col, LEVEL_1_4_SHELF.row, '=')
  }

  // The one-way catwalk tier, with a walker on it (overhead, not ahead).
  for (const seg of LEVEL_1_4_CATWALK) {
    for (let col = seg.firstCol; col <= seg.lastCol; col++) put(grid, col, CATWALK_ROW, '=')
  }
  put(grid, 76, CATWALK_ROW - 1, 'g')
  // The first catwalk's reward: a ? block above its tier, so taking the high line pays. The floor has
  // no reachable block between col 124 and the goal, which is what makes this a route choice.
  put(grid, LEVEL_1_4_CATWALK_REWARD_COL, CATWALK_ROW - 3, '?')

  // The pacing beat on the floor, clear of the catwalk edges so its jump is not blind.
  put(grid, 110, FLOOR_ROW - 1, 'g')
  // The ? sits before the checkpoint, where Pip may still be Small, so the Mushroom it drops is
  // earned by the time the drop-shelf bot lands on him.
  put(grid, LEVEL_1_4_POWER_UP_COL, 8, '?')

  // The back half: the drop shelf and its bot, then the two crush corridors and the exit piston.
  for (let col = LEVEL_1_4_DROP_SHELF.firstCol; col <= LEVEL_1_4_DROP_SHELF.lastCol; col++) {
    put(grid, col, LEVEL_1_4_DROP_SHELF.row, '=')
  }
  put(grid, LEVEL_1_4_DROP_BOT_COL, LEVEL_1_4_DROP_SHELF.row - 1, 'r')
  for (const ceiling of LEVEL_1_4_CEILINGS) {
    fillSolid(grid, ceiling.firstCol, ceiling.lastCol, CEILING_ROW, CEILING_ROW)
  }
  for (const col of LEVEL_1_4_BACK_PISTONS) put(grid, col, FLOOR_ROW - 1, 'p')

  // The spawn, the checkpoint and the goal. No sign: ECHO_HINT re-teaches 1-1's placement, not the decoy.
  put(grid, 1, FLOOR_ROW - 1, 'S')
  put(grid, LEVEL_1_4_CHECKPOINT_COL, FLOOR_ROW - 1, 'C')
  put(grid, LEVEL_1_4_GOAL_COL, FLOOR_ROW - 1, 'F')

  return grid.map((row) => row.join(''))
}

/** Catalogue metadata: id, name, set and the hero spot the tile view frames. */
export const LEVEL_META = {
  id: '1-4',
  name: 'PISTON WORKS',
  set: 'WORLD 1',
  // Twist: the Echo as a decoy for Chaser-Bots — a known element used against expectation, per
  // [[Platformer World Design Guide]] § World Structure.
  role: 'twist',
  hero: { x: 16 * TILE, y: SHELF_ROW * TILE },
} as const

/** The rows the catalogue loads. */
export const LEVEL_ROWS: readonly string[] = buildRows()

/** The walked path length in pixels: the full width, which is what a runner traverses. */
export const LEVEL_1_4_PATH_PX = COLS * TILE
