/**
 * Prints the per-section fun table for every World 1 level.
 *
 * This is the on-demand entry point (`make fun`, `npm run fun`); the same table is printed by
 * `npm run build`, so a build's own output carries the engagement signals and no improvement round
 * has to run a separate command to read them.
 *
 * It never fails the build: the rubric judges, and three of World 1's four levels fail it today. A
 * FAIL is a finding for the goal's analysis step, not a broken build.
 */

import { FUN_LEVELS } from '../levels/fun-levels.ts'
import { funFailures, measureFun, type FunResult, type FunScope } from './fun.ts'

const SIGNALS = ['noDecision', 'firstChoice', 'cadence', 'repeats', 'trapped'] as const
const HEADER = ['scope', 's', 'noDecision', 'firstChoice', 'cadence', 'repeats', 'trapped']

function margin(value: number): string {
  return value >= 0 ? `+${value.toFixed(2)}` : value.toFixed(2)
}

function cell(scope: FunScope, signal: (typeof SIGNALS)[number]): string {
  const sig = scope.sig[signal]
  return `${sig.value.toFixed(2)} (${margin(sig.margin)})`
}

function row(name: string, scope: FunScope): string {
  return [name.padEnd(6), scope.s.toFixed(1).padStart(4), ...SIGNALS.map((s) => cell(scope, s).padStart(15))].join(' ')
}

function block(result: FunResult): string[] {
  const edges = result.edgesCols.map((c) => c.toFixed(0)).join(' ')
  const lines = [`${result.id}  ${result.verdict}  sections at cols ${edges}`]
  lines.push(`  ${HEADER[0]!.padEnd(6)} ${HEADER[1]!.padStart(4)} ${HEADER.slice(2).map((h) => h.padStart(15)).join(' ')}`)
  lines.push(`  ${row('level', result.level)}`)
  result.sections.forEach((section, i) => lines.push(`  ${row(`S${i}`, section)}`))
  const failures = funFailures(result)
  if (failures.length > 0) lines.push(`  fail: ${failures.join(' · ')}`)
  return lines
}

const results = FUN_LEVELS.map(measureFun)
const summary = results.map((r) => `${r.id} ${r.verdict}`).join(' · ')
const lines = [`Per-section fun (Platformer Level Fun Rubric): ${summary}`, '']
for (const result of results) {
  lines.push(...block(result), '')
}
process.stdout.write(`${lines.join('\n')}\n`)
