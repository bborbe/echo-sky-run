// The phase-2 piston-jam intro: the room that teaches the jam before it is lethal.
//
// Phase 2 asks the player to hold an Echo above a piston's head so the rod stops at the Echo's
// underside, then jump off the jammed piston. Teaching that inside a live phase would kill a player
// who has not learned it yet, so the arena opens with this stage: one piston, no Chaser-Bots, no
// shockwave, nothing that can hurt. The jam is the engine's own — `pistonStopUnder` is the function
// `updatePistonStops` calls every step — so the intro and phase 2 are one implementation, not two.
//
// The stage ends the first time the rod is actually held, or after `BARON_INTRO_MAX_F` frames so a
// player who never tries it is not trapped. It never re-runs: a death in phase 2 returns to phase 2.

import {
  createPiston,
  pistonStopUnder,
  PISTON_EXTEND_PX,
  PISTON_H,
  type Prop,
} from '../game/props.ts'
import { BARON_ARENA_ORIGIN, BARON_FLOOR_Y } from './baron.ts'

/** The intro room's width, the same 256 px the phases use. */
export const BARON_INTRO_ARENA_WIDTH = 256
/** The one piston the intro places, centred so the player walks into it. */
export const BARON_INTRO_PISTON_X = 112
/** The room's ceiling in frames: long enough to learn the jam, short enough not to trap a player. */
export const BARON_INTRO_MAX_F = 600

export interface BaronIntro {
  /** The rod the player jams. A real `Prop`, so its stroke is the engine's, not a copy. */
  readonly piston: Prop
  /** Frames the intro has run. */
  frames: number
  /** True once the rod has actually been held: the teach happened, not just the room. */
  jamShown: boolean
  /** True once the stage is over, by the jam or by the frame ceiling. */
  done: boolean
}

export function createBaronIntro(): BaronIntro {
  return {
    // Origin-shifted like the arena, so the intro's rod and phase 2's rods share one frame.
    piston: createPiston(BARON_ARENA_ORIGIN + BARON_INTRO_PISTON_X, BARON_FLOOR_Y - PISTON_H, 0),
    frames: 0,
    jamShown: false,
    done: false,
  }
}

/**
 * Advance the intro one fixed step. The rod's stop is narrowed by any Echo above it through the same
 * helper the level sim uses, so holding an Echo over the head visibly stops the stroke and releasing
 * it lets the rod rise again on the next frame.
 */
export function stepBaronIntro(
  intro: BaronIntro,
  echoes: readonly { readonly x: number; readonly y: number; readonly w: number; readonly h: number }[],
): void {
  if (intro.done) return
  intro.frames += 1
  const stop = pistonStopUnder(intro.piston, echoes)
  intro.piston.stop = stop
  // The teach is the narrowing itself: an Echo above the head pulled the rod's stop below its full
  // stroke. A rod merely resting at the bottom of its own cycle is not a jam.
  if (stop < PISTON_EXTEND_PX) {
    intro.jamShown = true
    intro.done = true
    return
  }
  if (intro.frames >= BARON_INTRO_MAX_F) intro.done = true
}

/**
 * How many hazards the intro can place: always zero. The room has no shockwave, no dive and no bot,
 * so the "cannot kill the player" half of the criterion is structural rather than a tuned value.
 */
export function baronIntroHazardCount(): number {
  return 0
}
