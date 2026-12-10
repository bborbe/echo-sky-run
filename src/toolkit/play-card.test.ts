/**
 * The play card's gate and its body.
 *
 * The discriminating cases are the ones a human reading the quoted output cannot catch at scale: a
 * ranked list that carries a bare score or an entry naming no rubric signal (the lazy way to satisfy
 * "there is a review"), a build link that reports a different commit than the card claims (the card
 * would send the operator to someone else's build), and a missing piece of evidence that the refusal
 * must name rather than fold into a generic "not ready".
 *
 * The CLI's own wiring — running the lock, reading the deployed page — is verified by the two runs
 * recorded in the task's `# Progress`, not here: both need a real build and a real deploy.
 */

import { describe, expect, it } from 'vitest'
import type { FunResult, FunScope } from './fun.ts'
import {
  buildLine,
  playCardMarkdown,
  playCardRefusals,
  rankedEntries,
  rankedListProblems,
  rubricLines,
  verdictMarkdown,
  verdictRecord,
  type PlayCardEvidence,
  type PlayCardInput,
} from './play-card.ts'

const PRESENT: PlayCardEvidence = { state: 'present', detail: 'ok' }
const MISSING: PlayCardEvidence = { state: 'missing', detail: 'absent' }

function signal(value: number, threshold: number) {
  return { value, threshold, margin: threshold - value }
}

function scope(s: number): FunScope {
  return {
    f0: 0,
    f1: 120,
    s,
    pass: true,
    beats: [],
    decisionFrames: [0, 60, 120],
    sig: {
      noDecision: signal(1.42, 5),
      firstChoice: { ...signal(0, 3), none: false },
      cadence: signal(0.04, 2),
      repeats: signal(0, 1),
      trapped: { ...signal(1, 0), ids: ['bot'] },
    },
  }
}

const RUBRIC: FunResult = {
  id: '1-4',
  verdict: 'FAIL',
  edgesCols: [0, 32, 70],
  level: scope(3.7),
  sections: [scope(3.7), scope(0)],
  trapped: [{ id: 'bot', col: 10 }],
  events: [],
}

const LIST = {
  level: '1-4',
  sha: 'a71d403',
  sections: [
    {
      index: 0,
      entries: [
        {
          rank: 1,
          finding: 'The lead-in Chaser-Bot never moves a tile. It sits on the floor at col 10.',
          signal: 'trapped',
          fromFrame: 0,
          toFrame: 84,
          fromCol: 10,
          toCol: 16,
        },
      ],
    },
  ],
}

function input(overrides: Partial<PlayCardInput> = {}): PlayCardInput {
  return {
    level: '1-4',
    sha: 'c680474b3378fac1ddcb47ec8666f185bd7e5e25',
    rubricResult: RUBRIC,
    rubric: PRESENT,
    review: PRESENT,
    lock: PRESENT,
    buildUrl: 'https://bborbe.github.io/echo-sky-run/',
    deployedSha: 'c680474b3378fac1ddcb47ec8666f185bd7e5e25',
    deployedContainsSha: true,
    rankedList: LIST,
    ...overrides,
  }
}

describe('rankedListProblems', () => {
  it('accepts a ranked list whose every entry names a rubric signal', () => {
    expect(rankedListProblems(LIST, '1-4')).toEqual([])
  })

  it('rejects a bare score — a number is not a review', () => {
    const problems = rankedListProblems({ level: '1-4', sha: 'a71d403', score: 4 }, '1-4')
    expect(problems.join(' ')).toContain('bare score')
  })

  it('rejects an entry that names no rubric signal', () => {
    const problems = rankedListProblems(
      {
        level: '1-4',
        sha: 'a71d403',
        sections: [{ index: 0, entries: [{ rank: 1, finding: 'boring', signal: 'vibes' }] }],
      },
      '1-4',
    )
    expect(problems.join(' ')).toContain('names no rubric signal')
  })

  it('rejects an empty list — no entries is not a review', () => {
    const problems = rankedListProblems({ level: '1-4', sha: 'a71d403', sections: [{ index: 0, entries: [] }] }, '1-4')
    expect(problems.join(' ')).toContain('no ranked entries')
  })

  it('rejects a list made for a different level', () => {
    const problems = rankedListProblems(LIST, '1-3')
    expect(problems.join(' ')).toContain('level is')
  })

  it('rejects an empty finding', () => {
    const problems = rankedListProblems(
      { level: '1-4', sha: 'a71d403', sections: [{ index: 0, entries: [{ rank: 1, finding: '  ', signal: 'trapped' }] }] },
      '1-4',
    )
    expect(problems.join(' ')).toContain('finding is empty')
  })
})

describe('playCardRefusals', () => {
  it('passes when all three pieces are present and the page reports this SHA', () => {
    expect(playCardRefusals(input())).toEqual([])
  })

  it('names each missing piece rather than one generic failure', () => {
    const refusals = playCardRefusals(input({ rubric: MISSING, review: MISSING, lock: MISSING }))
    expect(refusals).toHaveLength(3)
    expect(refusals[0]).toMatch(/^rubric: /)
    expect(refusals[1]).toMatch(/^review: /)
    expect(refusals[2]).toMatch(/^lock: /)
  })

  it('refuses a link whose build does not contain this SHA — the card would point at a build without the round', () => {
    const refusals = playCardRefusals(
      input({ deployedSha: 'deadbeef'.repeat(5), deployedContainsSha: false }),
    )
    expect(refusals.join(' ')).toContain('does not contain')
    expect(refusals.join(' ')).toContain('c680474')
  })

  it('accepts a live build that moved past this SHA but contains it', () => {
    expect(
      playCardRefusals(input({ deployedSha: 'ecc7ef2fbde305f48bcd30fdf9e9929eec4615b7', deployedContainsSha: true })),
    ).toEqual([])
  })

  it('refuses a page that reported no commit at all', () => {
    expect(playCardRefusals(input({ deployedSha: null, deployedContainsSha: false })).join(' ')).toContain(
      'did not report a commit',
    )
  })
})

describe('rankedEntries', () => {
  it('orders by section then rank', () => {
    const entries = rankedEntries({
      level: '1-4',
      sha: 'x',
      sections: [
        { index: 1, entries: [{ rank: 2, finding: 'b', signal: 'cadence' }] },
        { index: 0, entries: [{ rank: 3, finding: 'c', signal: 'repeats' }, { rank: 1, finding: 'a', signal: 'trapped' }] },
      ],
    })
    expect(entries.map((entry) => entry.finding)).toEqual(['a', 'c', 'b'])
  })

  it('returns nothing for a list that is not one', () => {
    expect(rankedEntries('nonsense')).toEqual([])
  })
})

describe('buildLine', () => {
  it('says the page reports this build when the live commit is the card’s SHA', () => {
    expect(buildLine(input())).toContain('reports this build')
  })

  it('does not name the live commit — it would be stale by the next merge', () => {
    const line = buildLine(
      input({ deployedSha: 'ecc7ef2fbde305f48bcd30fdf9e9929eec4615b7', deployedContainsSha: true }),
    )
    expect(line).not.toContain('ecc7ef2fbde305f48bcd30fdf9e9929eec4615b7')
    expect(line).toContain('contains the round')
    expect(line).toContain('c680474b3378fac1ddcb47ec8666f185bd7e5e25')
  })
})

describe('playCardMarkdown', () => {
  it('carries the direct build link and the commit it is for', () => {
    const card = playCardMarkdown(input())
    expect(card).toContain('https://bborbe.github.io/echo-sky-run/')
    expect(card).toContain('c680474b3378fac1ddcb47ec8666f185bd7e5e25')
  })

  it('carries the rubric numbers rather than a claim that they moved', () => {
    const card = playCardMarkdown(input())
    expect(card).toContain('| level | 3.7 |')
    expect(card).toContain('| S0 | 3.7 |')
  })

  it('names each open ranked entry with its section and signal', () => {
    const card = playCardMarkdown(input())
    expect(card).toContain('**S0 · trapped** (rank 1)')
    expect(card).toContain('The lead-in Chaser-Bot never moves a tile')
  })

  it('says so when the list carries nothing to look at', () => {
    expect(playCardMarkdown(input({ rankedList: { level: '1-4', sha: 'x', sections: [] } }))).toContain(
      'no open entries',
    )
  })

  it('asks the one question the operator answers', () => {
    const card = playCardMarkdown(input())
    expect(card).toContain('- **ok**')
    expect(card).toContain('- **not ok**')
  })
})

describe('rubricLines', () => {
  it('prints a row per scope, level first', () => {
    const lines = rubricLines(RUBRIC)
    expect(lines[0]).toContain('noDecision')
    expect(lines[2]).toContain('| level |')
    expect(lines[3]).toContain('| S0 |')
    expect(lines[4]).toContain('| S1 |')
  })
})

describe('the verdict record', () => {
  it('appends the operator’s words and names the build they are about', () => {
    const block = verdictMarkdown('1-4', 'c680474b', 'ok — not boring, ship it', '2026-12-10T10:00:00.000Z')
    expect(block).toContain('ok — not boring, ship it')
    expect(block).toContain('c680474b')
    expect(block).toContain('2026-12-10T10:00:00.000Z')
  })

  it('writes the machine-readable record the next round reads', () => {
    expect(verdictRecord('1-4', 'c680474b', ' ok ', '2026-12-10T10:00:00.000Z')).toEqual({
      level: '1-4',
      sha: 'c680474b',
      verdict: 'ok',
      recorded_at: '2026-12-10T10:00:00.000Z',
      source: 'operator',
    })
  })
})
