// The gate on a whole-level map review: a model's ranked boredom/confusion list, checked against the
// level it claims to describe.
//
// The per-section review (`review-bundle.ts`) gates a list against a build's strips and timeline. This
// is the map's sibling: the same five rubric signals, but every citation is a **tile column span on
// the whole-level image**, and every entry must also name the overlay or tile feature it read. The
// point is that a fabricated or boilerplate list cannot pass — a range has to be inside the section
// it claims, and an evidence string has to name something the map actually draws.
//
// Pure and DOM-free.

import { REVIEW_SIGNALS, type ReviewSignal } from './review-bundle.ts'

/** How sure the reviewer is. A low-confidence finding is still a finding; the flag is the point. */
export const CONFIDENCES = ['low', 'medium', 'high'] as const
export type Confidence = (typeof CONFIDENCES)[number]

/**
 * The tokens an evidence string may use. Each names something the map draws: an overlay the renderer
 * paints, or a tile mark the legend lists. An entry citing none of these did not read the map.
 */
export const EVIDENCE_TOKENS = [
  'sprint path',
  'section',
  'checkpoint',
  'echo',
  'death',
  'human trace',
  'solid',
  'one-way',
  'spawn',
  'goal',
  'piston',
  'Chaser-Bot',
  'Gear-Goomba',
  'Steam-Turtle',
  'Spike-Beetle',
  '? block',
  'pit',
] as const

/** One ranked finding, read off the map. */
export interface MapReviewEntry {
  readonly rank: number
  readonly finding: string
  /** The rubric signal a fix would move — the same five keys the per-section review uses. */
  readonly signal: ReviewSignal
  readonly fromCol: number
  readonly toCol: number
  readonly confidence: Confidence
  /** What on the map shows it — an overlay or a tile feature, by name. */
  readonly evidence: string
  /** True when only a human play can confirm it. */
  readonly needsPlay: boolean
}

/** One section's ranked list. An unreached section still carries a list: the map shows it whole. */
export interface MapReviewSection {
  readonly index: number
  readonly fromCol: number
  readonly toCol: number
  readonly entries: readonly MapReviewEntry[]
}

export interface MapReview {
  readonly level: string
  readonly sha: string
  readonly sections: readonly MapReviewSection[]
}

/** The section edges the map drew, so a review's spans can be checked against them. */
export interface MapReviewLevel {
  readonly id: string
  readonly cols: number
  readonly sections: readonly { readonly index: number; readonly fromCol: number; readonly toCol: number }[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value)
}

function citesEvidence(text: string): boolean {
  const lower = text.toLowerCase()
  return EVIDENCE_TOKENS.some((token) => lower.includes(token.toLowerCase()))
}

/**
 * Validate a map review against the level it claims to describe. Returns every problem; empty means
 * the list is usable.
 */
export function validateMapReview(raw: unknown, level: MapReviewLevel): string[] {
  const problems: string[] = []
  if (!isRecord(raw)) return ['the answer is not a JSON object']

  if ('score' in raw) problems.push('a bare score is not a review — the answer must be a ranked list')
  if (raw.level !== level.id) {
    problems.push(`level is ${JSON.stringify(raw.level)}, expected ${JSON.stringify(level.id)}`)
  }
  if (typeof raw.sha !== 'string' || raw.sha.trim() === '') {
    problems.push('sha is missing — the answer must name the build it reviewed')
  }
  if (!Array.isArray(raw.sections)) return [...problems, 'sections is not an array']

  const expected = new Map(level.sections.map((s) => [s.index, s]))
  const seen = new Set<number>()
  let entries = 0

  for (const [at, section] of raw.sections.entries()) {
    const where = `sections[${at}]`
    if (!isRecord(section)) {
      problems.push(`${where} is not an object`)
      continue
    }
    if (!isInt(section.index)) {
      problems.push(`${where}.index is not an integer`)
      continue
    }
    const built = expected.get(section.index)
    if (built === undefined) {
      problems.push(`${where}.index ${section.index} is not a section of ${level.id}`)
      continue
    }
    if (seen.has(section.index)) problems.push(`${where}.index ${section.index} appears twice`)
    seen.add(section.index)

    if (section.fromCol !== built.fromCol || section.toCol !== built.toCol) {
      problems.push(
        `${where} claims cols ${String(section.fromCol)}–${String(section.toCol)}, but section ${built.index} is ${built.fromCol}–${built.toCol}`,
      )
    }

    const list = section.entries
    if (!Array.isArray(list)) {
      problems.push(`${where}.entries is not an array`)
      continue
    }
    for (const [k, entry] of list.entries()) {
      const at2 = `${where}.entries[${k}]`
      if (!isRecord(entry)) {
        problems.push(`${at2} is not an object`)
        continue
      }
      entries += 1
      if (typeof entry.finding !== 'string' || entry.finding.trim() === '') {
        problems.push(`${at2}.finding is empty`)
      }
      if (!REVIEW_SIGNALS.includes(entry.signal as ReviewSignal)) {
        problems.push(
          `${at2}.signal is ${JSON.stringify(entry.signal)}, expected one of ${REVIEW_SIGNALS.join(' / ')}`,
        )
      }
      if (!isInt(entry.rank) || entry.rank < 1) problems.push(`${at2}.rank is not a positive integer`)
      if (!CONFIDENCES.includes(entry.confidence as Confidence)) {
        problems.push(`${at2}.confidence is ${JSON.stringify(entry.confidence)}, expected ${CONFIDENCES.join(' / ')}`)
      }
      if (typeof entry.needsPlay !== 'boolean') problems.push(`${at2}.needsPlay is not a boolean`)
      if (typeof entry.evidence !== 'string' || entry.evidence.trim() === '') {
        problems.push(`${at2}.evidence is empty — a finding must name what on the map shows it`)
      } else if (!citesEvidence(entry.evidence)) {
        problems.push(
          `${at2}.evidence cites nothing the map draws — name an overlay (${EVIDENCE_TOKENS.slice(0, 6).join(', ')}) or a tile feature`,
        )
      }
      if (!isInt(entry.fromCol) || !isInt(entry.toCol)) {
        problems.push(`${at2} needs integer fromCol and toCol`)
      } else if (
        entry.fromCol < built.fromCol ||
        entry.toCol > built.toCol ||
        entry.fromCol > entry.toCol ||
        entry.fromCol < 0 ||
        entry.toCol >= level.cols
      ) {
        problems.push(
          `${at2} cites cols ${entry.fromCol}–${entry.toCol}, outside section ${built.index}'s ${built.fromCol}–${built.toCol} (level width ${level.cols})`,
        )
      }
    }
  }

  for (const built of level.sections) {
    if (!seen.has(built.index)) problems.push(`section ${built.index} is missing from the answer`)
  }
  if (entries === 0) problems.push('the answer carries no ranked entry — a review that finds nothing is a bare score')
  return problems
}
