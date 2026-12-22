import { describe, expect, it } from 'vitest'
import type { SimInput } from '../game/sim.ts'
import { decodeInputs, encodeInputs } from './replay-format.ts'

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
})
