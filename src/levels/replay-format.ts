import type { SimInput } from '../game/sim.ts'

/**
 * A recorded run is stored as run-length-encoded input, one 6-bit code per frame. The bits are
 * stable and are part of the fixture format — changing them invalidates every recorded replay.
 * `left` was added last (bit 32): every earlier fixture encodes codes below it, so they decode
 * unchanged, and a run that walks left — a windmill boarding step — is no longer silently dropped.
 *
 * The alphabet carries all 64 codes the six bits can express. The first 32 symbols are unchanged
 * from the original table, so every fixture recorded before `left` existed still decodes; the
 * upper 32 exist because a code with bit 32 set has no symbol in a 32-symbol table and the encoder
 * would otherwise write `undefined` into the fixture.
 *
 * Climbing's `up` and `down` are NOT in those six bits — all 64 symbols are taken. A segment
 * therefore carries an optional second character after the code symbol: `1` up, `2` down, `3` both,
 * and nothing when neither is held. A frame with neither writes the same segment it always did, so
 * every existing fixture string stays byte-identical and old strings still decode unchanged. The
 * code symbol can itself be `x` (left + right = code 33), so a segment is split at its FIRST `x`.
 */
const BITS = { right: 1, jump: 2, jumpPressed: 4, sprint: 8, echoPressed: 16, left: 32 } as const

export const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ+-'

function code(input: SimInput): number {
  return (
    (input.right ? BITS.right : 0) |
    (input.jump ? BITS.jump : 0) |
    (input.jumpPressed ? BITS.jumpPressed : 0) |
    (input.sprint ? BITS.sprint : 0) |
    (input.echoPressed ? BITS.echoPressed : 0) |
    (input.left ? BITS.left : 0)
  )
}

/** The optional second character: bit 1 up, bit 2 down; 0 means no suffix at all. */
function vertical(input: SimInput): number {
  return (input.up === true ? 1 : 0) | (input.down === true ? 2 : 0)
}

function fromCode(value: number, verticalBits: number): SimInput {
  return {
    left: (value & BITS.left) !== 0,
    right: (value & BITS.right) !== 0,
    jump: (value & BITS.jump) !== 0,
    jumpPressed: (value & BITS.jumpPressed) !== 0,
    sprint: (value & BITS.sprint) !== 0,
    echoPressed: (value & BITS.echoPressed) !== 0,
    ...(verticalBits & 1 ? { up: true } : {}),
    ...(verticalBits & 2 ? { down: true } : {}),
  }
}

/**
 * Encode a per-frame input sequence as `<count>x<code>[<vertical>]` runs joined by commas. A scripted
 * level run is almost constant, so this turns ~3000 frames into a handful of segments. The vertical
 * suffix is written only when up or down is held, so a run without climbing encodes exactly as before.
 */
export function encodeInputs(inputs: readonly SimInput[]): string {
  const runs: string[] = []
  let previous = -1
  let count = 0

  const flush = (): void => {
    if (count === 0) return
    const codeSymbol = ALPHABET[previous & 63]
    const v = previous >> 6
    runs.push(`${count}x${codeSymbol}${v === 0 ? '' : v}`)
  }

  for (const input of inputs) {
    const value = code(input) | (vertical(input) << 6)
    if (value === previous) {
      count += 1
      continue
    }
    flush()
    previous = value
    count = 1
  }
  flush()
  return runs.join(',')
}

/** Split a segment at its first `x`; null when it has none. The code symbol may itself be `x`. */
export function splitSegment(run: string): { countText: string; codeText: string } | null {
  const at = run.indexOf('x')
  if (at < 0) return null
  return { countText: run.slice(0, at), codeText: run.slice(at + 1) }
}

/** Expand an encoded sequence back into one `SimInput` per frame. */
export function decodeInputs(encoded: string): SimInput[] {
  const inputs: SimInput[] = []
  for (const run of encoded.split(',')) {
    if (run === '') continue
    const parts = splitSegment(run)
    const count = parts === null ? NaN : Number(parts.countText)
    const codeText = parts === null ? '' : parts.codeText
    const symbol = codeText.slice(0, 1)
    const suffix = codeText.slice(1)
    const value = symbol === '' ? -1 : ALPHABET.indexOf(symbol)
    const verticalBits = suffix === '' ? 0 : suffix === '1' ? 1 : suffix === '2' ? 2 : suffix === '3' ? 3 : -1
    if (!Number.isInteger(count) || count <= 0 || value < 0 || verticalBits < 0) {
      throw new Error(`bad replay segment: ${run}`)
    }
    for (let i = 0; i < count; i++) inputs.push(fromCode(value, verticalBits))
  }
  return inputs
}
