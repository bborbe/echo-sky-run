// The fall of FISTS after the sixth hit, which is also the win: his fists drop off, he looks at one empty
// sleeve and at the other, and then his works go off. The lamp pops from the hat, springs, gears and stars
// burst out of him, the plate's lamps go out in a row and Pip cheers. Empty he winds down like a clock, sinks,
// and the hat falls over his face. Presentation only: the fight is won and nothing hurts any more. Everything
// follows from the frame of the fall alone; under reduced motion what flies is a still picture, twice.

import { TILE } from '../physics/constants.ts'
import type { PlayerInput } from '../physics/player.ts'
import { FISTS_CENTER_X, FISTS_FLOOR_Y, FISTS_LAMP_H, FISTS_LAMP_TOP_PX, FISTS_ROOM_LEFT, FISTS_ROOM_RIGHT } from './fists.ts'
import { FISTS_CROUCH_DY, FISTS_LYING_DY, FISTS_POSE } from './fists-pose.ts'

/** He lies there with the crosses, then comes up on his knees, then stands. */
export const FISTS_FALL_KNEEL_F = 14
export const FISTS_FALL_STAND_F = 24
/** The fists come off, and the frame they hit the floor. */
export const FISTS_FALL_DROP_F = 34
export const FISTS_FALL_LAND_F = 44
/** He looks at his left sleeve, then at the right one, then something rumbles in him. */
export const FISTS_FALL_LEFT_F = 54
export const FISTS_FALL_RIGHT_F = 76
export const FISTS_FALL_RUMBLE_F = 96
/** His works go off, and the frame his head spins from. */
export const FISTS_FALL_BURST_F = 108
export const FISTS_FALL_DAZED_F = 138
/** The spring runs out: the key slows from here to a stop when he sinks. */
export const FISTS_FALL_WIND_F = 176
export const FISTS_FALL_ASLEEP_F = 200
export const FISTS_FALL_SINK_F = 212
/** The hat slides down, and the frame it sits over his face. */
export const FISTS_FALL_HAT_F = 224
export const FISTS_FALL_HAT_ON_F = 232
/** The whole fall; the results come after it. */
export const FISTS_ENDING_F = 288
/** A key pressed sooner than this, or this soon after the burst, belongs to the one before and shortens nothing. */
export const FISTS_FALL_KEY_F = 20

/** The six lamps of the plate come on with the burst and go out one after the other: the first, and the step. */
export const FISTS_FALL_OUT_F = FISTS_FALL_BURST_F + 12
export const FISTS_FALL_OUT_EVERY_F = 9

/** How far the hat falls: the brim comes down to his moustache. */
const HAT_FALL_PX = 14
/** The hat hops when the lamp pops off it. */
const HAT_HOP_F = 16
const HAT_HOP_PX = 12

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
  /** How fast the key still turns. */
  key: number
  /** He shakes: something in him is about to go off. */
  rumbles: boolean
  /** How far the hat is over his head, and frames since his works went off, -1 before. */
  hatUp: number
  burst: number
  /** The plate's lamps that are lit again, counted from the right. */
  lamps: number
}

export function createFistsFall(): FistsFall {
  return {
    frame: 0, headDy: 0, tail: -1, fistsUp: 0, armed: true, leftX: 0, leftY: 0, rightX: 0, rightY: 0, key: 1,
    rumbles: false, hatUp: 0, burst: -1, lamps: 0,
  }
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
  else if (f < FISTS_FALL_RUMBLE_F) out.frame = FISTS_POSE.lookRight
  else if (f < FISTS_FALL_DAZED_F) out.frame = FISTS_POSE.shock
  else if (f < FISTS_FALL_WIND_F) out.frame = FISTS_POSE.dazed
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
  // With the burst both sleeves fly up.
  const both = f >= FISTS_FALL_BURST_F && f < FISTS_FALL_DAZED_F
  const left = both || (f >= FISTS_FALL_LEFT_F && f < FISTS_FALL_RIGHT_F)
  const right = both || (f >= FISTS_FALL_RIGHT_F && f < FISTS_FALL_RUMBLE_F)
  out.leftX = left ? -20 : -5
  out.leftY = both ? -8 : left ? 2 : 20
  out.rightX = right ? 20 : 5
  out.rightY = both ? -8 : right ? 2 : 20
  out.key =
    f < FISTS_FALL_BURST_F ? 0.6
    : f < FISTS_FALL_WIND_F ? 2
    : Math.max(0, 0.6 * (1 - (f - FISTS_FALL_WIND_F) / (FISTS_FALL_SINK_F - FISTS_FALL_WIND_F)))
  out.rumbles = f >= FISTS_FALL_RUMBLE_F && f < FISTS_FALL_BURST_F
  out.burst = f < FISTS_FALL_BURST_F ? -1 : f - FISTS_FALL_BURST_F
  const hop = out.burst / HAT_HOP_F
  out.hatUp = out.burst >= 0 && hop < 1 ? Math.round(4 * HAT_HOP_PX * hop * (1 - hop)) : 0
  out.lamps = out.burst < 0 ? 0 : Math.max(0, Math.min(6, 6 - Math.ceil((f + 1 - FISTS_FALL_OUT_F) / FISTS_FALL_OUT_EVERY_F)))
}

/** The sound that belongs to a frame of the fall, or null. */
export function fistsFallCue(f: number): 'fists-drop' | 'fists-win' | 'fists-defeat' | 'fists-hat-fall' | null {
  if (f === FISTS_FALL_LAND_F) return 'fists-drop'
  if (f === FISTS_FALL_BURST_F) return 'fists-win'
  if (f === FISTS_FALL_WIND_F) return 'fists-defeat'
  if (f === FISTS_FALL_HAT_ON_F) return 'fists-hat-fall'
  return null
}

/** Where a pressed key takes the fall: on to the burst, or, that seen, to its end. */
export function fistsFallSkip(f: number): number {
  if (f < FISTS_FALL_KEY_F) return f
  if (f < FISTS_FALL_BURST_F) return FISTS_FALL_BURST_F
  return f < FISTS_FALL_BURST_F + FISTS_FALL_KEY_F ? f : FISTS_ENDING_F
}

// --- What flies out of him -------------------------------------------------------------------------

/** One part: its picture, its size, and its speed sideways and upwards when it goes. */
export interface FistsPart {
  readonly name: 'fists-spring' | 'fists-gear' | 'fists-star'
  readonly w: number
  readonly h: number
  readonly vx: number
  readonly up: number
}
function part(name: FistsPart['name'], w: number, h: number, vx: number, up: number): FistsPart {
  return { name, w, h, vx, up }
}
export const FISTS_PARTS: readonly FistsPart[] = [
  part('fists-spring', 9, 13, -1.9, 4.2),
  part('fists-spring', 9, 13, 0.7, 5.2),
  part('fists-spring', 9, 13, 2.5, 3.4),
  part('fists-gear', 13, 13, -2.7, 3.1),
  part('fists-gear', 13, 13, -0.9, 4.8),
  part('fists-gear', 13, 13, 1.5, 4.5),
  part('fists-gear', 13, 13, 3.1, 2.6),
  part('fists-star', 9, 9, -3.2, 4.4),
  part('fists-star', 9, 9, -1.5, 5.6),
  part('fists-star', 9, 9, 0.1, 6),
  part('fists-star', 9, 9, 1.9, 5.5),
  part('fists-star', 9, 9, 3.3, 4.2),
]
/** They come out of his collar, this high over the floor. */
const PARTS_FROM_PX = 60
/** The lamp's own way: up off the hat and down beside him. */
const LAMP_UP = 4.6
const LAMP_VX = 1.45
const GRAVITY = 0.22
/** Of the speed it lands with a part keeps this much for its one hop, and slows to this sideways. */
const HOP = 0.36
/** Under reduced motion the parts hang in the air as they are after this many frames, then lie where they fell. */
const STILL_AT_F = 20
const AT_REST = 10_000

/** Where a flying thing is: the corner of its picture, and whether it lies still by now. */
export interface FistsFlight {
  x: number
  y: number
  rests: boolean
}

/** The time a frame of the burst stands for: its own, or one of the two still pictures. */
export function fistsBurstTime(burst: number, reducedMotion: boolean): number {
  if (!reducedMotion) return burst
  return burst < FISTS_FALL_WIND_F - FISTS_FALL_BURST_F ? STILL_AT_F : AT_REST
}

/** `t` frames on its way from `from` px over the floor above `x`: down, one hop, still. The walls turn it round. */
function fly(t: number, x: number, from: number, vx: number, up: number, w: number, h: number, out: FistsFlight): void {
  const landing = Math.sqrt(up * up + 2 * GRAVITY * from)
  const down = (up + landing) / GRAVITY
  const hop = landing * HOP
  const still = down + (2 * hop) / GRAVITY
  const s = t - down
  const high = t < down ? from + up * t - (GRAVITY * t * t) / 2 : t < still ? hop * s - (GRAVITY * s * s) / 2 : 0
  const min = FISTS_ROOM_LEFT + w / 2
  const max = FISTS_ROOM_RIGHT - w / 2
  let at = x + vx * (Math.min(t, down) + HOP * Math.max(0, Math.min(t, still) - down))
  if (at < min) at = 2 * min - at
  if (at > max) at = 2 * max - at
  out.x = Math.round(at - w / 2)
  out.y = Math.round(FISTS_FLOOR_Y - high - h)
  out.rests = t >= still
}

/** Part `p`, `t` frames after it left the Baron at `bossX`. */
export function fistsPartAt(p: FistsPart, t: number, bossX: number, out: FistsFlight): void {
  fly(t, bossX, PARTS_FROM_PX, p.vx, p.up, p.w, p.h, out)
}

/** The side of the Baron with more of the room: there Pip stands to look on, and the lamp goes to the other. */
export function fistsWinnerSide(bossX: number): -1 | 1 {
  return bossX < FISTS_CENTER_X ? 1 : -1
}

/** The lamp, `t` frames after it popped off the hat. */
export function fistsLampAt(t: number, bossX: number, w: number, out: FistsFlight): void {
  fly(t, bossX, FISTS_LAMP_TOP_PX - FISTS_LAMP_H, -fistsWinnerSide(bossX) * LAMP_VX, LAMP_UP, w, FISTS_LAMP_H, out)
}

// --- Pip meanwhile ---------------------------------------------------------------------------------

/** What Pip does while the Baron falls, written in place. */
export interface FistsWinner {
  input: { left: boolean; right: boolean; jump: boolean; jumpPressed: boolean; sprint: boolean } & PlayerInput
  /** Frames left in which he holds the jump of a hop. */
  held: number
  /** The way he looks, and whether he stands there with his arms up (reduced motion: no hopping). */
  look: -1 | 1
  cheers: boolean
}

export function createFistsWinner(): FistsWinner {
  return { input: { left: false, right: false, jump: false, jumpPressed: false, sprint: false }, held: 0, look: 1, cheers: false }
}

/** Beside the Baron, clear of the fists that drop there. */
const WINNER_PX = 5 * TILE + 4
/** From this frame on he steps aside, and the frames he holds the key of a small hop. */
const STEP_ASIDE_F = 10
const CHEER_HOP_F = 7

/** Pip runs out of the way, turns to look, and hops for joy when the Baron goes off, and once more at the hat. */
export function fistsWinner(
  f: number, bossX: number, mid: number, vx: number, grounded: boolean, reducedMotion: boolean, out: FistsWinner,
): void {
  const input = out.input
  input.left = false
  input.right = false
  input.jumpPressed = false
  const to = bossX + fistsWinnerSide(bossX) * WINNER_PX - mid
  const brake = (vx * vx) / 0.18 + 2
  if (f >= STEP_ASIDE_F) {
    if (Math.abs(to) > brake) {
      input.left = to < 0
      input.right = to > 0
    } else if (Math.abs(vx) > 0.1) {
      input.left = vx > 0
      input.right = vx < 0
    }
  }
  const walks = input.left || input.right
  out.look = walks ? (input.left ? -1 : 1) : mid < bossX ? 1 : -1
  const joy = (f >= FISTS_FALL_BURST_F && f < FISTS_FALL_ASLEEP_F) || f >= FISTS_FALL_HAT_ON_F
  out.cheers = joy && reducedMotion && !walks && grounded
  if (joy && !reducedMotion && !walks && grounded && f < FISTS_ENDING_F - 30) input.jumpPressed = true
  out.held = input.jumpPressed ? CHEER_HOP_F : Math.max(0, out.held - 1)
  input.jump = out.held > 0
}
