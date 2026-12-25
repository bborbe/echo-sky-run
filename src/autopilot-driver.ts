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

import { EchoHold } from './echo/echo.ts'
import { simRoomWarp, type SimInput, type SimState } from './game/sim.ts'
import { autopilotDecision, createEchoHoldPlan } from './toolkit/autopilot.ts'

/**
 * Where a run places its Echoes: one X, an ordered list of Xs, or `null` to never place one. A list
 * is consumed in order — each entry is placed at most once, and the run keeps the Echo available
 * until the last entry is spent.
 *
 * A warp level adds the holds: `{ place, holdAtX }` names the X spots where the run presses and
 * holds the Echo key for `WARP_HOLD_F` frames to warp back to the newest live Echo, in the order it
 * reaches them (see `createEchoHoldPlan`). `place` is the same placement plan as above.
 */
export type EchoPlan = number | readonly number[] | null | EchoPlanSteps

export interface EchoPlanSteps {
  readonly place?: number | readonly number[] | null
  readonly holdAtX?: readonly number[]
}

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
  if (typeof plan === 'number') return [plan]
  if (Array.isArray(plan)) return plan
  const place = (plan as EchoPlanSteps).place ?? null
  return place === null ? [] : typeof place === 'number' ? [place] : place
}

/** The hold spots of a plan; only the object form carries any. */
function planHolds(plan: EchoPlan): readonly number[] {
  return plan !== null && typeof plan === 'object' && !Array.isArray(plan) ? ((plan as EchoPlanSteps).holdAtX ?? []) : []
}

export function createAutopilotDriver(plan: EchoPlan): AutopilotDriver {
  const spots = planSpots(plan)
  const holds = planHolds(plan)
  const holdPlan = createEchoHoldPlan(holds)
  const behaviour = holds.length > 0 ? { holdEcho: holdPlan.hold } : undefined
  const echoHold = new EchoHold()
  let index = 0
  let echoUsed = false
  let placed = 0
  let holding = false

  return {
    input(sim: SimState): SimInput {
      const nextEchoAtX = index < spots.length ? spots[index]! : null
      const decision = autopilotDecision(sim, nextEchoAtX, echoUsed, behaviour, holding)
      if (decision.echoReason === 'spot' && nextEchoAtX !== null) {
        index += 1
        // A plan with a next slot keeps the Echo available for it; the last slot latches the run,
        // exactly as a single-placement plan always did.
        echoUsed = index >= spots.length
      } else {
        echoUsed = decision.echoUsed
      }
      if (decision.echoPressed) placed += 1
      const echoHeldF = echoHold.frames(decision.echoHeld, decision.echoPressed, sim.frames)
      holding = decision.echoHeld
      const input: SimInput = {
        left: decision.left,
        right: decision.right,
        jump: decision.jump,
        jumpPressed: decision.jumpPressed,
        sprint: true,
        echoPressed: decision.echoPressed,
      }
      // A warp level carries the count on every frame, as the game's keyboard input does; every other
      // level keeps the exact inputs it always produced — no `echoHeldF` at all.
      return simRoomWarp(sim) ? { ...input, echoHeldF } : input
    },
    reset(): void {
      index = 0
      echoUsed = false
      placed = 0
      holding = false
      echoHold.reset()
      holdPlan.reset()
    },
    get echoPlaced(): boolean {
      return echoUsed
    },
    get echoesPlaced(): number {
      return placed
    },
  }
}
