/**
 * B-3 "The Clockmaker's Yard"'s golden replay: the designer route's inputs, frozen as data and replayed
 * through the real `stepSim` on the room's own populated rows. A physics change must move the finish frame.
 */

import { describe, expect, it } from 'vitest'
import { createSim, stepSim } from '../../game/sim.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { recordLevelRun } from '../record.ts'
import { decodeInputs } from '../replay-format.ts'
import { LEVEL_ROWS } from './test-b-3.level.ts'
import { TEST_B_3_REPLAY } from './test-b-3.replay.ts'
import { runTestB3Route, TEST_B_3_PROFILE } from './test-b-3.route.ts'

const MAP = parseLevel(LEVEL_ROWS)
const inputs = decodeInputs(TEST_B_3_REPLAY.inputs)

describe('golden replay of B-3', () => {
  it('replays the recorded run to the same frame-exact finish', () => {
    expect(inputs).toHaveLength(TEST_B_3_REPLAY.frames)
    const sim = createSim(MAP, undefined, TEST_B_3_PROFILE.rules)
    for (const input of inputs) stepSim(sim, input)
    const { x, y, vx, vy } = sim.player
    expect(sim.goalReached).toBe(true)
    expect(sim.frames).toBe(TEST_B_3_REPLAY.frames)
    expect({ x, y, vx, vy, score: sim.score, deaths: sim.deaths }).toEqual(TEST_B_3_REPLAY.finish)
  })

  it('fails when step 1’s Echo press at frame 81 is removed: gate 19 never opens and the bell is not reached', () => {
    const press = inputs.findIndex((input) => input.echoPressed)
    expect(press).toBe(80)
    const sim = createSim(MAP, undefined, TEST_B_3_PROFILE.rules)
    inputs.forEach((input, i) => stepSim(sim, i === press ? { ...input, echoPressed: false } : input))
    expect(sim.goalReached).toBe(false)
  })

  it('is what the recorder emits, on the room’s own populated rows', () => {
    expect(recordLevelRun(TEST_B_3_PROFILE, (rows, record) => runTestB3Route({ rows, record }), LEVEL_ROWS)).toEqual(TEST_B_3_REPLAY)
  })
})
