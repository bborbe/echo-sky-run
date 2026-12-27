import { describe, expect, it } from 'vitest'
import { createSim, stepSim } from '../game/sim.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { LEVEL_1_2_PROFILE, runLevel12Route } from './level1-2.route.ts'
import { LEVEL_1_2_SECTION_BOUNDS, LEVEL_META } from './level1-2.level.ts'
import { profileRules } from './level-rules.ts'
import { LEVEL_1_2_REPLAY } from './level1-2.replay.ts'
import { enemyFreeRows, recordLevelRun } from './record.ts'
import { decodeInputs } from './replay-format.ts'
import { replayLocked } from './replay-lock.ts'

/** The same enemy-free map the recorder and the level's own tests use. */
const MAP = parseLevel(enemyFreeRows(LEVEL_1_2_PROFILE.rows))

/**
 * The golden replay. A recorded 1-2 run, frozen as data, must replay to the same frame-exact finish.
 * Any change to gravity, jump height, friction, collision, the Echo, a prop or the level geometry
 * moves a frame count or a coordinate here — which is exactly the regression this catches. When a
 * physics or level change is intended, re-record (`make record LEVEL=1-2`) and review the fixture diff.
 */
describe('golden replay of level 1-2', () => {
  it('replays the recorded run to the same frame-exact finish', () => {
    const inputs = decodeInputs(LEVEL_1_2_REPLAY.inputs)
    expect(inputs, 'the encoded run must expand to the recorded frame count').toHaveLength(
      LEVEL_1_2_REPLAY.frames,
    )

    const sim = createSim(MAP, undefined, LEVEL_1_2_PROFILE.rules)
    for (const input of inputs) stepSim(sim, input)

    expect(sim.goalReached).toBe(true)
    expect(sim.frames).toBe(LEVEL_1_2_REPLAY.frames)
    expect(sim.deaths).toBe(LEVEL_1_2_REPLAY.finish.deaths)
    expect(sim.score).toBe(LEVEL_1_2_REPLAY.finish.score)
    // Frame-exact, not approximately: a tolerance here would hide the drift the fixture exists for.
    expect(sim.player.x).toBe(LEVEL_1_2_REPLAY.finish.x)
    expect(sim.player.y).toBe(LEVEL_1_2_REPLAY.finish.y)
    expect(sim.player.vx).toBe(LEVEL_1_2_REPLAY.finish.vx)
    expect(sim.player.vy).toBe(LEVEL_1_2_REPLAY.finish.vy)
  })

  it('is reproducible: a second replay lands on the same frame', () => {
    const inputs = decodeInputs(LEVEL_1_2_REPLAY.inputs)
    const first = createSim(MAP, undefined, LEVEL_1_2_PROFILE.rules)
    for (const input of inputs) stepSim(first, input)
    const second = createSim(MAP, undefined, LEVEL_1_2_PROFILE.rules)
    for (const input of inputs) stepSim(second, input)

    expect(second.frames).toBe(first.frames)
    expect(second.player.x).toBe(first.player.x)
    expect(second.player.y).toBe(first.player.y)
  })

  it('fails when a single input frame is altered', () => {
    const inputs = decodeInputs(LEVEL_1_2_REPLAY.inputs)
    // One frame of held input only, on the last climb: let go of left.
    expect(inputs[1215]).toEqual({ left: true, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false })
    const altered = inputs.map((input, index) => (index === 1215 ? { ...input, left: false } : input))
    expect(altered).toHaveLength(inputs.length)

    const sim = createSim(MAP, undefined, LEVEL_1_2_PROFILE.rules)
    for (const input of altered) stepSim(sim, input)

    const moved =
      sim.goalReached !== true ||
      sim.player.x !== LEVEL_1_2_REPLAY.finish.x ||
      sim.player.y !== LEVEL_1_2_REPLAY.finish.y ||
      sim.player.vx !== LEVEL_1_2_REPLAY.finish.vx ||
      sim.player.vy !== LEVEL_1_2_REPLAY.finish.vy
    expect(moved, 'one altered input frame must move the run').toBe(true)
  })

  it('is what the recorder emits — the fixture is regenerable, not hand-written', () => {
    // What `make record LEVEL=1-2` does: the scripted route's own stream on the enemy-free map, its finish
    // re-derived through `recordRun`. So this compares the fixture with a fresh recording of the level.
    expect(recordLevelRun(LEVEL_1_2_PROFILE, (rows, record) => runLevel12Route({ rows, record }))).toEqual(LEVEL_1_2_REPLAY)
  })

  it('crosses every declared section bound on the recorded frame — the per-section lock', () => {
    // The section checkpoints are what let a divergence name the section it happened in rather than
    // only the level. Asserted per section, never as one array, so a failure names the section.
    const lock = replayLocked(
      MAP,
      decodeInputs(LEVEL_1_2_REPLAY.inputs),
      LEVEL_1_2_SECTION_BOUNDS,
      profileRules(LEVEL_META),
    )
    for (const section of lock.sections) {
      const recorded = LEVEL_1_2_REPLAY.sections[section.index]
      expect(
        section.frame,
        `section ${section.index} (x ≥ ${section.bound}) crossed at frame ${String(section.frame)}, recorded ${String(recorded?.frame)}`,
      ).toBe(recorded?.frame)
    }
  })
})
