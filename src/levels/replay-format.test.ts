import { describe, expect, it } from 'vitest'
import type { SimInput } from '../game/sim.ts'
import { MAX_REPLAY_FRAMES, decodeInputs, encodeInputs, encodedFrameCount } from './replay-format.ts'

function input(overrides: Partial<SimInput> = {}): SimInput {
  return {
    left: false,
    right: false,
    jump: false,
    jumpPressed: false,
    sprint: false,
    echoPressed: false,
    ...overrides,
  }
}

describe('replay format', () => {
  it('round-trips a sequence of inputs', () => {
    const inputs = [
      input({ right: true, sprint: true }),
      input({ right: true, sprint: true }),
      input({ right: true, jump: true, jumpPressed: true, sprint: true }),
      input({ right: true, echoPressed: true }),
      input(),
    ]
    expect(decodeInputs(encodeInputs(inputs))).toEqual(inputs)
  })

  it('round-trips the codes above bit 16, including a left walk', () => {
    // A windmill boarding step walks left, so its code has bit 32 set. A 32-symbol alphabet would
    // write `undefined` here and the recorder would freeze a fixture that does not clear.
    const inputs = [
      input({ left: true }),
      input({ left: true, jump: true }),
      input({ left: true, jump: true, jumpPressed: true }),
      input({ left: true, sprint: true, echoPressed: true }),
    ]
    const encoded = encodeInputs(inputs)
    expect(encoded).not.toContain('undefined')
    expect(decodeInputs(encoded)).toEqual(inputs)
  })

  it('encodes a constant run as one segment', () => {
    const inputs = Array.from({ length: 250 }, () => input({ right: true }))
    expect(encodeInputs(inputs)).toBe('250x1')
  })

  it('rejects a malformed segment instead of silently decoding nothing', () => {
    expect(() => decodeInputs('nonsense')).toThrow(/bad replay segment/)
    expect(() => decodeInputs('0x1')).toThrow(/bad replay segment/)
    expect(() => decodeInputs('5x!')).toThrow(/bad replay segment/)
    expect(() => decodeInputs('5x14')).toThrow(/bad replay segment/)
  })

  it('encodes a run without climbing byte-for-byte as before, with no vertical suffix', () => {
    const inputs = [
      input({ right: true }),
      input({ right: true }),
      input({ right: true }),
      input({ jump: true, jumpPressed: true, sprint: true }),
      input({ left: true, echoPressed: true }),
    ]
    // The exact string the old encoder produced: no suffix on any segment.
    expect(encodeInputs(inputs)).toBe('3x1,1xe,1xM')
    expect(encodeInputs(Array.from({ length: 250 }, () => input({ right: true })))).toBe('250x1')
    // An old string decodes to the same shape it always did (no up/down fields invented).
    expect(decodeInputs('250x1')[0]).toEqual(input({ right: true }))
  })

  it('round-trips up and down with the optional second character', () => {
    const inputs = [
      input({ right: true, up: true }),
      input({ right: true, up: true }),
      input({ down: true }),
      input({ up: true, down: true }),
      input({ up: true, jump: true, jumpPressed: true }),
      input({ right: true }),
    ]
    const encoded = encodeInputs(inputs)
    expect(encoded).toBe('2x11,1x02,1x03,1x61,1x1')
    expect(decodeInputs(encoded)).toEqual(inputs)
  })

  it('splits a segment at its first x, so the left+right code symbol x decodes', () => {
    // Code 33 (right + left) is the alphabet's 34th symbol, `x`.
    const both = input({ left: true, right: true, up: true })
    const encoded = encodeInputs([both, both])
    expect(encoded).toBe('2xx1')
    expect(decodeInputs(encoded)).toEqual([both, both])
    expect(decodeInputs('1xx')[0]).toEqual(input({ left: true, right: true }))
  })

  it('counts the frames of an encoded stream without expanding it', () => {
    expect(encodedFrameCount('')).toBe(0)
    expect(encodedFrameCount('3x1,1xe,1xM')).toBe(5)
    expect(encodedFrameCount('2x11,1x02,1x03')).toBe(4)
    expect(encodedFrameCount(`${MAX_REPLAY_FRAMES}x0`)).toBe(MAX_REPLAY_FRAMES)
    expect(() => encodedFrameCount(`${MAX_REPLAY_FRAMES + 1}x0`)).toThrow(/longer than/)
    expect(encodedFrameCount(`${MAX_REPLAY_FRAMES + 1}x0`, MAX_REPLAY_FRAMES + 1)).toBe(MAX_REPLAY_FRAMES + 1)
    expect(() => encodedFrameCount('nonsense')).toThrow(/bad replay segment/)
    expect(() => encodedFrameCount('5x!')).toThrow(/bad replay segment/)
    expect(decodeInputs('5x1', 5)).toHaveLength(5)
    expect(() => decodeInputs('5x1', 4)).toThrow(/longer than/)
  })

  it('refuses a count no run can have, before expanding it', () => {
    // Several hundred digits read as Infinity, which would never finish.
    expect(() => decodeInputs(`${'9'.repeat(400)}x1`)).toThrow(/bad replay segment/)
    expect(() => decodeInputs(`${Number.MAX_SAFE_INTEGER + 1}h1`)).toThrow(/bad replay segment/)
    // An exact count can be far too large as well, in one segment or in all of them together.
    expect(() => decodeInputs('9000000000000000x1')).toThrow(/longer than/)
    expect(() => decodeInputs(`1x1,${MAX_REPLAY_FRAMES}x0`)).toThrow(/longer than/)
  })

  describe('a held Echo key', () => {
    /** Place with a held press, let go, press again and hold: the counts the shell hands the simulation. */
    const held = [1, 2, 3, 0, 1, 2, 3, 4].map((echoHeldF, i) => input({ right: true, echoPressed: i === 0 || i === 4, echoHeldF }))

    it('round-trips every frame of the count, with and without a release between two presses', () => {
      const back = decodeInputs(encodeInputs(held, true))
      expect(back.map((f) => f.echoHeldF ?? 0)).toEqual([1, 2, 3, 0, 1, 2, 3, 4])
      expect(back.map((f) => f.echoPressed)).toEqual(held.map((f) => f.echoPressed))
      const twice = [1, 2, 1, 2].map((echoHeldF, i) => input({ echoPressed: i % 2 === 0, echoHeldF }))
      expect(decodeInputs(encodeInputs(twice, true)).map((f) => f.echoHeldF)).toEqual([1, 2, 1, 2])
    })

    it('is left out unless asked for, so a run without the warp encodes as it always has', () => {
      const plain = held.map(({ echoHeldF: _, ...rest }) => rest)
      expect(encodeInputs(held)).toBe(encodeInputs(plain))
      expect(encodeInputs(held)).toBe('1xh,3x1,1xh,3x1')
      expect(encodeInputs(plain, true)).toBe(encodeInputs(plain))
    })

    it('costs one mark per segment, and an old stream decodes without a count', () => {
      expect(encodeInputs(held, true)).toBe('1hh,2h1,1x1,1hh,3h1')
      expect(decodeInputs('2x1,1xh').every((f) => !('echoHeldF' in f))).toBe(true)
    })
  })

  it('round-trips left and right held together, whose code is the letter x', () => {
    const both = [input({ left: true, right: true }), input({ left: true, right: true })]
    expect(encodeInputs(both)).toBe('2xx')
    expect(decodeInputs('2xx')).toEqual(both)
  })

  it('carries a held Echo key and a climb in the same segment', () => {
    const run = [
      input({ up: true, echoPressed: true, echoHeldF: 1 }),
      input({ up: true, echoHeldF: 2 }),
      input({ up: true, echoHeldF: 3 }),
      input({ down: true, echoHeldF: 4 }),
      input({ down: true }),
    ]
    const encoded = encodeInputs(run, true)
    expect(encoded).toBe('1hg1,2h01,1h02,1x02')
    expect(decodeInputs(encoded)).toEqual(run)
    expect(() => decodeInputs('1h04')).toThrow()
    expect(() => decodeInputs('1x011')).toThrow()
  })
})
