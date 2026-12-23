// The fall of FISTS after the sixth hit: his fists drop off, he looks at one empty sleeve and at the
// other, winds down like a clock, sinks, and the hat falls over his face. Presentation only: the fight is
// won and nothing hurts any more. Everything follows from the frame of the fall alone.

import { FISTS_CROUCH_DY, FISTS_LYING_DY, FISTS_POSE } from './fists-pose.ts'

/** He lies there with the crosses, then comes up on his knees, then stands. */
export const FISTS_FALL_KNEEL_F = 16
export const FISTS_FALL_STAND_F = 26
/** The fists come off, and the frame they hit the floor. */
export const FISTS_FALL_DROP_F = 36
export const FISTS_FALL_LAND_F = 46
/** He looks at his left sleeve, then at the right one. */
export const FISTS_FALL_LEFT_F = 58
export const FISTS_FALL_RIGHT_F = 92
/** The spring runs out: the key slows from here to a stop when he sinks. */
export const FISTS_FALL_WIND_F = 126
export const FISTS_FALL_ASLEEP_F = 158
export const FISTS_FALL_SINK_F = 170
/** The hat slides down, and the frame it sits over his face. */
export const FISTS_FALL_HAT_F = 184
export const FISTS_FALL_HAT_ON_F = 192
/** The whole fall; the results come after it. */
export const FISTS_ENDING_F = 236
/** A key pressed sooner than this belongs to the winning jump and shortens nothing. */
export const FISTS_FALL_KEY_F = 20

/** How far the hat falls: the brim comes down to his moustache. */
const HAT_FALL_PX = 14

/** One frame of the fall. */
export interface FistsFall {
  /** The frame of `fists-body` and how far hat and lamp are from their standing place. */
  frame: number
  headDy: number
  /** The frame of `fists-tail`, -1 without one. */
  tail: number
  /** How high over their resting place the fists are, and whether they still hang on the arms. */
  fistsUp: number
  armed: boolean
  /** Where each empty sleeve ends, from its shoulder: down, or held up to be looked at. */
  leftX: number
  leftY: number
  rightX: number
  rightY: number
  /** How fast the key still turns, 1 to 0. */
  key: number
}

export function createFistsFall(): FistsFall {
  return { frame: 0, headDy: 0, tail: -1, fistsUp: 0, armed: true, leftX: 0, leftY: 0, rightX: 0, rightY: 0, key: 1 }
}

/** Height of a thing that fell from `from` px, `t` frames ago, over the floor: it lands and hops once. */
function dropped(from: number, t: number, landAt: number): number {
  if (t < 0) return from
  if (t < landAt) return Math.round(from * (1 - (t / landAt) ** 2))
  const hop = t - landAt
  return hop < 10 ? Math.round((hop * (10 - hop)) / 5) : 0
}

export function fistsFall(f: number, out: FistsFall): void {
  out.tail = -1
  out.headDy = 0
  if (f < FISTS_FALL_KNEEL_F) {
    out.frame = FISTS_POSE.lyingHit
    out.headDy = FISTS_LYING_DY
    out.tail = 2
  } else if (f < FISTS_FALL_STAND_F) {
    out.frame = FISTS_POSE.crouchDazed
    out.headDy = FISTS_CROUCH_DY
  } else if (f < FISTS_FALL_DROP_F) out.frame = FISTS_POSE.dazed
  else if (f < FISTS_FALL_LEFT_F) out.frame = FISTS_POSE.shock
  else if (f < FISTS_FALL_RIGHT_F) out.frame = FISTS_POSE.lookLeft
  else if (f < FISTS_FALL_WIND_F) out.frame = FISTS_POSE.lookRight
  else if (f < FISTS_FALL_ASLEEP_F) out.frame = FISTS_POSE.normal
  else if (f < FISTS_FALL_SINK_F) out.frame = FISTS_POSE.asleep
  else {
    out.frame = FISTS_POSE.crouchAsleep
    out.headDy = FISTS_CROUCH_DY
  }
  if (f >= FISTS_FALL_HAT_F) {
    const t = Math.min(1, (f - FISTS_FALL_HAT_F) / (FISTS_FALL_HAT_ON_F - FISTS_FALL_HAT_F))
    out.headDy += Math.round(HAT_FALL_PX * t * t)
  }
  // The arms lift the fists with him as he stands up, and there they come off.
  const lift = Math.max(0, Math.min(1, (f - FISTS_FALL_KNEEL_F) / (FISTS_FALL_STAND_F - FISTS_FALL_KNEEL_F)))
  out.fistsUp = f < FISTS_FALL_DROP_F ? Math.round(14 * lift) : dropped(14, f - FISTS_FALL_DROP_F, FISTS_FALL_LAND_F - FISTS_FALL_DROP_F)
  out.armed = f < FISTS_FALL_DROP_F
  const left = f >= FISTS_FALL_LEFT_F && f < FISTS_FALL_RIGHT_F
  const right = f >= FISTS_FALL_RIGHT_F && f < FISTS_FALL_WIND_F
  out.leftX = left ? -20 : -5
  out.leftY = left ? 2 : 20
  out.rightX = right ? 20 : 5
  out.rightY = right ? 2 : 20
  out.key = f < FISTS_FALL_WIND_F ? 0.6 : Math.max(0, 0.6 * (1 - (f - FISTS_FALL_WIND_F) / (FISTS_FALL_SINK_F - FISTS_FALL_WIND_F)))
}

/** The sound that belongs to a frame of the fall, or null. */
export function fistsFallCue(f: number): 'fists-drop' | 'fists-defeat' | 'fists-hat-fall' | null {
  if (f === FISTS_FALL_LAND_F) return 'fists-drop'
  if (f === FISTS_FALL_WIND_F) return 'fists-defeat'
  if (f === FISTS_FALL_HAT_ON_F) return 'fists-hat-fall'
  return null
}

/** Where a pressed key takes the fall: on to the falling hat, or, that far already, to its end. */
export function fistsFallSkip(f: number): number {
  if (f < FISTS_FALL_KEY_F) return f
  return f < FISTS_FALL_HAT_F ? FISTS_FALL_HAT_F : FISTS_ENDING_F
}
