import type { SimInput } from '../game/sim.ts'
import { anyRoomWarp } from '../game/echo-rooms.ts'
import { createSim, stepSim } from '../game/sim.ts'
import type { TileMap } from '../physics/tilemap.ts'
import { decodeInputs, encodeInputs, readSegment } from './replay-format.ts'
import { simRulesFor } from './sim-rules.ts'

/**
 * A shared run: the level it was played on, the time it claims (in frames), and its recorded input
 * stream. The link is the run — the ghost is rebuilt by replaying `inputs`, never stored as a
 * position table, so a link that lies about its time is caught by replaying it and comparing.
 */
export interface Challenge {
  readonly level: string
  /** Frames the run claims it took to touch the flag. */
  readonly frames: number
  /** Per-frame input, RLE-encoded by `replay-format.ts`, with the held Echo key on a level with the warp. */
  readonly inputs: string
}

/** Whether a challenge replays to the time it claims. */
export type ChallengeVerdict = { readonly ok: true } | { readonly ok: false; readonly reason: string }

/** The query parameter a challenge link carries. */
export const CHALLENGE_PARAM = 'challenge'

/**
 * The field separator. `~` is URL-unreserved and never appears in an RLE input (which is digits, the
 * marks `x` and `h`, commas, the 64 symbols of `replay-format.ts` and the vertical suffix `1`-`3`), so
 * splitting on it is unambiguous.
 */
const SEP = '~'

/**
 * A run longer than this is refused before it is expanded. No shipped level needs more, and it caps
 * the work a hostile link can ask for: a payload of `999999999xa` would otherwise allocate a billion
 * inputs before any time comparison could run.
 */
export const MAX_CHALLENGE_FRAMES = 20000

/** The verdict's reasons for a whole run that does not play to the time it claims. */
const NEVER_REACHES_GOAL = 'the run never reaches the goal'
const REACHES_GOAL_ON_FRAME = 'the replay reached the goal on frame '

/**
 * What the page says about a link it refuses. A whole run that ends short of the flag, or reaches it on
 * another frame, is as a rule an honest one from before the level was changed: a link does not say which
 * version of the level it is from. So the text blames neither the run nor whoever shared it. Every other
 * reason is a fault in the link itself and is named.
 */
export function challengeRefusalText(reason: string): string {
  const misfit = reason === NEVER_REACHES_GOAL || reason.startsWith(REACHES_GOAL_ON_FRAME)
  return misfit ? 'THIS CHALLENGE DOES NOT FIT THE LEVEL AS IT IS NOW' : `CHALLENGE REJECTED: ${reason}`
}

/** The challenge a finished run makes. On a level with the warp its inputs carry the held Echo key. */
export function challengeOfRun(level: string, frames: number, inputs: readonly SimInput[]): Challenge {
  const rules = simRulesFor(level)
  return { level, frames, inputs: encodeInputs(inputs, anyRoomWarp(rules.echoRooms, rules.warp)) }
}

/** Encode a challenge as the single string the URL carries. */
export function encodeChallenge(challenge: Challenge): string {
  return `${challenge.level}${SEP}${challenge.frames}${SEP}${challenge.inputs}`
}

/** Decode the URL's payload back into a challenge, throwing on anything malformed. */
export function decodeChallenge(raw: string): Challenge {
  const parts = raw.split(SEP)
  if (parts.length !== 3) throw new Error(`bad challenge: expected 3 fields, got ${parts.length}`)
  const [level, framesText, inputs] = parts
  if (level.trim() === '') throw new Error('bad challenge: empty level')
  const frames = Number(framesText)
  if (!Number.isInteger(frames) || frames <= 0) throw new Error(`bad challenge: frames "${framesText}"`)
  if (inputs.trim() === '') throw new Error('bad challenge: empty inputs')
  return { level, frames, inputs }
}

/** The challenge a page URL carries, or null when it carries none. Throws on a malformed payload. */
export function challengeFromSearch(search: string): Challenge | null {
  const raw = new URLSearchParams(search).get(CHALLENGE_PARAM)
  return raw === null ? null : decodeChallenge(raw)
}

/** The query string for a challenge, `?challenge=…`. Built through `URLSearchParams` so it is encoded. */
export function challengeQuery(challenge: Challenge): string {
  const params = new URLSearchParams()
  params.set(CHALLENGE_PARAM, encodeChallenge(challenge))
  return `?${params.toString()}`
}

/** A full challenge URL from the page's origin and path. */
export function challengeUrl(base: string, challenge: Challenge): string {
  return `${base}${challengeQuery(challenge)}`
}

/**
 * The frame count an encoded input stream declares, summed without expanding it. Returns -1 on a
 * malformed segment and stops counting once the total passes the cap, so a hostile count never
 * reaches `decodeInputs`'s allocation loop.
 */
function declaredFrames(encoded: string): number {
  let total = 0
  for (const run of encoded.split(',')) {
    if (run === '') continue
    const segment = readSegment(run)
    if (segment === null) return -1
    total += segment.count
    if (total > MAX_CHALLENGE_FRAMES) return total
  }
  return total
}

/**
 * Replay a challenge's inputs through the simulation and compare the time it reaches the goal to the
 * time the link claims. This is the tamper check: a claimed time or an input edit that changes the
 * run's outcome is refused here, because the replay — not the link — decides the time.
 *
 * `map` is the map the link will actually be raced on, so the replay and the ghost see the same
 * level. `level` is the id the page resolved, so a link naming another level is refused rather than
 * silently raced on the wrong one, and its declared rules are the ones the run is replayed under.
 *
 * A time-neutral input edit is deliberately not rejected: it replays to a run that genuinely achieves
 * the claimed time, so the link is not lying. What the check rejects is a claim the inputs do not
 * reproduce.
 */
export function verifyChallenge(challenge: Challenge, map: TileMap, level: string): ChallengeVerdict {
  if (challenge.level !== level) {
    return { ok: false, reason: `level "${challenge.level}" does not match "${level}"` }
  }
  const frames = declaredFrames(challenge.inputs)
  if (frames < 0) return { ok: false, reason: 'inputs are malformed' }
  if (frames === 0) return { ok: false, reason: 'no inputs' }
  if (frames > MAX_CHALLENGE_FRAMES) return { ok: false, reason: `run longer than ${MAX_CHALLENGE_FRAMES} frames` }
  // Every input is one frame of the run, on any layout (`stepSim`), so a run that ended on a frame has at
  // least that many. A link with fewer has lost some of them and was never a whole run.
  if (frames < challenge.frames) return { ok: false, reason: `the inputs end on frame ${frames}, the link claims ${challenge.frames}` }

  let inputs: SimInput[]
  try {
    inputs = decodeInputs(challenge.inputs)
  } catch (error) {
    return { ok: false, reason: `inputs do not decode: ${(error as Error).message}` }
  }

  const sim = createSim(map, undefined, simRulesFor(level))
  for (const input of inputs) stepSim(sim, input)
  if (!sim.goalReached) return { ok: false, reason: NEVER_REACHES_GOAL }
  if (sim.frames !== challenge.frames) {
    return { ok: false, reason: `${REACHES_GOAL_ON_FRAME}${sim.frames}, the link claims ${challenge.frames}` }
  }
  return { ok: true }
}
