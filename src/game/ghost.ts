import type { TileMap } from '../physics/tilemap.ts'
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
export function buildGhostTrace(map: TileMap, inputs: readonly SimInput[], rules: SimRules): GhostTrace {
  const sim = createSim(map, undefined, rules)
  const frames: GhostFrame[] = []
  for (const input of inputs) {
    stepSim(sim, input)
    frames.push({ x: sim.player.x, y: sim.player.y, facing: sim.player.vx < 0 ? -1 : 1 })
  }
  return { frames }
}

/**
 * The frame a ghost draws at `frame`: clamped to the trace's last frame once it has finished, so a
 * ghost that reached the goal before the live run holds that frame instead of vanishing. Null only
 * for an empty trace.
 */
export function ghostFrameAt(trace: GhostTrace, frame: number): GhostFrame | null {
  if (trace.frames.length === 0) return null
  return trace.frames[Math.min(Math.max(frame, 0), trace.frames.length - 1)]
}
