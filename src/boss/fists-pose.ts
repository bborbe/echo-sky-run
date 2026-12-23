// How FISTS holds himself: which picture of him belongs to a frame of the fight. Presentation only — it
// reads the rules (`fists.ts`) and never writes them, so every pose follows from the state alone.
//
// The rules know three boxes of him: standing (56 × 95), charging (56 × 40) and lying (56 × 45), and they
// change from one to the next within a frame. The poses are drawn inside the box of their moment; between
// two boxes a crouch or a bounce of a few frames makes the change believable without moving a box.

import type { FistsPhase, FistsState } from './fists.ts'
import { FISTS_CHARGE_W, FISTS_OPEN_ANNOUNCE_F, FISTS_OPEN_CLOCK_F } from './fists.ts'

/** The poses of `fists-body`, by frame. The first three are round 1's. */
export const FISTS_POSE = {
  normal: 0,
  attack: 1,
  hit: 2,
  shock: 3,
  dazed: 4,
  lean: 5,
  crouch: 6,
  crouchDazed: 7,
  ramA: 8,
  ramB: 9,
  lying: 10,
  lyingHit: 11,
  walkA: 12,
  walkB: 13,
  lookLeft: 14,
  lookRight: 15,
  asleep: 16,
  leanStamp: 17,
  crouchAsleep: 18,
} as const

/** Where the head is in a pose, from its place on the standing body (facing left). */
export const FISTS_LEAN_DX = -5
export const FISTS_LEAN_DY = 7
export const FISTS_CROUCH_DY = 26
export const FISTS_LYING_DY = 50
/** With less floor than this between the clap's middle and a wall there is no way out on that side. */
export const FISTS_AWAY_ROOM_PX = 84
/** On the plate: where a round's pair of lamps begins with its frame, and the two lamps from there. */
export const FISTS_PLATE_PAIR_X = [25, 58, 91] as const
export const FISTS_PLATE_SLOT_DX = [5, 17] as const
/** What of him reaches out behind his box: its last row on the floor, from `FISTS_TAIL_DX` behind his middle. */
export const FISTS_TAIL_W = 60
export const FISTS_TAIL_H = 56
export const FISTS_TAIL_DX = 10

/** The last frames of an opening, in which the fists tremble: it is about to end. */
export const FISTS_RUNNING_OUT_F = 60
/** Frames before the charge in which he goes down on his knees for the start. */
export const FISTS_CROUCH_F = 12
/** Frames he stays pressed against the wall he ran into before he shakes himself. */
export const FISTS_PRESSED_F = 6
/** How far over the floor he is drawn on the first frames after he tripped: he falls and bounces once. Not under reduced motion. */
export const FISTS_TRIP_DY = [-10, -7, -3, 0, -2, -3, -2, 0] as const
/** Getting up: frames he still lies there after a hit, and the frame he stands from. */
export const FISTS_RISE_LIE_F = 6
export const FISTS_RISE_STAND_F = 14
/** Frames the angry change into a new round shows: steam, the key spinning, the plate's frame moving. */
export const FISTS_CHANGE_F = 84
/** Within them: from when the steam blows, and the frames the plate's frame moves in. */
export const FISTS_CHANGE_STEAM_F = 18
export const FISTS_CHANGE_FRAME_FROM = 12
export const FISTS_CHANGE_FRAME_F = 24

/** The frames of the charge's announcement on which he stamps, closer and closer. */
export const FISTS_STAMP_F = [2, 22, 38, 51, 61, 69] as const
/** Frames from one step to the next while he runs. */
export const FISTS_RUN_STEP_F = 5
const WALK_STEP_F = 6

export type FistsLow = 'no' | 'ram' | 'lying'

/** Everything a frame's picture needs to know about how he holds himself. Mutated in place. */
export interface FistsPose {
  /** The frame of `fists-body`, and whether it is mirrored. */
  frame: number
  flip: boolean
  /** How far the whole of him is drawn off his rule place. */
  dx: number
  dy: number
  /** Where hat and lamp are, from their standing place; `hat` is false where the pose carries its own. */
  headDx: number
  headDy: number
  hat: boolean
  /** The frame of `fists-tail`, -1 without one, and which way he faces: -1 left, 1 right. */
  tail: number
  facing: -1 | 1
  low: FistsLow
  /** Where the arms start: how far beside his middle (mirrored for the other arm) and over the floor. */
  shoulderDx: number
  shoulderUp: number
}

export function createFistsPose(): FistsPose {
  return { frame: 0, flip: false, dx: 0, dy: 0, headDx: 0, headDy: 0, hat: true, tail: -1, facing: -1, low: 'no', shoulderDx: 24, shoulderUp: 48 }
}

/** What the pose needs beyond the rules' state. */
export interface PoseShow {
  /** Frames since the last hit while its pose is up, else -1. */
  readonly hitAge: number
  /** Frames since he began to get up from lying, else -1. */
  readonly riseAge: number
  /** Frames since the change to this round, else -1. */
  readonly changeAge: number
}

function attacking(phase: FistsPhase): boolean {
  return (
    phase === 'announce' || phase === 'slam' || phase === 'floor' || phase === 'clap-announce' ||
    phase === 'clap-close' || phase === 'clap-after' || phase === 'charge-announce' || phase === 'charge'
  )
}

/** A small shake to and fro, two px each way, still under reduced motion. */
export function fistsShake(frame: number, reducedMotion: boolean): number {
  return reducedMotion ? 0 : frame % 6 < 3 ? 2 : -2
}

/** True on the frames of the charge's announcement right after a stamp: the foot is still up before it. */
function footUp(stageFrame: number): boolean {
  for (const f of FISTS_STAMP_F) if (stageFrame < f && stageFrame >= f - 5) return true
  return false
}

/** The shoulders of a pose, from how low he is and how far his head has sunk. */
export function fistsShoulders(out: FistsPose): void {
  const crouched = out.low === 'no' && out.headDy >= FISTS_CROUCH_DY
  out.shoulderDx = out.low === 'ram' ? 20 : out.low === 'lying' ? 19 : crouched ? 17 : 24
  out.shoulderUp = out.low === 'ram' ? 26 : out.low === 'lying' ? 14 : crouched ? 22 : 48
}

function stand(out: FistsPose, frame: number): void {
  out.frame = frame
}

function crouch(out: FistsPose, frame: number): void {
  out.frame = frame
  out.headDy = FISTS_CROUCH_DY
  fistsShoulders(out)
}

function lie(out: FistsPose, frame: number, tail: number): void {
  out.frame = frame
  out.headDy = FISTS_LYING_DY
  out.tail = tail
  out.low = 'lying'
  fistsShoulders(out)
}

function ram(out: FistsPose, step: number): void {
  out.frame = step === 0 ? FISTS_POSE.ramA : FISTS_POSE.ramB
  out.tail = step
  out.hat = false
  out.low = 'ram'
  fistsShoulders(out)
}

/** Write how he holds himself this frame into `out`. */
export function fistsPose(state: FistsState, phase: FistsPhase, show: PoseShow, reducedMotion: boolean, out: FistsPose): void {
  out.dx = 0
  out.dy = 0
  out.headDx = 0
  out.headDy = 0
  out.hat = true
  out.tail = -1
  out.low = 'no'
  fistsShoulders(out)
  // He keeps facing the way he ran until he stands in the middle again.
  if (state.chargeDir !== 0) out.facing = state.chargeDir
  const f = state.stageFrame
  const hit = show.hitAge >= 0
  if (state.round === 3 && phase === 'charge-announce') {
    if (f >= FISTS_OPEN_ANNOUNCE_F - FISTS_CROUCH_F) crouch(out, FISTS_POSE.crouch)
    else {
      stand(out, !reducedMotion && footUp(f) ? FISTS_POSE.leanStamp : FISTS_POSE.lean)
      out.headDx = -out.facing * FISTS_LEAN_DX
      out.headDy = FISTS_LEAN_DY
    }
  } else if (state.round === 3 && phase === 'charge') ram(out, reducedMotion ? 0 : Math.floor(f / FISTS_RUN_STEP_F) & 1)
  else if (state.round === 3 && phase === 'crash') {
    if (f < FISTS_PRESSED_F) ram(out, 1)
    else {
      stand(out, FISTS_POSE.dazed)
      out.dx = fistsShake(f, reducedMotion)
    }
  } else if (state.round === 3 && phase === 'lying') {
    const kick = !reducedMotion && f >= FISTS_OPEN_CLOCK_F - FISTS_RUNNING_OUT_F && (f >> 2) % 2 === 0
    lie(out, state.hp <= 0 || hit ? FISTS_POSE.lyingHit : FISTS_POSE.lying, kick ? 3 : 2)
    if (!reducedMotion && f < FISTS_TRIP_DY.length) out.dy = FISTS_TRIP_DY[f]
  } else if (state.round === 3 && phase === 'getup') {
    if (show.riseAge >= 0 && show.riseAge < FISTS_RISE_LIE_F && hit) lie(out, FISTS_POSE.lyingHit, 2)
    else if (show.riseAge >= 0 && show.riseAge < FISTS_RISE_STAND_F) crouch(out, FISTS_POSE.crouchDazed)
    else stand(out, reducedMotion ? FISTS_POSE.attack : Math.floor(f / WALK_STEP_F) % 2 === 0 ? FISTS_POSE.walkA : FISTS_POSE.walkB)
  } else if (hit) stand(out, FISTS_POSE.hit)
  else if (phase === 'miss') {
    stand(out, FISTS_POSE.dazed)
    out.dx = fistsShake(f, reducedMotion)
  } else if (phase === 'pull' || phase === 'stuck' || (phase === 'clap-after' && state.echoCaught !== null)) stand(out, FISTS_POSE.shock)
  else stand(out, attacking(phase) || phase === 'loose' || show.changeAge >= 0 ? FISTS_POSE.attack : FISTS_POSE.normal)
  out.flip = out.facing > 0 && (out.low !== 'no' || out.frame === FISTS_POSE.lean || out.frame === FISTS_POSE.leanStamp)
}

/** How far behind his middle the two fists swing while he runs, and how high their tops are over the floor. */
export const FISTS_TRAIL_NEAR_PX = FISTS_CHARGE_W / 2 + 36
export const FISTS_TRAIL_FAR_PX = FISTS_CHARGE_W / 2 + 60
export const FISTS_TRAIL_NEAR_UP = 38
export const FISTS_TRAIL_FAR_UP = 60
