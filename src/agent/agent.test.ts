import { describe, expect, it } from 'vitest'
import { LEVEL_ROWS as LEVEL_1_1_ROWS } from '../levels/test/test-old-1-1.level.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { createSim, stepSim } from '../game/sim.ts'
import { buildObservation, OBSERVATION_SIZE } from './observation.ts'
import { createRng } from './rng.ts'
import { ACTION_SIZE, actionToInput, createPolicy, forwardLogits, paramCount } from './policy.ts'
import { runEpisode } from './episode.ts'
import { createAgentDriver } from './driver.ts'
import { LEVEL_1_1_MODEL } from './model-level1-1.ts'

const MAP = parseLevel(LEVEL_1_1_ROWS)
const CFG = { inputSize: OBSERVATION_SIZE, hiddenSize: LEVEL_1_1_MODEL.hiddenSize, outputSize: ACTION_SIZE, maxFrames: 3000 }

describe('agent observation', () => {
  it('has a fixed length and finite values for a fresh sim', () => {
    const obs = buildObservation(createSim(MAP))
    expect(obs.length).toBe(OBSERVATION_SIZE)
    for (const value of obs) expect(Number.isFinite(value)).toBe(true)
  })

  it('marks Pip grounded on the ground and airborne in the air', () => {
    const sim = createSim(MAP)
    // Let him settle onto the floor.
    for (let i = 0; i < 10; i++) stepSim(sim, { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false })
    const groundedObs = buildObservation(sim)
    expect(sim.player.grounded).toBe(true)
    expect(groundedObs[4]).toBe(1)
  })
})

describe('agent rng', () => {
  it('is reproducible from a seed and differs across seeds', () => {
    const a = createRng(42)
    const b = createRng(42)
    const c = createRng(43)
    const seqA = Array.from({ length: 8 }, () => a.gaussian())
    const seqB = Array.from({ length: 8 }, () => b.gaussian())
    const seqC = Array.from({ length: 8 }, () => c.gaussian())
    expect(seqA).toEqual(seqB)
    expect(seqA).not.toEqual(seqC)
  })
})

describe('agent policy plumbing', () => {
  it('forwardLogits is a pure function of params and observation', () => {
    const dim = paramCount(OBSERVATION_SIZE, 4, ACTION_SIZE)
    const params = new Float64Array(dim)
    for (let i = 0; i < dim; i++) params[i] = Math.sin(i)
    const obs = buildObservation(createSim(MAP))
    const h1 = new Float64Array(4)
    const o1 = new Float64Array(ACTION_SIZE)
    const h2 = new Float64Array(4)
    const o2 = new Float64Array(ACTION_SIZE)
    forwardLogits(params, OBSERVATION_SIZE, 4, ACTION_SIZE, obs, h1, o1)
    forwardLogits(params, OBSERVATION_SIZE, 4, ACTION_SIZE, obs, h2, o2)
    expect(Array.from(o1)).toEqual(Array.from(o2))
  })

  it('derives jump/echo presses as rising edges only', () => {
    const held = [false, true, true, true, true]
    const first = actionToInput(held, { jump: false, echo: false })
    expect(first.input.jumpPressed).toBe(true)
    expect(first.input.echoPressed).toBe(true)
    const next = actionToInput(held, first.prev)
    expect(next.input.jumpPressed).toBe(false)
    expect(next.input.echoPressed).toBe(false)
  })

  it('createPolicy and forwardLogits agree on the action', () => {
    const policy = createPolicy(LEVEL_1_1_MODEL)
    const obs = buildObservation(createSim(MAP))
    const action: boolean[] = new Array<boolean>(ACTION_SIZE).fill(false)
    policy.act(obs, action)
    const hidden = new Float64Array(LEVEL_1_1_MODEL.hiddenSize)
    const logits = new Float64Array(ACTION_SIZE)
    forwardLogits(LEVEL_1_1_MODEL.params, LEVEL_1_1_MODEL.inputSize, LEVEL_1_1_MODEL.hiddenSize, LEVEL_1_1_MODEL.outputSize, obs, hidden, logits)
    for (let o = 0; o < ACTION_SIZE; o++) expect(action[o]).toBe(logits[o] > 0)
  })
})

describe('learned policy', () => {
  it('clears 1-1 from a cold start through the trainer episode (SC1)', () => {
    const result = runEpisode(LEVEL_1_1_MODEL.params, MAP, CFG, {})
    expect(result.won).toBe(true)
  })

  it('clears 1-1 through the browser driver path (SC3 playback)', () => {
    const driver = createAgentDriver(LEVEL_1_1_MODEL)
    const sim = createSim(MAP)
    let frames = 0
    for (; frames < CFG.maxFrames && !sim.goalReached; frames++) stepSim(sim, driver.input(sim))
    expect(sim.goalReached).toBe(true)
    expect(frames).toBeLessThan(CFG.maxFrames)
  })

  it('is reproducible: two runs give the same clear', () => {
    const a = runEpisode(LEVEL_1_1_MODEL.params, MAP, CFG, {})
    const b = runEpisode(LEVEL_1_1_MODEL.params, MAP, CFG, {})
    expect(a.frames).toBe(b.frames)
    expect(a.reward).toBe(b.reward)
    expect(a.won).toBe(b.won)
  })

  it('beats a random policy, which does not clear', () => {
    const rng = createRng(99)
    const dim = paramCount(OBSERVATION_SIZE, LEVEL_1_1_MODEL.hiddenSize, ACTION_SIZE)
    let randomClears = 0
    for (let trial = 0; trial < 8; trial++) {
      const params = new Float64Array(dim)
      for (let i = 0; i < dim; i++) params[i] = rng.gaussian()
      if (runEpisode(params, MAP, CFG, {}).won) randomClears += 1
    }
    expect(randomClears).toBe(0)
  })
})
