import type { SimInput } from '../game/sim.ts'
import { createSim, stepSim } from '../game/sim.ts'
import type { TileMap } from '../physics/tilemap.ts'
import { encodeInputs } from './replay-format.ts'

/** The state a recorded run finished in — every field a physics change would move. */
export interface RecordedFinish {
  readonly x: number
  readonly y: number
  readonly vx: number
  readonly vy: number
  readonly score: number
  readonly deaths: number
}

/**
 * A recorded run: the input stream that produced it, how many frames it took, and the exact state
 * on the frame the flag was touched. This is the shape `level1-1.replay.ts` is frozen as, so a
 * recorder that produces it is what makes the fixture regenerable.
 */
export interface RecordedRun {
  /** Per-frame input, RLE-encoded as `<count>x<code>` runs. */
  readonly inputs: string
  /** Frames the run took to touch the flag. */
  readonly frames: number
  /** The exact state on the frame the flag was touched. */
  readonly finish: RecordedFinish
}

/**
 * Record a run by driving the simulation's own step function with a per-frame input plan.
 *
 * It reads nothing back from a fixture: the inputs go in, the finish comes out of the physics. That
 * is the property that makes it a recorder rather than a copy — a run it cannot reproduce is a run
 * the simulation no longer plays, which is exactly what the golden replay exists to catch.
 */
export function recordRun(map: TileMap, inputs: readonly SimInput[]): RecordedRun {
  const sim = createSim(map)
  for (const input of inputs) stepSim(sim, input)
  return {
    inputs: encodeInputs(inputs),
    frames: sim.frames,
    finish: {
      x: sim.player.x,
      y: sim.player.y,
      vx: sim.player.vx,
      vy: sim.player.vy,
      score: sim.score,
      deaths: sim.deaths,
    },
  }
}
