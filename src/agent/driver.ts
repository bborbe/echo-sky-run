/**
 * The `?agent=1` driver: turns a trained policy into the same `SimInput` the keyboard produces, so
 * the learned policy plays through the browser's `advance()` exactly as the scripted autopilot does.
 *
 * It carries no level and no scripted decision. The input is the policy's own output for the
 * observation built from the running sim — the same `buildObservation` → `forwardLogits` →
 * `actionToInput` path the trainer used, so a policy that cleared in Node clears on screen.
 */

import type { SimInput, SimState } from '../game/sim.ts'
import { buildObservation, OBSERVATION_SIZE } from './observation.ts'
import { ACTION_SIZE, actionToInput, createPolicy, type ButtonState, type PolicyModel } from './policy.ts'

export interface AgentDriver {
  /** The input for the next fixed step, decided from the sim as it stands now. */
  input(sim: SimState): SimInput
  /** A new run starts with the button edges clear. */
  reset(): void
  /** The loaded model's name, for a debug readout or a check. */
  readonly modelName: string
}

export function createAgentDriver(model: PolicyModel): AgentDriver {
  if (model.inputSize !== OBSERVATION_SIZE) {
    throw new Error(`agent model expects ${model.inputSize} inputs, observation is ${OBSERVATION_SIZE}`)
  }
  const policy = createPolicy(model)
  const obs = new Float64Array(OBSERVATION_SIZE)
  const action: boolean[] = new Array<boolean>(ACTION_SIZE).fill(false)
  let prev: ButtonState = { jump: false, echo: false }

  return {
    input(sim: SimState): SimInput {
      buildObservation(sim, obs)
      policy.act(obs, action)
      const decoded = actionToInput(action, prev)
      prev = decoded.prev
      return decoded.input
    },
    reset(): void {
      prev = { jump: false, echo: false }
    },
    get modelName(): string {
      return model.name
    },
  }
}
