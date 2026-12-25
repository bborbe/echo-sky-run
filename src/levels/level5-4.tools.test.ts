/** The tools that play a level by themselves, on 5-4, whose way borrows a ghost from a lamp in each room and changes its behaviour at every flag. */
import { describe, expect, it } from 'vitest'
import { TILE } from '../physics/constants.ts'
import { measureFun } from '../toolkit/fun.ts'
import { sprintTrace } from '../toolkit/level-map-trace.ts'
import { FUN_LEVELS } from './fun-levels.ts'
import { IMPERFECT_DEFAULT_LEVEL, imperfectLevel, imperfectPlacementsFor, imperfectPlays, imperfectRefusal } from './imperfect-levels.ts'
import { LEVEL_5_4_AUTOPILOT_FRAMES } from './level5-4.times.ts'
import { measureLevel } from './rate-measure.ts'
import { findRatingInputs } from './rating-inputs.ts'

const LEVEL = FUN_LEVELS.find((entry) => entry.id === '5-4')!

describe('the tools on 5-4', () => {
  it('rates the level on its own route: a clear, judged checkpoints, safe spots and the golden replay', () => {
    const inputs = findRatingInputs('5-4')!
    const measured = measureLevel(inputs, { solver: false })
    expect(measured.autopilot).toEqual({ won: true, deaths: 0, frames: LEVEL_5_4_AUTOPILOT_FRAMES })
    expect(measured.casual).toEqual({ won: true, frames: LEVEL_5_4_AUTOPILOT_FRAMES })
    expect(measured.checkpoints.applicable).toBe(true)
    expect(measured.checkpoints.gapSeconds).toHaveLength(7)
    expect(measured.safeSpots.applicable).toBe(true)
    expect(measured.replay?.matches).toBe(true)
  })

  it('draws the route on the level map: through the seven rooms to the goal, one Echo placed in each room', () => {
    const trace = sprintTrace(LEVEL.profile, LEVEL.inputs)
    expect(trace.path).toHaveLength(LEVEL_5_4_AUTOPILOT_FRAMES)
    expect(trace.echoes.filter((mark) => mark.kind === 'place')).toHaveLength(7)
    // The last point is the crown's plank at the level's right end.
    expect(trace.path.at(-1)!.x).toBeGreaterThan(186 * TILE)
  })

  it('cuts the run at the declared bounds into six sections following one another', () => {
    // The fun rubric merges bounds closer than 4 tiles: the bound at col 106 folds into the midpoint flag's (col 103), so
    // the stair and 3b are one section; the declared edges are cols 0, 44, 67, 103, 144, 173, 199.
    const { sections, edgesCols } = measureFun(LEVEL)
    expect(edgesCols).toEqual([0, 44, 67, 103, 144, 173, 199])
    expect(sections).toHaveLength(6)
    for (const section of sections) expect(section.f1).toBeGreaterThan(section.f0)
    for (let i = 1; i < sections.length; i++) expect(sections[i]!.f0).toBe(sections[i - 1]!.f1)
  })

  it('starts every section at its flag’s claim: the midpoint flag’s section starts at the claim in the air over the stair', () => {
    // The claims: 311, 655, 1503 (the midpoint flag, claimed in the air 15 f before the x crossing at 1518), 1568,
    // 2222, 2633; the frames are 0-based here, so frames[claim - 1] is the first frame after the claim.
    const { sections } = measureFun(LEVEL)
    expect(sections[2]!.f1).toBe(1502)
    expect(sections[3]!.f0).toBe(1502)
    expect(sections[3]!.f1).toBe(2221) // the 3b exit flag's claim (2222)
    expect(sections[3]!.f1 - sections[3]!.f0).toBe(719) // the stair and 3b, one section
  })

  it('has no imperfect player, says so, and names the level that has one', () => {
    expect(imperfectPlays('5-4')).toBe(false)
    expect(imperfectLevel('5-4')).toBeUndefined()
    expect(imperfectPlacementsFor('5-4')).toEqual([])
    expect(imperfectRefusal('5-4')).toContain(IMPERFECT_DEFAULT_LEVEL)
  })
})
