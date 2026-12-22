import { describe, expect, it } from 'vitest'
import { buildGhostTrace } from '../game/ghost.ts'
import { createSim, stepSim, type SimInput, type SimRules } from '../game/sim.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { LEVEL_CATALOGUE } from './catalogue.ts'
import { replayRulesFor } from './sim-rules.ts'
import { LEVEL_ROWS as WELL_ROWS } from './test/test-warp-well.level.ts'
import { WellPlayer } from './test/warp-well-player.ts'
import { LEVEL_1_1_ROWS } from './level1-1.level.ts'
import { OLD_LEVEL_1_1_ROWS } from './fixtures/old-level1-1.ts'
import { LEVEL_1_1_REPLAY } from './level1-1.replay.ts'
import { decodeInputs, encodeInputs } from './replay-format.ts'
import {
  challengeFromSearch,
  challengeUrl,
  decodeChallenge,
  encodeChallenge,
  verifyChallenge,
  type Challenge,
} from './challenge.ts'

/** The same enemy-free map the golden replay and the recorder use, so the fixture's time is exact. */
const MAP = parseLevel(LEVEL_1_1_ROWS.map((row) => row.replace(/[gt?]/g, '.')))

/** The checked-in 1-1 run, as a shareable challenge. */
const RUN: Challenge = {
  level: '1-1',
  frames: LEVEL_1_1_REPLAY.frames,
  inputs: LEVEL_1_1_REPLAY.inputs,
}

describe('the challenge link format', () => {
  it('round-trips a run through the URL and back to the same level and inputs', () => {
    const url = challengeUrl('https://bborbe.github.io/echo-sky-run/', RUN)
    const parsed = challengeFromSearch(new URL(url).search)
    expect(parsed).toEqual(RUN)
    // The inputs survive as a real run: they expand to the frame count the link claims.
    expect(decodeInputs(parsed!.inputs)).toHaveLength(LEVEL_1_1_REPLAY.frames)
  })

  it('round-trips through the encoder and decoder alone', () => {
    expect(decodeChallenge(encodeChallenge(RUN))).toEqual(RUN)
    // A run without the warp is written byte for byte as before the hold could be stored.
    expect(encodeInputs(decodeInputs(RUN.inputs))).toBe(RUN.inputs)
  })

  it('keeps a full 1-1 run under 2000 characters', () => {
    const url = challengeUrl('https://bborbe.github.io/echo-sky-run/', RUN)
    expect(url.length).toBeLessThan(2000)
  })

  it('has no challenge when the page carries none', () => {
    expect(challengeFromSearch('?level=1-1')).toBeNull()
  })

  it('rejects a malformed payload instead of guessing', () => {
    expect(() => decodeChallenge('1-1~431')).toThrow()
    expect(() => decodeChallenge('1-1~0~323xf')).toThrow()
    expect(() => decodeChallenge('~431~323xf')).toThrow()
    expect(() => decodeChallenge('1-1~431~')).toThrow()
  })
})

describe('challenge verification', () => {
  it('accepts the honest run it was recorded from', () => {
    expect(verifyChallenge(RUN, MAP, '1-1')).toEqual({ ok: true })
  })

  it('rejects a tampered claimed time', () => {
    const tampered: Challenge = { ...RUN, frames: RUN.frames + 1 }
    expect(verifyChallenge(tampered, MAP, '1-1').ok).toBe(false)
  })

  it('rejects a tampered input whose replay no longer matches the claimed time', () => {
    // Frame 43 is the route's first jump press; dropping it changes the run so the replay disagrees
    // with the claim. A time-neutral edit would replay to a run that genuinely achieves the claimed
    // time and is not what this criterion rejects.
    const inputs = decodeInputs(RUN.inputs)
    const altered = inputs.map((input, index) => (index === 43 ? { ...input, jumpPressed: false } : input))
    const tampered: Challenge = { ...RUN, inputs: encodeInputs(altered) }

    // Prove the edit is a real one before asserting the rejection: the replay must move.
    expect(decodeInputs(tampered.inputs)).toHaveLength(LEVEL_1_1_REPLAY.frames)
    expect(verifyChallenge(tampered, MAP, '1-1').ok).toBe(false)
  })

  it('rejects a link for another level rather than racing the wrong one', () => {
    expect(verifyChallenge(RUN, MAP, '1-2').ok).toBe(false)
  })

  it('refuses a link recorded on the old 1-1 layout', () => {
    // The recorded run of the retired layout. It is honest there, and on First Flight, with the
    // populated map the page loads, it ends short of the flag.
    const old: Challenge = { level: '1-1', frames: 431, inputs: '323xf,1xv,107xf' }
    const oldMap = parseLevel(OLD_LEVEL_1_1_ROWS.map((row) => row.replace(/[gt?]/g, '.')))
    expect(verifyChallenge(old, oldMap, '1-1')).toEqual({ ok: true })
    expect(verifyChallenge(old, parseLevel(LEVEL_1_1_ROWS), '1-1')).toEqual({
      ok: false,
      reason: 'the run never reaches the goal',
    })
  })

  it('rejects a run that never reaches the goal', () => {
    const short: Challenge = { ...RUN, frames: 20, inputs: encodeInputs(decodeInputs(RUN.inputs).slice(0, 20)) }
    expect(verifyChallenge(short, MAP, '1-1').ok).toBe(false)
  })

  it('refuses an absurd frame count without expanding it', () => {
    const huge: Challenge = { ...RUN, inputs: '999999999xa' }
    expect(verifyChallenge(huge, MAP, '1-1').ok).toBe(false)
  })

  it('counts a segment whose code is the letter x', () => {
    const inputs = decodeInputs(RUN.inputs)
    // Both directions at once on a frame he stands still: the time stays, and the link still counts it.
    const altered = encodeInputs(inputs.map((input, index) => (index === 0 ? { ...input, left: true, right: true } : input)))
    expect(altered.startsWith('1xx')).toBe(true)
    expect(verifyChallenge({ ...RUN, inputs: altered }, MAP, '1-1')).not.toMatchObject({ reason: 'inputs are malformed' })
  })
})

describe('a shared run with the warp', () => {
  const ROOM = parseLevel(WELL_ROWS)
  const rules = (): SimRules => replayRulesFor('test-warp-well')
  /** The room played with three warps, as the shell records it. */
  const inputs: SimInput[] = []
  const sim = createSim(ROOM, undefined, rules())
  const player = new WellPlayer({ warp: true })
  while (!sim.goalReached && inputs.length < 3000) {
    const input = player.input(sim)
    inputs.push(input)
    stepSim(sim, input)
  }
  const shared: Challenge = { level: 'test-warp-well', frames: sim.frames, inputs: encodeInputs(inputs, true) }

  it('replays from its link to the flag on the same frame, with the same steps for the ghost', () => {
    expect(sim.goalReached).toBe(true)
    const parsed = challengeFromSearch(new URL(challengeUrl('https://bborbe.github.io/echo-sky-run/', shared)).search)!
    expect(parsed).toEqual(shared)
    expect(verifyChallenge(parsed, ROOM, 'test-warp-well', rules())).toEqual({ ok: true })
    const end = buildGhostTrace(ROOM, decodeInputs(parsed.inputs), rules()).frames.at(-1)
    expect(end).toMatchObject({ x: sim.player.x, y: sim.player.y })
  })

  it('is refused when the hold is lost: the check is not vacuous', () => {
    expect(verifyChallenge({ ...shared, inputs: encodeInputs(inputs) }, ROOM, 'test-warp-well', rules()).ok).toBe(false)
  })

  it('replays under the warp’s rules only where a level has the warp', () => {
    for (const level of LEVEL_CATALOGUE) if (level.warp !== true) expect(replayRulesFor(level.id), level.id).toEqual({})
  })
})
