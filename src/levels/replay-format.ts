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
 * code symbol can itself be `x` (left + right = code 33) or a digit, so a segment is read by position.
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

/** What stands between a segment's count and its code: the Echo key counts as held, or it does not. */
const HELD = 'h'
const NOT_HELD = 'x'

/**
 * Encode a per-frame input sequence as `<count>x<code>[<vertical>]` runs joined by commas. A scripted
 * level run is almost constant, so this turns ~3000 frames into a handful of segments. The vertical
 * suffix is written only when up or down is held, so a run without climbing encodes exactly as before.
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
    if (count === 0) return
    const v = previous >> 6
    runs.push(`${count}${previousHeld ? HELD : NOT_HELD}${ALPHABET[previous & 63]}${v === 0 ? '' : v}`)
  }

  for (const input of inputs) {
    const value = code(input) | (vertical(input) << 6)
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
  /** Up (1), down (2) or both (3); 0 when the segment names none. */
  readonly vertical: number
}

/**
 * Read one segment, or null when it is not a count, a mark, one symbol and at most a vertical suffix. The
 * symbol may itself be `x` or a digit.
 */
export function readSegment(segment: string): ReplaySegment | null {
  const match = /^(\d+)([xh])(.)([123]?)$/.exec(segment)
  if (match === null) return null
  const count = Number(match[1])
  if (count <= 0 || !Number.isSafeInteger(count)) return null
  return { count, symbol: match[3], held: match[2] === HELD, vertical: Number(match[4]) }
}

/** An hour of play. No run is longer, and a stream that claims more is refused before it is expanded. */
export const MAX_REPLAY_FRAMES = 60 * 60 * 60

/**
 * The number of frames an encoded stream expands to, or throws on a bad segment or a stream longer
 * than `maxFrames` (`MAX_REPLAY_FRAMES` by default). Reads the segments without allocating the
 * per-frame input array, so a stored run can be checked against a best time before it is expanded.
 */
export function encodedFrameCount(encoded: string, maxFrames: number = MAX_REPLAY_FRAMES): number {
  let frames = 0
  for (const run of encoded.split(',')) {
    if (run === '') continue
    const segment = readSegment(run)
    const value = segment === null ? -1 : ALPHABET.indexOf(segment.symbol)
    if (segment === null || value < 0) throw new Error(`bad replay segment: ${run}`)
    frames += segment.count
    if (!Number.isSafeInteger(frames) || frames > maxFrames) {
      throw new Error(`replay longer than ${maxFrames} frames`)
    }
  }
  return frames
}

/**
 * Yield an encoded stream's inputs one frame at a time without allocating the full input array.
 * Throws on a bad segment or a stream longer than `maxFrames`.
 */
export function* iterateInputs(encoded: string, maxFrames: number = MAX_REPLAY_FRAMES): Generator<SimInput> {
  let frames = 0
  let heldF = 0
  for (const run of encoded.split(',')) {
    if (run === '') continue
    const segment = readSegment(run)
    const value = segment === null ? -1 : ALPHABET.indexOf(segment.symbol)
    if (segment === null || value < 0) throw new Error(`bad replay segment: ${run}`)
    frames += segment.count
    if (!Number.isSafeInteger(frames) || frames > maxFrames) throw new Error(`replay longer than ${maxFrames} frames`)
    for (let i = 0; i < segment.count; i++) {
      const input = fromCode(value, segment.vertical)
      heldF = !segment.held ? 0 : input.echoPressed ? 1 : heldF + 1
      yield segment.held ? { ...input, echoHeldF: heldF } : input
    }
  }
}

/**
 * Expand an encoded sequence back into one `SimInput` per frame. A held frame gets its count back: 1 on
 * a press, one more on every held frame after it.
 */
export function decodeInputs(encoded: string, maxFrames: number = MAX_REPLAY_FRAMES): SimInput[] {
  const inputs: SimInput[] = []
  let heldF = 0
  for (const run of encoded.split(',')) {
    if (run === '') continue
    const segment = readSegment(run)
    const value = segment === null ? -1 : ALPHABET.indexOf(segment.symbol)
    if (segment === null || value < 0) throw new Error(`bad replay segment: ${run}`)
    if (inputs.length + segment.count > maxFrames) throw new Error(`replay longer than ${maxFrames} frames`)
    for (let i = 0; i < segment.count; i++) {
      const input = fromCode(value, segment.vertical)
      heldF = !segment.held ? 0 : input.echoPressed ? 1 : heldF + 1
      inputs.push(segment.held ? { ...input, echoHeldF: heldF } : input)
    }
  }
  return inputs
}
