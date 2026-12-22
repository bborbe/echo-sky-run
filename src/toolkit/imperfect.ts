/**
 * The imperfect runner: the scripted autopilot made human-shaped on a fixed seed.
 *
 * The autopilot proves a route clears, but it plays perfectly and knows where the Echo goes, so a
 * clear says little about a human (1-4 passed every automated check while the operator found it
 * "boring like hell"). This module wraps the same `autopilotDecision` — it never re-implements the
 * route — and turns its decisions into an input stream with a human's shape:
 *
 *   - **reaction delay** — the bot's decision is emitted a few frames after the state that caused
 *     it, so the run reacts late, as a person does;
 *   - **early / late jump edges** — an intended press can slip a few frames late, and a spurious
 *     press can fire a few frames early;
 *   - **dropped presses** — an intended jump is occasionally missed;
 *   - **hold jitter** — a jump hold is cut short, so the hop is lower;
 *   - **hesitation** — the run occasionally stops pushing right for a few frames.
 *
 * It plays through the real `stepSim`, retries through normal respawns within a fixed attempt
 * budget, and reports clears / attempts, per-beat times, deaths by cause and retries per beat. The
 * same seed always produces the identical input stream, so a run is reproducible from the seed
 * alone and can be replayed in the browser (`?imperfect=<seed>`) and recorded with `make
 * agent-video`.
 *
 * Pure and DOM-free, like the physics it measures. The browser driver and the test runner share
 * `createImperfectDriver`, so a seed replayed in a browser is the same stream a test measured.
 */

import { autopilotDecision, resolveEchoPlacements } from './autopilot.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import type { DeathCause } from '../game/death-record.ts'
import { mulberry32 } from './fuzz.ts'
import { profileMap, requireEchoAnswer, type LevelToolkitProfile } from './level.ts'

/** A frame with nothing pressed — the input a human gives while still reacting at the start. */
const NEUTRAL: SimInput = {
  left: false,
  right: false,
  jump: false,
  jumpPressed: false,
  sprint: false,
  echoPressed: false,
}

/** How imperfect the runner is. Ranges are inclusive frame windows, drawn per run / per press. */
export interface ImperfectTuning {
  /** Reaction delay, frames between the bot's decision and the emitted input. */
  readonly reactionFrames: readonly [number, number]
  /** Chance an intended jump press slips late. */
  readonly lateRate: number
  /** How many frames a late press slips. */
  readonly lateFrames: readonly [number, number]
  /** Chance an intended jump press is missed entirely. */
  readonly dropRate: number
  /** Chance a spurious press fires early on a grounded frame the bot did not press. */
  readonly earlyRate: number
  /** Chance, per moving grounded frame, that the run hesitates (drops `right`). */
  readonly hesitationRate: number
  /** How many frames a hesitation lasts. */
  readonly hesitationFrames: readonly [number, number]
  /** Chance a jump hold is cut short. */
  readonly holdJitterRate: number
  /** How many frames a cut hold loses. */
  readonly holdCutFrames: readonly [number, number]
}

/**
 * The default tuning: a player who is late far more often than early, misses the occasional jump,
 * and now and then stops to think. Chosen so a fixed seed set clears most of 1-1 but dies on some
 * seeds — the point is a spread of outcomes, not a coin-flip.
 */
export const IMPERFECT_TUNING: ImperfectTuning = {
  reactionFrames: [1, 3],
  lateRate: 0.12,
  lateFrames: [1, 3],
  dropRate: 0.03,
  earlyRate: 0.02,
  hesitationRate: 0.01,
  hesitationFrames: [3, 8],
  holdJitterRate: 0.1,
  holdCutFrames: [1, 3],
}

export interface ImperfectDriverOptions {
  readonly seed: number
  /** The Echo placements the run consumes, in order — `resolveEchoPlacements`' output. */
  readonly echoPlacements: readonly number[]
  /** Hold sprint for the whole run. Defaults to `true`, the toolkit's sprint clear. */
  readonly sprint?: boolean
  readonly tuning?: ImperfectTuning
}

/**
 * The per-frame driver: the browser's `?imperfect=<seed>` playback and `runImperfect` both call
 * `input(sim)` once per fixed step. All of its state is seeded, so two drivers built from one seed
 * produce the identical stream.
 */
export interface ImperfectDriver {
  /** The input for the next fixed step, decided from the sim as it stands now. */
  input(sim: SimState): SimInput
  /** Restart from the seed — a new attempt, identical to the run's first frame. */
  reset(): void
}

/** Draw an integer in `[min, max]` from a seeded uniform in `[0, 1)`. */
function drawInt(rand: () => number, range: readonly [number, number]): number {
  const [min, max] = range
  return min + Math.floor(rand() * (max - min + 1))
}

export function createImperfectDriver(options: ImperfectDriverOptions): ImperfectDriver {
  const tuning = options.tuning ?? IMPERFECT_TUNING
  const sprint = options.sprint ?? true
  const placements = options.echoPlacements

  let rand = mulberry32(options.seed)
  /** The reaction delay this run reacts with, drawn once per run. */
  let reactionFrames = 0
  /** Bot decisions not yet emitted, oldest first. */
  let queue: SimInput[] = []
  /** Next placement to consume and the Echo latch. */
  let placementIndex = 0
  let echoUsed = false
  /** Frames left before a scheduled late press fires; 0 means none pending. */
  let latePressIn = 0
  /** Frames left of a hesitation (dropped `right`); 0 means none. */
  let hesitateIn = 0
  /** Frames left of a cut jump hold; 0 means none. */
  let holdCutIn = 0
  /** Deaths already handled, so a respawn starts the attempt's state fresh once. */
  let lastDeaths = 0

  /**
   * Start a new attempt: a respawn clears the Echo field (`respawnPlayer`), so the Echo latch, the
   * placement index and the pending input queues all reset. `rand` keeps advancing — reseeding would
   * replay the same failing attempt forever.
   */
  const resetAttempt = (): void => {
    reactionFrames = drawInt(rand, tuning.reactionFrames)
    queue = []
    placementIndex = 0
    echoUsed = false
    latePressIn = 0
    hesitateIn = 0
    holdCutIn = 0
  }

  const reset = (): void => {
    rand = mulberry32(options.seed)
    lastDeaths = 0
    resetAttempt()
  }
  reset()

  /** The bot's own decision for this frame, with the Echo bookkeeping `runAutopilot` keeps. */
  const botInput = (sim: SimState): SimInput => {
    const nextEchoAtX = placementIndex < placements.length ? placements[placementIndex]! : null
    const decision = autopilotDecision(sim, nextEchoAtX, echoUsed)
    if (decision.echoReason === 'spot' && nextEchoAtX !== null) {
      placementIndex += 1
      echoUsed = placementIndex >= placements.length
    } else {
      echoUsed = decision.echoUsed
    }
    return {
      left: decision.left,
      right: decision.right,
      jump: decision.jump,
      jumpPressed: decision.jumpPressed,
      sprint,
      echoPressed: decision.echoPressed,
    }
  }

  /**
   * Perturb one decision at the frame it was made. Five draws happen every frame in a fixed order,
   * so a seed's stream never depends on which branch fired.
   */
  const perturb = (bot: SimInput, sim: SimState): SimInput => {
    const rLate = rand()
    const rDrop = rand()
    const rEarly = rand()
    const rHesitate = rand()
    const rHold = rand()
    const grounded = sim.player.grounded
    let input = bot

    if (bot.jumpPressed && rLate < tuning.lateRate) {
      // A late press: suppress it now and schedule it a few frames out.
      input = { ...input, jumpPressed: false, jump: false }
      latePressIn = drawInt(rand, tuning.lateFrames)
    } else if (bot.jumpPressed && rDrop < tuning.dropRate) {
      // A missed press: drop it and the hold, so the jump buffer does not fire it later.
      input = { ...input, jumpPressed: false, jump: false }
    } else if (!bot.jumpPressed && !bot.jump && grounded && rEarly < tuning.earlyRate) {
      // An early press: jump before the bot would, on a grounded frame.
      input = { ...input, jump: true, jumpPressed: true }
    }

    if (bot.right && grounded && rHesitate < tuning.hesitationRate) {
      hesitateIn = drawInt(rand, tuning.hesitationFrames)
    }
    if (bot.jump && rHold < tuning.holdJitterRate) {
      holdCutIn = drawInt(rand, tuning.holdCutFrames)
    }
    return input
  }

  /** Apply the scheduled late press / hesitation / hold cut to an already-perturbed frame. */
  const scheduled = (input: SimInput): SimInput => {
    let out = input
    if (latePressIn > 0) {
      latePressIn -= 1
      if (latePressIn === 0) out = { ...out, jump: true, jumpPressed: true }
    }
    if (hesitateIn > 0) {
      hesitateIn -= 1
      out = { ...out, right: false }
    }
    if (holdCutIn > 0) {
      holdCutIn -= 1
      out = { ...out, jump: false }
    }
    return out
  }

  return {
    input(sim: SimState): SimInput {
      // A death respawned Pip since the last call: begin the retry with a fresh Echo latch, exactly
      // as a player re-places the Echo on a new attempt.
      if (sim.deaths !== lastDeaths) {
        lastDeaths = sim.deaths
        resetAttempt()
      }
      queue.push(perturb(botInput(sim), sim))
      // The emitted input lags the decision by the reaction delay; until the queue has filled, the
      // run stands still, which is the start-up reaction a person has too.
      const emitted = queue.length > reactionFrames ? queue.shift()! : NEUTRAL
      return scheduled(emitted)
    },
    reset,
  }
}

/** One death: where, how, and which beat it happened in. */
export interface DeathSpot {
  /** Pip's x on the last frame before the killing step — the spot the player saw. */
  readonly x: number
  readonly y: number
  readonly cause: DeathCause
  readonly frame: number
  /** Index of the beat the death happened in, counted from the level start. */
  readonly beat: number
}

/** One section (a beat): when the run first completed it, and how many retries it cost. */
export interface BeatTime {
  readonly beat: number
  /** Frame the run first reached this section's end, or null if it never did. */
  readonly frame: number | null
  /** Deaths that happened inside this section. */
  readonly retries: number
}

export interface ImperfectRun {
  readonly seed: number
  readonly won: boolean
  /** Fixed steps the run took, across every attempt. */
  readonly frames: number
  /** Attempts made — one, plus one per death the budget allowed a retry after. */
  readonly attempts: number
  /** 1 when the run cleared, else 0. */
  readonly clears: number
  readonly deaths: readonly DeathSpot[]
  readonly beats: readonly BeatTime[]
  /** FNV-1a hash of the applied input stream, hex — equal for two runs of one seed. */
  readonly inputHash: string
}

export interface ImperfectOptions {
  readonly seed: number
  /** Deaths allowed before the run gives up. Defaults to 5. */
  readonly attemptBudget?: number
  /** Fixed steps allowed across all attempts. Defaults to 3000. */
  readonly maxFrames?: number
  readonly sprint?: boolean
  /** Section bounds in px — the level's own beats, as `LEVEL_META.sectionBounds` carries them. */
  readonly beatsPx?: readonly number[]
  readonly tuning?: ImperfectTuning
  /** A sink the run appends every applied input to, for a saved stream / replay. */
  readonly record?: SimInput[]
}

/** FNV-1a over the applied input stream, so two runs of one seed compare by one short string. */
export function hashInputs(inputs: readonly SimInput[]): string {
  let hash = 0x811c9dc5
  for (const input of inputs) {
    const byte =
      (input.left ? 1 : 0) |
      (input.right ? 2 : 0) |
      (input.jump ? 4 : 0) |
      (input.jumpPressed ? 8 : 0) |
      (input.sprint ? 16 : 0) |
      (input.echoPressed ? 32 : 0) |
      (input.up === true ? 64 : 0) |
      (input.down === true ? 128 : 0)
    hash ^= byte
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

/** The beat index a given x sits in, against the level's section bounds. */
function beatOf(x: number, beatsPx: readonly number[]): number {
  let beat = 0
  while (beat < beatsPx.length && x >= beatsPx[beat]!) beat += 1
  return beat
}

/**
 * Play a level with the imperfect runner until the goal, the attempt budget, or the frame cap.
 * Deterministic: one seed gives one run, so a death or a clear is reproducible from the seed alone.
 */
export function runImperfect(profile: LevelToolkitProfile, options: ImperfectOptions): ImperfectRun {
  requireEchoAnswer(profile)
  const map = profileMap(profile)
  const sim = createSim(map, undefined, profile.rules)
  const maxFrames = options.maxFrames ?? 3000
  const attemptBudget = options.attemptBudget ?? 5
  const beatsPx = options.beatsPx ?? []
  const sprint = options.sprint ?? true
  const placements = resolveEchoPlacements(profile, {}, sprint)
  const driver = createImperfectDriver({
    seed: options.seed,
    echoPlacements: placements,
    sprint,
    tuning: options.tuning,
  })

  // One entry per section: the bounds are section *ends*, so there is one more section than bounds.
  const sectionCount = beatsPx.length + 1
  const sectionFrames: (number | null)[] = new Array(sectionCount).fill(null)
  const sectionRetries: number[] = new Array(sectionCount).fill(0)
  const beats = (): BeatTime[] =>
    sectionFrames.map((frame, i) => ({ beat: i, frame, retries: sectionRetries[i]! }))
  const deaths: DeathSpot[] = []
  const inputs: SimInput[] = options.record ?? []
  let attempts = 1
  let frames = 0

  for (let frame = 0; frame < maxFrames; frame++) {
    const input = driver.input(sim)
    inputs.push(input)
    const beforeX = sim.player.x
    const beforeY = sim.player.y
    const deathsBefore = sim.deaths
    stepSim(sim, input)
    frames = frame + 1

    // First entry into each section, read off the frame the run crosses its end boundary.
    for (let i = 0; i < beatsPx.length; i++) {
      if (sectionFrames[i] === null && sim.player.x >= beatsPx[i]!) sectionFrames[i] = frame
    }

    if (sim.deaths > deathsBefore) {
      const beat = beatOf(beforeX, beatsPx)
      deaths.push({ x: beforeX, y: beforeY, cause: sim.lastDeath ?? 'hazard', frame, beat })
      sectionRetries[beat] = (sectionRetries[beat] ?? 0) + 1
      if (deaths.length >= attemptBudget) break
      attempts += 1
    }

    if (sim.goalReached) {
      // The goal completes the last section.
      sectionFrames[sectionCount - 1] = frame
      return {
        seed: options.seed,
        won: true,
        frames,
        attempts,
        clears: 1,
        deaths,
        beats: beats(),
        inputHash: hashInputs(inputs),
      }
    }
  }

  return {
    seed: options.seed,
    won: false,
    frames,
    attempts,
    clears: 0,
    deaths,
    beats: beats(),
    inputHash: hashInputs(inputs),
  }
}

/**
 * Replay a recorded input stream through a fresh sim and read the frame each beat was first reached.
 * Used to put the perfect autopilot and an imperfect run on the same per-beat scale.
 */
export function traceInputs(
  profile: LevelToolkitProfile,
  inputs: readonly SimInput[],
  beatsPx: readonly number[],
): { readonly won: boolean; readonly frames: number; readonly beatFrames: readonly (number | null)[] } {
  const sim = createSim(profileMap(profile), undefined, profile.rules)
  const beatFrames: (number | null)[] = beatsPx.map(() => null)
  let frames = 0
  for (let frame = 0; frame < inputs.length; frame++) {
    stepSim(sim, inputs[frame]!)
    frames = frame + 1
    for (let i = 0; i < beatsPx.length; i++) {
      if (beatFrames[i] === null && sim.player.x >= beatsPx[i]!) beatFrames[i] = frame
    }
    if (sim.goalReached) break
  }
  return { won: sim.goalReached, frames, beatFrames }
}
