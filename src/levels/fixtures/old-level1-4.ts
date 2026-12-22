/**
 * The retired level 1-4 "Piston Works" layout, kept as test sample data only.
 *
 * It is not a shipped level: the catalogue glob is `./*.level.ts` and this file lives under `fixtures/` with
 * a non-`.level.ts` name, so it can never enter the catalogue, the map or the bundle's level list. It is the
 * layout the general autopilot plays with its decoy Echo, and the one with five open pistons on a flat floor,
 * so the tests of the engine and the tools that were measured on it (the pistons' side contact, the decoy, the
 * fun plan of a run that ends early, the browser's decoy rehearsal) point here and keep their numbers, now
 * that `?level=1-4` is The Red Mill. `?level=test-old-1-4` loads it.
 */
// Level 1-4 "Piston Works". Built from the settled grey-box layout
// ([[Design the Echo Sky Run 1-4 Piston Works Funnel and Grey-Box Pick]] § Grey-Box Layout, candidate A).
//
// A flat floor carries the toolkit autopilot's route and the decoy gauntlet at the spacing
// `test-piston-trap` proves: a Chaser-Bot ahead, two piston columns whose waits let it close in, and a
// gap where the Echo is placed to park it. The two intro pistons have no ceiling, so they cannot crush
// (`crushedByPiston` needs solid within reach above Pip's head) — they are timing walls, solid only on
// the retract half. Above the lead-in runs an open one-way deck: the no-fail decoy rehearsal, with the
// lead-in Chaser-Bot on the floor beneath it (see `OLD_LEVEL_1_4_SHELF`).
//
// The back half reprises the level's one question — "can you leave your Echo where the Chaser-Bot will
// chase it instead of you?" — as a floor gauntlet rather than a second decoy: a drop shelf puts a bot
// on the runner's head, three open piston walls time the run, and two pits break the flat tail.
// The Echo is spent once, in the intro; a second placement is toolkit work, so nothing past col 147
// may depend on one.
//
// The shelf IS in the autopilot's first jump arc, so the run is not the shelf-free one — measured:
// 1615 f with the open shelf and the back-half gauntlet.
//
// One character per tile: '.' empty, '#' solid, '=' one-way, 'S' spawn, 'F' goal, 'g' Gear-Goomba,
// 't' Steam-Turtle, 'b' Spike-Beetle, '?' ? block, 'C' checkpoint, 'r' Chaser-Bot, 'p' piston.
// Both edges are closed full height.

import { TILE } from '../../physics/constants.ts'

const COLS = 292
const ROWS = 14
/** The floor's top row. */
const FLOOR_ROW = 11
/** The one-way catwalk's row — four tiles above the floor. */
const CATWALK_ROW = 7
/** The lead-in shelf's row — above the floor lane, below the catwalk. */
const SHELF_ROW = 8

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
export const OLD_LEVEL_1_4_BOT_COL = 10
export const OLD_LEVEL_1_4_PISTONS = [16, 28] as const
export const OLD_LEVEL_1_4_GAP = { firstCol: 32, lastCol: 34 } as const
/**
 * The open shelf over the lead-in. The autopilot's first jump (forced by the spawn-pocket wall)
 * rises through it and comes down on it.
 *
 * The shelf is the level's no-fail decoy rehearsal: it runs out over the lead-in Chaser-Bot
 * (`OLD_LEVEL_1_4_BOT_COL`), which patrols the open floor beneath it. A player standing on the shelf is
 * above the bot's reach — a Chaser-Bot moves horizontally only and never climbs — so the deck is the
 * fail-free space. This replaces the lidded cage that used to sit up here: that read as an
 * unreachable enemy trapped in an alcove above the spawn (the operator's 2026-12-06 report). The bot
 * below is on the same open floor the rest of the level uses; it can walk the whole lead-in, it
 * simply cannot climb onto the deck.
 *
 * From the deck, a jump and an Echo mid-air drops the Echo below the player and nearer the bot than
 * the player is, so the bot turns and parks under it (the decoy). When the Echo expires the bot
 * targets Pip again. A missed placement costs nothing: the player lands back on the deck, the air
 * charge refills on solid ground, and the bot never reaches him.
 *
 * The deck's end sits two tiles past the bot so a player who walks off it lands beyond the bot's
 * resting spot rather than on top of it.
 *
 * A Gear-Goomba on the shelf was tried and dropped: it walks into the spawn jump, and the jitter
 * check dies at frame 41 with the jump 2 frames late.
 */
// Measured-fun round 2026-12-09 (fixes the review's `firstChoice` entry): the shelf is extended from
// col 12 to col 13, making it 13 tiles = 208 px ≥ the rubric's ½-screen (199 px), so it now counts as
// an option-class route fork — the opening has a meaningful choice (shelf vs floor) from frame 0
// instead of `firstChoice: none` at 3.72 s. The bot stays at col 10 so the no-Echo bypass still
// catches Pip. The review's `trapped` entry is NOT fixed here: the lead-in bot moves only 3.8 px
// because its Echo/Pip targets straddle it, and moving it to col 8/9 makes the bot move but lets the
// no-Echo bypass clear the level; a patrol behaviour (engine) or a fast-route re-derivation is the
// next round's design call. (Shelf 15 + bot 9 made the level PASS but broke the fast route; reverted.)
export const OLD_LEVEL_1_4_SHELF = { firstCol: 1, lastCol: 13, row: SHELF_ROW } as const
/** The first catwalk tier. The back half is a floor gauntlet, so the second tier is gone. */
export const OLD_LEVEL_1_4_CATWALK = [{ firstCol: 56, lastCol: 96 }] as const
/** The reward on the first catwalk's upper tier, so taking the high line pays. */
export const OLD_LEVEL_1_4_CATWALK_REWARD_COL = 66
/**
 * The back half's drop shelf: a one-way ledge with a Chaser-Bot on it. The bot reads as *above* Pip,
 * which `chaserBehind` excludes, so it never spends the Echo — it drops onto the runner's head instead.
 */
export const OLD_LEVEL_1_4_DROP_SHELF = { firstCol: 139, lastCol: 144, row: SHELF_ROW } as const
export const OLD_LEVEL_1_4_DROP_BOT_COL = 142
/**
 * The back half's pistons. All three are open timing walls, like the intro pair: no ceiling, so they
 * cannot crush (`crushedByPiston` needs solid within reach above Pip's head) and they are solid only on
 * the retract half.
 *
 * A ceilinged crush corridor was tried and removed: the engine does not stop the stroke at terrain, so
 * the crush probe (48 px above Pip's head) sits inside the stroke and no ceiling row can both crush and
 * clear it. Measured on the merged piston engine: with a ceiling the autopilot waits forever (3000 f,
 * 0 deaths); with the wait disabled it dies in the corridor at frame 1228. Without ceilings it clears.
 */
export const OLD_LEVEL_1_4_BACK_PISTONS = [178, 226, 269] as const
/** The two back-half pits that break the flat tail. Both are three tiles, the intro gap's width. */
export const OLD_LEVEL_1_4_BACK_PITS = [
  { firstCol: 208, lastCol: 210 },
  { firstCol: 247, lastCol: 249 },
] as const
/** The single checkpoint. The engine reads only the first `C` (`sim.ts:220`), so the layout's second
 * checkpoint at col 196 is not written — it would be inert until the engine supports more than one. */
export const OLD_LEVEL_1_4_CHECKPOINT_COL = 146
/** The one ? block: on the floor run before the checkpoint, three rows above the floor. */
export const OLD_LEVEL_1_4_POWER_UP_COL = 124
export const OLD_LEVEL_1_4_GOAL_COL = 288

function buildRows(): readonly string[] {
  const grid = blank()

  // The flat floor, cut by the decoy gap and the two back-half pits.
  fillSolid(grid, 0, COLS - 1, FLOOR_ROW, ROWS - 1)
  for (const hole of [OLD_LEVEL_1_4_GAP, ...OLD_LEVEL_1_4_BACK_PITS]) {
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
  put(grid, OLD_LEVEL_1_4_BOT_COL, FLOOR_ROW - 1, 'r')
  for (const col of OLD_LEVEL_1_4_PISTONS) put(grid, col, FLOOR_ROW - 1, 'p')

  // The open one-way shelf over the lead-in — the no-fail rehearsal deck over the floor bot.
  for (let col = OLD_LEVEL_1_4_SHELF.firstCol; col <= OLD_LEVEL_1_4_SHELF.lastCol; col++) {
    put(grid, col, OLD_LEVEL_1_4_SHELF.row, '=')
  }

  // The one-way catwalk tier, with a walker on it (overhead, not ahead).
  for (const seg of OLD_LEVEL_1_4_CATWALK) {
    for (let col = seg.firstCol; col <= seg.lastCol; col++) put(grid, col, CATWALK_ROW, '=')
  }
  put(grid, 76, CATWALK_ROW - 1, 'g')
  // The first catwalk's reward: a ? block above its tier, so taking the high line pays. The floor has
  // no reachable block between col 124 and the goal, which is what makes this a route choice.
  put(grid, OLD_LEVEL_1_4_CATWALK_REWARD_COL, CATWALK_ROW - 3, '?')

  // The pacing beat on the floor, clear of the catwalk edges so its jump is not blind.
  put(grid, 110, FLOOR_ROW - 1, 'g')
  // The ? sits before the checkpoint, where Pip may still be Small, so the Mushroom it drops is
  // earned by the time the drop-shelf bot lands on him.
  put(grid, OLD_LEVEL_1_4_POWER_UP_COL, 8, '?')

  // The back half: the drop shelf and its bot, then the three open piston timing walls.
  for (let col = OLD_LEVEL_1_4_DROP_SHELF.firstCol; col <= OLD_LEVEL_1_4_DROP_SHELF.lastCol; col++) {
    put(grid, col, OLD_LEVEL_1_4_DROP_SHELF.row, '=')
  }
  put(grid, OLD_LEVEL_1_4_DROP_BOT_COL, OLD_LEVEL_1_4_DROP_SHELF.row - 1, 'r')
  for (const col of OLD_LEVEL_1_4_BACK_PISTONS) put(grid, col, FLOOR_ROW - 1, 'p')

  // The spawn, the checkpoint and the goal. No sign: ECHO_HINT re-teaches 1-1's placement, not the decoy.
  put(grid, 1, FLOOR_ROW - 1, 'S')
  put(grid, OLD_LEVEL_1_4_CHECKPOINT_COL, FLOOR_ROW - 1, 'C')
  put(grid, OLD_LEVEL_1_4_GOAL_COL, FLOOR_ROW - 1, 'F')

  return grid.map((row) => row.join(''))
}

/**
 * The x boundaries the results screen splits 1-4's run at, in pixels: the start of each beat after
 * the opening — the first gap, the catwalk, the checkpoint and each back pit. Derived from the
 * level's own named beats rather than typed again, so a re-cut beat moves its split with it.
 *
 * The first bound is the one the measured-fun round judged: S0 runs from the spawn to the first gap,
 * and its golden-replay checkpoint is what the approved section is locked by.
 */
export const OLD_LEVEL_1_4_SECTION_BOUNDS: readonly number[] = [
  OLD_LEVEL_1_4_GAP.firstCol * TILE,
  OLD_LEVEL_1_4_CATWALK[0].firstCol * TILE,
  OLD_LEVEL_1_4_CHECKPOINT_COL * TILE,
  OLD_LEVEL_1_4_BACK_PITS[0].firstCol * TILE,
  OLD_LEVEL_1_4_BACK_PITS[1].firstCol * TILE,
]

/** The spot the tile view's thumbnail was framed on. */
export const OLD_LEVEL_1_4_HERO = { x: 16 * TILE, y: SHELF_ROW * TILE } as const

/** The rows, exactly as the level shipped them. */
export const OLD_LEVEL_1_4_ROWS: readonly string[] = buildRows()

/** The walked path length in pixels: the full width, which is what a runner traverses. */
export const OLD_LEVEL_1_4_PATH_PX = COLS * TILE
