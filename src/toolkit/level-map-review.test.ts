// The map-review gate: what it must reject. A gate that cannot fail is worse than none, so each case
// here is a defect the gate exists for — a bare score, a span outside its section, evidence that
// names nothing the map draws, and a section quietly dropped from the answer.

import { describe, expect, it } from 'vitest'
import { validateMapReview, type MapReviewLevel } from './level-map-review.ts'

const LEVEL: MapReviewLevel = {
  id: '1-4',
  cols: 292,
  sections: [
    { index: 0, fromCol: 0, toCol: 34 },
    { index: 1, fromCol: 35, toCol: 109 },
  ],
}

function review(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    level: '1-4',
    sha: '374b364',
    sections: [
      {
        index: 0,
        fromCol: 0,
        toCol: 34,
        entries: [
          {
            rank: 1,
            finding: 'flat lead-in',
            signal: 'noDecision',
            fromCol: 4,
            toCol: 18,
            confidence: 'high',
            evidence: 'sprint path flat along the floor, no pit',
            needsPlay: false,
          },
        ],
      },
      { index: 1, fromCol: 35, toCol: 109, entries: [] },
    ],
    ...overrides,
  }
}

describe('validateMapReview', () => {
  it('accepts a well-formed review', () => {
    expect(validateMapReview(review(), LEVEL)).toEqual([])
  })

  it('rejects a bare score', () => {
    expect(validateMapReview({ ...review(), score: 77 }, LEVEL).join(' ')).toContain('bare score')
  })

  it('rejects a span outside its own section', () => {
    const bad = review()
    const sections = bad.sections as { entries: { fromCol: number; toCol: number }[] }[]
    sections[0]!.entries[0]!.toCol = 200
    expect(validateMapReview(bad, LEVEL).join(' ')).toContain('outside section')
  })

  it('rejects evidence that names nothing the map draws', () => {
    const bad = review()
    const sections = bad.sections as { entries: { evidence: string }[] }[]
    sections[0]!.entries[0]!.evidence = 'it felt slow'
    expect(validateMapReview(bad, LEVEL).join(' ')).toContain('cites nothing the map draws')
  })

  it('rejects a section dropped from the answer', () => {
    const bad = review()
    const sections = bad.sections as unknown[]
    sections.pop()
    expect(validateMapReview(bad, LEVEL).join(' ')).toContain('section 1 is missing')
  })

  it('rejects an unknown confidence', () => {
    const bad = review()
    const sections = bad.sections as { entries: { confidence: string }[] }[]
    sections[0]!.entries[0]!.confidence = 'certain'
    expect(validateMapReview(bad, LEVEL).join(' ')).toContain('confidence')
  })

  it('rejects a review that finds nothing anywhere', () => {
    const empty = review()
    const sections = empty.sections as { entries: unknown[] }[]
    sections[0]!.entries = []
    expect(validateMapReview(empty, LEVEL).join(' ')).toContain('no ranked entry')
  })
})
