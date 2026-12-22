/**
 * The on-demand entry point for the imperfect runner (`make imperfect`, `make imperfect-sweep`).
 *
 * It runs a fixed seed set on one level and prints the human-shaped evidence the runner produces:
 * clears / attempts, per-section times compared with the operator's pace (`MEDAL_FACTOR × the
 * autopilot's own clear`), deaths by cause and location, and retries per section. `--save` writes
 * each run's seed and applied input stream under `artifacts/imperfect/`, so a run can be replayed in
 * the browser (`?imperfect=<seed>`) and recorded with `make agent-video`.
 *
 *   --level <id>   level to run (default test-old-1-1; 1-1, 1-2 and 1-3 are refused, see `imperfect-levels.ts`)
 *   --seeds <n>    how many seeds (default 8)
 *   --sweep        the broader sweep off the merge path (64 seeds)
 *   --seed <n>     run exactly one seed
 *   --json         print the raw runs as JSON
 *   --save         write each seed + input stream to artifacts/imperfect/<level>/
 *   --sprint       hold sprint (default: the casual no-sprint pace MEDAL_FACTOR is measured from)
 */

import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { runAutopilot } from './autopilot.ts'
import { hashInputs, runImperfect, traceInputs, type ImperfectRun } from './imperfect.ts'
import { FUN_LEVELS } from '../levels/fun-levels.ts'
import { IMPERFECT_DEFAULT_LEVEL, imperfectLevel, imperfectPlays, imperfectRefusal } from '../levels/imperfect-levels.ts'
import { MEDAL_FACTOR } from '../game/medals.ts'
import type { SimInput } from '../game/sim.ts'

interface Args {
  readonly level: string
  readonly seeds: readonly number[]
  readonly json: boolean
  readonly save: boolean
  readonly sprint: boolean
}

function parseArgs(argv: readonly string[]): Args {
  let level = IMPERFECT_DEFAULT_LEVEL
  let seeds: number[] = Array.from({ length: 8 }, (_, i) => i + 1)
  let json = false
  let save = false
  let sprint = false
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--level') level = argv[++i] ?? level
    else if (arg === '--seeds') {
      const n = Number(argv[++i] ?? 8)
      seeds = Array.from({ length: n }, (_, k) => k + 1)
    } else if (arg === '--sweep') {
      seeds = Array.from({ length: 64 }, (_, k) => k + 1)
    } else if (arg === '--seed') {
      seeds = [Number(argv[++i] ?? 1)]
    } else if (arg === '--json') json = true
    else if (arg === '--save') save = true
    else if (arg === '--sprint') sprint = true
  }
  return { level, seeds, json, save, sprint }
}

function median(values: readonly number[]): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  return sorted.length % 2 === 1
    ? sorted[(sorted.length - 1) / 2]!
    : (sorted[sorted.length / 2 - 1]! + sorted[sorted.length / 2]!) / 2
}

function fmt(value: number | null): string {
  return value === null ? '  n/a' : value.toFixed(1).padStart(6)
}

const args = parseArgs(process.argv.slice(2))
if (!imperfectPlays(args.level)) {
  process.stderr.write(`${imperfectRefusal(args.level)}\n`)
  process.exit(2)
}
const entry = imperfectLevel(args.level)
if (entry === undefined) {
  process.stderr.write(`unknown level ${args.level}; known: ${[IMPERFECT_DEFAULT_LEVEL, ...FUN_LEVELS.map((l) => l.id).filter(imperfectPlays)].join(', ')}\n`)
  process.exit(2)
}
const { beatsPx } = entry

const started = Date.now()
const runs: ImperfectRun[] = []
const savedInputs = new Map<number, SimInput[]>()
for (const seed of args.seeds) {
  const record: SimInput[] = []
  const run = runImperfect(entry.profile, { seed, beatsPx, sprint: args.sprint, record })
  runs.push(run)
  if (args.save) savedInputs.set(seed, record)
}
const elapsedMs = Date.now() - started

if (args.json) {
  process.stdout.write(`${JSON.stringify(runs, null, 2)}\n`)
} else {
  const clears = runs.filter((run) => run.won)
  const clearFrames = clears.map((run) => run.frames)
  const medianClear = median(clearFrames)

  // The perfect autopilot's own per-section times, the baseline the operator pace scales.
  const recorded: SimInput[] = []
  const perfect = runAutopilot(entry.profile, { sprint: args.sprint, record: recorded })
  const traced = traceInputs(entry.profile, recorded, beatsPx)
  const perfectSections = [...traced.beatFrames.map((f) => f ?? perfect.frames), perfect.frames]
  const expectedHuman = perfect.frames * MEDAL_FACTOR

  const lines: string[] = []
  lines.push(
    `Imperfect runner ${args.level} — ${runs.length} seeds (${args.seeds[0]}..${args.seeds.at(-1)}), ${args.sprint ? 'sprint' : 'casual'}`,
  )
  lines.push(
    `clears ${clears.length}/${runs.length} · attempts ${runs.reduce((s, r) => s + r.attempts, 0)} · median clear ${fmt(medianClear)} f · operator pace ${fmt(expectedHuman)} f · gap ${medianClear === null ? 'n/a' : (medianClear - expectedHuman).toFixed(1)} f`,
  )
  lines.push(`elapsed ${elapsedMs} ms`)
  lines.push('')
  lines.push('seed  won  frames  attempts  clears  deaths  hash')
  for (const run of runs) {
    lines.push(
      `${String(run.seed).padStart(4)}  ${(run.won ? 'yes' : 'no ').padStart(3)}  ${String(run.frames).padStart(6)}  ${String(run.attempts).padStart(8)}  ${String(run.clears).padStart(6)}  ${String(run.deaths.length).padStart(6)}  ${run.inputHash}`,
    )
  }

  lines.push('')
  lines.push('per section — median clear vs operator pace (autopilot × MEDAL_FACTOR)')
  for (let i = 0; i < perfectSections.length; i++) {
    const human = perfectSections[i]! * MEDAL_FACTOR
    const imperfect = median(clears.map((run) => run.beats[i]?.frame ?? null).filter((f): f is number => f !== null))
    lines.push(`S${i}  imperfect ${fmt(imperfect)} f   human ${fmt(human)} f   gap ${imperfect === null ? 'n/a' : (imperfect - human).toFixed(1)} f`)
  }

  const deaths = runs.flatMap((run) => run.deaths.map((death) => ({ seed: run.seed, ...death })))
  lines.push('')
  lines.push(`deaths (${deaths.length})`)
  if (deaths.length === 0) lines.push('  none')
  for (const death of deaths.slice(0, 24)) {
    lines.push(`  seed ${String(death.seed).padStart(4)}  ${death.cause.padEnd(6)} x=${Math.round(death.x)} f=${death.frame} S${death.beat}`)
  }
  if (deaths.length > 24) lines.push(`  … ${deaths.length - 24} more`)
  process.stdout.write(`${lines.join('\n')}\n`)
}

if (args.save) {
  const outDir = `artifacts/imperfect/${args.level}`
  mkdirSync(outDir, { recursive: true })
  for (const run of runs) {
    const inputs = savedInputs.get(run.seed) ?? []
    const path = `${outDir}/${run.seed}.json`
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(
      path,
      `${JSON.stringify({ level: args.level, seed: run.seed, inputHash: hashInputs(inputs), won: run.won, frames: run.frames, inputs }, null, 2)}\n`,
    )
  }
  process.stderr.write(`saved ${runs.length} seed stream(s) under ${outDir}/\n`)
}
