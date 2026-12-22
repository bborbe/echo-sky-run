/**
 * A verification harness for the trained policy — the SC1/SC2 evidence, runnable on its own.
 *
 *   node --experimental-strip-types src/agent/verify.ts
 *
 * It plays the committed model through the same `runEpisode` the trainer scored it with, then plays
 * a random policy a few times as the baseline the learner has to beat. A random policy that clears
 * would mean the level is trivial; a learned one that clears while random does not is the claim.
 */

import { LEVEL_META, LEVEL_ROWS as LEVEL_1_1_ROWS } from '../levels/test/test-old-1-1.level.ts'
import { profileRules } from '../levels/level-rules.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { createRng } from './rng.ts'
import { runEpisode } from './episode.ts'
import type { EpisodeConfig } from './episode.ts'
import { OBSERVATION_SIZE } from './observation.ts'
import { ACTION_SIZE, paramCount } from './policy.ts'
import { LEVEL_1_1_MODEL } from './model-level1-1.ts'

const cfg: EpisodeConfig = { inputSize: OBSERVATION_SIZE, hiddenSize: LEVEL_1_1_MODEL.hiddenSize, outputSize: ACTION_SIZE, maxFrames: 3000 }
const map = parseLevel(LEVEL_1_1_ROWS)
const rules = profileRules(LEVEL_META)

const first = runEpisode(LEVEL_1_1_MODEL.params, map, cfg, rules)
const second = runEpisode(LEVEL_1_1_MODEL.params, map, cfg, rules)

console.log(`learned policy: won=${first.won} frames=${first.frames} maxX=${first.maxX.toFixed(0)} reward=${first.reward.toFixed(2)} echoes=${first.echoesPlaced}`)
console.log(`determinism:    identical=${first.frames === second.frames && first.reward === second.reward && first.won === second.won}`)

// Random baselines: the floor the learner must beat. A few draws, since one is not a baseline.
const rng = createRng(99)
const dim = paramCount(OBSERVATION_SIZE, LEVEL_1_1_MODEL.hiddenSize, ACTION_SIZE)
let randomClears = 0
let randomBest = Number.NEGATIVE_INFINITY
for (let trial = 0; trial < 20; trial++) {
  const params = new Float64Array(dim)
  for (let i = 0; i < dim; i++) params[i] = rng.gaussian()
  const result = runEpisode(params, map, cfg, rules)
  if (result.won) randomClears += 1
  if (result.reward > randomBest) randomBest = result.reward
}
console.log(`random baseline: cleared ${randomClears}/20, best reward ${randomBest.toFixed(2)}`)

if (!first.won) {
  console.error('FAILED: the learned policy did not clear 1-1')
  process.exitCode = 1
}
