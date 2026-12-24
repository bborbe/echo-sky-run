import type { GhostFrame, GhostTrace } from '../game/ghost.ts'
import { createSim, stepSim, type SimRules } from '../game/sim.ts'
import type { TileMap } from '../physics/tilemap.ts'
import { bestRunFor, bestTimeFor, type Save } from '../save/save.ts'
import { encodedFrameCount, iterateInputs } from './replay-format.ts'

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

/** What the best-run validation worker answers: the trace, or null when rejected or timed out. */
export interface BestRunGhostResponse {
  readonly id: number
  readonly trace: GhostTrace | null
  readonly timedOut: boolean
}

/** The outcome of validating one stored run: a trace, a rejection, or a budget timeout. */
export interface StoredRunValidation {
  readonly trace: GhostTrace | null
  readonly timedOut: boolean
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
 * How long a stored run's replay validation may take before the attempt is released without BEST.
 * Validation runs off the main thread; a valid clear within this budget shows its ghost.
 */
export const DEFAULT_VALIDATION_BUDGET_MS = 10000

/**
 * Build a stored run's ghost trace and prove it reproduces the stored best time: the inputs must
 * decode to the exact frame count the time names and replay to the flag on that frame. A run that
 * exceeds `budgetMs` reports a timeout so the caller can retry it rather than cache it as invalid.
 */
export function validateStoredRun(
  encoded: string,
  bestTime: number,
  map: TileMap,
  rules: SimRules,
  budgetMs: number = DEFAULT_VALIDATION_BUDGET_MS,
): StoredRunValidation {
  try {
    const expectedFrames = Math.round(bestTime * 60)
    // The save writer stores `frames / 60`; the same conversion must come back, so a time off by a
    // fraction of a frame cannot pass as the replay's finish.
    if (expectedFrames <= 0 || !Number.isSafeInteger(expectedFrames) || expectedFrames / 60 !== bestTime) {
      return { trace: null, timedOut: false }
    }
    if (encodedFrameCount(encoded, expectedFrames) !== expectedFrames) return { trace: null, timedOut: false }
    const sim = createSim(map, undefined, rules)
    const spawn = { x: sim.player.x, y: sim.player.y, facing: sim.player.vx < 0 ? -1 : 1 } as const
    const frames: GhostFrame[] = []
    const started = budgetMs > 0 ? performance.now() : 0
    let count = 0
    for (const input of iterateInputs(encoded, expectedFrames)) {
      stepSim(sim, input)
      frames.push({ x: sim.player.x, y: sim.player.y, facing: sim.player.vx < 0 ? -1 : 1 })
      count += 1
      if (budgetMs > 0 && (count & 1023) === 0 && performance.now() - started > budgetMs) {
        return { trace: null, timedOut: true }
      }
    }
    if (count !== expectedFrames || !sim.goalReached || sim.frames !== expectedFrames) {
      return { trace: null, timedOut: false }
    }
    return { trace: { frames, spawn }, timedOut: false }
  } catch {
    return { trace: null, timedOut: false }
  }
}

/** A stored run's trace, or null when invalid, timed out or unreadable. */
export function traceStoredRun(
  encoded: string,
  bestTime: number,
  map: TileMap,
  rules: SimRules,
  budgetMs: number = DEFAULT_VALIDATION_BUDGET_MS,
): GhostTrace | null {
  return validateStoredRun(encoded, bestTime, map, rules, budgetMs).trace
}

/**
 * The stored best run of `levelId` as a ghost trace, or null when the save holds none for the
 * level's current layout, the stored value cannot be decoded, or the replay does not finish at the
 * stored best time. The trace is built through the simulation's own step from the stored inputs, so
 * the ghost is the run and not a position table.
 */
export function bestRunTrace(
  save: Save,
  levelId: string,
  map: TileMap,
  rules: SimRules,
  budgetMs: number = DEFAULT_VALIDATION_BUDGET_MS,
): GhostTrace | null {
  const encoded = bestRunFor(save, levelId)
  const bestTime = bestTimeFor(save, levelId)
  if (encoded === null || bestTime === null) return null
  return traceStoredRun(encoded, bestTime, map, rules, budgetMs)
}
