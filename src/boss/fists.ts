// The Clockwork Baron, FISTS: three rounds of two hits each. Pure rules only — no DOM, no clock, no
// randomness, nothing allocated per step — so the same frame number always yields the same fight.
//
// Round 1 is unchanged: he stands still in the middle of the arena, the lamp is the only place to hit
// him, lit it is a hit whether an Echo is alive or not; dark, after a hit, the same landing is a
// CLANG. His two fists rest on the floor, go up one at a time on Pip's side, and slam down on a ring
// that follows Pip for 24 frames, then stays. Two hits end round 1.
//
// Round 2 (the clap): one fist lies over the hat and covers the lamp. He claps at the newest Echo
// left after the round began (or at Pip when there is none), both fists closing on it after a
// 75-frame announcement. An Echo caught between the fists opens him for 240 frames: the lamp is lit
// and the near fist is a step. A miss opens nothing and he shakes himself.
//
// Round 3 (the charge): he lowers his head and charges along the floor at the newest Echo or at Pip,
// from the side with room, after 75 frames of stripes on the floor. An Echo anywhere in his way
// trips him; he falls flat, the lamp lit 53 px over the floor, for 240 frames. Without one he runs
// into the wall and shakes himself. Whoever stands on the Echo he runs into is safe from the charge.
//
// In rounds 2 and 3 the lamp is dark or covered until an Echo has opened him. A wrong landing never
// hurts: CLANG on the dark or covered lamp, CLONK on the rest, and the reason names the round's
// missing step (or the clock while the lamp is dark after a hit).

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

// --- The rounds ----------------------------------------------------------------------------------

/** Three rounds, two hits each, six hits in all. */
export const FISTS_ROUNDS = 3
export const FISTS_HITS_PER_ROUND = 2
/** Two hits end round 1 (kept name: the round's hits). */
export const FISTS_HITS_TO_WIN = FISTS_HITS_PER_ROUND
/** Six hits end the fight. */
export const FISTS_HITS_TOTAL = FISTS_ROUNDS * FISTS_HITS_PER_ROUND

// --- Rounds 2 and 3: openings, the clap and the charge --------------------------------------------

/** The announcement from the Echo press (or from the idle start) to the first harmful frame. */
export const FISTS_OPEN_ANNOUNCE_F = 75
/**
 * An opening lasts its own clock, counted from when the lamp lights, whatever becomes of the Echo. With
 * 180 frames a player who left the clap on the far side of him could not get back in time.
 */
export const FISTS_OPEN_CLOCK_F = 240
/** It waits at most this much longer for a Pip who is in the air on his way to the lamp. */
export const FISTS_OPEN_WAIT_F = 60
/** Round 3: a jump from the floor this near the lying Baron's middle is one to his lamp. */
export const FISTS_LYING_JUMP_PX = 110
/** Round 2: frames the two fists close on the target; harmful on all of them. */
export const FISTS_CLAP_CLOSE_F = 8
/** Round 2: frames the closed fists stay on the target, still harmful. */
export const FISTS_CLAP_AFTER_F = 6
/** Round 2: harmless frames in which the closed fists pull the caught Echo to its place, then the lamp lights. */
export const FISTS_PULL_F = 12
/** Rounds 2 and 3: the fists never move further than this in a frame, on either axis. */
export const FISTS_FIST_SPEED = 12
/**
 * Round 2: an Echo this far from the clap's middle is still between the closed fists, which cover 32 px
 * to either side. It is what the clamp of the target near a wall costs at most.
 */
export const FISTS_CLAP_CATCH_PX = 16
/** Round 2: how far to either side of its middle the fists reach while they close: the floor marked for it. */
export const FISTS_CLAP_HALF_W = 48
/** Round 2: frames the fists take to come loose after an opening, harmless. */
export const FISTS_LOOSE_F = 20
/** Frames he shakes himself after a miss. */
export const FISTS_MISS_F = 40
/** The harmless change between two rounds: at most 90 frames. */
export const FISTS_BETWEEN_F = 30
/** Rest before he goes for Pip with no Echo to go for. */
export const FISTS_ROUND_REST_F = 60
/** No attack for at least 120 frames after the change between two rounds. */
export const FISTS_ROUND_CHANGE_REST_F = 120
/**
 * Frames after the change between two rounds in which a new Echo is not noticed. With the 75 announced
 * frames nothing hurts for 165. It has to stay under 100: an Echo left right after the last hit lives 240
 * frames, and he needs 30 for the change, 75 to announce and up to 33 to charge to a wall.
 */
export const FISTS_ECHO_HOLD_F = 90
/** Round 3: how fast he charges along the floor, in px per frame. */
export const FISTS_CHARGE_SPEED = 4
/** Round 3: the charge's harmful box, his lowered body on the floor. */
export const FISTS_CHARGE_W = 56
export const FISTS_CHARGE_H = 40
/** Round 3: how far head and lamp come down while he announces the charge: he leans, then crouches in the last frames. */
export const FISTS_LEAN_DY = 7
export const FISTS_CROUCH_DY = 26
export const FISTS_CROUCH_F = 12
/** Round 3: frames he shakes at the wall after a charge that hit nothing. */
export const FISTS_CRASH_F = 30
/** Round 3: how fast he walks back to the middle. */
export const FISTS_WALK_SPEED = 3
/** Round 2: the reach of the clap's target middle, so that both closed fists stay clear of the walls' inside. */
export const FISTS_CLAP_REACH_LEFT = 48
export const FISTS_CLAP_REACH_RIGHT = 336
/** Round 2: the near fist's middle is this far from his middle, its top this high over the floor. */
export const FISTS_NEAR_FIST_OFFSET = 46
export const FISTS_NEAR_FIST_TOP_PX = 52
export const FISTS_STUCK_FIST_Y = FISTS_FLOOR_Y - FISTS_NEAR_FIST_TOP_PX
/** The caught Echo, held between the two fists, 32 × 4 at the fists' top. */
export const FISTS_CAUGHT_ECHO_W = 32
export const FISTS_CAUGHT_ECHO_H = 4
export const FISTS_CAUGHT_ECHO_Y = FISTS_STUCK_FIST_Y
/** Round 2: the fist that lies over the hat, covering the lamp. */
export const FISTS_COVER_Y = FISTS_LAMP_TOP_Y
/** Round 3: the lying lamp's band, 53 down to 45 px over the floor. */
export const FISTS_LYING_LAMP_TOP_PX = 53
export const FISTS_LYING_LAMP_BOTTOM_PX = 45
export const FISTS_LYING_LAMP_TOP_Y = FISTS_FLOOR_Y - FISTS_LYING_LAMP_TOP_PX
export const FISTS_LYING_LAMP_BOTTOM_Y = FISTS_FLOOR_Y - FISTS_LYING_LAMP_BOTTOM_PX
/** Round 3: the lying body's top, 45 px over the floor. */
export const FISTS_LYING_BODY_TOP_Y = FISTS_FLOOR_Y - FISTS_LYING_LAMP_BOTTOM_PX
/** The Echo's box size a boss sees (the platform's 32 × 4). */
export const FISTS_ECHO_W = 32
export const FISTS_ECHO_H = 4

// --- CLANG and CLONK: the push off ---------------------------------------------------------------

/** Upward speed of the push off (negative is up). */
export const FISTS_BUMP_VY = -2.5
/** Horizontal speed of the push off, away from his middle. */
export const FISTS_BUMP_VX = 2.25
/** Round 2: this near the ring's middle a push during the clap sends Pip on the way he is going. */
export const FISTS_PUSH_ON_PX = 8
/** At most one push off in this many frames. */
export const FISTS_BUMP_COOLDOWN_F = 20

/**
 * Why the last wrong landing happened. `lamp-dark` is the clock (wait), `body` round 1's Echo-leap
 * bubble, `clap-echo` round 2's Echo between the fists, `charge-echo` round 3's Echo in his way.
 */
export type FistsBumpReason = 'lamp-dark' | 'body' | 'clap-echo' | 'charge-echo'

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
/** Frames the announced fist takes to get from its resting spot to its up position, in the picture. */
export const FISTS_RISE_F = 12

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
/**
 * Round 1: no announcement starts sooner than this many frames after the fight starts, or after a death. The
 * hint comes up after `FISTS_HINT_AFTER_F`, and wherever Pip stands its figure gets onto the lamp once before
 * the first slam falls: with less than 215 a Pip near the mark would see nothing until after it. The rest is for the player to walk
 * to the mark and do it: at 180 the simulated newcomer who does not run from the ring never lands a hit.
 */
export const FISTS_FIRST_ANNOUNCE_F = 260
/** The same in rounds 2 and 3, after a death or for `?phase=`. */
export const FISTS_ROUND_START_REST_F = 120
/** The ring never comes closer than this to his middle. */
export const FISTS_RING_MIN_CENTER_DIST = 34
/** The ring sprite's size, resting on the floor. */
export const FISTS_RING_W = FISTS_FIST_W
export const FISTS_RING_H = 8
export const FISTS_RING_Y = FISTS_FLOOR_Y - FISTS_RING_H
/** Round 2: the stuck fists' boxes, the near fist 46 px from his middle, the far one beyond the Echo. */
export const FISTS_STUCK_NEAR_X_LEFT = FISTS_CENTER_X - FISTS_NEAR_FIST_OFFSET - FISTS_FIST_W / 2
export const FISTS_STUCK_NEAR_X_RIGHT = FISTS_CENTER_X + FISTS_NEAR_FIST_OFFSET - FISTS_FIST_W / 2
export const FISTS_STUCK_FAR_X_LEFT = FISTS_STUCK_NEAR_X_LEFT - 2 * FISTS_FIST_W
export const FISTS_STUCK_FAR_X_RIGHT = FISTS_STUCK_NEAR_X_RIGHT + 2 * FISTS_FIST_W
export const FISTS_CAUGHT_ECHO_X_LEFT = FISTS_STUCK_NEAR_X_LEFT - FISTS_CAUGHT_ECHO_W
/** Round 2: the fist over the hat, covering the lamp. */
export const FISTS_COVER_X = FISTS_CENTER_X - FISTS_FIST_W / 2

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

export type FistsPhase =
  | 'rest' | 'announce' | 'slam' | 'floor' | 'lie' | 'back'
  | 'cover' | 'clap-announce' | 'clap-close' | 'clap-after' | 'pull' | 'stuck' | 'loose' | 'miss'
  | 'ready' | 'charge-announce' | 'charge' | 'crash' | 'lying' | 'getup'
  | 'between'

/** Which round the fight is in: 1 (the slam), 2 (the clap), 3 (the charge). */
export type FistsRound = 1 | 2 | 3

/** The boss's whole mutable state. Built once at level load and mutated in place by the fixed step. */
export interface FistsState {
  /** Which round the fight is in, 1 to 3. */
  round: FistsRound
  /** Hits left in this round: starts at 2, 0 once round 3 is won. */
  hp: number
  /** Hits landed on the lamp this fight, across deaths (as the Baron counts them): 0 to 6. */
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
  /** Frames of darkness left on the lamp; lit while 0 (round 1, and the clock between rounds). */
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
  /** The way Pip last moved, -1 left or +1 right: it decides a push right over the ring's middle. */
  pipWay: -1 | 1
  /** The last Pip middle seen (the position the next step starts from). */
  lastMiddle: number
  /** Rounds 2 and 3: the stage the round's own machine is in. */
  stage: FistsPhase
  /** Frames elapsed in the current stage, 0 on its first frame. */
  stageFrame: number
  /** Frames until he may go for Pip again; 0 when allowed. */
  roundRest: number
  /** His middle x: 192 standing, where he stopped or fell in round 3. */
  bossX: number
  /** The clap's target middle x and the clap's fist-centre y. */
  targetX: number
  targetY: number
  /** The Echo's side at the target: -1 left, +1 right, 0 when the target is Pip. */
  targetSide: -1 | 0 | 1
  /** The Echo the current clap or charge is aimed at, or null when it goes for Pip. */
  targetEcho: BossEchoRef | null
  /** The Echo caught by the clap (round 2), or that tripped the charge (round 3). */
  echoCaught: BossEchoRef | null
  /** The side the caught Echo is held on, -1 left, +1 right, 0 none. */
  stuckSide: -1 | 0 | 1
  /** The newest Echo alive when the round began: it and everything older opens nothing. */
  staleEcho: BossEchoRef | null
  /** The newest fresh Echo already reacted to, so a fresh one is noticed once. */
  seenEcho: BossEchoRef | null
  /** Round 3: the charge direction, -1 left, +1 right, 0 standing. */
  chargeDir: -1 | 0 | 1
  /** Round 3: the frame he crashes into an Echo is still his charge box, harmful for that frame. */
  crashHarm: boolean
  /** Frames left in which a fresh Echo is not noticed, after the change between rounds. */
  echoHold: number
  /** Pip has jumped from the near fist, or from the floor beside the lying Baron, and is in the air since. */
  onHisWay: boolean
  /** His feet on the latest step, NaN before the first. */
  lastFeet: number
  /** The corner of the left and the right fist as they move step by step: in round 1 the picture only. */
  leftX: number
  leftY: number
  rightX: number
  rightY: number
}

/** The Echo box as the rules hold it: an object reference, never copied. */
export interface BossEchoRef {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  /** Fixed steps it has left; the rules do not ask, the hint does. */
  readonly life?: number
}

/** A fresh fight: round 1, two hits, lamp lit, the first announcement 260 frames away. Allocates once. */
export function createFistsState(): FistsState {
  return {
    round: 1,
    hp: FISTS_HITS_PER_ROUND,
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
    pipWay: 1,
    lastMiddle: FISTS_CENTER_X,
    stage: 'cover',
    stageFrame: 0,
    roundRest: 0,
    bossX: FISTS_CENTER_X,
    targetX: FISTS_CENTER_X,
    targetY: FISTS_FIST_REST_Y + FISTS_FIST_H / 2,
    targetSide: 0,
    targetEcho: null,
    echoCaught: null,
    stuckSide: 0,
    staleEcho: null,
    seenEcho: null,
    chargeDir: 0,
    crashHarm: false,
    echoHold: 0,
    onHisWay: false,
    lastFeet: Number.NaN,
    leftX: FISTS_FIST_LEFT_X,
    leftY: FISTS_FIST_REST_Y,
    rightX: FISTS_FIST_RIGHT_X,
    rightY: FISTS_FIST_REST_Y,
  }
}

/** True once the sixth hit has landed: the fight is over and nothing hurts any more. */
export function fistsDefeated(state: FistsState): boolean {
  return state.round === 3 && state.hp <= 0
}

/** True while the lamp is lit. In rounds 2 and 3 only an opening lights it. */
export function fistsLampLit(state: FistsState): boolean {
  if (state.hp <= 0) return false
  if (state.round === 1) return state.lampDark === 0
  return state.stage === 'stuck' || state.stage === 'lying'
}

/** Rest before the current cycle's announcement: the first cycle waits 260 frames, the rest 66. */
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

/** The phase of the cycle frame that ran on the latest step (round 1), or the stage (rounds 2, 3). */
export function fistsPhase(state: FistsState): FistsPhase {
  if (state.round !== 1) return state.stage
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
 * frame (round 1) or the stage's clock (rounds 2 and 3). The position-dependent part (which fist,
 * where the ring follows) is `observeFists`; the Echo-dependent part of rounds 2 and 3 is
 * `advanceFistsRounds`.
 */
export function advanceFists(state: FistsState): void {
  state.frames += 1
  if (state.lampDark > 0) state.lampDark -= 1
  if (state.bumpCooldown > 0) state.bumpCooldown -= 1
  if (state.hp <= 0) {
    state.cycleFrameNow = -1
    return
  }
  if (state.round !== 1) {
    state.cycleFrameNow = -1
    state.stageFrame += 1
    state.crashHarm = false
    if (state.roundRest > 0) state.roundRest -= 1
    if (state.echoHold > 0) state.echoHold -= 1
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
  if (pipMiddleX < state.lastMiddle) state.pipWay = -1
  else if (pipMiddleX > state.lastMiddle) state.pipWay = 1
  state.lastMiddle = pipMiddleX
  if (state.hp <= 0 || state.round !== 1) return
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

// --- Rounds 2 and 3: the Echo-driven machine ------------------------------------------------------

/** Where the Echoes left after the round began start in the list: the stale one and all before it open nothing. */
function firstFresh(state: FistsState, echoes: readonly BossEchoRef[]): number {
  if (state.staleEcho === null) return 0
  for (let i = 0; i < echoes.length; i += 1) if (echoes[i] === state.staleEcho) return i + 1
  return 0
}

/** The newest live Echo left after the round began, or null when every live Echo is stale. */
function newestFreshEcho(state: FistsState, echoes: readonly BossEchoRef[]): BossEchoRef | null {
  return firstFresh(state, echoes) < echoes.length ? echoes[echoes.length - 1] : null
}

/** True while the Echo object is still alive in the sim's list. */
function echoAliveIn(echoes: readonly BossEchoRef[], echo: BossEchoRef): boolean {
  for (let i = 0; i < echoes.length; i += 1) if (echoes[i] === echo) return true
  return false
}

/** Remove one Echo from the live list in place (the sim's own array; no allocation). */
function removeEcho(echoes: readonly BossEchoRef[], echo: BossEchoRef): void {
  const list = echoes as BossEchoRef[]
  for (let i = 0; i < list.length; i += 1) {
    if (list[i] === echo) {
      list.splice(i, 1)
      return
    }
  }
}

/** The Echo's middle x. */
function echoMiddleX(echo: BossEchoRef): number {
  return echo.x + echo.w / 2
}

/** The clap's target middle x for a point: clamped into the fists' reach inside the room. */
export function clampClapX(x: number): number {
  if (x < FISTS_CLAP_REACH_LEFT) return FISTS_CLAP_REACH_LEFT
  if (x > FISTS_CLAP_REACH_RIGHT) return FISTS_CLAP_REACH_RIGHT
  return x
}

/** The clap's fist-centre y for an Echo: the Echo's own height, clamped to the room and the floor. */
function clapYForEcho(echo: BossEchoRef): number {
  const middle = echo.y + echo.h / 2
  if (middle < 14) return 14
  if (middle > FISTS_FIST_REST_Y + FISTS_FIST_H / 2) return FISTS_FIST_REST_Y + FISTS_FIST_H / 2
  return middle
}

/** Start a clap at the newest Echo: ring under it, both fists on their way to it. */
function startClapAtEcho(state: FistsState, echo: BossEchoRef): void {
  const middle = echoMiddleX(echo)
  state.targetEcho = echo
  state.targetX = clampClapX(middle)
  state.targetY = clapYForEcho(echo)
  state.targetSide = middle < FISTS_CENTER_X ? -1 : 1
  state.seenEcho = echo
  state.stage = 'clap-announce'
  state.stageFrame = 0
}

/** Start a clap at Pip: the ring under him, then fixed where it stopped following. */
function startClapAtPip(state: FistsState): void {
  state.targetEcho = null
  state.targetX = clampClapX(state.lastMiddle)
  state.targetY = FISTS_FIST_REST_Y + FISTS_FIST_H / 2
  state.targetSide = 0
  state.stage = 'clap-announce'
  state.stageFrame = 0
}

/** Start a charge at the newest Echo, from the side with room. */
function startChargeAtEcho(state: FistsState, echo: BossEchoRef): void {
  const middle = echoMiddleX(echo)
  state.targetEcho = echo
  state.chargeDir = middle < FISTS_CENTER_X ? -1 : middle > FISTS_CENTER_X ? 1 : state.pipSide
  state.bossX = FISTS_CENTER_X
  state.seenEcho = echo
  state.stage = 'charge-announce'
  state.stageFrame = 0
}

/** Start a charge at Pip, from the side with room. */
function startChargeAtPip(state: FistsState): void {
  const middle = state.lastMiddle
  state.targetEcho = null
  state.chargeDir = middle < FISTS_CENTER_X ? -1 : middle > FISTS_CENTER_X ? 1 : state.pipSide
  state.bossX = FISTS_CENTER_X
  state.stage = 'charge-announce'
  state.stageFrame = 0
}

/** The round-3 charge's harmful box, written into `out` in place. */
export function fistsChargeBox(state: FistsState, out: BoxOut): boolean {
  if (state.round !== 3 || state.stage !== 'charge' || state.hp <= 0) return false
  out.x = state.bossX - FISTS_CHARGE_W / 2
  out.y = FISTS_FLOOR_Y - FISTS_CHARGE_H
  out.w = FISTS_CHARGE_W
  out.h = FISTS_CHARGE_H
  return true
}

/** True in the stages he finishes before he turns to a new Echo. */
function busy(stage: FistsPhase): boolean {
  return (
    stage === 'between' || stage === 'clap-close' || stage === 'clap-after' || stage === 'pull' || stage === 'stuck' ||
    stage === 'charge' || stage === 'crash' || stage === 'lying' || stage === 'getup'
  )
}

/** The opening's clock has run out, and nobody is on his way to the lamp, or the wait for him is over too. */
function openingOver(state: FistsState): boolean {
  if (state.stageFrame < FISTS_OPEN_CLOCK_F) return false
  return !state.onHisWay || state.stageFrame >= FISTS_OPEN_CLOCK_F + FISTS_OPEN_WAIT_F
}

/**
 * Advance rounds 2 and 3 one frame with the live Echoes known: pick the target, notice a fresh
 * Echo, run the clap or the charge, the openings and the harmless stages. Allocates nothing.
 */
export function advanceFistsRounds(state: FistsState, echoes: readonly BossEchoRef[]): void {
  if (state.round === 1 || state.hp <= 0) return
  const newest = newestFreshEcho(state, echoes)
  // A fresh Echo is noticed once: he turns to it while he stands free or still announces, and goes for
  // it, 75 frames announced. Busy with anything else he finishes that first, and turns to it afterwards.
  if (newest !== state.seenEcho && !busy(state.stage)) {
    if (newest === null) state.seenEcho = null
    else if (state.echoHold === 0) {
      if (state.round === 2) startClapAtEcho(state, newest)
      else startChargeAtEcho(state, newest)
    }
  }
  switch (state.stage) {
    case 'between':
      if (state.stageFrame >= FISTS_BETWEEN_F) {
        state.stage = state.round === 2 ? 'cover' : 'ready'
        state.stageFrame = 0
        state.roundRest = FISTS_ROUND_CHANGE_REST_F
        state.echoHold = FISTS_ECHO_HOLD_F
      }
      break
    case 'cover':
    case 'ready':
      if (state.roundRest === 0) {
        if (newest !== null) {
          if (state.round === 2) startClapAtEcho(state, newest)
          else startChargeAtEcho(state, newest)
        } else if (state.round === 2) startClapAtPip(state)
        else startChargeAtPip(state)
      }
      break
    case 'clap-announce':
      if (state.stageFrame >= FISTS_OPEN_ANNOUNCE_F) {
        state.stage = 'clap-close'
        state.stageFrame = 0
      }
      break
    case 'clap-close':
      if (state.stageFrame >= FISTS_CLAP_CLOSE_F) {
        const target = state.targetEcho
        const caught =
          target !== null &&
          echoAliveIn(echoes, target) &&
          Math.abs(echoMiddleX(target) - state.targetX) <= FISTS_CLAP_CATCH_PX
        if (caught && target !== null) {
          removeEcho(echoes, target)
          state.seenEcho = newestFreshEcho(state, echoes)
          state.echoCaught = target
          state.stuckSide = state.targetSide
        } else {
          state.echoCaught = null
          state.stuckSide = 0
        }
        state.stage = 'clap-after'
        state.stageFrame = 0
      }
      break
    case 'clap-after':
      if (state.stageFrame >= FISTS_CLAP_AFTER_F) {
        if (state.echoCaught !== null) {
          state.stage = 'pull'
          state.stageFrame = 0
        } else {
          state.stage = 'miss'
          state.stageFrame = 0
        }
        state.targetEcho = null
      }
      break
    case 'pull':
      if (state.stageFrame >= FISTS_PULL_F) {
        state.stage = 'stuck'
        state.stageFrame = 0
      }
      break
    case 'stuck':
      if (openingOver(state)) {
        state.stage = 'loose'
        state.stageFrame = 0
        state.echoCaught = null
      }
      break
    case 'loose':
      if (state.stageFrame >= FISTS_LOOSE_F) {
        state.stage = 'cover'
        state.stageFrame = 0
        state.roundRest = FISTS_ROUND_REST_F
        state.echoCaught = null
        state.stuckSide = 0
      }
      break
    case 'miss':
      if (state.stageFrame >= FISTS_MISS_F) {
        state.stage = state.round === 2 ? 'cover' : 'ready'
        state.stageFrame = 0
        state.roundRest = FISTS_ROUND_REST_F
      }
      break
    case 'charge-announce':
      if (state.stageFrame >= FISTS_OPEN_ANNOUNCE_F) {
        state.stage = 'charge'
        state.stageFrame = 0
      }
      break
    case 'charge': {
      state.bossX += state.chargeDir * FISTS_CHARGE_SPEED
      // An Echo anywhere in his way, high or low, trips him.
      const boxX = state.bossX - FISTS_CHARGE_W / 2
      const boxR = state.bossX + FISTS_CHARGE_W / 2
      for (let i = firstFresh(state, echoes); i < echoes.length; i += 1) {
        const e = echoes[i]
        const middle = echoMiddleX(e)
        if (boxX <= middle && middle <= boxR) {
          removeEcho(echoes, e)
          state.seenEcho = newestFreshEcho(state, echoes)
          state.echoCaught = e
          state.targetEcho = null
          state.stage = 'lying'
          state.stageFrame = 0
          state.crashHarm = true
          break
        }
      }
      if (state.stage === 'charge') {
        const wallX = state.chargeDir < 0 ? FISTS_ROOM_LEFT + FISTS_CHARGE_W / 2 : FISTS_ROOM_RIGHT - FISTS_CHARGE_W / 2
        if ((state.chargeDir < 0 && state.bossX <= wallX) || (state.chargeDir > 0 && state.bossX >= wallX)) {
          state.bossX = wallX
          state.stage = 'crash'
          state.stageFrame = 0
          state.targetEcho = null
        }
      }
      break
    }
    case 'crash':
      if (state.stageFrame >= FISTS_CRASH_F) {
        state.stage = 'getup'
        state.stageFrame = 0
      }
      break
    case 'lying':
      if (openingOver(state)) {
        state.stage = 'getup'
        state.stageFrame = 0
        state.echoCaught = null
      }
      break
    case 'getup': {
      if (state.bossX < FISTS_CENTER_X) state.bossX = Math.min(FISTS_CENTER_X, state.bossX + FISTS_WALK_SPEED)
      else if (state.bossX > FISTS_CENTER_X) state.bossX = Math.max(FISTS_CENTER_X, state.bossX - FISTS_WALK_SPEED)
      if (state.bossX === FISTS_CENTER_X) {
        state.chargeDir = 0
        state.stage = state.round === 2 ? 'cover' : 'ready'
        state.stageFrame = 0
        state.roundRest = FISTS_ROUND_REST_F
      }
      break
    }
    default:
      break
  }
  moveFists(state)
}

/**
 * The position-dependent half of a round 2 or 3 step: while a clap goes for Pip, its ring follows
 * him for the first `FISTS_RING_FOLLOW_F` frames, then stays. Idempotent within a frame.
 */
export function observeFistsRounds(state: FistsState, pipMiddleX: number): void {
  if (state.round === 1 || state.hp <= 0) return
  if (state.stage === 'clap-announce' && state.targetEcho === null && state.stageFrame < FISTS_RING_FOLLOW_F) {
    state.targetX = clampClapX(pipMiddleX)
  }
}

/**
 * During an opening: see whether Pip has just jumped for the lamp, and whether he is still in the air. He is
 * down again on the floor, on the near fist, or where his feet rest on an Echo.
 */
export function observeFistsJump(state: FistsState, pipMiddleX: number, feet: number, echoes: readonly BossEchoRef[]): void {
  const before = state.lastFeet
  state.lastFeet = feet
  if (state.round === 1 || (state.stage !== 'stuck' && state.stage !== 'lying')) {
    state.onHisWay = false
    return
  }
  if (feet >= FISTS_FLOOR_Y || fistsOnNearFist(state, pipMiddleX, feet)) state.onHisWay = false
  else if (state.onHisWay) {
    for (let i = 0; i < echoes.length; i += 1) if (feet === before && fistsOnEcho(echoes[i], pipMiddleX, feet, 0)) state.onHisWay = false
  } else if (feet < before) {
    state.onHisWay =
      state.stage === 'stuck'
        ? fistsOnNearFist(state, pipMiddleX, before)
        : before >= FISTS_FLOOR_Y && Math.abs(pipMiddleX - state.bossX) <= FISTS_LYING_JUMP_PX
  }
}

/** True while Pip stands on round 2's near fist. */
export function fistsOnNearFist(state: FistsState, pipMiddleX: number, feet: number): boolean {
  if (state.round !== 2 || state.stage !== 'stuck' || state.stuckSide === 0) return false
  const x = fistsNearFistX(state.stuckSide)
  return Math.abs(feet - FISTS_STUCK_FIST_Y) < 1 && pipMiddleX > x - 6 && pipMiddleX < x + FISTS_FIST_W + 6
}

/** One full frame of rounds 2 and 3 with the Echoes and Pip's middle known (for the unit tests). */
export function stepFistsRound(state: FistsState, echoes: readonly BossEchoRef[], pipMiddleX: number): void {
  advanceFists(state)
  observeFists(state, pipMiddleX)
  observeFistsRounds(state, pipMiddleX)
  advanceFistsRounds(state, echoes)
}

/**
 * Enter the harmless change between two rounds: the new round's number, its two hits, the lamp dark,
 * nothing left over from the round before. The newest Echo alive now becomes stale.
 */
function enterBetween(state: FistsState, nextRound: FistsRound): void {
  state.round = nextRound
  state.hp = FISTS_HITS_PER_ROUND
  state.stage = 'between'
  state.stageFrame = 0
  state.roundRest = 0
  state.cycle = 0
  state.cycleFrame = 0
  state.cycleFrameNow = -1
  state.announceSide = 0
  state.lampDark = FISTS_LAMP_DARK_F
  state.targetEcho = null
  state.targetX = FISTS_CENTER_X
  state.targetY = FISTS_FIST_REST_Y + FISTS_FIST_H / 2
  state.targetSide = 0
  state.echoCaught = null
  state.stuckSide = 0
  state.staleEcho = null
  state.seenEcho = null
  state.bossX = FISTS_CENTER_X
  state.chargeDir = 0
  state.crashHarm = false
  state.echoHold = 0
  state.sinceHit = 0
}

/**
 * Jump the fight to a round, for `?phase=` and the tests: 0 round 1, 1 round 2, 2 round 3. The
 * round starts fresh with its two hits and the hits of the rounds before it already counted.
 */
export function setFistsRound(state: FistsState, index: number): void {
  if (index < 0 || index >= FISTS_ROUNDS) return
  const round = (index + 1) as FistsRound
  state.round = round
  state.hp = FISTS_HITS_PER_ROUND
  state.hitsLanded = index * FISTS_HITS_PER_ROUND
  state.cycle = 0
  state.cycleFrame = 0
  state.cycleFrameNow = -1
  state.lampDark = round === 1 ? 0 : FISTS_LAMP_DARK_F
  state.bumpCooldown = 0
  state.sinceHit = 0
  state.announceSide = 0
  state.ringX = clampRingX(state, state.lastMiddle)
  state.stage = round === 2 ? 'cover' : round === 3 ? 'ready' : 'cover'
  state.stageFrame = 0
  state.roundRest = round === 1 ? 0 : FISTS_ROUND_START_REST_F
  state.bossX = FISTS_CENTER_X
  state.targetX = FISTS_CENTER_X
  state.targetY = FISTS_FIST_REST_Y + FISTS_FIST_H / 2
  state.targetSide = 0
  state.targetEcho = null
  state.echoCaught = null
  state.stuckSide = 0
  state.staleEcho = null
  state.seenEcho = null
  state.chargeDir = 0
  state.crashHarm = false
  state.echoHold = 0
  state.onHisWay = false
  settleFists(state)
}

/**
 * Restore the current round after a death: the round keeps its number and gets its two hits back,
 * he stands in the middle again, all openings, charges and claps are cleared, no entrance. Round 1
 * starts its cycle over with the next announcement 260 frames away; rounds 2 and 3 rest 120 frames
 * before the next attack. Counters stay cumulative, as the Baron's do.
 */
export function respawnFists(state: FistsState): void {
  if (fistsDefeated(state)) return
  state.hp = FISTS_HITS_PER_ROUND
  state.bumpCooldown = 0
  if (state.round === 1) {
    state.cycle = 0
    state.cycleFrame = 0
    state.cycleFrameNow = -1
    state.lampDark = 0
    state.sinceHit = 0
    state.announceSide = 0
    state.ringX = clampRingX(state, state.lastMiddle)
    settleFists(state)
    return
  }
  state.stage = state.round === 2 ? 'cover' : 'ready'
  state.stageFrame = 0
  state.roundRest = FISTS_ROUND_START_REST_F
  state.bossX = FISTS_CENTER_X
  state.chargeDir = 0
  state.targetEcho = null
  state.echoCaught = null
  state.stuckSide = 0
  state.targetSide = 0
  state.targetX = FISTS_CENTER_X
  state.lampDark = FISTS_LAMP_DARK_F
  state.sinceHit = 0
  state.cycleFrameNow = -1
  state.crashHarm = false
  state.echoHold = 0
  state.onHisWay = false
  settleFists(state)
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
  return fistsBandAt(px, py, pw, ph, falling, prevFeetY, FISTS_CENTER_X, FISTS_LAMP_TOP_Y, FISTS_LAMP_BOTTOM_Y)
}

/** The lamp band around any middle x, between `topY` and `bottomY`. */
export function fistsBandAt(
  px: number,
  py: number,
  pw: number,
  ph: number,
  falling: boolean,
  prevFeetY: number,
  centerX: number,
  topY: number,
  bottomY: number,
): boolean {
  if (!falling) return false
  const middle = px + pw / 2
  if (Math.abs(middle - centerX) > FISTS_LAMP_HALF_W) return false
  const feet = py + ph
  if (feet >= topY && feet <= bottomY) return true
  if (Number.isNaN(prevFeetY)) return false
  return prevFeetY <= bottomY && feet >= topY
}

/** How far his head is below its standing place: only while he announces the charge. */
function headDown(state: FistsState): number {
  if (state.stage !== 'charge-announce') return 0
  return state.stageFrame >= FISTS_OPEN_ANNOUNCE_F - FISTS_CROUCH_F ? FISTS_CROUCH_DY : FISTS_LEAN_DY
}

/** The lamp band in the round's own place: round 3 lying, the lamp is 53 down to 45 over the floor. */
function fistsLampBandNow(
  state: FistsState,
  px: number,
  py: number,
  pw: number,
  ph: number,
  falling: boolean,
  prevFeetY: number,
): boolean {
  if (state.round === 3 && state.stage === 'lying') {
    return fistsBandAt(px, py, pw, ph, falling, prevFeetY, state.bossX, FISTS_LYING_LAMP_TOP_Y, FISTS_LYING_LAMP_BOTTOM_Y)
  }
  // Charging, his lowered head has no lamp on top; anywhere else it stands over his own middle.
  if (state.stage === 'charge') return false
  const down = headDown(state)
  return fistsBandAt(px, py, pw, ph, falling, prevFeetY, state.bossX, FISTS_LAMP_TOP_Y + down, FISTS_LAMP_BOTTOM_Y + down)
}

/** True when the falling Pip's box overlaps the torso, or the head and hat. */
export function fistsBodyOverlap(px: number, py: number, pw: number, ph: number): boolean {
  if (overlaps(px, py, pw, ph, FISTS_TORSO_X, FISTS_TORSO_Y, FISTS_TORSO_W, FISTS_TORSO_H)) return true
  return overlaps(px, py, pw, ph, FISTS_HEAD_X, FISTS_HEAD_Y, FISTS_HEAD_W, FISTS_HEAD_H)
}

/** The body box in the round's own place: standing at `bossX`, or lying flat in round 3. */
function fistsBodyOverlapNow(state: FistsState, px: number, py: number, pw: number, ph: number): boolean {
  if (state.round === 3 && state.stage === 'lying') {
    const x = state.bossX - FISTS_TORSO_W / 2
    return overlaps(px, py, pw, ph, x, FISTS_LYING_BODY_TOP_Y, FISTS_TORSO_W, FISTS_FLOOR_Y - FISTS_LYING_BODY_TOP_Y)
  }
  // Charging he is no higher than his lowered head: a jump over it meets nothing.
  if (state.stage === 'charge') {
    return overlaps(px, py, pw, ph, state.bossX - FISTS_CHARGE_W / 2, FISTS_FLOOR_Y - FISTS_CHARGE_H, FISTS_CHARGE_W, FISTS_CHARGE_H)
  }
  const tx = state.bossX - FISTS_TORSO_W / 2
  if (overlaps(px, py, pw, ph, tx, FISTS_TORSO_Y, FISTS_TORSO_W, FISTS_TORSO_H)) return true
  const hx = state.bossX - FISTS_HEAD_W / 2
  return overlaps(px, py, pw, ph, hx, FISTS_HEAD_Y + headDown(state), FISTS_HEAD_W, FISTS_HEAD_H)
}

/**
 * A landing on the lamp: a hit while the lamp is lit, whether an Echo is alive or not. Returns true
 * only when the hit landed (a second landing while the lamp is dark is a CLANG, which `fistsBump`
 * answers). In round 1 the lamp darkens for 90 frames and the second hit ends the round; in rounds
 * 2 and 3 the hit ends the opening (round 2's fists come loose, round 3's he gets up), and the second
 * hit of a round changes to the next round or, in round 3, wins the fight.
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
  if (!fistsLampBandNow(state, px, py, pw, ph, falling, prevFeetY)) return false
  if (!fistsLampLit(state)) return false
  state.hp -= 1
  state.hitsLanded += 1
  state.lampDark = FISTS_LAMP_DARK_F
  state.sinceHit = 0
  if (state.round === 1) {
    if (state.hp <= 0) enterBetween(state, 2)
  } else if (state.round === 2) {
    if (state.hp <= 0) enterBetween(state, 3)
    else {
      state.stage = 'loose'
      state.stageFrame = 0
      state.echoCaught = null
    }
  } else if (state.hp > 0) {
    state.stage = 'getup'
    state.stageFrame = 0
    state.echoCaught = null
  }
  return true
}

/**
 * Why a wrong landing happened: the clock for the moment the lamp is dark after a hit, else the round's
 * missing step. In rounds 2 and 3 waiting never opens him, so the clock must not stay up.
 */
function bumpReason(state: FistsState, kind: 'lamp' | 'body'): FistsBumpReason {
  if (state.round === 1) return kind === 'lamp' ? 'lamp-dark' : 'body'
  if (state.hp < FISTS_HITS_PER_ROUND && state.lampDark > 0) return 'lamp-dark'
  return state.round === 2 ? 'clap-echo' : 'charge-echo'
}

/** Apply one CLANG or CLONK: counters, reason, cooldown and the push away from his middle. */
function bumpPush(state: FistsState, kind: 'lamp' | 'body', px: number, pw: number): FistsBump {
  if (kind === 'lamp') state.clangs += 1
  else state.clonks += 1
  state.lastBump = bumpReason(state, kind)
  state.onHisWay = false
  state.bumpCooldown = FISTS_BUMP_COOLDOWN_F
  const middle = px + pw / 2
  // During the clap away from the ring, never back into it, and over its middle on in his own way; else
  // away from him.
  const clap = state.round === 2 && (state.stage === 'clap-announce' || state.stage === 'clap-close' || state.stage === 'clap-after')
  const cx = state.round === 1 ? FISTS_CENTER_X : clap ? state.targetX : state.bossX
  const side =
    clap && Math.abs(middle - cx) <= FISTS_PUSH_ON_PX ? state.pipWay : middle < cx ? -1 : middle > cx ? 1 : state.pipSide
  return side < 0 ? FISTS_BUMP_LEFT : FISTS_BUMP_RIGHT
}

/** One shared scratch box for the bump's fist reads: never allocated per step. */
const BUMP_FIST_BOX: BoxOut = { x: 0, y: 0, w: 0, h: 0 }

/**
 * A CLANG (the dark or covered lamp) or a CLONK (the torso, head, hat or a fist): never hurts, pushes
 * Pip off away from the middle, at most one in `FISTS_BUMP_COOLDOWN_F` frames. Exactly on the middle
 * he is pushed to the side he came from. Returns the push to apply, or null when nothing happens.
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
  if (fistsLampBandNow(state, px, py, pw, ph, falling, prevFeetY)) {
    // A lit lamp is a hit, which `fistsStrike` already took: never a bump.
    if (fistsLampLit(state)) return null
    return bumpPush(state, 'lamp', px, pw)
  }
  if (state.round === 1) {
    if (fistsBodyOverlap(px, py, pw, ph)) return bumpPush(state, 'body', px, pw)
    return null
  }
  if (state.round === 2) {
    // The fist over the hat clangs, from the side too.
    if (state.stage === 'cover' || state.stage === 'miss' || state.stage === 'between') {
      fistsFistBox(state, -1, BUMP_FIST_BOX)
      if (overlaps(px, py, pw, ph, BUMP_FIST_BOX.x, BUMP_FIST_BOX.y, BUMP_FIST_BOX.w, BUMP_FIST_BOX.h)) {
        return bumpPush(state, 'lamp', px, pw)
      }
    }
    if (state.stage === 'stuck') {
      // The near fist is a step; only the far fist pushes off.
      if (state.stuckSide !== 0) {
        const farX = state.stuckSide < 0 ? FISTS_STUCK_FAR_X_LEFT : FISTS_STUCK_FAR_X_RIGHT
        if (overlaps(px, py, pw, ph, farX, FISTS_STUCK_FIST_Y, FISTS_FIST_W, FISTS_FIST_H)) {
          return bumpPush(state, 'body', px, pw)
        }
      }
    } else if (state.stage === 'clap-close' || state.stage === 'clap-after') {
      // Only the closing fists push. On their way to the ring, pulling and coming loose they do not:
      // Pip may be leaving the ring, or stand on one.
      fistsFistBox(state, -1, BUMP_FIST_BOX)
      if (overlaps(px, py, pw, ph, BUMP_FIST_BOX.x, BUMP_FIST_BOX.y, BUMP_FIST_BOX.w, BUMP_FIST_BOX.h)) {
        return bumpPush(state, 'body', px, pw)
      }
      fistsFistBox(state, 1, BUMP_FIST_BOX)
      if (overlaps(px, py, pw, ph, BUMP_FIST_BOX.x, BUMP_FIST_BOX.y, BUMP_FIST_BOX.w, BUMP_FIST_BOX.h)) {
        return bumpPush(state, 'body', px, pw)
      }
    }
  } else if (state.stage !== 'charge') {
    // Running, his fists trail along: whoever cleared the head lands behind it without a push.
    fistsFistBox(state, -1, BUMP_FIST_BOX)
    if (overlaps(px, py, pw, ph, BUMP_FIST_BOX.x, BUMP_FIST_BOX.y, BUMP_FIST_BOX.w, BUMP_FIST_BOX.h)) {
      return bumpPush(state, 'body', px, pw)
    }
    fistsFistBox(state, 1, BUMP_FIST_BOX)
    if (overlaps(px, py, pw, ph, BUMP_FIST_BOX.x, BUMP_FIST_BOX.y, BUMP_FIST_BOX.w, BUMP_FIST_BOX.h)) {
      return bumpPush(state, 'body', px, pw)
    }
  }
  if (fistsBodyOverlapNow(state, px, py, pw, ph)) return bumpPush(state, 'body', px, pw)
  return null
}

/**
 * The harmful fist's box in round 1, written into `out` in place: the descending fist during the 8
 * slam frames, and the fist on the floor for the 6 frames after. False when no fist is harmful (and
 * always false in rounds 2 and 3, whose hazards `fistsHitsPlayer` reads itself).
 */
export function fistsHarmfulBox(state: FistsState, out: BoxOut): boolean {
  if (state.hp <= 0 || state.round !== 1) return false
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

/** True while Pip's feet are on the Echo's top. */
export function fistsOnEcho(echo: BossEchoRef, px: number, feet: number, pw: number): boolean {
  return Math.abs(feet - echo.y) < 1 && px + pw > echo.x && px < echo.x + echo.w
}

/**
 * Round 3: true while Pip stands on an Echo the charge runs into, or on the frame it trips him: the Echo
 * takes the blow, however low it hangs. An Echo he has passed, or one from the round before, does not count.
 */
function safeOnEcho(state: FistsState, echoes: readonly BossEchoRef[], px: number, feet: number, pw: number): boolean {
  if (state.echoCaught !== null && state.crashHarm && fistsOnEcho(state.echoCaught, px, feet, pw)) return true
  for (let i = firstFresh(state, echoes); i < echoes.length; i += 1) {
    const ahead = (echoMiddleX(echoes[i]) - state.bossX) * state.chargeDir >= -FISTS_CHARGE_W / 2
    if (ahead && fistsOnEcho(echoes[i], px, feet, pw)) return true
  }
  return false
}

const NO_ECHOES: readonly BossEchoRef[] = []

/**
 * True when a harmful box touches Pip this frame: round 1's slam fist, round 2's two clapping fists
 * (closing frames and the 6 after), round 3's lowered charge body. Records the contact on
 * `damageTaken`, so the autopilot's no-damage bar is a reading of the boss state.
 */
export function fistsHitsPlayer(
  state: FistsState, px: number, py: number, pw: number, ph: number, scratch: BoxOut, echoes: readonly BossEchoRef[] = NO_ECHOES,
): boolean {
  if (state.hp <= 0) return false
  if (state.round === 1) {
    if (!fistsHarmfulBox(state, scratch)) return false
    if (!overlaps(px, py, pw, ph, scratch.x, scratch.y, scratch.w, scratch.h)) return false
    state.damageTaken += 1
    return true
  }
  if (state.round === 2) {
    if (state.stage !== 'clap-close' && state.stage !== 'clap-after') return false
    fistsFistBox(state, -1, scratch)
    if (overlaps(px, py, pw, ph, scratch.x, scratch.y, scratch.w, scratch.h)) {
      state.damageTaken += 1
      return true
    }
    fistsFistBox(state, 1, scratch)
    if (overlaps(px, py, pw, ph, scratch.x, scratch.y, scratch.w, scratch.h)) {
      state.damageTaken += 1
      return true
    }
    return false
  }
  if (state.stage === 'charge') {
    if (!fistsChargeBox(state, scratch)) return false
  } else if (state.stage === 'lying' && state.crashHarm) {
    // The frame he crashes into an Echo is still his lowered body at full charge: harmful.
    scratch.x = state.bossX - FISTS_CHARGE_W / 2
    scratch.y = FISTS_FLOOR_Y - FISTS_CHARGE_H
    scratch.w = FISTS_CHARGE_W
    scratch.h = FISTS_CHARGE_H
  } else return false
  if (!overlaps(px, py, pw, ph, scratch.x, scratch.y, scratch.w, scratch.h)) return false
  if (safeOnEcho(state, echoes, px, py + ph, pw)) return false
  state.damageTaken += 1
  return true
}

/** Frames until the next slam starts coming down (round 1): 0 while a fist is harmful. */
export function fistsSlamIn(state: FistsState): number {
  if (state.round !== 1) return FISTS_OPEN_ANNOUNCE_F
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
  if (state.round !== 1) return false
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

/**
 * True once the player has had his moment to try alone: lit lamp, round open, no hit for a while.
 * Round 1's hint belongs to round 1 only.
 */
export function fistsHintDue(state: FistsState): boolean {
  if (state.round !== 1) return false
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

/** The near fist's x on `side` (the fist 46 px from his middle) and the far fist's. */
export function fistsNearFistX(side: -1 | 1): number {
  return side < 0 ? FISTS_STUCK_NEAR_X_LEFT : FISTS_STUCK_NEAR_X_RIGHT
}
export function fistsFarFistX(side: -1 | 1): number {
  return side < 0 ? FISTS_STUCK_FAR_X_LEFT : FISTS_STUCK_FAR_X_RIGHT
}

/** Where round 2's fist belongs in the current stage, written into `out`. The left fist stays the left one. */
function round2FistGoal(state: FistsState, side: -1 | 1, out: BoxOut): void {
  const stage = state.stage
  if (stage === 'clap-announce') {
    out.x = side < 0 ? state.targetX - FISTS_CLAP_HALF_W : state.targetX + FISTS_CLAP_HALF_W - FISTS_FIST_W
    out.y = state.targetY - FISTS_FIST_H / 2
  } else if (stage === 'clap-close') {
    const t = (Math.min(FISTS_CLAP_CLOSE_F - 1, state.stageFrame) + 1) / FISTS_CLAP_CLOSE_F
    out.x = side < 0 ? state.targetX - 48 + 16 * t : state.targetX + 16 - 16 * t
    out.y = state.targetY - FISTS_FIST_H / 2
  } else if (stage === 'clap-after') {
    out.x = side < 0 ? state.targetX - FISTS_FIST_W : state.targetX
    out.y = state.targetY - FISTS_FIST_H / 2
  } else if ((stage === 'pull' || stage === 'stuck') && state.stuckSide !== 0) {
    out.x = side === state.stuckSide ? fistsFarFistX(state.stuckSide) : fistsNearFistX(state.stuckSide)
    out.y = FISTS_STUCK_FIST_Y
  } else {
    out.x = side < 0 ? FISTS_COVER_X : FISTS_FIST_RIGHT_X
    out.y = side < 0 ? FISTS_COVER_Y : FISTS_FIST_REST_Y
  }
}

/** Where the fist belongs in rounds 2 and 3; round 3's rest beside him wherever he is. */
function fistGoal(state: FistsState, side: -1 | 1, out: BoxOut): void {
  if (state.round === 2) round2FistGoal(state, side, out)
  else {
    out.x = state.bossX + side * FISTS_FIST_REST_OFFSET - FISTS_FIST_W / 2
    out.y = FISTS_FIST_REST_Y
  }
}

/** Shared scratch box for the fists' moves: never allocated per step. */
const GOAL_BOX: BoxOut = { x: 0, y: 0, w: 0, h: 0 }

/** `from` moved towards `to` by one frame of a fist's way. */
function towards(from: number, to: number): number {
  if (to > from + FISTS_FIST_SPEED) return from + FISTS_FIST_SPEED
  if (to < from - FISTS_FIST_SPEED) return from - FISTS_FIST_SPEED
  return to
}

/** Rounds 2 and 3: move both fists on towards where the stage wants them. */
function moveFists(state: FistsState): void {
  fistGoal(state, -1, GOAL_BOX)
  state.leftX = towards(state.leftX, GOAL_BOX.x)
  state.leftY = towards(state.leftY, GOAL_BOX.y)
  fistGoal(state, 1, GOAL_BOX)
  state.rightX = towards(state.rightX, GOAL_BOX.x)
  state.rightY = towards(state.rightY, GOAL_BOX.y)
}

/** Put both fists where they belong at once: a round that starts fresh, by `?phase=` or after a death. */
function settleFists(state: FistsState): void {
  if (state.round === 1) {
    showRound1Fists(state)
    return
  }
  fistGoal(state, -1, GOAL_BOX)
  state.leftX = GOAL_BOX.x
  state.leftY = GOAL_BOX.y
  fistGoal(state, 1, GOAL_BOX)
  state.rightX = GOAL_BOX.x
  state.rightY = GOAL_BOX.y
}

/**
 * Round 1: move the shown fists on by one step, after the ring has been placed. The rule box is over the
 * ring from the announcement's first frame, and the ring crosses his middle in one frame when Pip does;
 * the picture rises over `FISTS_RISE_F` frames and follows at `FISTS_FIST_SPEED`. When the fist comes
 * down it is the box.
 */
export function showRound1Fists(state: FistsState): void {
  if (state.round !== 1) return
  const a = attackFrameOf(state)
  const announced = a >= 0 && a < FISTS_ANNOUNCE_F
  const t = Math.min(1, (a + 1) / FISTS_RISE_F)
  const rise = announced ? Math.round(FISTS_FIST_UP_PX * (1 - t * t)) : 0
  fistsFistBox(state, -1, GOAL_BOX)
  state.leftX = announced ? towards(state.leftX, GOAL_BOX.x) : GOAL_BOX.x
  state.leftY = GOAL_BOX.y + (state.announceSide === -1 ? rise : 0)
  fistsFistBox(state, 1, GOAL_BOX)
  state.rightX = announced ? towards(state.rightX, GOAL_BOX.x) : GOAL_BOX.x
  state.rightY = GOAL_BOX.y + (state.announceSide === 1 ? rise : 0)
}

/** The fist as it is drawn: in round 1 on its way to the rule box, elsewhere the box itself. */
export function fistsShownBox(state: FistsState, side: -1 | 1, out: BoxOut): void {
  fistsFistBox(state, side, out)
  if (state.round !== 1) return
  out.x = side < 0 ? state.leftX : state.rightX
  out.y = side < 0 ? state.leftY : state.rightY
}

/**
 * A fist's box this frame, written into `out` in place. `side` is -1 for the left fist, +1 for the
 * right one. In round 1 the attacking fist is up during the announcement, descends over the slam
 * frames, lies on the ring through the harmful and harmless frames, and returns to its resting spot
 * over the back frames; the other fist rests. In rounds 2 and 3 they move at most `FISTS_FIST_SPEED` a
 * frame to where the stage wants them (`fistGoal`).
 */
export function fistsFistBox(state: FistsState, side: -1 | 1, out: BoxOut): void {
  if (state.round !== 1) {
    out.x = side < 0 ? state.leftX : state.rightX
    out.y = side < 0 ? state.leftY : state.rightY
    out.w = FISTS_FIST_W
    out.h = FISTS_FIST_H
    // The clap's own frames are exact: they are the ones that hurt.
    if (state.stage === 'clap-close' || state.stage === 'clap-after') fistGoal(state, side, out)
    return
  }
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

/**
 * Round 2's solid top while stuck: the near fist (32 wide) from above, written into `out`. False in
 * every other round and stage.
 */
export function fistsSolidTop(state: FistsState, out: BoxOut): boolean {
  if (state.round !== 2 || state.stage !== 'stuck' || state.hp <= 0 || state.stuckSide === 0) return false
  out.x = fistsNearFistX(state.stuckSide)
  out.y = FISTS_STUCK_FIST_Y
  out.w = FISTS_FIST_W
  out.h = FISTS_FIST_H
  return true
}
