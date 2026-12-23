/** The tools that play a level by themselves, on 3-1, whose way turns round in every well. */
import { describe, expect, it } from 'vitest'
import { TILE } from '../physics/constants.ts'
import { measureFun } from '../toolkit/fun.ts'
import { sprintTrace } from '../toolkit/level-map-trace.ts'
import { FUN_LEVELS } from './fun-levels.ts'
import { IMPERFECT_DEFAULT_LEVEL, imperfectLevel, imperfectPlacementsFor, imperfectPlays, imperfectRefusal } from './imperfect-levels.ts'
import { LEVEL_3_1_FAST_FRAMES } from './level3-1.route.ts'
import { LEVEL_3_1_AUTOPILOT_FRAMES } from './level3-1.times.ts'
import { measureLevel } from './rate-measure.ts'
import { findRatingInputs } from './rating-inputs.ts'

const LEVEL = FUN_LEVELS.find((entry) => entry.id === '3-1')!

describe('the tools on 3-1', () => {
  it('rates the level on its own routes: a clear, a faster one, judged checkpoints, jitter, safe spots and the golden replay', () => {
    const inputs = findRatingInputs('3-1')!
    const measured = measureLevel(inputs, { solver: false })
    expect(measured.autopilot).toEqual({ won: true, deaths: 0, frames: LEVEL_3_1_AUTOPILOT_FRAMES })
    expect(measured.casual).toEqual({ won: true, frames: LEVEL_3_1_AUTOPILOT_FRAMES })
    expect(inputs.fastRoute!().frames).toBe(LEVEL_3_1_FAST_FRAMES)
    expect(measured.checkpoints.applicable).toBe(true)
    expect(measured.checkpoints.gapSeconds).toHaveLength(4)
    expect(measured.safeSpots.applicable).toBe(true)
    // The jitter check is a recorded failure: the room player is timed to the frame (see the toolkit test).
    expect(measured.jitter).toEqual({ passes: false, perturbationReal: true })
    expect(measured.replay?.matches).toBe(true)
  })

  it('draws the route on the level map: down into every well and back up to the flag', () => {
    const trace = sprintTrace(LEVEL.profile, LEVEL.inputs)
    expect(trace.path).toHaveLength(LEVEL_3_1_AUTOPILOT_FRAMES)
    const reached = [40, 72, 104, 140].map((col) => trace.path.findIndex((point) => point.x > col * TILE))
    for (let i = 1; i < reached.length; i++) expect(reached[i]).toBeGreaterThan(reached[i - 1]!)
    expect(trace.echoes.filter((mark) => mark.kind === 'place')).toHaveLength(6)
  })

  it('cuts the run at the declared bounds, and the pieces follow one another', () => {
    const { sections, edgesCols } = measureFun(LEVEL)
    expect(edgesCols).toEqual([0, 40, 56, 72, 104, 122, 140, 153])
    expect(sections).toHaveLength(7)
    for (const section of sections) expect(section.f1).toBeGreaterThan(section.f0)
    for (let i = 1; i < sections.length; i++) expect(sections[i]!.f0).toBe(sections[i - 1]!.f1)
  })

  it('has no imperfect player, says so, and names the level that has one', () => {
    expect(imperfectPlays('3-1')).toBe(false)
    expect(imperfectLevel('3-1')).toBeUndefined()
    expect(imperfectPlacementsFor('3-1')).toEqual([])
    expect(imperfectRefusal('3-1')).toContain(IMPERFECT_DEFAULT_LEVEL)
  })
})
