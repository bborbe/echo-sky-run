/** The tools that play a level by themselves, on 1-4, whose way climbs to and fro. */
import { describe, expect, it } from 'vitest'
import { TILE } from '../physics/constants.ts'
import { measureFun } from '../toolkit/fun.ts'
import { sprintTrace } from '../toolkit/level-map-trace.ts'
import { FUN_LEVELS } from './fun-levels.ts'
import { IMPERFECT_DEFAULT_LEVEL, imperfectLevel, imperfectPlacementsFor, imperfectPlays, imperfectRefusal } from './imperfect-levels.ts'
import { GEAR_ROW, GROUND_ROW, PRESS_ROW, SWITCH, TERRACE } from './level1-4.level.ts'
import { LEVEL_1_4_FAST_FRAMES } from './level1-4.route.ts'
import { LEVEL_1_4_AUTOPILOT_FRAMES } from './level1-4.times.ts'
import { measureLevel } from './rate-measure.ts'
import { findRatingInputs } from './rating-inputs.ts'

const LEVEL = FUN_LEVELS.find((entry) => entry.id === '1-4')!

describe('the tools on 1-4', () => {
  it('rates the level on its own routes: a clear, a faster one, judged checkpoints, jitter, safe spots and the golden replay', () => {
    const inputs = findRatingInputs('1-4')!
    const measured = measureLevel(inputs, { solver: false })
    expect(measured.autopilot).toEqual({ won: true, deaths: 0, frames: LEVEL_1_4_AUTOPILOT_FRAMES })
    expect(measured.casual).toEqual({ won: true, frames: LEVEL_1_4_AUTOPILOT_FRAMES })
    expect(inputs.fastRoute!().frames).toBe(LEVEL_1_4_FAST_FRAMES)
    expect(measured.checkpoints.applicable).toBe(true)
    expect(measured.checkpoints.gapSeconds).toHaveLength(5)
    expect(measured.safeSpots.applicable).toBe(true)
    expect(measured.jitter).toEqual({ passes: true, perturbationReal: true })
    expect(measured.replay?.matches).toBe(true)
  })

  it('draws the route on the level map: through the hall, left past the presses, right again to the gear, and out onto the terrace', () => {
    const trace = sprintTrace(LEVEL.profile, LEVEL.inputs)
    expect(trace.path).toHaveLength(LEVEL_1_4_AUTOPILOT_FRAMES)
    const hall = trace.path.findIndex((point) => point.x > 48 * TILE && point.y === GROUND_ROW * TILE)
    const presses = trace.path.findIndex((point, i) => i > hall && point.x < 45 * TILE && point.y === PRESS_ROW * TILE)
    const gear = trace.path.findIndex((point, i) => i > presses && point.x > SWITCH.col * TILE && point.y === GEAR_ROW * TILE)
    const terrace = trace.path.findIndex((point, i) => i > gear && point.x > TERRACE.fromCol * TILE && point.y === TERRACE.row * TILE)
    expect(hall).toBeGreaterThan(0)
    expect(presses).toBeGreaterThan(hall)
    expect(gear).toBeGreaterThan(presses)
    expect(terrace).toBeGreaterThan(gear)
    expect(trace.echoes.filter((mark) => mark.kind === 'place')).toHaveLength(3)
  })

  it('cuts the run into four sections that follow one another', () => {
    const { sections } = measureFun(LEVEL)
    expect(sections).toHaveLength(4)
    for (const section of sections) expect(section.f1).toBeGreaterThan(section.f0)
    for (let i = 1; i < sections.length; i++) expect(sections[i]!.f0).toBe(sections[i - 1]!.f1)
  })

  it('has no imperfect player, says so, and names the level that has one', () => {
    expect(imperfectPlays('1-4')).toBe(false)
    expect(imperfectLevel('1-4')).toBeUndefined()
    expect(imperfectPlacementsFor('1-4')).toEqual([])
    expect(imperfectRefusal('1-4')).toContain(IMPERFECT_DEFAULT_LEVEL)
  })
})
