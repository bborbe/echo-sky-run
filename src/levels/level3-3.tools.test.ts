/** The tools that play a level by themselves, on 3-3, whose way warps back to ghosts. */
import { describe, expect, it } from 'vitest'
import { TILE } from '../physics/constants.ts'
import { measureFun } from '../toolkit/fun.ts'
import { sprintTrace } from '../toolkit/level-map-trace.ts'
import { FUN_LEVELS } from './fun-levels.ts'
import { IMPERFECT_DEFAULT_LEVEL, imperfectLevel, imperfectPlacementsFor, imperfectPlays, imperfectRefusal } from './imperfect-levels.ts'
import { LEVEL_3_3_FAST_FRAMES } from './level3-3.route.ts'
import { LEVEL_3_3_AUTOPILOT_FRAMES } from './level3-3.times.ts'
import { measureLevel } from './rate-measure.ts'
import { findRatingInputs } from './rating-inputs.ts'

const LEVEL = FUN_LEVELS.find((entry) => entry.id === '3-3')!

describe('the tools on 3-3', () => {
  it('rates the level on its own routes: a clear, a faster one, judged checkpoints, jitter, safe spots and the golden replay', () => {
    const inputs = findRatingInputs('3-3')!
    const measured = measureLevel(inputs, { solver: false })
    expect(measured.autopilot).toEqual({ won: true, deaths: 0, frames: LEVEL_3_3_AUTOPILOT_FRAMES })
    expect(measured.casual).toEqual({ won: true, frames: LEVEL_3_3_AUTOPILOT_FRAMES })
    expect(inputs.fastRoute!().frames).toBe(LEVEL_3_3_FAST_FRAMES)
    expect(measured.checkpoints.applicable).toBe(true)
    expect(measured.checkpoints.gapSeconds).toHaveLength(5)
    expect(measured.safeSpots.applicable).toBe(true)
    expect(measured.jitter).toEqual({ passes: true, perturbationReal: true })
    expect(measured.replay?.matches).toBe(true)
  })

  it('draws the route on the level map: past the tunnel, over the bridge, up the shaft and through gate 5 to the flag', () => {
    const trace = sprintTrace(LEVEL.profile, LEVEL.inputs)
    expect(trace.path).toHaveLength(LEVEL_3_3_AUTOPILOT_FRAMES)
    const reached = [26, 43, 56, 73, 96].map((col) => trace.path.findIndex((point) => point.x > col * TILE))
    for (let i = 1; i < reached.length; i++) expect(reached[i]).toBeGreaterThan(reached[i - 1]!)
    expect(trace.echoes.filter((mark) => mark.kind === 'place')).toHaveLength(4)
  })

  it('cuts the run at the declared bounds, and the pieces follow one another', () => {
    const { sections, edgesCols } = measureFun(LEVEL)
    expect(edgesCols).toEqual([0, 24, 40, 56, 70, 111])
    expect(sections).toHaveLength(5)
    for (const section of sections) expect(section.f1).toBeGreaterThan(section.f0)
    for (let i = 1; i < sections.length; i++) expect(sections[i]!.f0).toBe(sections[i - 1]!.f1)
  })

  it('has no imperfect player, says so, and names the level that has one', () => {
    expect(imperfectPlays('3-3')).toBe(false)
    expect(imperfectLevel('3-3')).toBeUndefined()
    expect(imperfectPlacementsFor('3-3')).toEqual([])
    expect(imperfectRefusal('3-3')).toContain(IMPERFECT_DEFAULT_LEVEL)
  })
})
