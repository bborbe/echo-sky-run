/**
 * Writes the per-section artifact plan: for every World 1 level, the casual run's own input stream and
 * the section windows the fun rubric measured, plus each section's dead-time timeline.
 *
 * This is the browserless half. `scripts/section-artifacts.mjs` replays the plan in a real browser and
 * writes the strips; splitting it here keeps every number in one place — the same `measureFun` call
 * that prints the fun table on every build produces the windows the strips are cut on, so a strip can
 * never be cut on a boundary the rubric does not use.
 *
 *   node --experimental-strip-types src/toolkit/section-artifacts-cli.ts [--out <path>]
 */

import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { FUN_LEVELS } from '../levels/fun-levels.ts'
import { TILE } from '../physics/constants.ts'
import { casualRunInputs, measureFun, type FunScope } from './fun.ts'

/** A stretch between two consecutive decision frames — one row of the dead-time timeline. */
export interface DeadTimeRow {
  readonly fromFrame: number
  readonly toFrame: number
  readonly seconds: number
}

export interface SectionPlan {
  readonly index: number
  readonly f0: number
  readonly f1: number
  readonly x0: number
  readonly x1: number
  /** The fun rubric's `noDecision` for this section, in seconds. The timeline's longest row equals it. */
  readonly noDecision: number
  readonly rows: readonly DeadTimeRow[]
}

export interface LevelPlan {
  readonly id: string
  readonly widthPx: number
  readonly inputs: readonly unknown[]
  readonly sections: readonly SectionPlan[]
}

function rowsFor(scope: FunScope): DeadTimeRow[] {
  const rows: DeadTimeRow[] = []
  for (let i = 1; i < scope.decisionFrames.length; i++) {
    const fromFrame = scope.decisionFrames[i - 1]!
    const toFrame = scope.decisionFrames[i]!
    rows.push({ fromFrame, toFrame, seconds: (toFrame - fromFrame) / 60 })
  }
  return rows
}

function planFor(index: number): LevelPlan {
  const input = FUN_LEVELS[index]!
  // The level's own rules travel with the run on its profile: without them a momentum level is recorded against
  // world 1's static Echo, the player dies at the first gap, and every section after it is "never
  // reached" in the artifacts the perception review is built from.
  const inputs = input.inputs ?? casualRunInputs(input.profile)
  const result = measureFun({ ...input, inputs })
  const sections = result.sections.map((scope, i) => ({
    index: i,
    f0: scope.f0,
    f1: scope.f1,
    x0: Math.round((result.edgesCols[i] ?? 0) * TILE),
    x1: Math.round((result.edgesCols[i + 1] ?? 0) * TILE),
    noDecision: scope.sig.noDecision.value,
    // A section the run never entered has no dead time to plot — not a zero-length row, which would
    // read as a measured stretch. `scripts/section-artifacts.mjs` marks it unreached and writes no strip.
    rows: scope.f1 > scope.f0 ? rowsFor(scope) : [],
  }))
  const widthPx = sections.length === 0 ? 0 : sections[sections.length - 1]!.x1
  return { id: result.id, widthPx, inputs, sections }
}

const outIndex = process.argv.indexOf('--out')
const out = outIndex === -1 ? 'artifacts/sections/plan.json' : process.argv[outIndex + 1]!

const levels: LevelPlan[] = FUN_LEVELS.map((_, i) => planFor(i))
mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, `${JSON.stringify({ levels }, null, 0)}\n`)

const summary = levels
  .map((level) => `${level.id} ${level.sections.length}s ${level.inputs.length}f`)
  .join(' · ')
console.log(`section artifacts plan: ${summary} → ${out}`)
