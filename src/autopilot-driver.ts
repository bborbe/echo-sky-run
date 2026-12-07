/**
 * The `?autopilot=1` driver: it turns the shared scripted decision into the same `SimInput` the
 * keyboard produces, so the frame loop feeds it through `advance()` exactly as it feeds a player.
 *
 * It carries no level. The level arrives as the running sim, which is what lets one driver serve
 * every level the game ships — and what keeps this module free of any per-level import.
 *
 * The plan is one spot or an ordered list of them: a level with a single Echo beat names one X, a
 * level whose climb needs a placement on each arc names the list its own toolkit profile declares.
 * The order is consumed exactly as `runAutopilot` consumes `echoPlacements`, so the driver and the
 * toolkit play the same route.
 */

import type { SimInput, SimState } from './game/sim.ts'
import { autopilotDecision } from './toolkit/autopilot.ts'

/**
 * Where a run places its Echoes: one X, an ordered list of Xs, or `null` to never place one. A list
 * is consumed in order — each entry is placed at most once, and the run keeps the Echo available
 * until the last entry is spent.
 */
export type EchoPlan = number | readonly number[] | null

export interface AutopilotDriver {
  /** The input for the next fixed step, decided from the sim as it stands now. */
  input(sim: SimState): SimInput
  /** A new run starts with the Echo unplaced and the plan back at its first entry. */
  reset(): void
  /** True once the plan is spent, so a recording can be checked against it. */
  readonly echoPlaced: boolean
  /** How many Echoes this run has placed so far. */
  readonly echoesPlaced: number
}

/** Normalise a plan to its ordered spot list; a bare number is a one-entry list. */
function planSpots(plan: EchoPlan): readonly number[] {
  if (plan === null) return []
  return typeof plan === 'number' ? [plan] : plan
}

export function createAutopilotDriver(plan: EchoPlan): AutopilotDriver {
  const spots = planSpots(plan)
  let index = 0
  let echoUsed = false
  let placed = 0

  return {
    input(sim: SimState): SimInput {
      const nextEchoAtX = index < spots.length ? spots[index]! : null
      const decision = autopilotDecision(sim, nextEchoAtX, echoUsed)
      if (decision.echoReason === 'spot' && nextEchoAtX !== null) {
        index += 1
        // A plan with a next slot keeps the Echo available for it; the last slot latches the run,
        // exactly as a single-placement plan always did.
        echoUsed = index >= spots.length
      } else {
        echoUsed = decision.echoUsed
      }
      if (decision.echoPressed) placed += 1
      return {
        left: decision.left,
        right: decision.right,
        jump: decision.jump,
        jumpPressed: decision.jumpPressed,
        sprint: true,
        echoPressed: decision.echoPressed,
      }
    },
    reset(): void {
      index = 0
      echoUsed = false
      placed = 0
    },
    get echoPlaced(): boolean {
      return echoUsed
    },
    get echoesPlaced(): number {
      return placed
    },
  }
}
