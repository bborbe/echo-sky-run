import { describe, expect, it } from 'vitest'
import { createSim, stepSim } from '../game/sim.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { LEVEL_ROWS } from './level4-1.level.ts'
import { LEVEL_4_1_REPLAY } from './level4-1.replay.ts'
import { enemyFreeRows } from './record.ts'
import { decodeInputs } from './replay-format.ts'

/** The same enemy-free map the recorder uses. */
const MAP = parseLevel(enemyFreeRows(LEVEL_ROWS))
const RULES = { momentumEcho: true }

/**
 * The golden replay: a recorded 4-1 run, frozen as data, must replay to the same frame-exact finish.
 * The run uses the level's own momentum rule — the same rule `simRulesFor('4-1')` gives the game.
 */
describe('golden replay of level 4-1', () => {
  it('replays the recorded run to the same frame-exact finish', () => {
    const inputs = decodeInputs(LEVEL_4_1_REPLAY.inputs)
    expect(inputs, 'the encoded run must expand to the recorded frame count').toHaveLength(LEVEL_4_1_REPLAY.frames)

    const sim = createSim(MAP, undefined, RULES)
    for (const input of inputs) stepSim(sim, input)

    expect(sim.goalReached).toBe(true)
    expect(sim.frames).toBe(LEVEL_4_1_REPLAY.frames)
    expect(sim.deaths).toBe(LEVEL_4_1_REPLAY.finish.deaths)
    expect(sim.score).toBe(LEVEL_4_1_REPLAY.finish.score)
    expect(sim.player.x).toBe(LEVEL_4_1_REPLAY.finish.x)
    expect(sim.player.y).toBe(LEVEL_4_1_REPLAY.finish.y)
    expect(sim.player.vx).toBe(LEVEL_4_1_REPLAY.finish.vx)
    expect(sim.player.vy).toBe(LEVEL_4_1_REPLAY.finish.vy)
  })

  it('is reproducible: a second replay lands on the same frame', () => {
    const inputs = decodeInputs(LEVEL_4_1_REPLAY.inputs)
    const first = createSim(MAP, undefined, RULES)
    for (const input of inputs) stepSim(first, input)
    const second = createSim(MAP, undefined, RULES)
    for (const input of inputs) stepSim(second, input)

    expect(second.frames).toBe(first.frames)
    expect(second.player.x).toBe(first.player.x)
    expect(second.player.y).toBe(first.player.y)
  })
})
