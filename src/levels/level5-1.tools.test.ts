/** The tools that play a level by themselves, on 5-1, whose way borrows one ghost from a lamp in each of its seven rooms. */
import { describe, expect, it } from 'vitest'
import { TILE } from '../physics/constants.ts'
import { measureFun } from '../toolkit/fun.ts'
import { sprintTrace } from '../toolkit/level-map-trace.ts'
import { FUN_LEVELS } from './fun-levels.ts'
import { IMPERFECT_DEFAULT_LEVEL, imperfectLevel, imperfectPlacementsFor, imperfectPlays, imperfectRefusal } from './imperfect-levels.ts'
import { LEVEL_5_1_AUTOPILOT_FRAMES } from './level5-1.times.ts'
import { measureLevel } from './rate-measure.ts'
import { findRatingInputs } from './rating-inputs.ts'

const LEVEL = FUN_LEVELS.find((entry) => entry.id === '5-1')!

describe('the tools on 5-1', () => {
  it('rates the level on its own route: a clear, judged checkpoints, jitter, safe spots and the golden replay', () => {
    const inputs = findRatingInputs('5-1')!
    const measured = measureLevel(inputs, { solver: false })
    expect(measured.autopilot).toEqual({ won: true, deaths: 0, frames: LEVEL_5_1_AUTOPILOT_FRAMES })
    expect(measured.casual).toEqual({ won: true, frames: LEVEL_5_1_AUTOPILOT_FRAMES })
    expect(measured.checkpoints.applicable).toBe(true)
    expect(measured.checkpoints.gapSeconds).toHaveLength(7)
    expect(measured.safeSpots.applicable).toBe(true)
    expect(measured.jitter).toEqual({ passes: true, perturbationReal: true })
    expect(measured.replay?.matches).toBe(true)
  })

  it('finds the turtle, and no hazard it cannot place', () => {
    const measured = measureLevel(findRatingInputs('5-1')!, { solver: false })
    expect(measured.hazards.present).toEqual(['steam-turtle', 'royal-beetle'])
    expect(measured.hazards.unchecked).toEqual([])
  })

  it('draws the route on the level map: through the seven rooms to the goal, one Echo placed in each', () => {
    const trace = sprintTrace(LEVEL.profile, LEVEL.inputs)
    expect(trace.path).toHaveLength(LEVEL_5_1_AUTOPILOT_FRAMES)
    expect(trace.echoes.filter((mark) => mark.kind === 'place')).toHaveLength(7)
    // The lowest he goes is the first notch of "The shell", one tile below the room's floor (row 19).
    expect(Math.max(...trace.path.map((point) => point.y))).toBe(19 * TILE)
    // The last point is the flag, on the chamber's floor at the level's right end.
    expect(trace.path.at(-1)!.y).toBe(18 * TILE)
    expect(trace.path.at(-1)!.x).toBeGreaterThan(210 * TILE)
  })

  it('cuts the run at the declared bounds, one section per room, and the pieces follow one another', () => {
    const { sections, edgesCols } = measureFun(LEVEL)
    expect(edgesCols).toEqual([0, 31, 80, 106, 129, 149, 183, 216])
    expect(sections).toHaveLength(7)
    for (const section of sections) expect(section.f1).toBeGreaterThan(section.f0)
    for (let i = 1; i < sections.length; i++) expect(sections[i]!.f0).toBe(sections[i - 1]!.f1)
  })

  it('has no imperfect player, says so, and names the level that has one', () => {
    expect(imperfectPlays('5-1')).toBe(false)
    expect(imperfectLevel('5-1')).toBeUndefined()
    expect(imperfectPlacementsFor('5-1')).toEqual([])
    expect(imperfectRefusal('5-1')).toContain(IMPERFECT_DEFAULT_LEVEL)
  })
})
