/**
 * One training episode: play level 1-1 from a fresh `createSim` to the flag, a death, or the frame
 * budget, driving the real `stepSim` with the policy's actions.
 *
 * The reward is shaped, not sparse: progress in +x, a small survival term, a penalty for dying, a
 * bonus the first time the Echo gap is crossed, and a large bonus for the flag. Shaping is a reward
 * signal, not a decision rule — the policy still chooses every action from the observation.
 *
 * The episode terminates on the first death, exactly as the scripted autopilot's run does, so a
 * policy is never rewarded for a run that only got partway by dying repeatedly.
 */

import { createSim, stepSim } from '../game/sim.ts'
import type { SimRules, SimState } from '../game/sim.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { isSolid, tileAt, type TileMap } from '../physics/tilemap.ts'
import { buildObservation } from './observation.ts'
import { ACTION_SIZE, actionToInput, forwardLogits, type ButtonState } from './policy.ts'

/** Reward weights. Kept together so a tuning change is one block, not a hunt. */
export const REWARD = {
  /** Per pixel of forward (never backward) progress. */
  progress: 0.02,
  /** Per frame survived, so standing still is never strictly free. */
  survival: 0.002,
  /** Applied once when the run dies. */
  death: -3,
  /** Applied once when Pip first gets past the Echo gap's far lip. */
  crossGap: 20,
  /** Applied once when the flag is reached. */
  goal: 50,
  /** Applied when an Echo is placed while Pip is airborne over a pit. */
  echoOverPit: 1.5,
  /** Applied when Pip lands on an Echo platform while over a pit. */
  landOnEchoOverPit: 3,
} as const

/** The x just past the Echo gap's far lip (column 63), the "crossed the big gap" line. */
export const GAP_FAR_X = 63 * TILE

/**
 * True when the column under Pip's leading edge has no floor below his feet — the air over a pit.
 * The Echo is only worth placing here, so the shaping that credits it is gated on this.
 */
function overPit(sim: SimState): boolean {
  const p = sim.player
  const col = Math.floor((p.x + PLAYER_W / 2) / TILE)
  const feetRow = Math.floor((p.y + p.h) / TILE)
  for (let row = feetRow; row < sim.map.rows; row++) {
    if (isSolid(tileAt(sim.map, col, row))) return false
  }
  return true
}

export interface EpisodeConfig {
  readonly inputSize: number
  readonly hiddenSize: number
  readonly outputSize: number
  readonly maxFrames: number
}

export interface EpisodeResult {
  readonly won: boolean
  readonly died: boolean
  readonly frames: number
  /** The furthest x the run reached, in pixels. */
  readonly maxX: number
  /** The return the policy earned this episode. */
  readonly reward: number
  /** How many Echoes the run placed. */
  readonly echoesPlaced: number
}

/**
 * Play one episode. `params` is a flat weight vector of the shape `cfg` describes; the run is a
 * deterministic fold over the seeded simulation, so the same params and map give the same result.
 * `rules` are the level's own.
 */
export function runEpisode(params: ArrayLike<number>, map: TileMap, cfg: EpisodeConfig, rules: SimRules = {}): EpisodeResult {
  const sim: SimState = createSim(map, undefined, rules)
  const obs = new Float64Array(cfg.inputSize)
  const hidden = new Float64Array(cfg.hiddenSize)
  const logits = new Float64Array(cfg.outputSize)
  const action: boolean[] = new Array<boolean>(ACTION_SIZE).fill(false)
  let prev: ButtonState = { jump: false, echo: false }

  let reward = 0
  let maxX = sim.player.x
  let crossedGap = false
  let echoesPlaced = 0
  let previousEchoes = 0
  let wasOnPlatform = false

  for (let frame = 0; frame < cfg.maxFrames; frame++) {
    buildObservation(sim, obs)
    forwardLogits(params, cfg.inputSize, cfg.hiddenSize, cfg.outputSize, obs, hidden, logits)
    for (let o = 0; o < cfg.outputSize; o++) action[o] = logits[o] > 0

    const decoded = actionToInput(action, prev)
    prev = decoded.prev
    stepSim(sim, decoded.input)

    if (sim.field.echoes.length > previousEchoes) {
      echoesPlaced += 1
      if (!sim.player.grounded && overPit(sim)) reward += REWARD.echoOverPit
    }
    previousEchoes = sim.field.echoes.length

    const onPlatformNow = sim.player.onPlatform
    if (onPlatformNow && !wasOnPlatform && overPit(sim)) reward += REWARD.landOnEchoOverPit
    wasOnPlatform = onPlatformNow

    // Progress is credited on the frontier only — the furthest x ever reached. A per-step dx would
    // pay for running right, turning round and running right again, which farms reward without
    // advancing; frontier progress pays once per new pixel and cannot be oscillated.
    if (sim.player.x > maxX) {
      reward += (sim.player.x - maxX) * REWARD.progress
      maxX = sim.player.x
    }
    reward += REWARD.survival
    if (!crossedGap && sim.player.x > GAP_FAR_X) {
      crossedGap = true
      reward += REWARD.crossGap
    }

    if (sim.goalReached) {
      reward += REWARD.goal
      return { won: true, died: false, frames: sim.frames, maxX, reward, echoesPlaced }
    }
    if (sim.deaths > 0) {
      reward += REWARD.death
      return { won: false, died: true, frames: sim.frames, maxX, reward, echoesPlaced }
    }
  }

  return { won: false, died: false, frames: cfg.maxFrames, maxX, reward, echoesPlaced }
}
