import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildGhostTrace } from '../game/ghost.ts'
import { createSim, stepSim, type SimInput, type SimRules } from '../game/sim.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { findLevel } from './catalogue.ts'
import { RATING_INPUTS } from './rating-inputs.ts'
import { recordRun } from './record.ts'
import { simRulesFor } from './sim-rules.ts'
import { LEVEL_ROWS as WELL_ROWS } from './test/test-warp-well.level.ts'
import { WellPlayer } from './test/warp-well-player.ts'
import { LEVEL_1_1_ROWS } from './level1-1.level.ts'
import { LEVEL_ROWS as BARON_ROWS } from './levelBaron.level.ts'
import { OLD_LEVEL_1_1_ROWS } from './fixtures/old-level1-1.ts'
import { LEVEL_1_1_REPLAY } from './level1-1.replay.ts'
import { decodeInputs, encodeInputs } from './replay-format.ts'
import {
  challengeFromSearch,
  challengeOfRun,
  challengeRefusalText,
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

  it('rejects a tampered input whose replay no longer reaches the goal', () => {
    // Frame 845 is one frame of held left behind the mill; letting go of it changes the run so
    // much that the replay never reaches the goal. (The test above covers a wrong time.) A time-neutral
    // edit would replay to a run that genuinely achieves the claimed time and is not what this rejects.
    const inputs = decodeInputs(RUN.inputs)
    expect(inputs[845]).toMatchObject({ left: true, jump: false })
    const altered = inputs.map((input, index) => (index === 845 ? { ...input, left: false } : input))
    const tampered: Challenge = { ...RUN, inputs: encodeInputs(altered) }

    // Prove the edit is a real one before asserting the rejection: the replay must move.
    expect(decodeInputs(tampered.inputs)).toHaveLength(LEVEL_1_1_REPLAY.frames)
    expect(verifyChallenge(tampered, MAP, '1-1')).toMatchObject({ ok: false, reason: expect.stringContaining('goal') })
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

  describe('what the player reads about a link that is refused', () => {
    const MISFIT = 'THIS CHALLENGE DOES NOT FIT THE LEVEL AS IT IS NOW'
    const text = (challenge: Challenge, map = MAP): string | null => {
      const verdict = verifyChallenge(challenge, map, '1-1')
      return verdict.ok ? null : challengeRefusalText(verdict.reason)
    }

    it('says that a run from an older layout does not fit, when it now ends short of the flag', () => {
      expect(text({ level: '1-1', frames: 431, inputs: '323xf,1xv,107xf' }, parseLevel(LEVEL_1_1_ROWS))).toBe(MISFIT)
    })

    it('says the same when the changed level lets it reach the flag on another frame', () => {
      // The flag two tiles nearer to where he comes from: the same whole run now ends sooner.
      const nearer = parseLevel(LEVEL_1_1_ROWS.map((row) => row.replace(/[gt?]/g, '.').replace('F..', '..F')))
      expect(verifyChallenge(RUN, nearer, '1-1')).toMatchObject({ ok: false, reason: expect.stringContaining('reached the goal on frame') })
      expect(text(RUN, nearer)).toBe(MISFIT)
    })

    it('names the fault of a link whose inputs end before the finish it claims, not the level', () => {
      const inputs = decodeInputs(RUN.inputs)
      expect(text({ ...RUN, inputs: encodeInputs(inputs.slice(0, 500)) })).toBe(`CHALLENGE REJECTED: the inputs end on frame 500, the link claims ${RUN.frames}`)
      // One input is enough.
      expect(text({ ...RUN, inputs: encodeInputs(inputs.slice(0, -1)) })).toContain('CHALLENGE REJECTED: the inputs end on frame')
    })

    it('still names every other fault', () => {
      expect(text({ ...RUN, inputs: '12zz!' })).toBe('CHALLENGE REJECTED: inputs are malformed')
      expect(text({ ...RUN, level: '1-2' })).toBe('CHALLENGE REJECTED: level "1-2" does not match "1-1"')
      // A payload that cannot even be read never gets as far as a verdict.
      expect(() => challengeFromSearch('?challenge=1-1')).toThrow('bad challenge: expected 3 fields, got 1')
      expect(challengeRefusalText('bad challenge: expected 3 fields, got 1')).toBe('CHALLENGE REJECTED: bad challenge: expected 3 fields, got 1')
    })
  })

  it('accepts a link of every recorded run, on every level: none is ever taken for one that lost inputs', () => {
    const recorded = RATING_INPUTS.flatMap(({ id, replay }) => (replay === undefined ? [] : [{ id, replay }]))
    expect(recorded.length).toBeGreaterThanOrEqual(18)
    for (const { id, replay } of recorded) {
      const shared = challengeOfRun(id, replay.frames, replay.inputs)
      expect(decodeInputs(shared.inputs).length, `${id}: inputs`).toBeGreaterThanOrEqual(shared.frames)
      expect(verifyChallenge(shared, parseLevel(replay.rows), id), id).toEqual({ ok: true })
    }
  })

  it('accepts a link of a recorded boss win too, and finds every input in an old one', () => {
    // The one boss win in the repo: the run the browser check plays (`clockmaker-win.fixture.test.ts`).
    const runs = JSON.parse(readFileSync(new URL('../../scripts/clockmaker-win.json', import.meta.url), 'utf8')) as [number, SimInput][]
    const inputs = runs.flatMap(([frames, input]) => Array.from({ length: frames }, () => input))
    const map = parseLevel(findLevel('5-B')!.rows)
    const sim = createSim(map, undefined, simRulesFor('5-B'))
    for (const input of inputs) stepSim(sim, input)
    const shared = challengeOfRun('5-B', sim.frames, inputs.slice(0, sim.frames))
    expect(verifyChallenge(shared, map, '5-B')).toEqual({ ok: true })

    const baron = decodeChallenge(OLD_BARON_LINK)
    expect(decodeInputs(baron.inputs).length).toBeGreaterThanOrEqual(baron.frames)
  })

  it('rejects a run that never reaches the goal', () => {
    const short: Challenge = { ...RUN, frames: 20, inputs: encodeInputs(decodeInputs(RUN.inputs).slice(0, 20)) }
    expect(verifyChallenge(short, MAP, '1-1').ok).toBe(false)
  })

  it('reads the climbing suffix and the left+right code symbol x in a payload', () => {
    // '1xx1' is one frame with left+right (code symbol x) and up (suffix 1): a well-formed segment,
    // so it is rejected for not reaching the goal, not as malformed.
    const climb: Challenge = { level: '1-1', frames: 1, inputs: '1xx1' }
    const verdict = verifyChallenge(climb, MAP, '1-1')
    expect(verdict.ok).toBe(false)
    if (!verdict.ok) expect(verdict.reason).not.toBe('inputs are malformed')
    const bad: Challenge = { level: '1-1', frames: 1, inputs: '1x14' }
    const badVerdict = verifyChallenge(bad, MAP, '1-1')
    expect(badVerdict.ok).toBe(false)
    if (!badVerdict.ok) expect(badVerdict.reason).toBe('inputs are malformed')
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

/**
 * The share link of a winning run of the OLD Baron fight on the old 1-B, recorded with the old
 * autopilot on master 90daa37: nine hits, the goal reached on frame 1521. It is the link text a
 * player would have shared, not a frame list.
 */
const OLD_BARON_LINK = '1-B~1521~3xh,19x1,1x5,1xj,24x3,20x1,1x5,5x3,10x1,1x0,1x4,6x2,19xy,11xw,7xy,12x2,5x3,11x1,1x5,3x3,22x2,20x0,24x2,33x0,1x4,2x2,1xi,22x2,24xy,7xw,2x0,64x1,1x5,1x3,1x2,1x6,26x2,11x0,1xg,70xw,2x0,64x1,1x5,1x3,1x2,1xy,52xw,1xA,2xy,2x2,21x3,4x1,1xh,1x5,24x3,1x2,4x0,24x3,21x1,2x0,23xw,1xA,25xy,20xw,1xA,19xy,6x2,2x0,8x1,1x5,49x3,8x1,21xw,1xM,62xw,1xA,1xy,2x2,22x3,4x1,1xh,1x5,25x3,4x1,24x3,25x1,2x0,19xw,1xA,25xy,5xw,1xA,25xy,13xw,8x0,1x1,1x5,25x3,10x1,12x0,1xw,24x3,22x1,2x0,2xw,1xA,9xy,1xO,15xy,11xw,1xA,25xy,21xw,24x3,26x1,1x5,9x3,16xy,20xw,1xA,3xy,8xw,1xA,1xy,5xw,1xA,7xy,8x2,10x3,15x1'

describe('a link from the old Baron fight', () => {
  it('fails politely on the new 1-B: the old winning run never reaches the sealed goal', () => {
    const challenge = decodeChallenge(OLD_BARON_LINK)
    expect(challenge.level).toBe('1-B')
    expect(challenge.frames).toBe(1521)
    const verdict = verifyChallenge(challenge, parseLevel(BARON_ROWS), '1-B')
    expect(verdict).toEqual({ ok: false, reason: 'the run never reaches the goal' })
  })
})

describe('a shared run with the warp', () => {
  const ROOM = parseLevel(WELL_ROWS)
  const rules = (): SimRules => simRulesFor('test-warp-well')
  /** The room played with three warps, as the shell records it. */
  const inputs: SimInput[] = []
  const sim = createSim(ROOM, undefined, rules())
  const player = new WellPlayer({ warp: true })
  while (!sim.goalReached && inputs.length < 3000) {
    const input = player.input(sim)
    inputs.push(input)
    stepSim(sim, input)
  }
  const shared = challengeOfRun('test-warp-well', sim.frames, inputs)

  it('replays from its link to the flag on the same frame, with the same steps for the ghost', () => {
    expect(sim.goalReached).toBe(true)
    const parsed = challengeFromSearch(new URL(challengeUrl('https://bborbe.github.io/echo-sky-run/', shared)).search)!
    expect(parsed).toEqual(shared)
    expect(verifyChallenge(parsed, ROOM, 'test-warp-well')).toEqual({ ok: true })
    const end = buildGhostTrace(ROOM, decodeInputs(parsed.inputs), rules()).frames.at(-1)
    expect(end).toMatchObject({ x: sim.player.x, y: sim.player.y })
  })

  it('carries the hold only where the level has the warp', () => {
    expect(shared.inputs).toMatch(/\dh/)
    expect(challengeOfRun('1-1', sim.frames, inputs).inputs).toBe(encodeInputs(inputs))
  })

  it('is recorded with the hold too, so its fixture replays to the same finish', () => {
    const recorded = recordRun(ROOM, inputs, [], rules())
    expect(recorded.frames).toBe(sim.frames)
    const again = recordRun(ROOM, decodeInputs(recorded.inputs), [], rules())
    expect(again.finish).toEqual(recorded.finish)
    expect(again.finish.x).toBe(sim.player.x)
  })

  it('is refused when the hold is lost: the check is not vacuous', () => {
    expect(verifyChallenge({ ...shared, inputs: encodeInputs(inputs) }, ROOM, 'test-warp-well').ok).toBe(false)
  })
})
