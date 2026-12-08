/**
 * The perception-review bundle and its gate.
 *
 * The discriminating case is `validateReview` on an entry whose frame or column range sits outside its
 * own section: a fabricated or boilerplate list is the lazy way to satisfy "every section has a
 * ranked finding", and it is the one failure a human reading the quoted output cannot catch at scale.
 * The bare-score case is the task's own SC3 — a test feeds the step such an output and it exits
 * non-zero.
 */

import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  bundleFor,
  missingStrips,
  validateReview,
  type ReviewTimeline,
  type ReviewTimelineSection,
} from './review-bundle.ts'

const CLI = fileURLToPath(new URL('./review-bundle-cli.ts', import.meta.url))

/** One reached section (frames 0–120, cols 0–10) and one the casual run never entered. */
const SECTIONS: ReviewTimelineSection[] = [
  {
    index: 0,
    f0: 0,
    f1: 120,
    x0: 0,
    x1: 160,
    noDecision: 2,
    rows: [{ fromFrame: 30, toFrame: 120, seconds: 1.5 }],
    reached: true,
    strip: '1-1-S0-strip.png',
  },
  { index: 1, f0: 120, f1: 120, x0: 160, x1: 320, noDecision: 0, rows: [], reached: false, strip: null },
]

const TIMELINE: ReviewTimeline = { level: '1-1', sections: SECTIONS }

const GOOD_ENTRY = {
  rank: 1,
  finding: 'Four of the strip frames show the same floor — nothing to decide.',
  signal: 'noDecision' as const,
  fromFrame: 30,
  toFrame: 120,
  fromCol: 2,
  toCol: 9,
}

function answer(entries: unknown[]): unknown {
  return {
    level: '1-1',
    sha: '4e1d719',
    sections: [
      { index: 0, entries },
      { index: 1, entries: [] },
    ],
  }
}

describe('review bundle', () => {
  it('derives each section tile span from the plan pixel edges', () => {
    const bundle = bundleFor(
      '1-1',
      '4e1d719',
      TIMELINE,
      'src/levels/level1-1.level.ts',
      'prompts/perception-review.md',
    )
    expect(bundle.sections.map((s) => [s.index, s.fromCol, s.toCol])).toEqual([
      [0, 0, 10],
      [1, 10, 20],
    ])
    expect(bundle.sections[1]!.reached).toBe(false)
  })

  it('names the reached sections the build wrote no strip for', () => {
    const bundle = bundleFor('1-1', '4e1d719', TIMELINE, 'l', 'p')
    expect(missingStrips(bundle)).toEqual([])
    const stripped = { ...bundle.sections[0]!, strip: null }
    expect(missingStrips({ ...bundle, sections: [stripped, bundle.sections[1]!] })).toEqual([0])
  })
})

describe('review check', () => {
  it('accepts a ranked list whose evidence sits inside its own section', () => {
    expect(validateReview(answer([GOOD_ENTRY]), TIMELINE)).toEqual([])
  })

  it('rejects a bare score', () => {
    const problems = validateReview({ ...(answer([GOOD_ENTRY]) as object), score: 77 }, TIMELINE)
    expect(problems.join('\n')).toContain('bare score')
  })

  it('rejects an entry with no rubric signal, and one with an unknown signal', () => {
    const missing = validateReview(answer([{ ...GOOD_ENTRY, signal: undefined }]), TIMELINE)
    expect(missing.join('\n')).toContain('.signal is undefined')
    const unknown = validateReview(answer([{ ...GOOD_ENTRY, signal: 'boringness' }]), TIMELINE)
    expect(unknown.join('\n')).toContain('expected one of')
  })

  it('rejects a frame range outside the section it claims — the fabricated-evidence case', () => {
    const problems = validateReview(answer([{ ...GOOD_ENTRY, fromFrame: 0, toFrame: 400 }]), TIMELINE)
    expect(problems.join('\n')).toContain("outside this section's 0–120")
  })

  it('rejects a column range outside the section', () => {
    const problems = validateReview(answer([{ ...GOOD_ENTRY, fromCol: 0, toCol: 40 }]), TIMELINE)
    expect(problems.join('\n')).toContain("outside this section's 0–10")
  })

  it('rejects a list on a section the run never reached', () => {
    const problems = validateReview(
      {
        level: '1-1',
        sha: '4e1d719',
        sections: [
          { index: 0, entries: [GOOD_ENTRY] },
          { index: 1, entries: [{ ...GOOD_ENTRY, fromFrame: 120, toFrame: 120, fromCol: 10, toCol: 20 }] },
        ],
      },
      TIMELINE,
    )
    expect(problems.join('\n')).toContain('unreached')
  })

  it('rejects a missing section and an all-empty answer', () => {
    const missing = validateReview(
      { level: '1-1', sha: '4e1d719', sections: [{ index: 0, entries: [GOOD_ENTRY] }] },
      TIMELINE,
    )
    expect(missing.join('\n')).toContain('section 1 is missing')
    const empty = validateReview(answer([]), TIMELINE)
    expect(empty.join('\n')).toContain('no ranked entry')
  })
})

describe('review check CLI', () => {
  /** A temp dir holding just enough for the CLI: the timeline and one answer file. */
  function fixture(review: unknown): string {
    const dir = mkdtempSync(join(tmpdir(), 'esr-review-'))
    writeFileSync(join(dir, '1-1-timeline.json'), `${JSON.stringify(TIMELINE)}\n`)
    writeFileSync(join(dir, 'review.json'), `${JSON.stringify(review)}\n`)
    return dir
  }

  function run(dir: string): { code: number; out: string } {
    try {
      const out = execFileSync(
        process.execPath,
        [
          '--experimental-strip-types',
          CLI,
          '--level',
          '1-1',
          '--sections',
          dir,
          '--check',
          join(dir, 'review.json'),
        ],
        { encoding: 'utf8', stdio: 'pipe' },
      )
      return { code: 0, out }
    } catch (err) {
      const failure = err as { status?: number; stdout?: string; stderr?: string }
      return { code: failure.status ?? -1, out: `${failure.stdout ?? ''}${failure.stderr ?? ''}` }
    }
  }

  it('exits zero on a usable answer', () => {
    const result = run(fixture(answer([GOOD_ENTRY])))
    expect(result.code).toBe(0)
    expect(result.out).toContain('1 ranked entry')
  })

  it('exits non-zero on a bare score', () => {
    const result = run(fixture({ level: '1-1', sha: '4e1d719', score: 77, sections: [] }))
    expect(result.code).not.toBe(0)
    expect(result.out).toContain('bare score')
  })
})
