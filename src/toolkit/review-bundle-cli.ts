/**
 * Assemble a build's perception-review bundle, or check a reviewer's answer against it.
 *
 *   node --experimental-strip-types src/toolkit/review-bundle-cli.ts --level 1-4 [--sha <sha>]
 *   node --experimental-strip-types src/toolkit/review-bundle-cli.ts --check <review.json> --level 1-4
 *
 * The first form reads the section artifacts `npm run build` wrote (`artifacts/sections/`) and copies
 * them beside the level file and the checked-in prompt into `artifacts/review/<sha>/<level>/`, so a
 * reviewer session reads one directory and knows which build it is looking at. The second form is the
 * gate: a bare score, an entry with no rubric signal, or an entry citing frames or columns outside its
 * own section exits non-zero.
 *
 * No model call happens here — see `review-bundle.ts` for why.
 */

import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { bundleFor, missingStrips, validateReview, type ReviewTimeline } from './review-bundle.ts'

function arg(name: string, fallback?: string): string | undefined {
  const at = process.argv.indexOf(`--${name}`)
  return at === -1 ? fallback : process.argv[at + 1]
}

function fail(message: string): never {
  console.error(`review: ${message}`)
  process.exit(1)
}

function shortSha(): string {
  try {
    return execFileSync('git', ['rev-parse', '--short=7', 'HEAD'], { encoding: 'utf8' }).trim()
  } catch {
    fail('cannot read HEAD — pass --sha <sha>')
  }
}

function readTimeline(sectionsDir: string, level: string): ReviewTimeline {
  const path = join(sectionsDir, `${level}-timeline.json`)
  if (!existsSync(path)) {
    fail(`no timeline at ${path} — run \`npm run build\` first (it needs Playwright for the strips)`)
  }
  const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'))
  if (typeof parsed !== 'object' || parsed === null || !Array.isArray((parsed as ReviewTimeline).sections)) {
    fail(`${path} is not a section timeline`)
  }
  const timeline = parsed as ReviewTimeline
  if (timeline.level !== level) fail(`${path} is for level ${String(timeline.level)}, not ${level}`)
  return timeline
}

const level = arg('level')
if (level === undefined) fail('pass --level <id>')
const sectionsDir = resolve(arg('sections', 'artifacts/sections')!)
const timeline = readTimeline(sectionsDir, level)

const checkPath = arg('check')
if (checkPath !== undefined) {
  const answer: unknown = JSON.parse(readFileSync(resolve(checkPath), 'utf8'))
  const problems = validateReview(answer, timeline)
  if (problems.length > 0) {
    for (const problem of problems) console.error(`  ✗ ${problem}`)
    fail(`${problems.length} problem(s) in ${checkPath}`)
  }
  const sections = (answer as { sections: { entries: unknown[] }[] }).sections
  const entries = sections.reduce((n, s) => n + s.entries.length, 0)
  console.log(
    `review check: ${level} ok — ${entries} ranked entr${entries === 1 ? 'y' : 'ies'} across ${sections.length} sections`,
  )
  process.exit(0)
}

const sha = arg('sha') ?? shortSha()
const levelFile = resolve(arg('level-file', `src/levels/level${level}.level.ts`)!)
const prompt = resolve(arg('prompt', 'prompts/perception-review.md')!)
const out = resolve(arg('out', 'artifacts/review')!, sha, level)

const bundle = bundleFor(level, sha, timeline, levelFile, prompt)
const missing = missingStrips(bundle)
if (missing.length > 0) {
  fail(`${level} reached section(s) ${missing.join(', ')} with no strip — the build's artifacts are incomplete`)
}
for (const [what, path] of [
  ['level file', levelFile],
  ['prompt', prompt],
] as const) {
  if (!existsSync(path)) fail(`${what} is missing at ${path}`)
}

mkdirSync(out, { recursive: true })
for (const section of bundle.sections) {
  if (section.strip === null) continue
  copyFileSync(join(sectionsDir, section.strip), join(out, basename(section.strip)))
}
copyFileSync(levelFile, join(out, basename(levelFile)))
copyFileSync(prompt, join(out, basename(prompt)))
writeFileSync(join(out, 'bundle.json'), `${JSON.stringify(bundle, null, 2)}\n`)
writeFileSync(
  join(out, 'review.template.json'),
  `${JSON.stringify(
    { level, sha, sections: bundle.sections.map((s) => ({ index: s.index, entries: [] })) },
    null,
    2,
  )}\n`,
)

const reached = bundle.sections.filter((s) => s.reached).length
console.log(`review bundle: ${level} @ ${sha} — ${reached}/${bundle.sections.length} reached sections`)
console.log(`  bundle   ${join(out, 'bundle.json')}`)
console.log(`  template ${join(out, 'review.template.json')}`)
console.log(`  prompt   ${join(out, basename(prompt))}`)
console.log(`  level    ${join(out, basename(levelFile))}`)
console.log(`  strips   ${bundle.sections.filter((s) => s.strip !== null).length}`)
console.log(
  `  check    make review-check LEVEL=${level} REVIEW=${join(out, 'review.json')}`,
)
