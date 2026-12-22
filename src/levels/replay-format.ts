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
 */
const BITS = { right: 1, jump: 2, jumpPressed: 4, sprint: 8, echoPressed: 16, left: 32 } as const

const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ+-'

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

function fromCode(value: number): SimInput {
  return {
    left: (value & BITS.left) !== 0,
    right: (value & BITS.right) !== 0,
    jump: (value & BITS.jump) !== 0,
    jumpPressed: (value & BITS.jumpPressed) !== 0,
    sprint: (value & BITS.sprint) !== 0,
    echoPressed: (value & BITS.echoPressed) !== 0,
  }
}

/** What stands between a segment's count and its code: the Echo key counts as held, or it does not. */
const HELD = 'h'
const NOT_HELD = 'x'

/**
 * Encode a per-frame input sequence as `<count>x<code>` runs joined by commas. A scripted level run
 * is almost constant, so this turns ~3000 frames into a handful of segments.
 *
 * `hold` is for a level with the warp, where how long the Echo key is down matters: its held frames are
 * written `<count>h<code>`. Every other level leaves it off and encodes exactly as it always has.
 */
export function encodeInputs(inputs: readonly SimInput[], hold = false): string {
  const runs: string[] = []
  let previous = -1
  let previousHeld = false
  let count = 0

  const flush = (): void => {
    if (count > 0) runs.push(`${count}${previousHeld ? HELD : NOT_HELD}${ALPHABET[previous]}`)
  }

  for (const input of inputs) {
    const value = code(input)
    const held = hold && (input.echoHeldF ?? 0) > 0
    if (value === previous && held === previousHeld) {
      count += 1
      continue
    }
    flush()
    previous = value
    previousHeld = held
    count = 1
  }
  flush()
  return runs.join(',')
}

export interface ReplaySegment {
  readonly count: number
  /** The code's symbol, unchecked: `decodeInputs` refuses one outside the alphabet. */
  readonly symbol: string
  readonly held: boolean
}

/** Read one segment, or null when it is not a count, a mark and one symbol. The symbol may itself be `x`. */
export function readSegment(segment: string): ReplaySegment | null {
  const match = /^(\d+)([xh])(.)$/.exec(segment)
  if (match === null) return null
  const count = Number(match[1])
  return count > 0 && Number.isSafeInteger(count) ? { count, symbol: match[3], held: match[2] === HELD } : null
}

/** An hour of play. No run is longer, and a stream that claims more is refused before it is expanded. */
export const MAX_REPLAY_FRAMES = 60 * 60 * 60

/**
 * Expand an encoded sequence back into one `SimInput` per frame. A held frame gets its count back: 1 on
 * a press, one more on every held frame after it.
 */
export function decodeInputs(encoded: string): SimInput[] {
  const inputs: SimInput[] = []
  let heldF = 0
  for (const run of encoded.split(',')) {
    if (run === '') continue
    const segment = readSegment(run)
    const value = segment === null ? -1 : ALPHABET.indexOf(segment.symbol)
    if (segment === null || value < 0) throw new Error(`bad replay segment: ${run}`)
    if (inputs.length + segment.count > MAX_REPLAY_FRAMES) throw new Error(`replay longer than ${MAX_REPLAY_FRAMES} frames`)
    for (let i = 0; i < segment.count; i++) {
      const input = fromCode(value)
      heldF = !segment.held ? 0 : input.echoPressed ? 1 : heldF + 1
      inputs.push(segment.held ? { ...input, echoHeldF: heldF } : input)
    }
  }
  return inputs
}
