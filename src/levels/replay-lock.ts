import { createSim, stepSim, type SimInput, type SimRules } from '../game/sim.ts'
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
 * which the player first reached each declared section bound.
 *
 * The recorder and the golden-replay tests both go through here, so a divergence is measured the
 * same way it was recorded. Without it a broken replay could only be reported against the level's
 * final frame; with it the failure names the section it happened in.
 */
export function replayLocked(
  map: TileMap,
  inputs: readonly SimInput[],
  sectionBounds: readonly number[],
  rules: SimRules = {},
): ReplayLock {
  const sim = createSim(map, undefined, rules)
  const crossed: (number | null)[] = sectionBounds.map(() => null)
  for (const input of inputs) {
    stepSim(sim, input)
    for (let index = 0; index < sectionBounds.length; index++) {
      if (crossed[index] === null && sim.player.x >= sectionBounds[index]) {
        crossed[index] = sim.frames
      }
    }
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
