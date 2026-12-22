/** The tools that play a level by themselves, on 1-3, whose way goes back for the hatch. */
import { describe, expect, it } from 'vitest'
import { TILE } from '../physics/constants.ts'
import { measureFun } from '../toolkit/fun.ts'
import { sprintTrace } from '../toolkit/level-map-trace.ts'
import { FUN_LEVELS } from './fun-levels.ts'
import { IMPERFECT_DEFAULT_LEVEL, imperfectLevel, imperfectPlacementsFor, imperfectPlays, imperfectRefusal } from './imperfect-levels.ts'
import { BAY, CELLAR, COURT, HATCH } from './level1-3.level.ts'
import { LEVEL_1_3_FAST_FRAMES } from './level1-3.route.ts'
import { LEVEL_1_3_AUTOPILOT_FRAMES } from './level1-3.times.ts'
import { measureLevel } from './rate-measure.ts'
import { findRatingInputs } from './rating-inputs.ts'

const LEVEL = FUN_LEVELS.find((entry) => entry.id === '1-3')!

describe('the tools on 1-3', () => {
  it('rates the level on its own routes: a clear, a faster one, judged checkpoints, jitter, safe spots and the golden replay', () => {
    const inputs = findRatingInputs('1-3')!
    const measured = measureLevel(inputs, { solver: false })
    expect(measured.autopilot).toEqual({ won: true, deaths: 0, frames: LEVEL_1_3_AUTOPILOT_FRAMES })
    expect(measured.casual).toEqual({ won: true, frames: LEVEL_1_3_AUTOPILOT_FRAMES })
    expect(inputs.fastRoute!().frames).toBe(LEVEL_1_3_FAST_FRAMES)
    expect(measured.checkpoints.applicable).toBe(true)
    expect(measured.checkpoints.gapSeconds).toHaveLength(3)
    expect(measured.safeSpots.applicable).toBe(true)
    expect(measured.jitter).toEqual({ passes: true, perturbationReal: true })
    expect(measured.replay?.matches).toBe(true)
  })

  it('draws the route on the level map: past the hatch to the bay, back, up into the court, and on to the flag', () => {
    const trace = sprintTrace(LEVEL.profile, LEVEL.inputs)
    expect(trace.path).toHaveLength(LEVEL_1_3_AUTOPILOT_FRAMES)
    const bay = trace.path.findIndex((point) => point.x > BAY.from * TILE && point.y === CELLAR.floorRow * TILE)
    const back = trace.path.findIndex((point, i) => i > bay && point.x < (HATCH.toCol + 1) * TILE)
    const court = trace.path.findIndex((point, i) => i > back && point.y === COURT.floorRow * TILE)
    expect(bay).toBeGreaterThan(0)
    expect(back).toBeGreaterThan(bay)
    expect(court).toBeGreaterThan(back)
    expect(trace.echoes.filter((mark) => mark.kind === 'place')).toHaveLength(2)
  })

  it('cuts the run into four sections that follow one another', () => {
    const { sections } = measureFun(LEVEL)
    expect(sections).toHaveLength(4)
    for (const section of sections) expect(section.f1).toBeGreaterThan(section.f0)
    for (let i = 1; i < sections.length; i++) expect(sections[i]!.f0).toBe(sections[i - 1]!.f1)
  })

  it('has no imperfect player, says so, and names the level that has one', () => {
    expect(imperfectPlays('1-3')).toBe(false)
    expect(imperfectLevel('1-3')).toBeUndefined()
    expect(imperfectPlacementsFor('1-3')).toEqual([])
    expect(imperfectRefusal('1-3')).toContain(IMPERFECT_DEFAULT_LEVEL)
  })
})
