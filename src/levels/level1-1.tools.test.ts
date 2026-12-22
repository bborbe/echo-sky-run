/** The tools that play a level by themselves, on the level the rightward autopilot cannot play. */
import { describe, expect, it } from 'vitest'
import { runImperfect } from '../toolkit/imperfect.ts'
import { sprintTrace } from '../toolkit/level-map-trace.ts'
import { TILE } from '../physics/constants.ts'
import { FUN_LEVELS } from './fun-levels.ts'
import { IMPERFECT_DEFAULT_LEVEL, imperfectLevel, imperfectPlacementsFor, imperfectPlays, imperfectRefusal } from './imperfect-levels.ts'
import { HOME_ROW, MILL } from './level1-1.level.ts'
import { LEVEL_1_1_ROUTE_FRAMES, runLevel11FastRoute } from './level1-1.route.ts'
import { measureLevel } from './rate-measure.ts'
import { findRatingInputs } from './rating-inputs.ts'

describe('the tools on 1-1', () => {
  it('rates the level on its own route: a clear, judged checkpoints, jitter and safe spots', () => {
    const inputs = findRatingInputs('1-1')!
    const measured = measureLevel(inputs, { solver: false })
    expect(measured.autopilot).toEqual({ won: true, deaths: 0, frames: LEVEL_1_1_ROUTE_FRAMES })
    expect(measured.casual).toEqual({ won: true, frames: LEVEL_1_1_ROUTE_FRAMES })
    expect(inputs.fastRoute!().frames).toBe(runLevel11FastRoute().frames)
    expect(inputs.fastRoute!().frames).toBeLessThan(measured.casual.frames)
    expect(measured.checkpoints.applicable).toBe(true)
    expect(measured.checkpoints.gapSeconds).toHaveLength(4)
    expect(measured.safeSpots.applicable).toBe(true)
    expect(measured.jitter.perturbationReal).toBe(true)
  })

  it('draws the route on the level map: out to the mill, home over the roofs, three Echoes', () => {
    const level = FUN_LEVELS.find((entry) => entry.id === '1-1')!
    const trace = sprintTrace(level.profile, level.inputs)
    expect(trace.path).toHaveLength(LEVEL_1_1_ROUTE_FRAMES)
    expect(Math.max(...trace.path.map((point) => point.x))).toBeGreaterThan(MILL.col * TILE)
    expect(trace.path.some((point) => point.y === HOME_ROW * TILE)).toBe(true)
    expect(trace.path.at(-1)!.x).toBeLessThan(5 * TILE)
    expect(trace.echoes.filter((mark) => mark.kind === 'place')).toHaveLength(3)
  })

  it('has no imperfect player, says so, and names the level that has one', () => {
    expect(imperfectPlays('1-1')).toBe(false)
    expect(imperfectLevel('1-1')).toBeUndefined()
    expect(imperfectPlacementsFor('1-1')).toEqual([])
    expect(imperfectRefusal('1-1')).toContain(IMPERFECT_DEFAULT_LEVEL)
  })

  it('gives the default level an imperfect player that clears it', () => {
    expect(imperfectPlacementsFor(IMPERFECT_DEFAULT_LEVEL)).toHaveLength(1)
    const { profile, beatsPx } = imperfectLevel(IMPERFECT_DEFAULT_LEVEL)!
    expect(runImperfect(profile, { seed: 2, beatsPx, sprint: false }).won).toBe(true)
  })
})
