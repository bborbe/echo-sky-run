import { describe, expect, it } from 'vitest'
import { decideTurn, scoreLevel, type Measurements, type Scorecard } from './rate.ts'

/** A level that clears every agent check at its top anchor — the fixture each case perturbs. */
const PERFECT: Measurements = {
  id: 'x-1',
  name: 'FIXTURE',
  role: 'develop',
  autopilot: { won: true, deaths: 0, frames: 3000 },
  casual: { won: true, frames: 3600 },
  replay: { matches: true, detail: '' },
  fuzz: { runs: 16, findings: 0, detail: '' },
  checkpoints: { applicable: true, gapSeconds: [25, 25], respawnFrames: 1, respawnsSafe: true, unsafeDetail: '', respawnIntoDanger: false },
  blindJumps: { blind: 0, lethal: 0, unseenFalls: 0 },
  jitter: { passes: true, perturbationReal: true },
  safeSpots: { applicable: true, longestSeconds: 5 },
  encounters: { lethalBeforeSafe: 0, unmodelled: [], echo: [true, false] },
  hazards: { present: ['gear-goomba'], unchecked: [], windupF: 18 },
  powerUps: { dead: 0, marginal: 0, earned: 1, unreachable: 0 },
  ideas: { distinct: 5, maxUses: 1, longestRepeat: 1, earlyIdeas: 2 },
  solver: { beatsWithoutEcho: [{ id: 'beat', status: 'pass' }], forbidden: [{ id: 'skip', expect: 'blocked', status: 'pass' }] },
  fastFrames: 3000,
  designerFrames: 5400,
  goldFrames: 5940,
}

function score(card: Scorecard, id: number): number | string {
  const c = card.criteria.find((x) => x.id === id)
  if (c === undefined) throw new Error(`no criterion ${id}`)
  return c.score
}

describe('the level rater scores against the rating guide', () => {
  it('rescales over rated weight and keeps the human criteria n/r unless supplied', () => {
    const card = scoreLevel(PERFECT)
    expect(score(card, 9)).toBe('n/r')
    expect(score(card, 12)).toBe('n/r')
    // 114 − 10 (criterion 9) − 8 (criterion 12) = 96 rated weight.
    expect(card.ratedWeight).toBe(96)
    // Criteria 1, 5, 6, 7 and 8 cap at 3; everything else 5: Σ(w·s/5) = 96 − (10 + 6 + 10 + 10 + 8)·2/5 = 78.4.
    expect(card.total).toBe(Math.round((78.4 / 96) * 100))
  })

  it('never says ship while gate 9 is the operator\'s and unread — the agent verdict carries the loop', () => {
    const card = scoreLevel(PERFECT)
    expect(card.guideVerdict).toBe('unverified')
    expect(card.agentVerdict).toBe('meets-bar')
    const played = scoreLevel({ ...PERFECT, human: { readability: 4, oneQuestion: 4 } })
    // Without an attested browser e2e (check N) the guide verdict stays unverified.
    expect(played.guideVerdict).toBe('unverified')
    expect(scoreLevel({ ...PERFECT, e2e: true, human: { readability: 4, oneQuestion: 4 } }).guideVerdict).toBe('ship')
    expect(played.ratedWeight).toBe(114)
  })

  it('turns any agent gate at 0 into no-ship on both verdicts', () => {
    const card = scoreLevel({ ...PERFECT, blindJumps: { blind: 1, lethal: 1, unseenFalls: 0 } })
    expect(score(card, 4)).toBe(0)
    expect(card.agentVerdict).toBe('no-ship')
    expect(card.guideVerdict).toBe('no-ship')
  })

  it('reads an agent gate at n/r as unverified, never as a pass', () => {
    const card = scoreLevel({ ...PERFECT, replay: undefined })
    expect(score(card, 2)).toBe('n/r')
    expect(card.agentVerdict).toBe('unverified')
  })

  it('fails criterion 1 when a no-Echo run clears a beat, and on a missing role', () => {
    const cleared = scoreLevel({ ...PERFECT, solver: { beatsWithoutEcho: [{ id: 'beat', status: 'fail' }], forbidden: [] } })
    expect(score(cleared, 1)).toBe(0)
    expect(score(scoreLevel({ ...PERFECT, role: 'bogus' }), 1)).toBe(0)
    expect(score(scoreLevel({ ...PERFECT, role: 'breather' }), 1)).toBe('n/a')
  })

  it('falls back to a scripted probe when the solver cannot decide', () => {
    const card = scoreLevel({
      ...PERFECT,
      solver: { beatsWithoutEcho: [{ id: 'beat', status: 'unverified' }], forbidden: [] },
      probes: [{ source: 'probe', withEcho: true, withoutEcho: false }],
    })
    expect(score(card, 1)).toBe(3)
    const bypassed = scoreLevel({ ...PERFECT, solver: undefined, probes: [{ source: 'probe', withEcho: true, withoutEcho: true }] })
    expect(score(bypassed, 1)).toBe(0)
  })

  it('never lets one proven beat vouch for an undecided one, and lets a bypassing probe win over the solver', () => {
    const mixed = scoreLevel({
      ...PERFECT,
      solver: { beatsWithoutEcho: [{ id: 'a', status: 'pass' }, { id: 'b', status: 'unverified' }], forbidden: [] },
    })
    expect(score(mixed, 1)).toBe('n/r')
    const bypass = scoreLevel({ ...PERFECT, probes: [{ source: 'probe', withEcho: true, withoutEcho: true }] })
    expect(score(bypass, 1)).toBe(0)
  })

  it('scores a respawn into danger 0 (gate 3)', () => {
    const card = scoreLevel({ ...PERFECT, checkpoints: { ...PERFECT.checkpoints, respawnIntoDanger: true } })
    expect(score(card, 3)).toBe(0)
  })

  it('scores a dead power-up 0, a marginal one 3 and an earned one 5 (check O)', () => {
    expect(score(scoreLevel({ ...PERFECT, powerUps: { dead: 1, marginal: 0, earned: 0, unreachable: 0 } }), 14)).toBe(0)
    expect(score(scoreLevel({ ...PERFECT, powerUps: { dead: 0, marginal: 1, earned: 0, unreachable: 0 } }), 14)).toBe(3)
    expect(score(scoreLevel(PERFECT), 14)).toBe(5)
  })

  it('scores an unreachable power-up 0 — a buried ? block is not earned', () => {
    expect(score(scoreLevel({ ...PERFECT, powerUps: { dead: 0, marginal: 0, earned: 1, unreachable: 1 } }), 14)).toBe(0)
  })

  it('times the fast route only against a designer run — a bot-vs-bot margin is n/r', () => {
    expect(score(scoreLevel({ ...PERFECT, designerFrames: undefined, goldFrames: undefined }), 10)).toBe('n/r')
    expect(score(scoreLevel(PERFECT), 10)).toBe(5)
  })

  it('scores 3 with a ceiling of 5 when a real gap still exceeds 30 s — a respawn point inside it is a level edit', () => {
    const card = scoreLevel({ ...PERFECT, checkpoints: { ...PERFECT.checkpoints, gapSeconds: [40, 35] } })
    const c3 = card.criteria.find((c) => c.id === 3)
    expect(c3?.score).toBe(3)
    expect(c3?.ceiling).toBe(5)
  })

  it('targets the largest weight × (ceiling − score), and nothing when every criterion is at its ceiling', () => {
    expect(scoreLevel(PERFECT).nextChange).toBeNull()
    const marginal = scoreLevel({ ...PERFECT, powerUps: { dead: 0, marginal: 1, earned: 0, unreachable: 0 } })
    expect(marginal.nextChange).toEqual({ id: 14, name: 'Power-up utility', loss: 12 })
  })
})

describe('the keep-or-revert rule', () => {
  const before = scoreLevel({ ...PERFECT, powerUps: { dead: 0, marginal: 1, earned: 0, unreachable: 0 } })
  const after = scoreLevel(PERFECT)

  it('keeps a change that raises the targeted criterion without lowering the total', () => {
    expect(decideTurn(before, after, 14).keep).toBe(true)
  })

  it('reverts a change that leaves the target where it was', () => {
    expect(decideTurn(before, before, 14).keep).toBe(false)
  })

  it('reverts a change that drops a gate to 0, whatever else rose', () => {
    const broken = scoreLevel({ ...PERFECT, blindJumps: { blind: 1, lethal: 1, unseenFalls: 0 } })
    const decision = decideTurn(before, broken, 14)
    expect(decision.keep).toBe(false)
    expect(decision.reasons.join(' ')).toContain('gate 4')
  })

  it('reverts a change that drops the total', () => {
    const worse = scoreLevel({ ...PERFECT, powerUps: { dead: 1, marginal: 0, earned: 0, unreachable: 0 } })
    expect(decideTurn(before, worse).keep).toBe(false)
  })

  it('reverts a change that turns a scored criterion n/r, even when the rescaled total rises', () => {
    // Criterion 8 at 3 leaves the denominator: the total rises, and the change must still revert.
    const lost = scoreLevel({ ...PERFECT, powerUps: { dead: 0, marginal: 0, earned: 1, unreachable: 0 }, safeSpots: { applicable: false, longestSeconds: 0 } })
    expect(lost.total).toBeGreaterThanOrEqual(before.total)
    const decision = decideTurn(before, lost, 14)
    expect(decision.keep).toBe(false)
    expect(decision.reasons.join(' ')).toContain('criterion 8')
  })
})
