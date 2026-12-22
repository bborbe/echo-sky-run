import { describe, expect, it } from 'vitest'
import { createSim, stepSim } from '../../game/sim.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { OLD_LEVEL_1_3_PROFILE } from './old-level1-3.route.ts'
import { OLD_LEVEL_1_3_SECTION_BOUNDS } from './old-level1-3.ts'
import { OLD_LEVEL_1_3_REPLAY } from './old-level1-3.replay.ts'
import { enemyFreeRows, recordLevelRun } from '../record.ts'
import { decodeInputs } from '../replay-format.ts'
import { replayLocked } from '../replay-lock.ts'

/** The same enemy-free map the recorder and the level's own tests use. */
const MAP = parseLevel(enemyFreeRows(OLD_LEVEL_1_3_PROFILE.rows))

/**
 * The golden replay. A recorded 1-3 run, frozen as data, must replay to the same frame-exact finish.
 * Any change to gravity, jump height, friction, collision, the Echo, a prop or the level geometry
 * moves a frame count or a coordinate here — which is exactly the regression this catches. When a
 * physics or level change is intended, re-record (`make record LEVEL=1-3`) and review the fixture diff.
 */
describe('golden replay of the old level 1-3', () => {
  it('replays the recorded run to the same frame-exact finish', () => {
    const inputs = decodeInputs(OLD_LEVEL_1_3_REPLAY.inputs)
    expect(inputs, 'the encoded run must expand to the recorded frame count').toHaveLength(
      OLD_LEVEL_1_3_REPLAY.frames,
    )

    const sim = createSim(MAP)
    for (const input of inputs) stepSim(sim, input)

    expect(sim.goalReached).toBe(true)
    expect(sim.frames).toBe(OLD_LEVEL_1_3_REPLAY.frames)
    expect(sim.deaths).toBe(OLD_LEVEL_1_3_REPLAY.finish.deaths)
    expect(sim.score).toBe(OLD_LEVEL_1_3_REPLAY.finish.score)
    // Frame-exact, not approximately: a tolerance here would hide the drift the fixture exists for.
    expect(sim.player.x).toBe(OLD_LEVEL_1_3_REPLAY.finish.x)
    expect(sim.player.y).toBe(OLD_LEVEL_1_3_REPLAY.finish.y)
    expect(sim.player.vx).toBe(OLD_LEVEL_1_3_REPLAY.finish.vx)
    expect(sim.player.vy).toBe(OLD_LEVEL_1_3_REPLAY.finish.vy)
  })

  it('is reproducible: a second replay lands on the same frame', () => {
    const inputs = decodeInputs(OLD_LEVEL_1_3_REPLAY.inputs)
    const first = createSim(MAP)
    for (const input of inputs) stepSim(first, input)
    const second = createSim(MAP)
    for (const input of inputs) stepSim(second, input)

    expect(second.frames).toBe(first.frames)
    expect(second.player.x).toBe(first.player.x)
    expect(second.player.y).toBe(first.player.y)
  })

  it('fails when a single input frame is altered', () => {
    const inputs = decodeInputs(OLD_LEVEL_1_3_REPLAY.inputs)
    // One frame only, the run's first jump press: the bot holds the jump key for most of the run, so
    // an airborne frame absorbs a change — the press that starts a jump does not.
    const press = inputs.findIndex((input) => input.jumpPressed)
    expect(press).toBeGreaterThanOrEqual(0)
    const altered = inputs.map((input, index) => (index === press ? { ...input, jumpPressed: false } : input))
    expect(altered).toHaveLength(inputs.length)

    const sim = createSim(MAP)
    for (const input of altered) stepSim(sim, input)

    const moved =
      sim.goalReached !== true ||
      sim.player.x !== OLD_LEVEL_1_3_REPLAY.finish.x ||
      sim.player.y !== OLD_LEVEL_1_3_REPLAY.finish.y ||
      sim.player.vx !== OLD_LEVEL_1_3_REPLAY.finish.vx ||
      sim.player.vy !== OLD_LEVEL_1_3_REPLAY.finish.vy
    expect(moved, 'one altered input frame must move the run').toBe(true)
  })

  it('is what the recorder emits — the fixture is regenerable, not hand-written', () => {
    // The recorder plays the autopilot's own stream on the enemy-free map and re-derives the finish
    // through `recordRun`, so this compares the fixture with a fresh recording of the same level.
    expect(recordLevelRun(OLD_LEVEL_1_3_PROFILE)).toEqual(OLD_LEVEL_1_3_REPLAY)
  })

  it('crosses every declared section bound on the recorded frame — the per-section lock', () => {
    // The section checkpoints are what let a divergence name the section it happened in rather than
    // only the level. Asserted per section, never as one array, so a failure names the section.
    const lock = replayLocked(
      MAP,
      decodeInputs(OLD_LEVEL_1_3_REPLAY.inputs),
      OLD_LEVEL_1_3_SECTION_BOUNDS,
      {},
    )
    for (const section of lock.sections) {
      const recorded = OLD_LEVEL_1_3_REPLAY.sections[section.index]
      expect(
        section.frame,
        `section ${section.index} (x ≥ ${section.bound}) crossed at frame ${String(section.frame)}, recorded ${String(recorded?.frame)}`,
      ).toBe(recorded?.frame)
    }
  })
})
