/**
 * The measure behind [[Platformer Level Rating Guide]] criterion 14 (power-up utility): does each
 * power-up grant anything on the casual route?
 *
 * A Mushroom only buys anything while Pip is Small (`src/game/sim.ts`), and the level's **midpoint
 * flag** — the first checkpoint at or past the level's midpoint, or the one the level names
 * (`superFlagCol`) — grants Super to a Small Pip that touches it. So after that flag Pip is Super, and a `?` block there grants nothing unless a hazard
 * between could have taken the tier away first. Before it the player may still be Small, so a block
 * there is earned. An earlier respawn point is a pure respawn: it never grants Super, so a block
 * after one is still earned.
 *
 * Read off the level's own tile grid — the Super-granting checkpoint column, the `?` columns and the
 * hazard columns — so the measure is deterministic and cheap, like the rest of the toolkit. Pure and
 * DOM-free.
 */

import { isCheckpoint, tileAt, type TileMap } from '../physics/tilemap.ts'

/** The `?` tile that spawns a Mushroom. */
const POWER_UP_TILE = '?'
/** Every tile that can take a Super Pip down to Small — the hazards a hit can come from. */
const HAZARD_TILES = new Set(['g', 't', 'b', 'w', 'r'])

/** What a level's power-ups do on the casual route. */
export interface PowerUpReport {
  /** After the midpoint flag with no hazard between — always grants nothing. */
  readonly dead: readonly number[]
  /** After the midpoint flag with a hazard between — earned only on a hit. */
  readonly marginal: readonly number[]
  /** Before the midpoint flag — the player may still be Small, so it grants Super. */
  readonly earned: readonly number[]
}

/** The columns whose grid holds a tile matching `predicate`, left to right. */
function columnsOf(map: TileMap, predicate: (ch: string) => boolean): number[] {
  const columns: number[] = []
  for (let col = 0; col < map.cols; col++) {
    for (let row = 0; row < map.rows; row++) {
      if (predicate(tileAt(map, col, row))) {
        columns.push(col)
        break
      }
    }
  }
  return columns
}

/** The columns holding a `?` block, left to right. */
export function powerUpColumns(map: TileMap): number[] {
  return columnsOf(map, (ch) => ch === POWER_UP_TILE)
}

/** The columns holding a hazard, left to right. */
export function hazardColumns(map: TileMap): number[] {
  return columnsOf(map, (ch) => HAZARD_TILES.has(ch))
}

/**
 * The column of the checkpoint that grants Super: the first flag at or past the level's midpoint, or
 * null when the level has none there. Earlier respawn points are pure respawns — the engine grants
 * Super only at the midpoint flag (`src/game/sim.ts`, `superCheckpoint`) — so a `?` after one is
 * still earned.
 */
export function superCheckpointColumn(map: TileMap): number | null {
  const midpoint = map.cols / 2
  for (let col = 0; col < map.cols; col++) {
    if (col < midpoint) continue
    for (let row = 0; row < map.rows; row++) {
      if (isCheckpoint(tileAt(map, col, row))) return col
    }
  }
  return null
}

/**
 * Classify each power-up by where it sits relative to the Super-granting checkpoint. Pure, so the
 * known-positive control can drive it without a level.
 */
export function classifyPowerUps(
  powerUps: readonly number[],
  checkpointCol: number | null,
  hazards: readonly number[],
): PowerUpReport {
  const dead: number[] = []
  const marginal: number[] = []
  const earned: number[] = []
  for (const col of powerUps) {
    if (checkpointCol === null || col < checkpointCol) {
      earned.push(col)
      continue
    }
    const reverted = hazards.some((hazard) => hazard > checkpointCol && hazard < col)
    if (reverted) marginal.push(col)
    else dead.push(col)
  }
  return { dead, marginal, earned }
}

/** Read a level's power-up utility under its own rules: which `?` blocks grant nothing, only on a hit, or Super. */
export function powerUpReport(map: TileMap, rules: { readonly superFlagCol?: number } = {}): PowerUpReport {
  return classifyPowerUps(powerUpColumns(map), rules.superFlagCol ?? superCheckpointColumn(map), hazardColumns(map))
}
