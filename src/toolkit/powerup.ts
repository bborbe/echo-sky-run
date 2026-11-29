/**
 * The measure behind [[Platformer Level Rating Guide]] criterion 14 (power-up utility): does each
 * power-up grant anything on the casual route?
 *
 * A Mushroom only buys anything while Pip is Small (`src/game/sim.ts:436`), and the checkpoint grants
 * Super to a Small Pip that touches its flag (`sim.ts:475`). So after the checkpoint Pip is Super, and
 * a `?` block there grants nothing — unless a hazard between the checkpoint and the block could have
 * taken the tier away first. Before the checkpoint the player may still be Small, so a block there is
 * earned.
 *
 * Read off the level's own tile grid — the checkpoint column, the `?` columns and the hazard columns —
 * so the measure is deterministic and cheap, like the rest of the toolkit. Pure and DOM-free.
 */

import { tileAt, type TileMap } from '../physics/tilemap.ts'

/** The `?` tile that spawns a Mushroom. */
const POWER_UP_TILE = '?'
/** The checkpoint tile. The engine honours only the first one it finds. */
const CHECKPOINT_TILE = 'C'
/** Every tile that can take a Super Pip down to Small — the hazards a hit can come from. */
const HAZARD_TILES = new Set(['g', 't', 'b', 'w', 'r'])

/** What a level's power-ups do on the casual route. */
export interface PowerUpReport {
  /** After the checkpoint with no hazard between — always grants nothing. */
  readonly dead: readonly number[]
  /** After the checkpoint with a hazard between — earned only on a hit. */
  readonly marginal: readonly number[]
  /** Before the checkpoint — the player may still be Small, so it grants Super. */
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

/** The column of the first checkpoint, or null. The engine honours only the first `C`. */
export function checkpointColumn(map: TileMap): number | null {
  for (let col = 0; col < map.cols; col++) {
    for (let row = 0; row < map.rows; row++) {
      if (tileAt(map, col, row) === CHECKPOINT_TILE) return col
    }
  }
  return null
}

/**
 * Classify each power-up by where it sits relative to the checkpoint. Pure, so the known-positive
 * control can drive it without a level.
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

/** Read a level's power-up utility: which `?` blocks grant nothing, only on a hit, or Super. */
export function powerUpReport(map: TileMap): PowerUpReport {
  return classifyPowerUps(powerUpColumns(map), checkpointColumn(map), hazardColumns(map))
}
