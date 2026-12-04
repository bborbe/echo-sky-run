/**
 * `make rate LEVEL=<id> [OUT=<file>] [BASELINE=<file> [TARGET=<n>]] [SOLVER=0] [HUMAN=9=4,12=3]`
 *
 *   node --experimental-strip-types src/levels/rate-cli.ts 1-2 --out /tmp/1-2.json
 *   node --experimental-strip-types src/levels/rate-cli.ts 1-2 --baseline /tmp/1-2.json --target 13
 *
 * Prints the level's scorecard ([[Platformer Level Rating Guide]] template). `--out` writes it as JSON,
 * the baseline for the next turn. `--baseline` compares against an earlier JSON scorecard and prints
 * `DECISION: KEEP` or `DECISION: REVERT` — the keep-or-revert rule of [[Echo Sky Run - Improve a Level]].
 *
 * Exit codes: 0 scored (and KEEP, when comparing); 1 REVERT; 2 usage error.
 */

import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { decideTurn, renderScorecard, scoreLevel, type Score, type Scorecard } from '../toolkit/rate.ts'
import { measureLevel } from './rate-measure.ts'
import { findRatingInputs, RATING_INPUTS } from './rating-inputs.ts'

function usage(message: string): never {
  process.stderr.write(`${message}\nusage: rate <level-id> [--out file] [--baseline file [--target n]] [--no-solver] [--e2e-green] [--human 9=4,12=3]\n`)
  process.exit(2)
}

const args = process.argv.slice(2)
const id = args[0]
if (id === undefined || id.startsWith('--')) usage('missing level id')
const inputs = findRatingInputs(id)
if (inputs === undefined) usage(`no rating inputs for level ${id}; known: ${RATING_INPUTS.map((r) => r.id).join(', ')}`)

function flag(name: string): string | undefined {
  const i = args.indexOf(name)
  if (i < 0) return undefined
  const value = args[i + 1]
  if (value === undefined || value.startsWith('--')) usage(`${name} needs a value`)
  return value
}

const human: { readability?: Score; oneQuestion?: Score } = {}
for (const pair of (flag('--human') ?? '').split(',').filter((p) => p !== '')) {
  const [k, v] = pair.split('=')
  const n = Number(v)
  if (!Number.isInteger(n) || n < 0 || n > 5) usage(`--human score must be 0–5: ${pair}`)
  if (k === '9') human.readability = n as Score
  else if (k === '12') human.oneQuestion = n as Score
  else usage(`--human takes criteria 9 and 12 only: ${pair}`)
}

function git(...gitArgs: string[]): string {
  try {
    return execFileSync('git', gitArgs, { encoding: 'utf8' }).trim()
  } catch {
    return 'unknown'
  }
}
const dirty = git('status', '--porcelain', '--', 'src') !== ''
const sha = git('rev-parse', 'HEAD') + (dirty ? ' (+ uncommitted src changes)' : '')
const date = new Date().toISOString().slice(0, 10)

const card = scoreLevel(measureLevel(inputs, { solver: !args.includes('--no-solver'), human, e2e: args.includes('--e2e-green') }))
process.stdout.write(`${renderScorecard(card, sha, date)}\n`)

const out = flag('--out')
if (out !== undefined) writeFileSync(out, `${JSON.stringify({ sha, date, card }, null, 2)}\n`)

const baselinePath = flag('--baseline')
if (baselinePath !== undefined) {
  const baseline = JSON.parse(readFileSync(baselinePath, 'utf8')) as { sha: string; card: Scorecard }
  const targetFlag = flag('--target')
  const target = targetFlag === undefined ? undefined : Number(targetFlag)
  const decision = decideTurn(baseline.card, card, target)
  process.stdout.write(`\nBaseline: ${baseline.sha} total ${baseline.card.total}\n`)
  for (const reason of decision.reasons) process.stdout.write(`- ${reason}\n`)
  process.stdout.write(`DECISION: ${decision.keep ? 'KEEP' : 'REVERT'}\n`)
  process.exit(decision.keep ? 0 : 1)
}
