/**
 * Post a round's play card, or record the operator's verdict on one.
 *
 *   node --experimental-strip-types src/toolkit/play-card-cli.ts --level 1-4 [--sha <sha>] [--url <url>]
 *   node --experimental-strip-types src/toolkit/play-card-cli.ts --level 1-4 --verdict "ok — …"
 *
 * The first form is the gate. It refuses unless the round has all three pieces of evidence — the
 * per-section rubric result, the perception review's ranked list, and a green regression lock — and
 * unless the deployed build at `--url` reports this exact SHA in its `<meta name="commit">`. Only then
 * does it write the card to `review/play-cards/<sha7>/<level>.md` and print it for the session to put
 * on the operator's attention board.
 *
 * The second form records what the operator answered, in the same directory, as both prose (appended
 * to the card) and `verdict.json` — the file `docs/improve-loop.md` § 2 tells the next round to read.
 *
 * Nothing here posts to a chat or an attention board: the card is text, and the session that owns the
 * round puts it where the operator reads it. That keeps this repo free of a personal-stack credential.
 */

import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { FUN_LEVELS } from '../levels/fun-levels.ts'
import { measureFun } from './fun.ts'
import {
  PLAY_CARD_DIR,
  playCardMarkdown,
  playCardRefusals,
  rankedListProblems,
  verdictMarkdown,
  verdictRecord,
  type PlayCardEvidence,
  type PlayCardInput,
} from './play-card.ts'
import { validateReview, type ReviewTimeline } from './review-bundle.ts'

const DEFAULT_URL = 'https://bborbe.github.io/echo-sky-run/'

function arg(name: string, fallback?: string): string | undefined {
  const at = process.argv.indexOf(`--${name}`)
  return at === -1 ? fallback : process.argv[at + 1]
}

function fail(message: string): never {
  console.error(`play-card: ${message}`)
  process.exit(1)
}

function git(args: string[]): string {
  return execFileSync('git', args, { encoding: 'utf8' }).trim()
}

function isAncestor(ancestor: string, descendant: string): boolean {
  try {
    execFileSync('git', ['merge-base', '--is-ancestor', ancestor, descendant], { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
}

const level = arg('level')
if (level === undefined) fail('pass --level <id>')

const outDir = resolve(arg('out', PLAY_CARD_DIR)!)
const recordedAt = new Date().toISOString()

// ---- verdict mode: record what the operator answered, then stop. ------------------------------

const verdict = arg('verdict')
if (process.argv.includes('--verdict') && verdict === undefined) {
  fail('--verdict needs the operator\'s words — an empty flag would post a card instead of recording one')
}
if (verdict !== undefined) {
  const sha = resolveSha(arg('sha'))
  const dir = join(outDir, sha.slice(0, 7))
  const cardPath = join(dir, `${level}.md`)
  if (!existsSync(cardPath)) {
    fail(`no card at ${cardPath} — a verdict must answer a card that was posted`)
  }
  mkdirSync(dir, { recursive: true })
  writeFileSync(cardPath, readFileSync(cardPath, 'utf8') + verdictMarkdown(level, sha, verdict, recordedAt))
  writeFileSync(
    join(dir, `${level}.verdict.json`),
    `${JSON.stringify(verdictRecord(level, sha, verdict, recordedAt), null, 2)}\n`,
  )
  console.log(`play-card: verdict recorded for ${level} @ ${sha.slice(0, 7)}`)
  console.log(`  card    ${cardPath}`)
  console.log(`  record  ${join(dir, `${level}.verdict.json`)}`)
  process.exit(0)
}

// ---- post mode: the gate. ---------------------------------------------------------------------

const sha = resolveSha(arg('sha'))
const buildUrl = arg('url', DEFAULT_URL)!

function resolveSha(raw: string | undefined): string {
  if (raw === undefined) return git(['rev-parse', 'HEAD'])
  const full = git(['rev-parse', raw])
  if (!/^[0-9a-f]{40}$/.test(full)) fail(`--sha ${raw} does not resolve to a commit`)
  return full
}

// 1. The rubric result. Always computable from source at this SHA; a level with no rubric row has no
//    pre-registered target, so a play card for it would be judging an unmeasured level.
const row = FUN_LEVELS.find((input) => input.id === level)
if (row === undefined) {
  fail(
    `rubric: no fun-rubric row for level ${level} — add it to src/levels/fun-levels.ts, ` +
      `a card cannot be posted for a level the rubric does not measure`,
  )
}
const rubricResult = measureFun(row)
const rubric: PlayCardEvidence = {
  state: 'present',
  detail: `${rubricResult.verdict} across ${rubricResult.sections.length} sections (level total ${rubricResult.level.s.toFixed(1)})`,
}

// 2. The perception review's ranked list, for a build this one contains.
const reviewPath = resolveReview(arg('review'), level, sha)
let rankedList: unknown = null
let review: PlayCardEvidence
if (reviewPath === null) {
  review = {
    state: 'missing',
    detail: `no ranked list for ${level} at or before ${sha.slice(0, 7)} — run the perception review and check the list in under review/lists/<sha>/`,
  }
} else {
  const parsed: unknown = readJson(reviewPath)
  const problems = parsed === undefined ? [`${reviewPath} is not JSON`] : rankedListProblems(parsed, level)
  const strong = timelineFor(level)
  if (problems.length === 0 && strong !== null) {
    problems.push(...validateReview(parsed, strong))
  }
  if (problems.length > 0) {
    for (const problem of problems) console.error(`  ✗ ${problem}`)
    review = { state: 'missing', detail: `${reviewPath} is not a usable ranked list (${problems.length} problem(s))` }
  } else {
    const listed = (parsed as { sha?: string }).sha ?? '?'
    review = {
      state: 'present',
      detail: `${reviewPath} — build ${listed}, ${strong === null ? 'shape-checked' : 'checked against the section timeline'}`,
    }
    rankedList = parsed
  }
}

// 3. The regression lock: every golden replay, which is what `make lock` runs. Named explicitly, for
//    the reason the Makefile gives — a filter that matched nothing would report a green lock over zero
//    recordings. Scoped to the whole lock, not the played level: the card asks the operator to judge a
//    build, and a build that broke an approved section of any level is not one to spend half a day on.
const LOCK_FILES = [
  'src/levels/level1-1.replay.test.ts',
  'src/levels/level1-2.replay.test.ts',
  'src/levels/level1-3.replay.test.ts',
  'src/levels/level1-4.replay.test.ts',
  'src/levels/level2-1.replay.test.ts',
]
const absent = LOCK_FILES.filter((file) => !existsSync(resolve(file)))
let lock: PlayCardEvidence
if (absent.length > 0) {
  lock = {
    state: 'missing',
    detail: `no replay file for ${absent.join(', ')} — the lock would pass over fewer recordings than the repo has`,
  }
} else {
  try {
    execFileSync('npx', ['vitest', 'run', ...LOCK_FILES], { encoding: 'utf8', stdio: 'pipe' })
    lock = { state: 'present', detail: `all ${LOCK_FILES.length} golden replays green` }
  } catch (error) {
    const out = `${(error as { stdout?: string }).stdout ?? ''}${(error as { stderr?: string }).stderr ?? ''}`
    const lines = out.split('\n').map((line) => line.trim())
    // The section-naming line is the one worth carrying: it says which approved section broke and on
    // which frame, which is what the round needs to decide whether the change is legitimate.
    const named = [
      ...lines.filter((line) => /section \d+ \(x ≥/.test(line)),
      ...lines.filter((line) => /^AssertionError:/.test(line) && !/section \d+ \(x ≥/.test(line)),
    ]
      .slice(0, 2)
      .map((line) => line.replace(/^AssertionError: /, ''))
    lock = {
      state: 'missing',
      detail: `golden replay failed${named.length === 0 ? '' : ` — ${named.join(' · ')}`}`,
    }
  }
}

// 4. The build link: the page must report a commit that contains this SHA. Equality is the common
//    case; a live build past it still carries the round's work, and refusing that would expire every
//    card the moment master takes another merge.
const deployedSha = await deployedCommit(buildUrl)
const deployedContainsSha =
  deployedSha !== null && (deployedSha === sha || isAncestor(sha, deployedSha))

const input: PlayCardInput = {
  level,
  sha,
  rubricResult,
  rubric,
  review,
  lock,
  buildUrl,
  deployedSha,
  deployedContainsSha,
  rankedList,
}

const refusals = playCardRefusals(input)
if (refusals.length > 0) {
  console.error(`play-card: refusing to post a card for ${level} @ ${sha.slice(0, 7)}`)
  for (const refusal of refusals) console.error(`  ✗ ${refusal}`)
  process.exit(1)
}

const dir = join(outDir, sha.slice(0, 7))
mkdirSync(dir, { recursive: true })
const cardPath = join(dir, `${level}.md`)
const body = playCardMarkdown(input)
writeFileSync(cardPath, body)

console.log(`play-card: posted ${level} @ ${sha.slice(0, 7)}`)
for (const key of ['rubric', 'review', 'lock'] as const) console.log(`  ✓ ${key.padEnd(6)} ${input[key].detail}`)
console.log(
  `  ✓ link   ${buildUrl} reports ${deployedSha}${deployedSha === sha ? '' : ` (contains ${sha.slice(0, 7)})`}`,
)
console.log(`  card     ${cardPath}`)
console.log('')
process.stdout.write(body)

async function deployedCommit(url: string): Promise<string | null> {
  try {
    // Bounded: a hung Pages response must fail the gate, not hang the round.
    const response = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(20_000) })
    if (!response.ok) return null
    const html = await response.text()
    const found = /<meta\s+name="commit"\s+content="([0-9a-f]{40})"/.exec(html)
    return found === null ? null : found[1]!
  } catch {
    return null
  }
}

/**
 * The ranked list for this level, from the newest build this card's SHA contains.
 *
 * "Newest" is measured, not assumed: the candidate with the fewest commits between it and the card's
 * SHA wins (`git rev-list --count`), so an older list cannot shadow the round's own just because the
 * directory listing happened to sort it first. A list made for a build this one does not contain
 * describes different code and is never used.
 */
function resolveReview(explicit: string | undefined, levelId: string, cardSha: string): string | null {
  if (explicit !== undefined) {
    const path = resolve(explicit)
    if (!existsSync(path)) fail(`--review ${explicit} does not exist`)
    return path
  }
  const candidates: { path: string; distance: number }[] = []
  const root = resolve('review/lists')
  if (existsSync(root)) {
    for (const entry of readdirSync(root)) {
      const path = join(root, entry, `${levelId}.json`)
      if (!existsSync(path)) continue
      const listed = listedSha(path)
      const full = listed === '' ? null : tryRevParse(listed)
      if (full === null) continue
      if (full !== cardSha && !isAncestor(full, cardSha)) continue
      candidates.push({ path, distance: commitsBetween(full, cardSha) })
    }
  }
  if (candidates.length === 0) return null
  candidates.sort((a, b) => a.distance - b.distance)
  return candidates[0]!.path
}

/** The build a ranked list names, or `''` when the file will not parse — a broken list is skipped, not a crash. */
function listedSha(path: string): string {
  try {
    return (JSON.parse(readFileSync(path, 'utf8')) as { sha?: string }).sha ?? ''
  } catch {
    return ''
  }
}

function commitsBetween(ancestor: string, descendant: string): number {
  try {
    return Number(git(['rev-list', '--count', `${ancestor}..${descendant}`]))
  } catch {
    return Number.MAX_SAFE_INTEGER
  }
}

function tryRevParse(ref: string): string | null {
  try {
    const full = git(['rev-parse', '--verify', `${ref}^{commit}`])
    return /^[0-9a-f]{40}$/.test(full) ? full : null
  } catch {
    return null
  }
}

/** A JSON file's contents, or `undefined` when it will not parse — a broken file is a refusal, not a crash. */
function readJson(path: string): unknown {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as unknown
  } catch {
    return undefined
  }
}

/** The build's own section timeline, when the generated artifacts are present. */
function timelineFor(levelId: string): ReviewTimeline | null {
  const path = resolve('artifacts/sections', `${levelId}-timeline.json`)
  if (!existsSync(path)) return null
  const parsed = readJson(path)
  if (typeof parsed !== 'object' || parsed === null || !Array.isArray((parsed as ReviewTimeline).sections)) {
    return null
  }
  return parsed as ReviewTimeline
}
