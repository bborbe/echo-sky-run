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
