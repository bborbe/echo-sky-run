/**
 * The policy network and the one place its weights are laid out: a single-hidden-layer MLP with a
 * tanh hidden layer and a linear output layer, one logit per button.
 *
 * The forward pass is a pure function of the flattened parameter array and the observation, so the
 * trainer can evaluate a perturbed parameter vector without building a model object, and the browser
 * driver can run the very same arithmetic on the very same weights. The action is the sign of each
 * logit: a logit above zero is that button held.
 *
 * There is no scripted decision anywhere in here — the output is a function of the observation and
 * the learned weights alone, which is what makes a clear evidence of learning rather than of a
 * hard-coded route.
 */

/** The five buttons the policy decides, in this order. */
export const ACTIONS = ['left', 'right', 'jump', 'sprint', 'echo'] as const
/** One value per button: the action vector the policy emits. */
export const ACTION_SIZE = ACTIONS.length

/** Provenance the trainer writes beside the weights so a run is auditable. */
export interface ModelMeta {
  /** The seed the whole run used; re-running the trainer with it reproduces the weights. */
  readonly seed: number
  /** Episodes evaluated before the deterministic policy first cleared the level. */
  readonly episodesToFirstClear: number
  /** The best episode return the run reached. */
  readonly bestReward: number
  /** The trainer's level id. */
  readonly level: string
}

/** A trained policy: its shape, its flattened weights, and how it was produced. */
export interface PolicyModel {
  readonly name: string
  readonly inputSize: number
  readonly hiddenSize: number
  readonly outputSize: number
  /** Flattened as W1 (hidden×input), b1 (hidden), W2 (output×hidden), b2 (output). */
  readonly params: readonly number[]
  readonly meta: ModelMeta
}

/** How many weights a network of this shape needs. */
export function paramCount(inputSize: number, hiddenSize: number, outputSize: number): number {
  return hiddenSize * inputSize + hiddenSize + outputSize * hiddenSize + outputSize
}

/** The byte offsets into the flattened parameter array for each block. */
export interface ParamLayout {
  readonly w1: number
  readonly b1: number
  readonly w2: number
  readonly b2: number
}

export function paramLayout(inputSize: number, hiddenSize: number, outputSize: number): ParamLayout {
  const w1 = 0
  const b1 = w1 + hiddenSize * inputSize
  const w2 = b1 + hiddenSize
  const b2 = w2 + outputSize * hiddenSize
  return { w1, b1, w2, b2 }
}

/**
 * Run the network and write the `outputSize` logits into `out`. `hidden` is a scratch buffer of
 * length `hiddenSize`; the caller owns both and the function allocates nothing.
 */
export function forwardLogits(
  params: ArrayLike<number>,
  inputSize: number,
  hiddenSize: number,
  outputSize: number,
  obs: ArrayLike<number>,
  hidden: Float64Array,
  out: Float64Array,
): void {
  const { w1, b1, w2, b2 } = paramLayout(inputSize, hiddenSize, outputSize)

  for (let h = 0; h < hiddenSize; h++) {
    let sum = params[b1 + h]
    const base = w1 + h * inputSize
    for (let k = 0; k < inputSize; k++) sum += params[base + k] * obs[k]
    hidden[h] = Math.tanh(sum)
  }

  for (let o = 0; o < outputSize; o++) {
    let sum = params[b2 + o]
    const base = w2 + o * hiddenSize
    for (let h = 0; h < hiddenSize; h++) sum += params[base + h] * hidden[h]
    out[o] = sum
  }
}

/** A ready-to-run policy bound to one set of weights, with its scratch buffers. */
export interface Policy {
  /** The action booleans for this observation, written into `out`. */
  act(obs: ArrayLike<number>, out: boolean[]): void
}

export function createPolicy(model: PolicyModel): Policy {
  const hidden = new Float64Array(model.hiddenSize)
  const logits = new Float64Array(model.outputSize)
  return {
    act(obs, out) {
      forwardLogits(model.params, model.inputSize, model.hiddenSize, model.outputSize, obs, hidden, logits)
      for (let o = 0; o < model.outputSize; o++) out[o] = logits[o] > 0
    },
  }
}

/** The previous frame's button state, so an edge-triggered key is derived the same way everywhere. */
export interface ButtonState {
  jump: boolean
  echo: boolean
}

/**
 * Turn the policy's five booleans into the simulation's input. `jump` and `echo` are held booleans
 * in the action, but the game reads their *edges* for a fresh press, so the press flags are the
 * current button AND not the previous frame's. The same function runs in training and in the
 * browser, so a policy that clears in the trainer clears on screen.
 */
export function actionToInput(
  action: readonly boolean[],
  prev: ButtonState,
): { input: SimInputLike; prev: ButtonState } {
  const left = action[0]
  const right = action[1]
  const jump = action[2]
  const sprint = action[3]
  const echo = action[4]
  const jumpPressed = jump && !prev.jump
  const echoPressed = echo && !prev.echo
  return {
    input: { left, right, jump, jumpPressed, sprint, echoPressed },
    prev: { jump, echo },
  }
}

/** The subset of `SimInput` the policy produces, kept local so this module imports no game code. */
export interface SimInputLike {
  readonly left: boolean
  readonly right: boolean
  readonly jump: boolean
  readonly jumpPressed: boolean
  readonly sprint: boolean
  readonly echoPressed: boolean
}
