import { NO_ASSISTS, type Assists } from '../game/assists.ts'
import { buildGhostTrace, type GhostTrace } from '../game/ghost.ts'
import type { SimRules } from '../game/sim.ts'
import type { TileMap } from '../physics/tilemap.ts'
import { bestRunFor, bestTimeFor, type Save } from '../save/save.ts'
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
 * level's current layout, the stored value cannot be decoded, or the replay does not finish at the
 * stored best time. The trace is built through the simulation's own step from the stored inputs,
 * with the live sim's assists, so the ghost is the run and not a position table; a recording that
 * does not reproduce the best time is not shown, and the rest of the save is left alone.
 */
export function bestRunTrace(
  save: Save,
  levelId: string,
  map: TileMap,
  rules: SimRules,
  assists: Assists = NO_ASSISTS,
): GhostTrace | null {
  const encoded = bestRunFor(save, levelId)
  const bestTime = bestTimeFor(save, levelId)
  if (encoded === null || bestTime === null) return null
  try {
    const inputs = decodeInputs(encoded)
    const expectedFrames = Math.round(bestTime * 60)
    if (inputs.length === 0 || inputs.length !== expectedFrames) return null
    const trace = buildGhostTrace(map, inputs, rules, { assists, spawn: true, goalFrames: true })
    if (trace.goalFrames !== expectedFrames) return null
    return trace
  } catch {
    return null
  }
}
