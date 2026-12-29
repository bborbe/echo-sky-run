import { TILE } from '../physics/constants.ts'
import { isSolid, tileAt, type TileMap } from '../physics/tilemap.ts'

// Which flag is the one that makes Pip big: the flag the simulation placed at `superCheckpoint`
// (the first at or past the middle, or the level's own `superFlagCol`). A level that makes him big at
// the spawn (`superSpawn`) has no flag there, so no flag is marked. Drawing only — the rule stays the
// simulation's.

/** The one field this read needs, so a preview state and the drawn world answer alike. */
export interface SuperFlagState {
  readonly superCheckpoint?: { readonly x: number; readonly y: number } | null
}

/** True when the flag in the tile cell at (x, y) — tile pixels, top-left — is the one that grows Pip Super. */
export function isSuperFlag(state: SuperFlagState, x: number, y: number): boolean {
  const cell = state.superCheckpoint
  return cell !== undefined && cell !== null && cell.x === x && cell.y === y
}

/**
 * The bottom of the lowest solid tile overlapping the 16 px box at (x, top) — the mushroom on a flag's
 * pole top — or null when the box stands in open air. A ceiling over the pole top shortens the pole so
 * the mushroom sits below it; the cloth moves down with the top.
 */
export function flagCeilingBottom(map: TileMap, x: number, top: number): number | null {
  let bottom: number | null = null
  const first = Math.floor(x / TILE)
  const last = Math.floor((x + 15) / TILE)
  const r0 = Math.floor(top / TILE)
  const r1 = Math.floor((top + 15) / TILE)
  for (let r = r0; r <= r1; r++) {
    for (let c = first; c <= last; c++) {
      if (isSolid(tileAt(map, c, r))) bottom = Math.max(bottom ?? -Infinity, (r + 1) * TILE)
    }
  }
  return bottom
}
