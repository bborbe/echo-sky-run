/** The tools that play a level by themselves, on 4-4, whose way hands one Echo from force to force and waits for saws, a door, a fan and eels. */
import { describe, expect, it } from 'vitest'
import { TILE } from '../physics/constants.ts'
import { measureFun } from '../toolkit/fun.ts'
import { sprintTrace } from '../toolkit/level-map-trace.ts'
import { FUN_LEVELS } from './fun-levels.ts'
import { IMPERFECT_DEFAULT_LEVEL, imperfectLevel, imperfectPlacementsFor, imperfectPlays, imperfectRefusal } from './imperfect-levels.ts'
import { LEVEL_4_4_FAST_FRAMES } from './level4-4.route.ts'
import { LEVEL_4_4_AUTOPILOT_FRAMES } from './level4-4.times.ts'
import { measureLevel } from './rate-measure.ts'
import { findRatingInputs } from './rating-inputs.ts'
import { FLOOD, FOOT, RIM } from './test/test-4-4.level.ts'

const LEVEL = FUN_LEVELS.find((entry) => entry.id === '4-4')!

describe('the tools on 4-4', () => {
  it('rates the level on its own routes: a clear, a faster one, judged checkpoints, jitter, safe spots and the golden replay', () => {
    const inputs = findRatingInputs('4-4')!
    const measured = measureLevel(inputs, { solver: false })
    expect(measured.autopilot).toEqual({ won: true, deaths: 0, frames: LEVEL_4_4_AUTOPILOT_FRAMES })
    expect(measured.casual).toEqual({ won: true, frames: LEVEL_4_4_AUTOPILOT_FRAMES })
    expect(inputs.fastRoute!().frames).toBe(LEVEL_4_4_FAST_FRAMES)
    expect(measured.checkpoints.applicable).toBe(true)
    expect(measured.checkpoints.gapSeconds).toHaveLength(7)
    expect(measured.safeSpots.applicable).toBe(true)
    expect(measured.jitter).toEqual({ passes: true, perturbationReal: true })
    expect(measured.replay?.matches).toBe(true)
  })

  it('finds the saws and the eels, and no hazard it cannot place', () => {
    const measured = measureLevel(findRatingInputs('4-4')!, { solver: false })
    expect(measured.hazards.unchecked).toEqual([])
  })

  it('draws the route on the level map: through the shaft, out to the rim and down the flood', () => {
    const trace = sprintTrace(LEVEL.profile, LEVEL.inputs)
    expect(trace.path).toHaveLength(LEVEL_4_4_AUTOPILOT_FRAMES)
    // The lowest he goes is the shaft's own floor, one step below the first room's.
    expect(Math.max(...trace.path.map((point) => point.y)) / TILE).toBe(FOOT + 1)
    expect(trace.path.some((point) => point.y <= RIM * TILE && point.x > FLOOD.from * TILE)).toBe(true)
    expect(trace.path.at(-1)!.y).toBe(RIM * TILE)
    expect(trace.echoes.filter((mark) => mark.kind === 'place')).toHaveLength(5)
  })

  it('cuts the run at the declared bounds, long sections in half, and the pieces follow one another', () => {
    const { sections, edgesCols } = measureFun(LEVEL)
    expect(edgesCols).toEqual([0, 29, 43, 59, 83, 91, 113, 138])
    expect(sections).toHaveLength(7)
    for (const section of sections) expect(section.f1).toBeGreaterThan(section.f0)
    for (let i = 1; i < sections.length; i++) expect(sections[i]!.f0).toBe(sections[i - 1]!.f1)
  })

  it('has no imperfect player, says so, and names the level that has one', () => {
    expect(imperfectPlays('4-4')).toBe(false)
    expect(imperfectLevel('4-4')).toBeUndefined()
    expect(imperfectPlacementsFor('4-4')).toEqual([])
    expect(imperfectRefusal('4-4')).toContain(IMPERFECT_DEFAULT_LEVEL)
  })
})
