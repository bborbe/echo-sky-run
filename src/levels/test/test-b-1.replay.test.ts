/**
 * B-1 "The Bell Stair"'s golden replay: the designer route's inputs, frozen as data and replayed through
 * the real `stepSim` on the room's own populated rows. A physics change must move the finish.
 */

import { describe, expect, it } from 'vitest'
import { createSim, stepSim } from '../../game/sim.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { recordLevelRun } from '../record.ts'
import { decodeInputs } from '../replay-format.ts'
import { LEVEL_ROWS } from './test-b-1.level.ts'
import { TEST_B_1_REPLAY } from './test-b-1.replay.ts'
import { runTestB1Route, TEST_B_1_PROFILE } from './test-b-1.route.ts'

const MAP = parseLevel(LEVEL_ROWS)
const inputs = decodeInputs(TEST_B_1_REPLAY.inputs)

describe('golden replay of B-1', () => {
  it('replays the recorded run to the same frame-exact finish', () => {
    expect(inputs).toHaveLength(TEST_B_1_REPLAY.frames)
    const sim = createSim(MAP, undefined, TEST_B_1_PROFILE.rules)
    for (const input of inputs) stepSim(sim, input)
    const { x, y, vx, vy } = sim.player
    expect(sim.goalReached).toBe(true)
    expect({ x, y, vx, vy, score: sim.score, deaths: sim.deaths }).toEqual(TEST_B_1_REPLAY.finish)
  })

  it('fails when a single input frame is altered', () => {
    // The first Echo press is step 1a's ghost on gear 15: without it gate 23 never opens.
    const press = inputs.findIndex((input) => input.echoPressed)
    const sim = createSim(MAP, undefined, TEST_B_1_PROFILE.rules)
    inputs.forEach((input, i) => stepSim(sim, i === press ? { ...input, echoPressed: false } : input))
    expect(sim.goalReached && sim.player.x === TEST_B_1_REPLAY.finish.x).toBe(false)
  })

  it('is what the recorder emits, on the room’s own populated rows', () => {
    expect(recordLevelRun(TEST_B_1_PROFILE, (rows, record) => runTestB1Route({ rows, record }), LEVEL_ROWS)).toEqual(TEST_B_1_REPLAY)
  })
})
