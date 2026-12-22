/**
 * The trainer: evolution strategies over the policy's weights, run headless in Node against the
 * deterministic 60 Hz simulator. No GPU, no Python, no browser — the same `stepSim` the shipped game
 * runs, thousands of episodes in seconds.
 *
 * It is seeded end to end: the Gaussian perturbations come from a seeded PRNG and the simulator is
 * deterministic, so `--seed=<n>` reproduces the weights, the episode count to first clear and the
 * best reward exactly. That is what makes a run auditable rather than a lucky roll.
 *
 * Run it with the repo's own Node strip-types path (see the `train` Makefile target):
 *   node --experimental-strip-types src/agent/train.ts [--seed=1] [--gens=400] [--pop=32] [--hidden=24]
 *
 * On success it writes `src/agent/model-level1-1.ts` and exits 0; if the best policy never clears the
 * level it still writes the model but exits 1, so a `make train` that failed cannot read as a pass.
 */

import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { LEVEL_META, LEVEL_ROWS as LEVEL_1_1_ROWS } from '../levels/test/test-old-1-1.level.ts'
import { profileRules } from '../levels/level-rules.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { createRng } from './rng.ts'
import { runEpisode } from './episode.ts'
import type { EpisodeConfig } from './episode.ts'
import { OBSERVATION_SIZE } from './observation.ts'
import { ACTION_SIZE, paramCount } from './policy.ts'

const LEVEL_ID = '1-1'

/** Read `--key=value` from argv, falling back to `fallback`. */
function arg(name: string, fallback: number): number {
  const prefix = `--${name}=`
  const hit = process.argv.find((a) => a.startsWith(prefix))
  if (hit === undefined) return fallback
  const value = Number(hit.slice(prefix.length))
  return Number.isFinite(value) ? value : fallback
}

const seed = arg('seed', 1)
const generations = arg('gens', 500)
const pairs = arg('pop', 24)
const hiddenSize = arg('hidden', 24)
const sigma = arg('sigma', 0.1)
const learningRate = arg('lr', 0.05)
const maxFrames = arg('frames', 1500)

const inputSize = OBSERVATION_SIZE
const outputSize = ACTION_SIZE
const dim = paramCount(inputSize, hiddenSize, outputSize)
const cfg: EpisodeConfig = { inputSize, hiddenSize, outputSize, maxFrames }
const map = parseLevel(LEVEL_1_1_ROWS)
const rules = profileRules(LEVEL_META)

const rng = createRng(seed)
const theta = new Float64Array(dim)
for (let i = 0; i < dim; i++) theta[i] = rng.gaussian() * 0.3

const plus = new Float64Array(dim)
const minus = new Float64Array(dim)
const samples = pairs * 2
const rewards = new Float64Array(samples)
const epsSigned: Float64Array[] = Array.from({ length: samples }, () => new Float64Array(dim))
const util = new Float64Array(samples)

let episodes = 0
let episodesToFirstClear = -1
let wallClockToFirstClearMs = -1
let bestReward = Number.NEGATIVE_INFINITY
const bestTheta = new Float64Array(dim)

const startedAt = Date.now()

for (let gen = 0; gen < generations; gen++) {
  // --- sample mirrored perturbations and score each
  for (let k = 0; k < pairs; k++) {
    const eps = epsSigned[2 * k]
    for (let i = 0; i < dim; i++) eps[i] = rng.gaussian()
    for (let i = 0; i < dim; i++) {
      plus[i] = theta[i] + sigma * eps[i]
      minus[i] = theta[i] - sigma * eps[i]
    }
    rewards[2 * k] = runEpisode(plus, map, cfg, rules).reward
    const negEps = epsSigned[2 * k + 1]
    for (let i = 0; i < dim; i++) negEps[i] = -eps[i]
    rewards[2 * k + 1] = runEpisode(minus, map, cfg, rules).reward
    episodes += 2
  }

  // --- centered ranks: scale-free, so one lucky high reward cannot dominate the update
  const order = Array.from({ length: samples }, (_, i) => i).sort((a, b) => rewards[a] - rewards[b])
  const meanRank = (samples - 1) / 2
  const stdRank = Math.sqrt((samples * samples - 1) / 12)
  for (let r = 0; r < samples; r++) util[order[r]] = (r - meanRank) / stdRank

  // --- gradient estimate: sum of util * signed eps, scaled by population and step size
  const scale = learningRate / (samples * sigma)
  for (let i = 0; i < dim; i++) {
    let g = 0
    for (let s = 0; s < samples; s++) g += util[s] * epsSigned[s][i]
    theta[i] += scale * g
  }

  // --- score the current (deterministic) policy: the run's real measure, and the first-clear clock
  const evalResult = runEpisode(theta, map, cfg, rules)
  episodes += 1
  if (evalResult.reward > bestReward) {
    bestReward = evalResult.reward
    bestTheta.set(theta)
  }
  if (episodesToFirstClear < 0 && evalResult.won) {
    episodesToFirstClear = episodes
    wallClockToFirstClearMs = Date.now() - startedAt
  }

  if (gen % 25 === 0 || gen === generations - 1) {
    const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1)
    console.log(
      `gen ${gen}/${generations}  eval=${evalResult.reward.toFixed(2)}  ` +
        `maxX=${evalResult.maxX.toFixed(0)}  best=${bestReward.toFixed(2)}  ` +
        `episodes=${episodes}  ${elapsed}s`,
    )
  }
}

const totalMs = Date.now() - startedAt

// --- verify the best policy deterministically: it must clear, not merely score well
const verification = runEpisode(bestTheta, map, cfg, rules)
episodes += 1

const here = dirname(fileURLToPath(import.meta.url))
const outPath = join(here, 'model-level1-1.ts')

const roundedParams = Array.from(bestTheta, (v) => Number(v.toFixed(6)))
const model = {
  name: 'level1-1-es',
  inputSize,
  hiddenSize,
  outputSize,
  params: roundedParams,
  meta: {
    seed,
    episodesToFirstClear,
    bestReward: Number(bestReward.toFixed(4)),
    level: LEVEL_ID,
  },
}

const json = JSON.stringify(model)
const file =
  '// AUTO-GENERATED by `make train` — see src/agent/train.ts. Do not edit by hand.\n' +
  "import type { PolicyModel } from './policy.ts'\n\n" +
  `export const LEVEL_1_1_MODEL: PolicyModel = ${json}\n`
writeFileSync(outPath, file)

console.log('')
console.log(`seed:                    ${seed}`)
console.log(`episodes to first clear: ${episodesToFirstClear < 0 ? 'never' : episodesToFirstClear}`)
console.log(`wall-clock to first clear: ${wallClockToFirstClearMs < 0 ? 'never' : `${wallClockToFirstClearMs} ms`}`)
console.log(`total wall-clock:        ${totalMs} ms (${episodes} episodes)`)
console.log(`best reward:             ${bestReward.toFixed(3)}`)
console.log(`verification clear:      ${verification.won ? 'YES' : 'NO'} (maxX ${verification.maxX.toFixed(0)}, frames ${verification.frames})`)
console.log(`model written:           ${outPath}`)

if (!verification.won) {
  console.error('')
  console.error('FAILED: the best learned policy did not clear 1-1. Model written for inspection; exiting non-zero.')
  process.exitCode = 1
}
