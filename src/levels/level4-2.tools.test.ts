/** The tools that play a level by themselves, on 4-2, whose way goes through moving water and waits for an eel and a fan. */
import { describe, expect, it } from 'vitest'
import { TILE } from '../physics/constants.ts'
import { measureFun } from '../toolkit/fun.ts'
import { sprintTrace } from '../toolkit/level-map-trace.ts'
import { FUN_LEVELS } from './fun-levels.ts'
import { IMPERFECT_DEFAULT_LEVEL, imperfectLevel, imperfectPlacementsFor, imperfectPlays, imperfectRefusal } from './imperfect-levels.ts'
import { BRINK, GROUND, STREAM, WALK } from './level4-2.level.ts'
import { LEVEL_4_2_FAST_FRAMES } from './level4-2.route.ts'
import { LEVEL_4_2_AUTOPILOT_FRAMES } from './level4-2.times.ts'
import { measureLevel } from './rate-measure.ts'
import { findRatingInputs } from './rating-inputs.ts'

const LEVEL = FUN_LEVELS.find((entry) => entry.id === '4-2')!

describe('the tools on 4-2', () => {
  it('rates the level on its own routes: a clear, a faster one, judged checkpoints, jitter, safe spots and the golden replay', () => {
    const inputs = findRatingInputs('4-2')!
    const measured = measureLevel(inputs, { solver: false })
    expect(measured.autopilot).toEqual({ won: true, deaths: 0, frames: LEVEL_4_2_AUTOPILOT_FRAMES })
    expect(measured.casual).toEqual({ won: true, frames: LEVEL_4_2_AUTOPILOT_FRAMES })
    expect(inputs.fastRoute!().frames).toBe(LEVEL_4_2_FAST_FRAMES)
    expect(measured.checkpoints.applicable).toBe(true)
    expect(measured.checkpoints.gapSeconds).toHaveLength(5)
    expect(measured.safeSpots.applicable).toBe(true)
    expect(measured.jitter).toEqual({ passes: true, perturbationReal: true })
    expect(measured.replay?.matches).toBe(true)
  })

  it('names the level’s enemies, and finds no hazard it cannot place', () => {
    const measured = measureLevel(findRatingInputs('4-2')!, { solver: false })
    expect(measured.hazards.present).toEqual(['crate-crab'])
    expect(measured.hazards.unchecked).toEqual([])
  })

  it('draws the route on the level map: down the well, over the pit, and along the last walk', () => {
    const trace = sprintTrace(LEVEL.profile, LEVEL.inputs)
    expect(trace.path).toHaveLength(LEVEL_4_2_AUTOPILOT_FRAMES)
    expect(Math.max(...trace.path.map((point) => point.y))).toBeGreaterThan((GROUND + 4) * TILE)
    const overPit = trace.path.filter((point) => point.x > BRINK.end * TILE && point.x < (BRINK.far - 1) * TILE)
    expect(overPit.length).toBeGreaterThan(0)
    expect(overPit.every((point) => point.y <= STREAM * TILE)).toBe(true)
    expect(trace.path.at(-1)!.y).toBe((WALK - 1) * TILE)
    expect(trace.echoes.filter((mark) => mark.kind === 'place')).toHaveLength(5)
  })

  it('cuts the run at the declared bounds, long sections in half, and the pieces follow one another', () => {
    const { sections, edgesCols } = measureFun(LEVEL)
    expect(edgesCols).toEqual([0, 41, 81, 121, 139, 165])
    expect(sections).toHaveLength(5)
    for (const section of sections) expect(section.f1).toBeGreaterThan(section.f0)
    for (let i = 1; i < sections.length; i++) expect(sections[i]!.f0).toBe(sections[i - 1]!.f1)
  })

  it('has no imperfect player, says so, and names the level that has one', () => {
    expect(imperfectPlays('4-2')).toBe(false)
    expect(imperfectLevel('4-2')).toBeUndefined()
    expect(imperfectPlacementsFor('4-2')).toEqual([])
    expect(imperfectRefusal('4-2')).toContain(IMPERFECT_DEFAULT_LEVEL)
  })
})
