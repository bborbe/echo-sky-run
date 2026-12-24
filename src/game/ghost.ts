import type { TileMap } from '../physics/tilemap.ts'
import { NO_ASSISTS, type Assists } from './assists.ts'
import type { SimInput, SimRules } from './sim.ts'
import { createSim, stepSim } from './sim.ts'

/** One frame of a ghost run: where the runner was, and which way it faced. */
export interface GhostFrame {
  readonly x: number
  readonly y: number
  readonly facing: -1 | 1
}

/** A recorded run sampled per frame, ready to be drawn beside a live attempt. */
export interface GhostTrace {
  readonly frames: readonly GhostFrame[]
  /**
   * The runner's position before its first input, when the trace is exact from tick 0. A trace
   * without it keeps the original indexing: frame 0 is the first recorded step.
   */
  readonly spawn?: GhostFrame
  /** The frame the replayed inputs reached the flag, when the builder was asked to record it. */
  readonly goalFrames?: number
}

/** What a ghost trace may need beyond the inputs: the live sim's assists, and the run's start/end. */
export interface GhostTraceOptions {
  /** The assists the live run used, so an assisted run replays under the same rules. */
  readonly assists?: Assists
  /** Record the pre-input spawn frame, for a trace that must line up with the live sim at tick 0. */
  readonly spawn?: boolean
  /** Record the frame the replay reached the flag, for a trace that must prove it finished. */
  readonly goalFrames?: boolean
}

/**
 * Build a ghost trace by replaying a recorded input stream through the simulation's own step
 * function.
 *
 * The trace is a projection of the inputs, never the other way round — feed a different stream and
 * the trace moves with it. That is the property that keeps "the ghost is your recorded run" true
 * instead of it being a stored position table that merely looks like one.
 *
 * `rules` are the level's own (`simRulesFor`): a run on a momentum Echo or with the Echo Goggles replays
 * only in a sim that has them.
 *
 * The trace is built once, off the frame loop: a sampler that allocated per frame would fail the
 * structural budget in `src/game/alloc.test.ts`.
 */
export function buildGhostTrace(
  map: TileMap,
  inputs: readonly SimInput[],
  rules: SimRules,
  options: GhostTraceOptions = {},
): GhostTrace {
  const sim = createSim(map, options.assists ?? NO_ASSISTS, rules)
  const spawn: GhostFrame | undefined =
    options.spawn === true ? { x: sim.player.x, y: sim.player.y, facing: sim.player.vx < 0 ? -1 : 1 } : undefined
  const frames: GhostFrame[] = []
  for (const input of inputs) {
    stepSim(sim, input)
    frames.push({ x: sim.player.x, y: sim.player.y, facing: sim.player.vx < 0 ? -1 : 1 })
  }
  return {
    frames,
    ...(spawn === undefined ? {} : { spawn }),
    ...(options.goalFrames === true && sim.goalReached ? { goalFrames: sim.frames } : {}),
  }
}

/**
 * The index into `trace.frames` for `frame`, or -1 while the ghost stands on its spawn frame. A
 * trace with a spawn is tick-exact (tick 0 is the spawn); a trace without one keeps the original
 * indexing, where frame 0 is the first recorded step.
 */
export function ghostFrameIndexAt(trace: GhostTrace, frame: number): number {
  if (trace.frames.length === 0) return -1
  if (trace.spawn !== undefined) return Math.min(Math.max(frame - 1, -1), trace.frames.length - 1)
  return Math.min(Math.max(frame, 0), trace.frames.length - 1)
}

/**
 * The frame a ghost draws at `frame`: the spawn while it is still at the start, then each step's
 * frame, clamped to the last frame once it has finished so a ghost that reached the goal before the
 * live run holds that frame instead of vanishing. Null only for an empty trace.
 */
export function ghostFrameAt(trace: GhostTrace, frame: number): GhostFrame | null {
  if (trace.frames.length === 0) return null
  if (trace.spawn !== undefined && frame <= 0) return trace.spawn
  return trace.frames[ghostFrameIndexAt(trace, frame)]
}
