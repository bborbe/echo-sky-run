import { describe, expect, it } from 'vitest'
import { createSim, stepSim } from '../game/sim.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { LEVEL_3_2_PROFILE, runLevel32Route } from './level3-2.route.ts'
import { LEVEL_3_2_SECTION_BOUNDS } from './level3-2.level.ts'
import { LEVEL_3_2_REPLAY } from './level3-2.replay.ts'
import { enemyFreeRows, recordLevelRun } from './record.ts'
import { decodeInputs } from './replay-format.ts'
import { replayLocked } from './replay-lock.ts'

const MAP = parseLevel(enemyFreeRows(LEVEL_3_2_PROFILE.rows))

/**
 * The golden replay of 3-2. A recorded run, frozen as data, must replay to the same frame-exact finish.
 * When a physics or level change is intended, re-record (`make record LEVEL=3-2`) and review the diff.
 */
describe('golden replay of level 3-2', () => {
  it('replays the recorded run to the same frame-exact finish', () => {
    const inputs = decodeInputs(LEVEL_3_2_REPLAY.inputs)
    expect(inputs).toHaveLength(LEVEL_3_2_REPLAY.frames)
    const sim = createSim(MAP, undefined, LEVEL_3_2_PROFILE.rules)
    for (const input of inputs) stepSim(sim, input)
    expect(sim.goalReached).toBe(true)
    expect(sim.frames).toBe(LEVEL_3_2_REPLAY.frames)
    expect(sim.deaths).toBe(LEVEL_3_2_REPLAY.finish.deaths)
    expect(sim.score).toBe(LEVEL_3_2_REPLAY.finish.score)
    expect(sim.player.x).toBe(LEVEL_3_2_REPLAY.finish.x)
    expect(sim.player.y).toBe(LEVEL_3_2_REPLAY.finish.y)
    expect(sim.player.vx).toBe(LEVEL_3_2_REPLAY.finish.vx)
    expect(sim.player.vy).toBe(LEVEL_3_2_REPLAY.finish.vy)
  })

  it('is reproducible: a second replay lands on the same frame', () => {
    const inputs = decodeInputs(LEVEL_3_2_REPLAY.inputs)
    const first = createSim(MAP, undefined, LEVEL_3_2_PROFILE.rules)
    for (const input of inputs) stepSim(first, input)
    const second = createSim(MAP, undefined, LEVEL_3_2_PROFILE.rules)
    for (const input of inputs) stepSim(second, input)
    expect(second.frames).toBe(first.frames)
    expect(second.player.x).toBe(first.player.x)
    expect(second.player.y).toBe(first.player.y)
  })

  it('fails when a single input frame is altered', () => {
    const inputs = decodeInputs(LEVEL_3_2_REPLAY.inputs)
    const press = inputs.findIndex((input) => input.jumpPressed)
    expect(press).toBeGreaterThanOrEqual(0)
    const altered = inputs.map((input, index) => (index === press ? { ...input, jumpPressed: false } : input))
    const sim = createSim(MAP, undefined, LEVEL_3_2_PROFILE.rules)
    for (const input of altered) stepSim(sim, input)
    const moved =
      sim.goalReached !== true ||
      sim.player.x !== LEVEL_3_2_REPLAY.finish.x ||
      sim.player.y !== LEVEL_3_2_REPLAY.finish.y
    expect(moved, 'one altered input frame must move the run').toBe(true)
  })

  it('is what the recorder emits — the fixture is regenerable, not hand-written', () => {
    expect(recordLevelRun(LEVEL_3_2_PROFILE, (rows, record) => runLevel32Route({ rows, record }))).toEqual(LEVEL_3_2_REPLAY)
  })

  it('crosses every declared section bound on the recorded frame — the per-section lock', () => {
    const lock = replayLocked(MAP, decodeInputs(LEVEL_3_2_REPLAY.inputs), LEVEL_3_2_SECTION_BOUNDS, LEVEL_3_2_PROFILE.rules)
    for (const section of lock.sections) {
      const recorded = LEVEL_3_2_REPLAY.sections[section.index]
      expect(section.frame, `section ${section.index} (x ≥ ${section.bound})`).toBe(recorded?.frame)
    }
  })
})
