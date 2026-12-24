/** The tools that play a level by themselves, on 5-2, whose way borrows one ghost from a lamp in each lamp room. */
import { describe, expect, it } from 'vitest'
import { TILE } from '../physics/constants.ts'
import { measureFun } from '../toolkit/fun.ts'
import { sprintTrace } from '../toolkit/level-map-trace.ts'
import { FUN_LEVELS } from './fun-levels.ts'
import { IMPERFECT_DEFAULT_LEVEL, imperfectLevel, imperfectPlacementsFor, imperfectPlays, imperfectRefusal } from './imperfect-levels.ts'
import { LEVEL_5_2_AUTOPILOT_FRAMES } from './level5-2.times.ts'
import { measureLevel } from './rate-measure.ts'
import { findRatingInputs } from './rating-inputs.ts'

const LEVEL = FUN_LEVELS.find((entry) => entry.id === '5-2')!

describe('the tools on 5-2', () => {
  it('rates the level on its own route: a clear, judged checkpoints, jitter, safe spots and the golden replay', () => {
    const inputs = findRatingInputs('5-2')!
    const measured = measureLevel(inputs, { solver: false })
    expect(measured.autopilot).toEqual({ won: true, deaths: 0, frames: LEVEL_5_2_AUTOPILOT_FRAMES })
    expect(measured.casual).toEqual({ won: true, frames: LEVEL_5_2_AUTOPILOT_FRAMES })
    expect(measured.checkpoints.applicable).toBe(true)
    expect(measured.checkpoints.gapSeconds).toHaveLength(8)
    expect(measured.safeSpots.applicable).toBe(true)
    expect(measured.jitter).toEqual({ passes: true, perturbationReal: true })
    expect(measured.replay?.matches).toBe(true)
  })

  it('finds the Hook-Gull, and no hazard it cannot place', () => {
    const measured = measureLevel(findRatingInputs('5-2')!, { solver: false })
    expect(measured.hazards.present).toEqual(['hook-gull'])
    expect(measured.hazards.unchecked).toEqual([])
  })

  it('draws the route on the level map: through the eight rooms to the goal, one Echo placed in each lamp room', () => {
    const trace = sprintTrace(LEVEL.profile, LEVEL.inputs)
    expect(trace.path).toHaveLength(LEVEL_5_2_AUTOPILOT_FRAMES)
    expect(trace.echoes.filter((mark) => mark.kind === 'place')).toHaveLength(7)
    // The lowest he goes is 2b's lane floor, row 23.
    expect(Math.max(...trace.path.map((point) => point.y))).toBe(23 * TILE)
    // The last point is the goal, on the exit floor at the level's right end.
    expect(trace.path.at(-1)!.y).toBe(19 * TILE)
    expect(trace.path.at(-1)!.x).toBeGreaterThan(270 * TILE)
  })

  it('cuts the run at the declared bounds and splits the one span longer than two screens, the pieces following one another', () => {
    const { sections, edgesCols } = measureFun(LEVEL)
    expect(edgesCols).toEqual([0, 31, 57, 82, 119, 143, 181, 215, 261, 283])
    expect(sections).toHaveLength(9)
    for (const section of sections) expect(section.f1).toBeGreaterThan(section.f0)
    for (let i = 1; i < sections.length; i++) expect(sections[i]!.f0).toBe(sections[i - 1]!.f1)
  })

  it('has no imperfect player, says so, and names the level that has one', () => {
    expect(imperfectPlays('5-2')).toBe(false)
    expect(imperfectLevel('5-2')).toBeUndefined()
    expect(imperfectPlacementsFor('5-2')).toEqual([])
    expect(imperfectRefusal('5-2')).toContain(IMPERFECT_DEFAULT_LEVEL)
  })
})
