import { buildGhostTrace, type GhostTrace } from '../game/ghost.ts'
import type { SimRules } from '../game/sim.ts'
import type { TileMap } from '../physics/tilemap.ts'
import { bestRunFor, type Save } from '../save/save.ts'
import { decodeInputs } from './replay-format.ts'

/** The name tag the player's own best run carries. Uppercase: the font has no lowercase. */
export const BEST_GHOST_LABEL = 'BEST'

/**
 * True when the address asks for particular ghosts (`?ghosts=`, `?ghost=1`, `?challenge=`). Those
 * pages draw only the ghosts they ask for: the player's BEST ghost stays off beside them.
 */
export function onlyRequestedGhosts(search: string): boolean {
  const params = new URLSearchParams(search)
  return params.has('ghosts') || params.has('ghost') || params.has('challenge')
}

/**
 * The stored best run of `levelId` as a ghost trace, or null when the save holds none for the
 * level's current layout or the stored value cannot be decoded. The trace is built through the
 * simulation's own step from the stored inputs, so the ghost is the run and not a position table.
 */
export function bestRunTrace(save: Save, levelId: string, map: TileMap, rules: SimRules): GhostTrace | null {
  const encoded = bestRunFor(save, levelId)
  if (encoded === null) return null
  try {
    const inputs = decodeInputs(encoded)
    if (inputs.length === 0) return null
    return buildGhostTrace(map, inputs, rules)
  } catch {
    return null
  }
}
