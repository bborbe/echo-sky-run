import { describe, expect, it } from 'vitest'
import { runAutopilot } from './autopilot.ts'
import { LEVEL_ROWS } from '../levels/level2-S.level.ts'
import { SETPIECE_BEATS } from '../levels/setpiece.ts'

// DoD5's precondition: the generic toolkit autopilot — the one every level's fun-rubric numbers come
// from — has to clear a momentum level, or the rubric's "the run must reach the goal" gate can never
// pass on the set-piece room. The rule is generic: it reads `sim.rules.momentumEcho`, so a level that
// does not declare the property keeps the behaviour it shipped with.

const PLACEMENTS = SETPIECE_BEATS.map((beat) => beat.gapFrom)
const PROFILE = {
  id: '2-S',
  rows: LEVEL_ROWS,
  echoAtX: null,
  echoPlacements: { sprint: PLACEMENTS, noSprint: PLACEMENTS },
}

describe('the toolkit autopilot on a momentum level', () => {
  it('clears the Drift Relay at sprint speed', () => {
    const run = runAutopilot(PROFILE, { maxFrames: 8000, rules: { momentumEcho: true } })
    expect(run.died).toBe(false)
    expect(run.won).toBe(true)
    // One Echo per beat, each placed at that beat's lip — the ride is the answer, not a lucky arc.
    expect(run.echoPlacementsX).toEqual(PLACEMENTS)
  })

  it('clears it on the casual route too, which is the one the rubric measures', () => {
    const run = runAutopilot(PROFILE, { maxFrames: 12000, rules: { momentumEcho: true }, sprint: false })
    expect(run.died).toBe(false)
    expect(run.won).toBe(true)
  })

  it('cannot clear it with the momentum rule off', () => {
    // The negative control: without the rule the Echo is a static platform, so the same placements
    // leave every gap uncrossable. A pass here would mean the run was never using the ride at all.
    // The rule is stated explicitly as OFF: `runAutopilot` now defaults to the level's own declared
    // rules (`simRulesFor(profile.id)`), and 2-S declares the momentum Echo, so an omitted `rules`
    // means "on" here. Passing `{}` is what keeps this the negative control it claims to be.
    const run = runAutopilot(PROFILE, { maxFrames: 8000, rules: {} })
    expect(run.won).toBe(false)
  })
})
