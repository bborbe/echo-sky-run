// The Clockwork Baron, round 1: FISTS. Pure rules only — no DOM, no clock, no randomness, nothing
// allocated per step — so the same frame number always yields the same fight.
//
// He stands still in the middle of the arena. The lamp on his hat is the only place to hit him: lit
// it is a hit, whether an Echo is alive or not; dark, after a hit, the same landing is a CLANG.
// Everything else on him (torso, head and hat) is a CLONK when fallen into. CLANG and CLONK never
// hurt: Pip is pushed off to the side. Two hits end round 1. His two fists rest on the floor, go up
// one at a time on Pip's side, and slam down on a ring that follows Pip for 24 frames, then stays.

import type { BoxOut } from '../game/props.ts'

// --- Arena geometry, in level px -----------------------------------------------------------------

/** The room's middle; he stands here, and both the ring and the hint are measured from it. */
export const FISTS_CENTER_X = 192
/** The floor's top edge. */
export const FISTS_FLOOR_Y = 192
/** The inner faces of the two walls (cols 0 and 23 of the 24-column arena). */
export const FISTS_ROOM_LEFT = 16
export const FISTS_ROOM_RIGHT = 368

// --- The lamp ------------------------------------------------------------------------------------

/** The lamp's top: 103 px above the floor (level y 89). */
export const FISTS_LAMP_TOP_PX = 103
/** The band's bottom: 95 px above the floor (level y 97). A landing counts from 103 down to 95. */
export const FISTS_LAMP_BOTTOM_PX = 95
export const FISTS_LAMP_TOP_Y = FISTS_FLOOR_Y - FISTS_LAMP_TOP_PX
export const FISTS_LAMP_BOTTOM_Y = FISTS_FLOOR_Y - FISTS_LAMP_BOTTOM_PX
/** His middle must be within this many px of the lamp's middle for a landing to count. */
export const FISTS_LAMP_HALF_W = 20
/** Frames the lamp stays dark after a hit, counted from the hit frame. */
export const FISTS_LAMP_DARK_F = 90
/** The lamp sprite's size, centred on the lamp's middle (x 186..198, y 89..97). */
export const FISTS_LAMP_W = 12
export const FISTS_LAMP_H = 8
export const FISTS_LAMP_X = FISTS_CENTER_X - FISTS_LAMP_W / 2
export const FISTS_LAMP_Y = FISTS_LAMP_TOP_Y

// --- The body ------------------------------------------------------------------------------------

/** Torso: 56 wide, 68 high, standing on the floor. */
export const FISTS_TORSO_W = 56
export const FISTS_TORSO_H = 68
export const FISTS_TORSO_X = FISTS_CENTER_X - FISTS_TORSO_W / 2
export const FISTS_TORSO_Y = FISTS_FLOOR_Y - FISTS_TORSO_H
/** Head and hat: 40 wide, from 68 to 95 above the floor. */
export const FISTS_HEAD_W = 40
export const FISTS_HEAD_BOTTOM_PX = 68
export const FISTS_HEAD_TOP_PX = 95
export const FISTS_HEAD_X = FISTS_CENTER_X - FISTS_HEAD_W / 2
export const FISTS_HEAD_Y = FISTS_FLOOR_Y - FISTS_HEAD_TOP_PX
export const FISTS_HEAD_H = FISTS_HEAD_TOP_PX - FISTS_HEAD_BOTTOM_PX
/** The body sprite's box: torso plus head and hat, 56 wide and 95 high (y 97..192). */
export const FISTS_BODY_X = FISTS_TORSO_X
export const FISTS_BODY_Y = FISTS_HEAD_Y
export const FISTS_BODY_W = FISTS_TORSO_W
export const FISTS_BODY_H = FISTS_FLOOR_Y - FISTS_HEAD_Y

// --- The round -----------------------------------------------------------------------------------

/** Two hits end round 1, and in this test room the fight. */
export const FISTS_HITS_TO_WIN = 2

// --- CLANG and CLONK: the push off ---------------------------------------------------------------

/** Upward speed of the push off (negative is up). */
export const FISTS_BUMP_VY = -2.5
/** Horizontal speed of the push off, away from his middle. */
export const FISTS_BUMP_VX = 2.25
/** At most one push off in this many frames. */
export const FISTS_BUMP_COOLDOWN_F = 20

export type FistsBumpReason = 'lamp-dark' | 'body'

/** The push a bump applies, in px per frame. Two shared constants: a bump allocates nothing. */
export interface FistsBump {
  readonly vx: number
  readonly vy: number
}
export const FISTS_BUMP_LEFT: FistsBump = { vx: -FISTS_BUMP_VX, vy: FISTS_BUMP_VY }
export const FISTS_BUMP_RIGHT: FistsBump = { vx: FISTS_BUMP_VX, vy: FISTS_BUMP_VY }

// --- The fists -----------------------------------------------------------------------------------

/** A fist's box: 32 wide, 28 high, resting on the floor. */
export const FISTS_FIST_W = 32
export const FISTS_FIST_H = 28
export const FISTS_FIST_REST_Y = FISTS_FLOOR_Y - FISTS_FIST_H
/** Each fist rests this far beside his middle (x 140 and x 244). */
export const FISTS_FIST_REST_OFFSET = 52
export const FISTS_FIST_LEFT_X = FISTS_CENTER_X - FISTS_FIST_REST_OFFSET - FISTS_FIST_W / 2
export const FISTS_FIST_RIGHT_X = FISTS_CENTER_X + FISTS_FIST_REST_OFFSET - FISTS_FIST_W / 2
/** How high a fist rises before the slam. */
export const FISTS_FIST_UP_PX = 96

/** Rest before an announcement. The first announcement waits `FISTS_FIRST_ANNOUNCE_F` instead. */
export const FISTS_REST_F = 66
/** Announcement: the fist is up while the ring follows Pip for 24 frames and stays for 30. */
export const FISTS_ANNOUNCE_F = 54
export const FISTS_RING_FOLLOW_F = 24
export const FISTS_RING_STAY_F = 30
/** Frames the fist takes to come down onto the ring; harmful on all of them. */
export const FISTS_SLAM_F = 8
/** Frames it then lies on the floor, still harmful. */
export const FISTS_HARMFUL_FLOOR_F = 6
/** Frames it lies there harmless. */
export const FISTS_LIE_F = 40
/** Frames it takes to return to its resting spot. */
export const FISTS_BACK_F = 26
/** Everything after the rest, in one cycle. */
export const FISTS_ATTACK_F =
  FISTS_ANNOUNCE_F + FISTS_SLAM_F + FISTS_HARMFUL_FLOOR_F + FISTS_LIE_F + FISTS_BACK_F
/** A full cycle after the first: rest 66 + attack 134. */
export const FISTS_CYCLE_F = FISTS_REST_F + FISTS_ATTACK_F
/** No announcement starts sooner than this many frames after the fight starts, or after a death. */
export const FISTS_FIRST_ANNOUNCE_F = 120
/** The ring never comes closer than this to his middle. */
export const FISTS_RING_MIN_CENTER_DIST = 34
/** The ring sprite's size, resting on the floor. */
export const FISTS_RING_W = FISTS_FIST_W
export const FISTS_RING_H = 8
export const FISTS_RING_Y = FISTS_FLOOR_Y - FISTS_RING_H

// --- The dashed Echo -----------------------------------------------------------------------------

/** Lit frames without a hit before the hint shows: a moment to try alone, also after a death. */
export const FISTS_HINT_AFTER_F = 90
/** The same once he has been hit in this round: the player knows the move, so it waits longer. */
export const FISTS_HINT_AGAIN_F = 300
/**
 * The hint's platform: 52 px beside his middle on Pip's side, the middle of the ground a hit works
 * from (36 to 78 px), and at the top of a jump, where Echo and landing are one moment.
 */
export const FISTS_HINT_OFFSET = 52
export const FISTS_HINT_UP_PX = 64
export const FISTS_HINT_W = 32
export const FISTS_HINT_H = 4
export const FISTS_HINT_Y = FISTS_FLOOR_Y - FISTS_HINT_UP_PX
/** A ring this near the marked spot, or a Pip the next ring will follow, means a fist on it. */
export const FISTS_HINT_RING_NEAR_PX = 44
/**
 * The marked spot is not offered in the last frames before a slam on it: the first jump has to start
 * about 55 frames before the slam to be off the spot in time, and a player starts up to 30 frames late.
 */
export const FISTS_HINT_CLEAR_F = 85

export type FistsPhase = 'rest' | 'announce' | 'slam' | 'floor' | 'lie' | 'back'

/** The boss's whole mutable state. Built once at level load and mutated in place by the fixed step. */
export interface FistsState {
  /** Hits left in round 1: starts at `FISTS_HITS_TO_WIN`, 0 once the fight is won. */
  hp: number
  /** Hits landed on the lamp this fight, across deaths (as the Baron counts them). */
  hitsLanded: number
  /** Landings on the dark lamp. */
  clangs: number
  /** Falls into the torso, head or hat. */
  clonks: number
  /** Why the last clang or clonk happened, or null before the first. */
  lastBump: FistsBumpReason | null
  /** Frames a live fist hurt Pip. */
  damageTaken: number
  /** Fixed steps since the fight started. Never reset by a death, as the Baron's does not. */
  frames: number
  /** Cycle index: 0 is the first, with the longer rest before its first announcement. */
  cycle: number
  /** Frame of the next cycle to run, 0..(rest + `FISTS_ATTACK_F` - 1). */
  cycleFrame: number
  /** Frame of the cycle that ran on the latest step, or -1 once the fight is won. */
  cycleFrameNow: number
  /** Frames of darkness left on the lamp; lit while 0. */
  lampDark: number
  /** Frames until another CLANG or CLONK is allowed; 0 when allowed. */
  bumpCooldown: number
  /** Lit frames since the last hit (or the start / a death), capped at `FISTS_HINT_AGAIN_F`. */
  sinceHit: number
  /** Which fist the current attack uses: -1 left, +1 right, 0 none. */
  announceSide: -1 | 0 | 1
  /** The ring's middle x, clamped inside the room and at least 34 px from his middle. */
  ringX: number
  /** The last side Pip was seen on; breaks the tie when he is exactly on the middle. */
  pipSide: -1 | 1
  /** The last Pip middle seen (the position the next step starts from). */
  lastMiddle: number
}

/** A fresh fight: two hits, lamp lit, the first announcement 120 frames away. Allocates once. */
export function createFistsState(): FistsState {
  return {
    hp: FISTS_HITS_TO_WIN,
    hitsLanded: 0,
    clangs: 0,
    clonks: 0,
    lastBump: null,
    damageTaken: 0,
    frames: 0,
    cycle: 0,
    cycleFrame: 0,
    cycleFrameNow: -1,
    lampDark: 0,
    bumpCooldown: 0,
    sinceHit: 0,
    announceSide: 0,
    ringX: FISTS_CENTER_X,
    pipSide: -1,
    lastMiddle: FISTS_CENTER_X,
  }
}

/** True once the second hit has landed: the fight is over and nothing hurts any more. */
export function fistsDefeated(state: FistsState): boolean {
  return state.hp <= 0
}

/** True while the lamp is lit. */
export function fistsLampLit(state: FistsState): boolean {
  return state.lampDark === 0
}

/** Rest before the current cycle's announcement: the first cycle waits 120 frames, the rest 66. */
function restFramesFor(state: FistsState): number {
  return state.cycle === 0 ? FISTS_FIRST_ANNOUNCE_F : FISTS_REST_F
}

/** The frame within the attack part of the cycle, or a negative number while resting. */
function attackFrameOf(state: FistsState): number {
  // On a cycle's last frame `cycle` already names the next one, whose rest may be shorter.
  const wrapped = state.cycleFrame === 0 && state.cycleFrameNow > 0
  const rest = state.cycle - (wrapped ? 1 : 0) === 0 ? FISTS_FIRST_ANNOUNCE_F : FISTS_REST_F
  return state.cycleFrameNow - rest
}

/** The phase of the cycle frame that ran on the latest step. */
export function fistsPhase(state: FistsState): FistsPhase {
  if (state.cycleFrameNow < 0) return 'rest'
  const a = attackFrameOf(state)
  if (a < 0) return 'rest'
  if (a < FISTS_ANNOUNCE_F) return 'announce'
  if (a < FISTS_ANNOUNCE_F + FISTS_SLAM_F) return 'slam'
  if (a < FISTS_ANNOUNCE_F + FISTS_SLAM_F + FISTS_HARMFUL_FLOOR_F) return 'floor'
  if (a < FISTS_ANNOUNCE_F + FISTS_SLAM_F + FISTS_HARMFUL_FLOOR_F + FISTS_LIE_F) return 'lie'
  return 'back'
}

/**
 * Clamp the ring's middle into the room and at least `FISTS_RING_MIN_CENTER_DIST` from his middle.
 * Inside that distance the ring snaps to the nearer allowed side; exactly on the middle it takes
 * Pip's side.
 */
export function clampRingX(state: FistsState, pipMiddleX: number): number {
  const min = FISTS_ROOM_LEFT + FISTS_RING_W / 2
  const max = FISTS_ROOM_RIGHT - FISTS_RING_W / 2
  let x = pipMiddleX
  if (x < min) x = min
  if (x > max) x = max
  const near = FISTS_CENTER_X - FISTS_RING_MIN_CENTER_DIST
  const far = FISTS_CENTER_X + FISTS_RING_MIN_CENTER_DIST
  if (x > near && x < far) {
    if (x < FISTS_CENTER_X) x = near
    else if (x > FISTS_CENTER_X) x = far
    else x = state.pipSide < 0 ? near : far
  }
  return x
}

/** The side Pip is on: -1 left, +1 right; exactly on the middle keeps the side he came from. */
function sideOf(state: FistsState, pipMiddleX: number): -1 | 1 {
  if (pipMiddleX < FISTS_CENTER_X) return -1
  if (pipMiddleX > FISTS_CENTER_X) return 1
  return state.pipSide
}

/**
 * Advance the fight one frame without knowing where Pip is: timers, the hint counter and the cycle
 * frame. The position-dependent part (which fist, where the ring follows) is `observeFists`.
 */
export function advanceFists(state: FistsState): void {
  state.frames += 1
  if (state.lampDark > 0) state.lampDark -= 1
  if (state.bumpCooldown > 0) state.bumpCooldown -= 1
  if (state.hp <= 0) {
    state.cycleFrameNow = -1
    return
  }
  // The dashed Echo's clock runs only while the lamp is lit, and restarts on every hit.
  if (state.lampDark === 0 && state.sinceHit < FISTS_HINT_AGAIN_F) state.sinceHit += 1
  const rest = restFramesFor(state)
  const cf = state.cycleFrame
  state.cycleFrameNow = cf
  const a = cf - rest
  if (a >= 0 && a < FISTS_ANNOUNCE_F) {
    if (a === 0) {
      state.announceSide = sideOf(state, state.lastMiddle)
      state.ringX = clampRingX(state, state.lastMiddle)
    }
    if (a < FISTS_RING_FOLLOW_F) state.ringX = clampRingX(state, state.lastMiddle)
  }
  state.cycleFrame = cf + 1
  if (state.cycleFrame >= rest + FISTS_ATTACK_F) {
    state.cycleFrame = 0
    state.cycle += 1
  }
}

/**
 * The position-dependent half of a step: track which side Pip is on, and let the ring follow his
 * middle for the first `FISTS_RING_FOLLOW_F` frames of an announcement. Idempotent within a frame.
 */
export function observeFists(state: FistsState, pipMiddleX: number): void {
  if (pipMiddleX < FISTS_CENTER_X) state.pipSide = -1
  else if (pipMiddleX > FISTS_CENTER_X) state.pipSide = 1
  state.lastMiddle = pipMiddleX
  if (state.hp <= 0) return
  const a = state.cycleFrameNow - restFramesFor(state)
  if (a >= 0 && a < FISTS_ANNOUNCE_F) {
    if (a === 0) state.announceSide = sideOf(state, pipMiddleX)
    if (a < FISTS_RING_FOLLOW_F) state.ringX = clampRingX(state, pipMiddleX)
  }
}

/** One full frame of the rules with Pip's middle known: timers and cycle, then the ring. */
export function stepFists(state: FistsState, pipMiddleX: number): void {
  advanceFists(state)
  observeFists(state, pipMiddleX)
}

/**
 * Restore round 1 after a death: the round keeps its number and gets its two hits back, the lamp is
 * lit, the cycle starts over (the next announcement at least 120 frames away) and the hint's clock
 * starts anew. Counters stay cumulative, as the Baron's do.
 */
export function respawnFists(state: FistsState): void {
  if (state.hp <= 0) return
  state.hp = FISTS_HITS_TO_WIN
  state.cycle = 0
  state.cycleFrame = 0
  state.cycleFrameNow = -1
  state.lampDark = 0
  state.bumpCooldown = 0
  state.sinceHit = 0
  state.announceSide = 0
  state.ringX = clampRingX(state, state.lastMiddle)
}

/** Axis-aligned overlap, the same test the engine's collision uses. */
function overlaps(ax: number, ay: number, aw: number, ah: number, bx: number, by: number, bw: number, bh: number): boolean {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by
}

/**
 * True when a falling Pip's feet cross or are inside the lamp's band (103 down to 95 above the
 * floor) with his middle within 20 px of x 192. `prevFeetY` is last frame's feet, so a fast fall
 * cannot skip the band; NaN means there is no last frame.
 */
export function fistsLampBand(
  px: number,
  py: number,
  pw: number,
  ph: number,
  falling: boolean,
  prevFeetY: number,
): boolean {
  if (!falling) return false
  const middle = px + pw / 2
  if (Math.abs(middle - FISTS_CENTER_X) > FISTS_LAMP_HALF_W) return false
  const feet = py + ph
  if (feet >= FISTS_LAMP_TOP_Y && feet <= FISTS_LAMP_BOTTOM_Y) return true
  if (Number.isNaN(prevFeetY)) return false
  return prevFeetY <= FISTS_LAMP_BOTTOM_Y && feet >= FISTS_LAMP_TOP_Y
}

/** True when the falling Pip's box overlaps the torso, or the head and hat. */
export function fistsBodyOverlap(px: number, py: number, pw: number, ph: number): boolean {
  if (overlaps(px, py, pw, ph, FISTS_TORSO_X, FISTS_TORSO_Y, FISTS_TORSO_W, FISTS_TORSO_H)) return true
  return overlaps(px, py, pw, ph, FISTS_HEAD_X, FISTS_HEAD_Y, FISTS_HEAD_W, FISTS_HEAD_H)
}

/**
 * A landing on the lamp: a hit while the lamp is lit, whether an Echo is alive or not. Returns true
 * only when the hit landed (a second landing while the lamp is dark is a CLANG, which `fistsBump`
 * answers). Applies the hit: one of the round's two hits, the lamp dark for 90 frames, the hint's
 * clock back to zero.
 */
export function fistsStrike(
  state: FistsState,
  px: number,
  py: number,
  pw: number,
  ph: number,
  falling: boolean,
  prevFeetY: number,
): boolean {
  if (state.hp <= 0) return false
  if (!fistsLampBand(px, py, pw, ph, falling, prevFeetY)) return false
  if (!fistsLampLit(state)) return false
  state.hp -= 1
  state.hitsLanded += 1
  state.lampDark = FISTS_LAMP_DARK_F
  state.sinceHit = 0
  return true
}

/**
 * A CLANG (the dark lamp) or a CLONK (the torso, head or hat): never hurts, pushes Pip off away
 * from the middle, at most one in `FISTS_BUMP_COOLDOWN_F` frames. Exactly on the middle he is pushed
 * to the side he came from. Returns the push to apply, or null when nothing happens.
 */
export function fistsBump(
  state: FistsState,
  px: number,
  py: number,
  pw: number,
  ph: number,
  falling: boolean,
  prevFeetY: number,
): FistsBump | null {
  if (state.hp <= 0) return null
  if (!falling) return null
  if (state.bumpCooldown > 0) return null
  if (fistsLampBand(px, py, pw, ph, falling, prevFeetY)) {
    // A lit lamp is a hit, which `fistsStrike` already took: never a bump.
    if (fistsLampLit(state)) return null
    state.clangs += 1
    state.lastBump = 'lamp-dark'
  } else if (fistsBodyOverlap(px, py, pw, ph)) {
    state.clonks += 1
    state.lastBump = 'body'
  } else {
    return null
  }
  state.bumpCooldown = FISTS_BUMP_COOLDOWN_F
  const middle = px + pw / 2
  const side = middle < FISTS_CENTER_X ? -1 : middle > FISTS_CENTER_X ? 1 : state.pipSide
  return side < 0 ? FISTS_BUMP_LEFT : FISTS_BUMP_RIGHT
}

/**
 * The harmful fist's box this frame, written into `out` in place: the descending fist during the 8
 * slam frames, and the fist on the floor for the 6 frames after. False when no fist is harmful.
 */
export function fistsHarmfulBox(state: FistsState, out: BoxOut): boolean {
  if (state.hp <= 0) return false
  const a = attackFrameOf(state)
  const slam = a - FISTS_ANNOUNCE_F
  if (slam < 0 || slam >= FISTS_SLAM_F + FISTS_HARMFUL_FLOOR_F) return false
  out.x = state.ringX - FISTS_FIST_W / 2
  out.w = FISTS_FIST_W
  out.h = FISTS_FIST_H
  if (slam < FISTS_SLAM_F) {
    out.y = FISTS_FIST_REST_Y - (FISTS_FIST_UP_PX * (FISTS_SLAM_F - 1 - slam)) / FISTS_SLAM_F
  } else {
    out.y = FISTS_FIST_REST_Y
  }
  return true
}

/**
 * True when a harmful fist's box touches Pip this frame. Records the contact on `damageTaken`, so
 * the autopilot's no-damage bar is a reading of the boss state.
 */
export function fistsHitsPlayer(state: FistsState, px: number, py: number, pw: number, ph: number, scratch: BoxOut): boolean {
  if (!fistsHarmfulBox(state, scratch)) return false
  if (!overlaps(px, py, pw, ph, scratch.x, scratch.y, scratch.w, scratch.h)) return false
  state.damageTaken += 1
  return true
}

/** Frames until the next slam starts coming down: 0 while a fist is harmful. */
export function fistsSlamIn(state: FistsState): number {
  const a = attackFrameOf(state)
  if (state.cycleFrameNow < 0) return restFramesFor(state) + FISTS_ANNOUNCE_F
  if (a < FISTS_ANNOUNCE_F) return FISTS_ANNOUNCE_F - a
  if (a < FISTS_ANNOUNCE_F + FISTS_SLAM_F + FISTS_HARMFUL_FLOOR_F) return 0
  return FISTS_ATTACK_F - a + FISTS_REST_F + FISTS_ANNOUNCE_F
}

/** The marked spot's middle, on Pip's side. */
export function fistsHintSpotX(state: FistsState): number {
  return FISTS_CENTER_X + state.pipSide * FISTS_HINT_OFFSET
}

/** True when the next slam goes to the marked spot: its ring lies there, or will if Pip stays where he is. */
export function fistsSpotIsNext(state: FistsState): boolean {
  const a = attackFrameOf(state)
  const attacking = a >= 0 && a < FISTS_ANNOUNCE_F + FISTS_SLAM_F + FISTS_HARMFUL_FLOOR_F
  const x = attacking ? state.ringX : clampRingX(state, state.lastMiddle)
  return Math.abs(x - fistsHintSpotX(state)) < FISTS_HINT_RING_NEAR_PX
}

/**
 * True while a fist is due on the marked spot, in the last frames before its slam. A Pip far away keeps
 * the hint: going to the spot then takes him out from under the ring that follows him.
 */
export function fistsSpotInDanger(state: FistsState): boolean {
  return fistsSlamIn(state) < FISTS_HINT_CLEAR_F && fistsSpotIsNext(state)
}

/** True once the player has had his moment to try alone: lit lamp, round open, no hit for a while. */
export function fistsHintDue(state: FistsState): boolean {
  const wait = state.hp < FISTS_HITS_TO_WIN ? FISTS_HINT_AGAIN_F : FISTS_HINT_AFTER_F
  return state.hp > 0 && state.lampDark === 0 && state.sinceHit >= wait
}

/** True while the marked spot is shown: the hint is due, and no fist comes down on the spot meanwhile. */
export function fistsHintShown(state: FistsState): boolean {
  return fistsHintDue(state) && !fistsSpotInDanger(state)
}

/** Where the dashed Echo stands: its box, written into `out` in place. */
export function fistsHintBox(state: FistsState, out: BoxOut): void {
  out.x = fistsHintSpotX(state) - FISTS_HINT_W / 2
  out.y = FISTS_HINT_Y
  out.w = FISTS_HINT_W
  out.h = FISTS_HINT_H
}

/**
 * A fist's box this frame, written into `out` in place. `side` is -1 for the left fist, +1 for the
 * right one. The attacking fist is up during the announcement, descends over the slam frames, lies
 * on the ring through the harmful and harmless frames, and returns to its resting spot over the
 * back frames; the other fist rests.
 */
export function fistsFistBox(state: FistsState, side: -1 | 1, out: BoxOut): void {
  const restX = side < 0 ? FISTS_FIST_LEFT_X : FISTS_FIST_RIGHT_X
  out.w = FISTS_FIST_W
  out.h = FISTS_FIST_H
  out.y = FISTS_FIST_REST_Y
  out.x = restX
  if (state.hp <= 0 || state.announceSide !== side) return
  const a = attackFrameOf(state)
  if (a < 0) return
  const ringLeft = state.ringX - FISTS_FIST_W / 2
  if (a < FISTS_ANNOUNCE_F) {
    out.x = ringLeft
    out.y = FISTS_FIST_REST_Y - FISTS_FIST_UP_PX
  } else if (a < FISTS_ANNOUNCE_F + FISTS_SLAM_F) {
    const slam = a - FISTS_ANNOUNCE_F
    out.x = ringLeft
    out.y = FISTS_FIST_REST_Y - (FISTS_FIST_UP_PX * (FISTS_SLAM_F - 1 - slam)) / FISTS_SLAM_F
  } else if (a < FISTS_ANNOUNCE_F + FISTS_SLAM_F + FISTS_HARMFUL_FLOOR_F + FISTS_LIE_F) {
    out.x = ringLeft
  } else {
    const back = a - (FISTS_ANNOUNCE_F + FISTS_SLAM_F + FISTS_HARMFUL_FLOOR_F + FISTS_LIE_F)
    const t = back / FISTS_BACK_F
    out.x = ringLeft + (restX - ringLeft) * t
  }
}
