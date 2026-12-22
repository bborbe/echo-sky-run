import { createSim, stepSim, type SimInput } from '../game/sim.ts'
import { crossedBoundaries } from '../game/splits.ts'
import type { TileMap } from '../physics/tilemap.ts'
import type { RecordedFinish, RecordedSection } from './record.ts'

/** What a replayed run reports: its length, its final state, and where it crossed each section bound. */
export interface ReplayLock {
  readonly frames: number
  readonly finish: RecordedFinish
  readonly sections: readonly RecordedSection[]
}

/**
 * Replay a recorded input stream through the simulation's own step function and report the frame at
 * which the player first crossed each declared section bound, left to right, as the results screen's
 * splits do.
 *
 * The recorder and the golden-replay tests both go through here, so a divergence is measured the
 * same way it was recorded. Without it a broken replay could only be reported against the level's
 * final frame; with it the failure names the section it happened in.
 */
export function replayLocked(
  map: TileMap,
  inputs: readonly SimInput[],
  sectionBounds: readonly number[],
): ReplayLock {
  const sim = createSim(map)
  const crossed: (number | null)[] = sectionBounds.map(() => null)
  let fromX = sim.player.x
  for (const input of inputs) {
    stepSim(sim, input)
    for (const index of crossedBoundaries(sectionBounds, fromX, sim.player.x)) crossed[index] ??= sim.frames
    fromX = sim.player.x
  }
  return {
    frames: sim.frames,
    finish: {
      x: sim.player.x,
      y: sim.player.y,
      vx: sim.player.vx,
      vy: sim.player.vy,
      score: sim.score,
      deaths: sim.deaths,
    },
    sections: sectionBounds.map((bound, index) => ({ index, bound, frame: crossed[index] })),
  }
}
