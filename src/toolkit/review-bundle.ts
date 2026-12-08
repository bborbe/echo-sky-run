/**
 * The perception-review bundle: one self-contained directory per build, assembled from the section
 * artifacts `npm run build` already writes.
 *
 * The review half of the fun rubric ([[Platformer Level Fun Rubric]] § Handoff) needs a reviewer to
 * read what a player actually sees, section by section. `artifacts/sections/` holds exactly that —
 * one strip PNG per reached section and that section's dead-time timeline — but it is keyed by
 * level, not by build, and it carries no prompt. This module turns a build's artifacts into
 * `artifacts/review/<sha>/<level>/` beside the level file and the checked-in prompt, so a reviewer
 * session opens one folder, and it validates the answer against the build it claims to describe.
 *
 * No model call lives here on purpose: the bundle is the input, the reviewer is a session. That keeps
 * the repo credential-free and the step repeatable on any machine.
 */

import { TILE } from '../physics/constants.ts'

/** The five signals of [[Platformer Level Fun Rubric]], as `src/toolkit/fun.ts` names them. */
export const REVIEW_SIGNALS = ['noDecision', 'firstChoice', 'cadence', 'repeats', 'trapped'] as const
export type ReviewSignal = (typeof REVIEW_SIGNALS)[number]

/** One stretch between two consecutive decision frames — a row of the dead-time timeline. */
export interface ReviewTimelineRow {
  readonly fromFrame: number
  readonly toFrame: number
  readonly seconds: number
}

/** One section as `scripts/section-artifacts.mjs` wrote it, read back from `<level>-timeline.json`. */
export interface ReviewTimelineSection {
  readonly index: number
  readonly f0: number
  readonly f1: number
  readonly x0: number
  readonly x1: number
  readonly noDecision: number
  readonly rows: readonly ReviewTimelineRow[]
  readonly reached: boolean
  readonly strip: string | null
}

export interface ReviewTimeline {
  readonly level: string
  readonly sections: readonly ReviewTimelineSection[]
}

/** One section inside the bundle — the timeline plus the tile span a reviewer cites. */
export interface BundleSection {
  readonly index: number
  readonly reached: boolean
  readonly strip: string | null
  readonly f0: number
  readonly f1: number
  /** First and last tile column the section covers, derived from the plan's pixel edges. */
  readonly fromCol: number
  readonly toCol: number
  readonly noDecision: number
  readonly rows: readonly ReviewTimelineRow[]
}

export interface ReviewBundle {
  readonly level: string
  readonly sha: string
  readonly levelFile: string
  readonly prompt: string
  readonly sections: readonly BundleSection[]
}

/** One ranked finding. The evidence fields are the point: they say where on the strip it is. */
export interface ReviewEntry {
  readonly rank: number
  readonly finding: string
  readonly signal: ReviewSignal
  readonly fromFrame: number
  readonly toFrame: number
  readonly fromCol: number
  readonly toCol: number
}

export interface ReviewSection {
  readonly index: number
  readonly entries: readonly ReviewEntry[]
}

export interface ReviewOutput {
  readonly level: string
  readonly sha: string
  readonly sections: readonly ReviewSection[]
}

/** The bundle for one build. Pure: the caller does the file copies. */
export function bundleFor(
  level: string,
  sha: string,
  timeline: ReviewTimeline,
  levelFile: string,
  prompt: string,
): ReviewBundle {
  return {
    level,
    sha,
    levelFile,
    prompt,
    sections: timeline.sections.map((section) => ({
      index: section.index,
      reached: section.reached,
      strip: section.strip,
      f0: section.f0,
      f1: section.f1,
      fromCol: Math.round(section.x0 / TILE),
      toCol: Math.round(section.x1 / TILE),
      noDecision: section.noDecision,
      rows: section.rows,
    })),
  }
}

/** The sections the build reached but wrote no strip for. A bundle is incomplete while any is left. */
export function missingStrips(bundle: ReviewBundle): number[] {
  return bundle.sections.filter((s) => s.reached && s.strip === null).map((s) => s.index)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value)
}

/**
 * Validate a reviewer's answer against the build it claims to describe.
 *
 * Returns every problem, empty when the answer is usable. The three failures this exists for: a bare
 * score (no ranked findings), an entry that names no rubric signal, and an entry whose frame or
 * column range is not inside its own section — the last one is what a fabricated or boilerplate list
 * cannot pass, because it has to be read off *this* build's strip and timeline.
 */
export function validateReview(raw: unknown, timeline: ReviewTimeline): string[] {
  const problems: string[] = []
  if (!isRecord(raw)) return ['the answer is not a JSON object']

  if ('score' in raw) {
    problems.push('a bare score is not a review — the answer must be a ranked list per section')
  }
  if (raw.level !== timeline.level) {
    problems.push(`level is ${JSON.stringify(raw.level)}, expected ${JSON.stringify(timeline.level)}`)
  }
  if (typeof raw.sha !== 'string' || raw.sha.trim() === '') {
    problems.push('sha is missing — the answer must name the build it reviewed')
  }
  if (!Array.isArray(raw.sections)) {
    return [...problems, 'sections is not an array']
  }

  const expected = new Map(timeline.sections.map((s) => [s.index, s]))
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
      problems.push(`${where}.index ${section.index} is not a section of ${timeline.level}`)
      continue
    }
    if (seen.has(section.index)) problems.push(`${where}.index ${section.index} appears twice`)
    seen.add(section.index)

    const list = section.entries
    if (!Array.isArray(list)) {
      problems.push(`${where}.entries is not an array`)
      continue
    }
    if (!built.reached) {
      if (list.length > 0) {
        problems.push(`${where} is unreached — it carries no list, not a fabricated one`)
      }
      continue
    }
    const fromCol = Math.round(built.x0 / TILE)
    const toCol = Math.round(built.x1 / TILE)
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
      if (!isInt(entry.fromFrame) || !isInt(entry.toFrame)) {
        problems.push(`${at2} needs integer fromFrame and toFrame`)
      } else if (entry.fromFrame < built.f0 || entry.toFrame > built.f1 || entry.fromFrame > entry.toFrame) {
        problems.push(
          `${at2} cites frames ${entry.fromFrame}–${entry.toFrame}, outside this section's ${built.f0}–${built.f1}`,
        )
      }
      if (!isInt(entry.fromCol) || !isInt(entry.toCol)) {
        problems.push(`${at2} needs integer fromCol and toCol`)
      } else if (entry.fromCol < fromCol || entry.toCol > toCol || entry.fromCol > entry.toCol) {
        problems.push(`${at2} cites cols ${entry.fromCol}–${entry.toCol}, outside this section's ${fromCol}–${toCol}`)
      }
    }
  }

  for (const built of timeline.sections) {
    if (!seen.has(built.index)) problems.push(`section ${built.index} is missing from the answer`)
  }
  if (entries === 0) {
    problems.push('the answer carries no ranked entry — a review that finds nothing anywhere is a bare score')
  }
  return problems
}
