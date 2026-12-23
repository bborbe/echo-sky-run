/** The tools that play a level by themselves, on 2-3, whose way climbs nets and lures its enemies. */
import { describe, expect, it } from 'vitest'
import { TILE } from '../physics/constants.ts'
import { measureFun } from '../toolkit/fun.ts'
import { sprintTrace } from '../toolkit/level-map-trace.ts'
import { FUN_LEVELS } from './fun-levels.ts'
import { IMPERFECT_DEFAULT_LEVEL, imperfectLevel, imperfectPlacementsFor, imperfectPlays, imperfectRefusal } from './imperfect-levels.ts'
import { FLAG, MOMENT, SHIP_ROW } from './level2-3.level.ts'
import { LEVEL_2_3_FAST_FRAMES } from './level2-3.route.ts'
import { LEVEL_2_3_AUTOPILOT_FRAMES } from './level2-3.times.ts'
import { measureLevel } from './rate-measure.ts'
import { findRatingInputs } from './rating-inputs.ts'

const LEVEL = FUN_LEVELS.find((entry) => entry.id === '2-3')!

describe('the tools on 2-3', () => {
  it('rates the level on its own routes: a clear, a faster one, judged checkpoints, jitter, safe spots and the golden replay', () => {
    const inputs = findRatingInputs('2-3')!
    const measured = measureLevel(inputs, { solver: false })
    expect(measured.autopilot).toEqual({ won: true, deaths: 0, frames: LEVEL_2_3_AUTOPILOT_FRAMES })
    expect(measured.casual).toEqual({ won: true, frames: LEVEL_2_3_AUTOPILOT_FRAMES })
    expect(inputs.fastRoute!().frames).toBe(LEVEL_2_3_FAST_FRAMES)
    expect(measured.checkpoints.applicable).toBe(true)
    expect(measured.checkpoints.gapSeconds).toHaveLength(6)
    expect(measured.safeSpots.applicable).toBe(true)
    expect(measured.jitter).toEqual({ passes: true, perturbationReal: true })
    expect(measured.replay?.matches).toBe(true)
  })

  it('knows the gull in front of a net: the rater names it, and the fun table reads it like any other gull', () => {
    const inputs = findRatingInputs('2-3')!
    // Without the gull over the sea, the one at the hatch is the only one left.
    const rows = inputs.profile.rows.map((row) => row.replace('k', '.'))
    const measured = measureLevel({ ...inputs, profile: { ...inputs.profile, rows }, replay: undefined }, { solver: false })
    expect(measured.hazards.present).toEqual(['chaser-bot', 'hook-gull'])
    expect(measured.encounters.unmodelled).toEqual(['chaser-bot', 'hook-gull'])

    const plank = (gull: string) => {
      const sky = '.'.repeat(30)
      const map = [sky, sky, sky, `${'.'.repeat(12)}${gull}${'.'.repeat(17)}`, sky, `${'.'.repeat(11)}===${'.'.repeat(16)}`, sky, `S${'.'.repeat(28)}F`, '#'.repeat(30)]
      const walk = Array.from({ length: 260 }, () => ({ left: false, right: true, jump: false, jumpPressed: false, sprint: false, echoPressed: false }))
      return measureFun({ id: 'plank', profile: { id: 'plank', rows: map, echoAtX: null, rules: {} }, inputs: walk })
    }
    expect(plank('Y')).toEqual(plank('k'))
  })

  it('draws the route on the level map: through the hatch, past the bot, over the sea and up to the ship', () => {
    const trace = sprintTrace(LEVEL.profile, LEVEL.inputs)
    expect(trace.path).toHaveLength(LEVEL_2_3_AUTOPILOT_FRAMES)
    const reached = [FLAG.bot, FLAG.nets, MOMENT.rigging.from].map((col) => trace.path.findIndex((point) => point.x > col * TILE))
    expect(reached[0]).toBeGreaterThan(0)
    expect(reached[1]).toBeGreaterThan(reached[0]!)
    expect(reached[2]).toBeGreaterThan(reached[1]!)
    expect(trace.path.some((point) => point.x > MOMENT.rigging.to * TILE && point.y === SHIP_ROW * TILE)).toBe(true)
    expect(trace.echoes.filter((mark) => mark.kind === 'place')).toHaveLength(3)
  })

  it('cuts the run at the declared bounds, long sections in half, and the pieces follow one another', () => {
    const { sections, edgesCols } = measureFun(LEVEL)
    expect(edgesCols).toEqual([0, 32, 63, 94, 123, 149, 174])
    expect(sections).toHaveLength(6)
    for (const section of sections) expect(section.f1).toBeGreaterThan(section.f0)
    for (let i = 1; i < sections.length; i++) expect(sections[i]!.f0).toBe(sections[i - 1]!.f1)
  })

  it('has no imperfect player, says so, and names the level that has one', () => {
    expect(imperfectPlays('2-3')).toBe(false)
    expect(imperfectLevel('2-3')).toBeUndefined()
    expect(imperfectPlacementsFor('2-3')).toEqual([])
    expect(imperfectRefusal('2-3')).toContain(IMPERFECT_DEFAULT_LEVEL)
  })
})
