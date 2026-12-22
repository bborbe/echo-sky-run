/** The tools that play a level by themselves, on 1-2, which the rightward autopilot cannot play. */
import { describe, expect, it } from 'vitest'
import { TILE } from '../physics/constants.ts'
import { measureFun } from '../toolkit/fun.ts'
import { sprintTrace } from '../toolkit/level-map-trace.ts'
import { FUN_LEVELS } from './fun-levels.ts'
import { IMPERFECT_DEFAULT_LEVEL, imperfectLevel, imperfectPlacementsFor, imperfectPlays, imperfectRefusal } from './imperfect-levels.ts'
import { CELLAR_ROW, GATE, SWITCH } from './level1-2.level.ts'
import { runLevel12FastRoute } from './level1-2.route.ts'
import { LEVEL_1_2_AUTOPILOT_FRAMES } from './level1-2.times.ts'
import { measureLevel } from './rate-measure.ts'
import { findRatingInputs } from './rating-inputs.ts'

const LEVEL = FUN_LEVELS.find((entry) => entry.id === '1-2')!

describe('the tools on 1-2', () => {
  it('rates the level on its own route: a clear, judged checkpoints, jitter, safe spots and the golden replay', () => {
    const inputs = findRatingInputs('1-2')!
    const measured = measureLevel(inputs, { solver: false })
    expect(measured.autopilot).toEqual({ won: true, deaths: 0, frames: LEVEL_1_2_AUTOPILOT_FRAMES })
    expect(measured.casual).toEqual({ won: true, frames: LEVEL_1_2_AUTOPILOT_FRAMES })
    expect(inputs.fastRoute!().frames).toBe(runLevel12FastRoute().frames)
    expect(inputs.fastRoute!().frames).toBeLessThan(measured.casual.frames)
    expect(measured.checkpoints.applicable).toBe(true)
    expect(measured.checkpoints.gapSeconds).toHaveLength(4)
    expect(measured.safeSpots.applicable).toBe(true)
    expect(measured.jitter).toEqual({ passes: true, perturbationReal: true })
    expect(measured.replay?.matches).toBe(true)
  })

  it('draws the route on the level map: left to the shaft, through the cellars, up, and back to the flag', () => {
    const trace = sprintTrace(LEVEL.profile, LEVEL.inputs)
    expect(trace.path).toHaveLength(LEVEL_1_2_AUTOPILOT_FRAMES)
    const xs = trace.path.map((point) => point.x)
    expect(Math.min(...xs)).toBeLessThan(GATE.granary.fromCol * TILE)
    expect(Math.max(...xs)).toBeGreaterThan(SWITCH.race.col * TILE)
    expect(trace.path.some((point) => point.y === CELLAR_ROW * TILE)).toBe(true)
    expect(trace.path.at(-1)!.x).toBeLessThan(GATE.race.fromCol * TILE)
    expect(trace.echoes.filter((mark) => mark.kind === 'place')).toHaveLength(4)
  })

  it('cuts the run into four sections that follow one another, though it starts right of two bounds', () => {
    const { sections } = measureFun(LEVEL)
    expect(sections).toHaveLength(4)
    for (const section of sections) expect(section.f1).toBeGreaterThan(section.f0)
    for (let i = 1; i < sections.length; i++) expect(sections[i]!.f0).toBe(sections[i - 1]!.f1)
  })

  it('has no imperfect player, says so, and names the level that has one', () => {
    expect(imperfectPlays('1-2')).toBe(false)
    expect(imperfectLevel('1-2')).toBeUndefined()
    expect(imperfectPlacementsFor('1-2')).toEqual([])
    expect(imperfectRefusal('1-2')).toContain(IMPERFECT_DEFAULT_LEVEL)
  })
})
