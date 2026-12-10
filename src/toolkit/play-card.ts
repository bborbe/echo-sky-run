/**
 * The play card: the one artefact the operator answers per round.
 *
 * A round costs half a day of the operator's time, so the card may only be posted once the round has
 * the evidence for it — the per-section rubric result, the perception review's ranked list, and a
 * green regression lock. This module holds the decisions (which evidence is missing, what the card
 * says, where the verdict lands); `play-card-cli.ts` runs the lock and reads the deployed build.
 *
 * Pure and DOM-free, so the refusals and the card body are unit tests.
 */

import type { FunResult, FunScope } from './fun.ts'
import { REVIEW_SIGNALS } from './review-bundle.ts'

/** Where a round's card and its verdict live. Checked in: the next round reads it as input. */
export const PLAY_CARD_DIR = 'review/play-cards'

/** One piece of evidence, as the gate sees it. */
export interface PlayCardEvidence {
  /** `present` — the evidence exists and passed; `missing` — the gate refuses, naming why. */
  readonly state: 'present' | 'missing'
  /** One line naming what was found, or exactly what is absent. */
  readonly detail: string
}

export interface PlayCardInput {
  readonly level: string
  /** The full 40-char SHA the card is for, and the commit the build link must report. */
  readonly sha: string
  /** The rubric's own output, which the card carries as numbers rather than as a claim. */
  readonly rubricResult: FunResult
  readonly rubric: PlayCardEvidence
  readonly review: PlayCardEvidence
  readonly lock: PlayCardEvidence
  /** The page whose `<meta name="commit">` the gate read. */
  readonly buildUrl: string
  /** The deployed build's commit, or `null` when the page could not be read. */
  readonly deployedSha: string | null
  /**
   * Whether the deployed build *contains* `sha` (`git merge-base --is-ancestor`). The live Pages build
   * follows master's head, so on a repo taking merges it moves past the round's build within minutes —
   * requiring equality would make every card expire, and requiring only that the page loads would let
   * a card point at a build without the round's work. Containment is the property that actually
   * matters: the operator plays a build that provably includes what the round changed.
   */
  readonly deployedContainsSha: boolean
  /** The ranked list the card carries, when one passed the gate. */
  readonly rankedList: unknown
}

/** The three evidence pieces, in the order the gate reports them. */
export const EVIDENCE_ORDER = ['rubric', 'review', 'lock'] as const

/**
 * Every reason the card cannot be posted. Empty means it can.
 *
 * All three are collected rather than short-circuited: a round missing two pieces should learn both
 * from one run, not one per attempt.
 */
export function playCardRefusals(input: PlayCardInput): string[] {
  const refusals: string[] = []
  for (const key of EVIDENCE_ORDER) {
    const evidence = input[key]
    if (evidence.state === 'missing') refusals.push(`${key}: ${evidence.detail}`)
  }
  if (input.deployedSha === null) {
    refusals.push(`build link: ${input.buildUrl} did not report a commit — the link is unverified`)
  } else if (input.deployedSha !== input.sha && !input.deployedContainsSha) {
    refusals.push(
      `build link: ${input.buildUrl} plays ${input.deployedSha}, which does not contain ${input.sha} — ` +
        `the card would link to a build without the round's work`,
    )
  }
  return refusals
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value)
}

/**
 * Validate a ranked list without the build's timeline.
 *
 * `validateReview` is the strong check — it reads each entry's frames and columns against the section
 * the build actually produced. That needs `artifacts/sections/`, which is generated per build and not
 * checked in, so a card posted from a clean checkout has no timeline to check against. What survives
 * without it is the shape: a ranked list per section, every entry naming a rubric signal, no bare
 * score, and at least one entry. `validateReview` still runs when the timeline is there; the CLI says
 * which of the two ran.
 */
export function rankedListProblems(raw: unknown, level: string): string[] {
  const problems: string[] = []
  if (!isRecord(raw)) return ['the ranked list is not a JSON object']
  if ('score' in raw) {
    problems.push('a bare score is not a review — the answer must be a ranked list per section')
  }
  if (raw.level !== level) {
    problems.push(`level is ${JSON.stringify(raw.level)}, expected ${JSON.stringify(level)}`)
  }
  if (typeof raw.sha !== 'string' || raw.sha.trim() === '') {
    problems.push('sha is missing — the list must name the build it reviewed')
  }
  if (!Array.isArray(raw.sections)) return [...problems, 'sections is not an array']

  let entries = 0
  for (const [at, section] of raw.sections.entries()) {
    const where = `sections[${at}]`
    if (!isRecord(section) || !isInt(section.index)) {
      problems.push(`${where} is not a section with an integer index`)
      continue
    }
    if (!Array.isArray(section.entries)) {
      problems.push(`${where}.entries is not an array`)
      continue
    }
    for (const [rank, entry] of section.entries.entries()) {
      const spot = `${where}.entries[${rank}]`
      if (!isRecord(entry)) {
        problems.push(`${spot} is not an object`)
        continue
      }
      entries += 1
      if (!isInt(entry.rank)) problems.push(`${spot}.rank is not an integer`)
      if (typeof entry.finding !== 'string' || entry.finding.trim() === '') {
        problems.push(`${spot}.finding is empty — an entry must say what is boring or confusing`)
      }
      if (!REVIEW_SIGNALS.includes(entry.signal as (typeof REVIEW_SIGNALS)[number])) {
        problems.push(
          `${spot}.signal ${JSON.stringify(entry.signal)} names no rubric signal ` +
            `(${REVIEW_SIGNALS.join(', ')})`,
        )
      }
    }
  }
  if (entries === 0) problems.push('the list carries no ranked entries — an empty list is not a review')
  return problems
}

export interface RankedEntry {
  readonly section: number
  readonly rank: number
  readonly signal: string
  readonly finding: string
}

/** The ranked entries, in section then rank order — what the card tells the operator to look at. */
export function rankedEntries(raw: unknown): RankedEntry[] {
  if (!isRecord(raw) || !Array.isArray(raw.sections)) return []
  const out: RankedEntry[] = []
  for (const section of raw.sections) {
    if (!isRecord(section) || !Array.isArray(section.entries)) continue
    for (const entry of section.entries) {
      if (!isRecord(entry)) continue
      out.push({
        section: isInt(section.index) ? section.index : -1,
        rank: isInt(entry.rank) ? entry.rank : 0,
        signal: typeof entry.signal === 'string' ? entry.signal : '?',
        finding: typeof entry.finding === 'string' ? entry.finding : '',
      })
    }
  }
  return out.sort((a, b) => a.section - b.section || a.rank - b.rank)
}

const SIGNALS = ['noDecision', 'firstChoice', 'cadence', 'repeats', 'trapped'] as const

function margin(value: number): string {
  return `${value >= 0 ? '+' : ''}${value.toFixed(2)}`
}

function rubricRow(name: string, scope: FunScope): string {
  const cells = SIGNALS.map((signal) => `${scope.sig[signal].value.toFixed(2)} (${margin(scope.sig[signal].margin)})`)
  return `| ${name} | ${scope.s.toFixed(1)} | ${cells.join(' | ')} |`
}

/** The rubric as a markdown table: the numbers the round moved, not a claim that it moved them. */
export function rubricLines(result: FunResult): string[] {
  const lines = [
    `| scope | s | ${SIGNALS.join(' | ')} |`,
    `|---|---|${SIGNALS.map(() => '---').join('|')}|`,
    rubricRow('level', result.level),
  ]
  result.sections.forEach((section, index) => lines.push(rubricRow(`S${index}`, section)))
  return lines
}

/** The first sentence of a finding, capped — the card carries the point, not the paragraph. */
function gist(finding: string): string {
  const stop = finding.indexOf('. ')
  const first = (stop === -1 ? finding : finding.slice(0, stop + 1)).trim()
  return first.length <= 160 ? first : `${first.slice(0, 157).trimEnd()}…`
}

/**
 * How the card describes the build the link plays.
 *
 * The containment case deliberately does not name the live commit. Pages rebuilds root from master's
 * head, so any commit printed there is stale by the next merge, and a card that asserts a dead commit
 * is worse than one that names none — it sends the reader looking for a build that no longer exists.
 * What stays true is the property the gate checked: the page plays master's live build, and that build
 * contains the round's verified build.
 */
export function buildLine(input: PlayCardInput): string {
  if (input.deployedSha === input.sha) {
    return `Commit \`${input.sha}\` — the page's \`<meta name="commit">\` reports this build, which is how \`make play-card\` verified the link is the build this card is for.`
  }
  return `The page plays master's live build; \`make play-card\` verified it contains the round's verified build \`${input.sha}\`, so every change this card is about is in the build you play.`
}

/**
 * The card the operator answers. Short on purpose: the operator plays for half a day, so the card
 * carries the link, the numbers, what to look at, and the question — nothing else.
 */
export function playCardMarkdown(input: PlayCardInput): string {
  const entries = rankedEntries(input.rankedList)
  return [
    `# Play ${input.level} — build ${input.sha.slice(0, 7)}`,
    '',
    `**Play it here:** ${input.buildUrl}`,
    '',
    buildLine(input),
    '',
    '## The numbers this build reports',
    '',
    ...rubricLines(input.rubricResult),
    '',
    '## What to look at',
    '',
    ...(entries.length === 0
      ? ['- The ranked list carried no open entries.']
      : entries.map(
          (entry) => `- **S${entry.section} · ${entry.signal}** (rank ${entry.rank}) — ${gist(entry.finding)}`,
        )),
    '',
    '## The question',
    '',
    'Play the level once from the start, blind. Then answer:',
    '',
    '- **ok** — worth the next round; nothing here is a bug.',
    "- **not ok** — name the section and what it felt like; that sentence is the next round's input.",
    '',
  ].join('\n')
}

/** The verdict block appended to the card. */
export function verdictMarkdown(level: string, sha: string, verdict: string, recordedAt: string): string {
  return [
    '',
    '## Verdict',
    '',
    `**${verdict.trim()}**`,
    '',
    `— operator, ${recordedAt}, on build \`${sha}\` (${level}). The next round reads this line as its input.`,
    '',
  ].join('\n')
}

/** The record the next round's analysis step reads. */
export function verdictRecord(
  level: string,
  sha: string,
  verdict: string,
  recordedAt: string,
): Record<string, unknown> {
  return { level, sha, verdict: verdict.trim(), recorded_at: recordedAt, source: 'operator' }
}
