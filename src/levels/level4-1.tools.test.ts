/** The tools that play a level by themselves, on 4-1, whose way turns round and waits for a fan. */
import { describe, expect, it } from 'vitest'
import { TILE } from '../physics/constants.ts'
import { measureFun } from '../toolkit/fun.ts'
import { sprintTrace } from '../toolkit/level-map-trace.ts'
import { FUN_LEVELS } from './fun-levels.ts'
import { IMPERFECT_DEFAULT_LEVEL, imperfectLevel, imperfectPlacementsFor, imperfectPlays, imperfectRefusal } from './imperfect-levels.ts'
import { FLAG, LOOP, SHAFT_TOP } from './level4-1.level.ts'
import { LEVEL_4_1_FAST_FRAMES } from './level4-1.route.ts'
import { LEVEL_4_1_AUTOPILOT_FRAMES } from './level4-1.times.ts'
import { measureLevel } from './rate-measure.ts'
import { findRatingInputs } from './rating-inputs.ts'

const LEVEL = FUN_LEVELS.find((entry) => entry.id === '4-1')!

describe('the tools on 4-1', () => {
  it('rates the level on its own routes: a clear, a faster one, judged checkpoints, jitter, safe spots and the golden replay', () => {
    const inputs = findRatingInputs('4-1')!
    const measured = measureLevel(inputs, { solver: false })
    expect(measured.autopilot).toEqual({ won: true, deaths: 0, frames: LEVEL_4_1_AUTOPILOT_FRAMES })
    expect(measured.casual).toEqual({ won: true, frames: LEVEL_4_1_AUTOPILOT_FRAMES })
    expect(inputs.fastRoute!().frames).toBe(LEVEL_4_1_FAST_FRAMES)
    expect(measured.checkpoints.applicable).toBe(true)
    expect(measured.checkpoints.gapSeconds).toHaveLength(6)
    expect(measured.safeSpots.applicable).toBe(true)
    expect(measured.jitter).toEqual({ passes: true, perturbationReal: true })
    expect(measured.replay?.matches).toBe(true)
  })

  it('names the level’s enemies, and finds no hazard it cannot place', () => {
    const measured = measureLevel(findRatingInputs('4-1')!, { solver: false })
    expect(measured.hazards.present).toEqual(['steam-turtle', 'gust-wing'])
    expect(measured.hazards.unchecked).toEqual([])
  })

  it('draws the route on the level map: past the tower, out over the pit and back, and up the shaft', () => {
    const trace = sprintTrace(LEVEL.profile, LEVEL.inputs)
    expect(trace.path).toHaveLength(LEVEL_4_1_AUTOPILOT_FRAMES)
    const over = trace.path.findIndex((point) => point.x > LOOP.wind * TILE)
    expect(over).toBeGreaterThan(trace.path.findIndex((point) => point.x > FLAG.pit * TILE))
    expect(trace.path.slice(over).some((point) => point.x < LOOP.edge * TILE && point.y === LOOP.ledge * TILE)).toBe(true)
    expect(trace.path.at(-1)!.y).toBe(SHAFT_TOP * TILE)
    expect(trace.echoes.filter((mark) => mark.kind === 'place')).toHaveLength(7)
  })

  it('cuts the run at the declared bounds, long sections in half, and the pieces follow one another', () => {
    const { sections, edgesCols } = measureFun(LEVEL)
    expect(edgesCols).toEqual([0, 28, 55, 84, 113, 146, 174])
    expect(sections).toHaveLength(6)
    for (const section of sections) expect(section.f1).toBeGreaterThan(section.f0)
    for (let i = 1; i < sections.length; i++) expect(sections[i]!.f0).toBe(sections[i - 1]!.f1)
  })

  it('has no imperfect player, says so, and names the level that has one', () => {
    expect(imperfectPlays('4-1')).toBe(false)
    expect(imperfectLevel('4-1')).toBeUndefined()
    expect(imperfectPlacementsFor('4-1')).toEqual([])
    expect(imperfectRefusal('4-1')).toContain(IMPERFECT_DEFAULT_LEVEL)
  })
})
