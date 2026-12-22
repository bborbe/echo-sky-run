import { describe, expect, it } from 'vitest'
import { createSim, stepSim } from '../game/sim.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { LEVEL_1_1_ROWS } from './level1-1.level.ts'
import { LEVEL_1_1_REPLAY } from './level1-1.replay.ts'
import { MEDAL_GHOST_TARGETS, buildMedalGhostTraces, stretchPlan } from './medal-ghosts.ts'
import { decodeInputs } from './replay-format.ts'

const MAP = parseLevel(LEVEL_1_1_ROWS.map((row) => row.replace(/[gt?]/g, '.')))
const INPUTS = decodeInputs(LEVEL_1_1_REPLAY.inputs)

/** The frame window each tier owns, from SC4. */
const BANDS: Readonly<Record<keyof typeof MEDAL_GHOST_TARGETS, readonly [number, number]>> = {
  author: [1407, 1595],
  gold: [1596, 2126],
  silver: [2127, 2658],
  bronze: [2659, 3189],
}

describe('medal ghost runs', () => {
  it('ends on the goal touch, with no frames trailing past it', () => {
    const plan = stretchPlan(MAP, INPUTS, 2126, () => ({}))

    const sim = createSim(MAP)
    for (const input of plan) stepSim(sim, input)

    expect(sim.goalReached).toBe(true)
    // The plan was trimmed to the frame the flag was touched, so the last step IS the goal.
    expect(sim.frames).toBe(plan.length)
  })

  it('puts every tier inside its own band', () => {
    const traces = buildMedalGhostTraces(MAP, INPUTS, () => ({}))

    for (const tier of Object.keys(MEDAL_GHOST_TARGETS) as (keyof typeof MEDAL_GHOST_TARGETS)[]) {
      const trace = traces.get(tier)
      expect(trace, tier).toBeDefined()
      const [low, high] = BANDS[tier]
      const frames = trace!.frames.length
      expect(frames, `${tier} low`).toBeGreaterThanOrEqual(low)
      expect(frames, `${tier} high`).toBeLessThanOrEqual(high)
    }
  })

  it('records a run that still clears the level', () => {
    const traces = buildMedalGhostTraces(MAP, INPUTS, () => ({}))
    const bronze = traces.get('bronze')
    expect(bronze).toBeDefined()

    // Replaying the ghost's own inputs must reach the goal — a trace that never finished would be
    // a ghost of a failed run wearing a medal's name.
    const plan = stretchPlan(MAP, INPUTS, MEDAL_GHOST_TARGETS.bronze, () => ({}))
    const sim = createSim(MAP)
    for (const input of plan) stepSim(sim, input)
    expect(sim.goalReached).toBe(true)
  })
})
