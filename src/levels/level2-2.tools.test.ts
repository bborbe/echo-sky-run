/** The tools that play a level by themselves, on 2-2, whose way rides Echoes that move and called lifts. */
import { describe, expect, it } from 'vitest'
import { TILE } from '../physics/constants.ts'
import { measureFun } from '../toolkit/fun.ts'
import { sprintTrace } from '../toolkit/level-map-trace.ts'
import { FUN_LEVELS } from './fun-levels.ts'
import { IMPERFECT_DEFAULT_LEVEL, imperfectLevel, imperfectPlacementsFor, imperfectPlays, imperfectRefusal } from './imperfect-levels.ts'
import { HIGH_ROW, MOMENT } from './level2-2.level.ts'
import { LEVEL_2_2_FAST_FRAMES } from './level2-2.route.ts'
import { LEVEL_2_2_AUTOPILOT_FRAMES } from './level2-2.times.ts'
import { measureLevel } from './rate-measure.ts'
import { findRatingInputs } from './rating-inputs.ts'

const LEVEL = FUN_LEVELS.find((entry) => entry.id === '2-2')!

describe('the tools on 2-2', () => {
  it('rates the level on its own routes: a clear, a faster one, judged checkpoints, jitter, safe spots and the golden replay', () => {
    const inputs = findRatingInputs('2-2')!
    const measured = measureLevel(inputs, { solver: false })
    expect(measured.autopilot).toEqual({ won: true, deaths: 0, frames: LEVEL_2_2_AUTOPILOT_FRAMES })
    expect(measured.casual).toEqual({ won: true, frames: LEVEL_2_2_AUTOPILOT_FRAMES })
    expect(inputs.fastRoute!().frames).toBe(LEVEL_2_2_FAST_FRAMES)
    expect(measured.checkpoints.applicable).toBe(true)
    expect(measured.checkpoints.gapSeconds).toHaveLength(4)
    expect(measured.safeSpots.applicable).toBe(true)
    expect(measured.jitter).toEqual({ passes: true, perturbationReal: true })
    expect(measured.replay?.matches).toBe(true)
  })

  it('draws the route on the level map: over the water, past the gate, under the stack and up to the far dock', () => {
    const trace = sprintTrace(LEVEL.profile, LEVEL.inputs)
    expect(trace.path).toHaveLength(LEVEL_2_2_AUTOPILOT_FRAMES)
    const reached = [70, 105, MOMENT.farDock.from].map((col) => trace.path.findIndex((point) => point.x > col * TILE))
    expect(reached[0]).toBeGreaterThan(0)
    expect(reached[1]).toBeGreaterThan(reached[0]!)
    expect(reached[2]).toBeGreaterThan(reached[1]!)
    expect(trace.path.some((point) => point.x > MOMENT.farDock.from * TILE && point.y === HIGH_ROW * TILE)).toBe(true)
    expect(trace.echoes.filter((mark) => mark.kind === 'place')).toHaveLength(3)
  })

  it('cuts the run at the declared bounds, long sections in half, and the pieces follow one another', () => {
    const { sections, edgesCols } = measureFun(LEVEL)
    expect(edgesCols).toEqual([0, 35, 70, 105, 143, 169, 195])
    expect(sections).toHaveLength(6)
    for (const section of sections) expect(section.f1).toBeGreaterThan(section.f0)
    for (let i = 1; i < sections.length; i++) expect(sections[i]!.f0).toBe(sections[i - 1]!.f1)
  })

  it('has no imperfect player, says so, and names the level that has one', () => {
    expect(imperfectPlays('2-2')).toBe(false)
    expect(imperfectLevel('2-2')).toBeUndefined()
    expect(imperfectPlacementsFor('2-2')).toEqual([])
    expect(imperfectRefusal('2-2')).toContain(IMPERFECT_DEFAULT_LEVEL)
  })
})
