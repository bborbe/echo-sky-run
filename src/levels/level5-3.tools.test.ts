/** The tools that play a level by themselves, on 5-3, whose way waits on a pendulum's swing and borrows a ghost from a lamp in each room. */
import { describe, expect, it } from 'vitest'
import { TILE } from '../physics/constants.ts'
import { measureFun } from '../toolkit/fun.ts'
import { sprintTrace } from '../toolkit/level-map-trace.ts'
import { FUN_LEVELS } from './fun-levels.ts'
import { IMPERFECT_DEFAULT_LEVEL, imperfectLevel, imperfectPlacementsFor, imperfectPlays, imperfectRefusal } from './imperfect-levels.ts'
import { LEVEL_5_3_AUTOPILOT_FRAMES } from './level5-3.times.ts'
import { measureLevel } from './rate-measure.ts'
import { findRatingInputs } from './rating-inputs.ts'

const LEVEL = FUN_LEVELS.find((entry) => entry.id === '5-3')!

describe('the tools on 5-3', () => {
  it('rates the level on its own route: a clear, judged checkpoints, safe spots and the golden replay', () => {
    const inputs = findRatingInputs('5-3')!
    const measured = measureLevel(inputs, { solver: false })
    expect(measured.autopilot).toEqual({ won: true, deaths: 0, frames: LEVEL_5_3_AUTOPILOT_FRAMES })
    expect(measured.casual).toEqual({ won: true, frames: LEVEL_5_3_AUTOPILOT_FRAMES })
    expect(measured.checkpoints.applicable).toBe(true)
    expect(measured.checkpoints.gapSeconds).toHaveLength(8)
    expect(measured.safeSpots.applicable).toBe(true)
    // The route is jitter-sensitive (the pendulum's swing timing): the perturbation is real, the passes flag is the
    // measured answer for this level and is not asserted here.
    expect(measured.jitter.perturbationReal).toBe(true)
    expect(measured.replay?.matches).toBe(true)
  })

  it('draws the route on the level map: through the eight rooms to the goal, one Echo placed in each room', () => {
    const trace = sprintTrace(LEVEL.profile, LEVEL.inputs)
    expect(trace.path).toHaveLength(LEVEL_5_3_AUTOPILOT_FRAMES)
    expect(trace.echoes.filter((mark) => mark.kind === 'place')).toHaveLength(8)
    // The last point is the goal ledge at the level's right end.
    expect(trace.path.at(-1)!.x).toBeGreaterThan(190 * TILE)
  })

  it('cuts the run at the declared bounds into nine sections following one another', () => {
    const { sections } = measureFun(LEVEL)
    expect(sections).toHaveLength(9)
    for (const section of sections) expect(section.f1).toBeGreaterThan(section.f0)
    for (let i = 1; i < sections.length; i++) expect(sections[i]!.f0).toBe(sections[i - 1]!.f1)
  })

  it('starts the 3b left-chamber section at the flag’s claim, not at the roof crossing above it', () => {
    // The 4th section ends at the 3b flag's bound (x 1232): the roof crossing is at 1081, the claim happens on
    // step 1473 (frames are 0-based here, so frames[1472] is the first frame after the claim).
    const { sections } = measureFun(LEVEL)
    expect(sections[3]!.f0).toBe(1009) // the x crossing of the previous bound (1136)
    expect(sections[3]!.f1).toBe(1472) // the flag's claim (step 1473), not the roof crossing (1081)
    expect(sections[3]!.f1 - sections[3]!.f0).toBe(463)
  })

  it('has no imperfect player, says so, and names the level that has one', () => {
    expect(imperfectPlays('5-3')).toBe(false)
    expect(imperfectLevel('5-3')).toBeUndefined()
    expect(imperfectPlacementsFor('5-3')).toEqual([])
    expect(imperfectRefusal('5-3')).toContain(IMPERFECT_DEFAULT_LEVEL)
  })
})
