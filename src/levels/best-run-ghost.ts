import { buildGhostTrace, type GhostTrace } from '../game/ghost.ts'
import type { SimRules } from '../game/sim.ts'
import type { TileMap } from '../physics/tilemap.ts'
import { bestRunFor, bestTimeFor, type Save } from '../save/save.ts'
import { decodeInputs, encodedFrameCount } from './replay-format.ts'

/** The name tag the player's own best run carries. Uppercase: the font has no lowercase. */
export const BEST_GHOST_LABEL = 'BEST'

/** What the best-run validation worker receives: one stored run and the level it replays on. */
export interface BestRunGhostRequest {
  readonly id: number
  readonly rows: readonly string[]
  readonly rules: SimRules
  readonly encoded: string
  readonly bestTime: number
}

/** What the best-run validation worker answers: the trace, or null when the run is rejected. */
export interface BestRunGhostResponse {
  readonly id: number
  readonly trace: GhostTrace | null
}

/**
 * True when the address asks for particular ghosts (`?ghosts=`, `?challenge=`). Those pages draw
 * only the ghosts they ask for: the player's BEST ghost stays off beside them.
 */
export function onlyRequestedGhosts(search: string): boolean {
  const params = new URLSearchParams(search)
  return params.has('ghosts') || params.has('challenge')
}

/**
 * The longest stored run the ghost validation will expand and replay. A longer or malformed save
 * releases the attempt without BEST rather than spending unbounded time or memory on it.
 */
export const MAX_GHOST_FRAMES = 300000

/**
 * Build a stored run's ghost trace and prove it reproduces the stored best time: the inputs must
 * decode to the exact frame count the time names and replay to the flag on that frame. Null when
 * any check fails; the caller leaves the rest of the save alone.
 */
export function traceStoredRun(encoded: string, bestTime: number, map: TileMap, rules: SimRules): GhostTrace | null {
  try {
    const expectedFrames = Math.round(bestTime * 60)
    // The save writer stores `frames / 60`; the same conversion must come back, so a time off by a
    // fraction of a frame cannot pass as the replay's finish.
    if (
      expectedFrames <= 0 ||
      expectedFrames > MAX_GHOST_FRAMES ||
      !Number.isSafeInteger(expectedFrames) ||
      expectedFrames / 60 !== bestTime
    ) {
      return null
    }
    if (encodedFrameCount(encoded, expectedFrames) !== expectedFrames) return null
    const inputs = decodeInputs(encoded, expectedFrames)
    if (inputs.length !== expectedFrames) return null
    const trace = buildGhostTrace(map, inputs, rules, { spawn: true, goalFrames: true })
    if (trace.goalFrames !== expectedFrames) return null
    return trace
  } catch {
    return null
  }
}

/**
 * The stored best run of `levelId` as a ghost trace, or null when the save holds none for the
 * level's current layout, the stored value cannot be decoded, or the replay does not finish at the
 * stored best time. The trace is built through the simulation's own step from the stored inputs, so
 * the ghost is the run and not a position table.
 */
export function bestRunTrace(save: Save, levelId: string, map: TileMap, rules: SimRules): GhostTrace | null {
  const encoded = bestRunFor(save, levelId)
  const bestTime = bestTimeFor(save, levelId)
  if (encoded === null || bestTime === null) return null
  return traceStoredRun(encoded, bestTime, map, rules)
}
