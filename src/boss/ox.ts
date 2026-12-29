// The Stormwright's wind fight, round 1: the old ox who turns the fans. Pure rules only — no DOM, no
// clock of its own beyond the round's, no randomness, nothing allocated per step — so the same frame
// always yields the same wind, the same lids and the same hits.
//
// His clock: wind right 120 f, still 30, wind left 120, still 30. He owns it (`OX_FAN_CLOCK`), so the
// fan tiles of his room, the drawn wind and the rules all read `fanDirection` with his clock. The lids
// open on the side the wind blows at and stay up 45 f after the turn, flickering then. A landing on an
// open, lit generator is a hit; on a shut or dark one a clang and a push towards the middle, unhurt.
// Two hits win a round; three rounds win the fight.
//
// Round 3, the duel: he answers the ride, not the cast. A cast alone changes nothing. When an Echo has
// risen into the fan wind (its ride height, `OX_RIDE_TOP_Y`), he looks at it for `OX_LOOK_F` frames
// and then hauls the lever: the blow ends at once, 30 f still, then the wind blows the other way,
// through the same clock as his own turn (`oxCastTurn`, with the fan clock's offset). The wind he
// turns is the first one that blows on the Echo up there; if the Echo arrives in the still time he
// waits for the wind. If that blow ends by itself while he is still looking, that end is his answer
// and he never turns twice for the same Echo. An Echo that arrives with fewer than `OX_LOOK_F` blowing
// frames left is not looked at, and that blow's end is his answer too: the next wind does not look at
// it again. Once per Echo: without an Echo up there the fans run on his clock, as in the other rounds.
// When he hauls, the generator on the side of the wind he turned
// shuts at once (no 45 f coast) and stays shut until the wind blows towards it again; a blow that
// ends by itself keeps its coast.

import { SAW_CUT_F, SAW_WARN_F, UPDRAFT_ECHO_RISE_PX_F, fanDirection, sawState, type FanClock } from '../game/forces.ts'

// --- The arena, in level px ------------------------------------------------------------------------

/** The floor's surface: row 13 of the 14-row room. */
export const OX_FLOOR_Y = 208
/** The room's width, the walls included. */
export const OX_ROOM_W = 384
/** The room's middle, x. */
export const OX_MIDDLE_X = 192
/** The two generators' middle x: 104 px beside the middle, on the horn tips. */
export const OX_GEN_X = [88, 296] as const
/** The generators' top edge: 146 px above the floor. */
export const OX_GEN_TOP_Y = 62
/** Half the drawn generator's width, px: the body is 36 px wide, centred on its middle. */
export const OX_GEN_REACH = 18
/** The roof at the picture's top edge: from above the picture down to y 0. */
export const OX_ROOF = { x: 0, y: -40, w: OX_ROOM_W, h: 40 } as const
/** How far under the generator's top the feet may already be and still count as a landing. */
export const OX_LAND_SLOP = 6

// --- His clock -------------------------------------------------------------------------------------

/** Wind right for this long. */
export const OX_BLOW_F = 120
/** Still for this long after each blow. */
export const OX_STILL_F = 30
/** One half of the cycle: a blow and its still. */
export const OX_HALF_F = OX_BLOW_F + OX_STILL_F
/** The whole cycle: right, still, left, still. */
export const OX_CYCLE_F = 2 * OX_HALF_F
/** How many frames before the wind stops the lever starts to swing across: 90 f before the new wind. */
export const OX_LEVER_F = 60
/** How many frames a lid stays open after the wind has turned away from it. */
export const OX_COAST_F = 45
/**
 * The updraft lifts an Echo this fast in his room, px a frame — twice the world's 1 px/f, in all
 * three rounds, so an apex cast reaches the top in 23 f (46 px) instead of 46 f, and a low cast at
 * 18 px above the floor (98 px) in 49 f, leaving about 70 f of the 120 f blow to drift. Every other
 * room and level keeps the world's 1 px/f.
 */
export const OX_ECHO_RISE_PX_F = 2

/** The lift of an Echo in the updraft in his room this frame: the room's 2 px/f in every round, the world's 1 px/f otherwise. */
export function oxEchoRise(s: OxState): number {
  return s.pauseF < 0 && !oxDefeated(s) ? OX_ECHO_RISE_PX_F : UPDRAFT_ECHO_RISE_PX_F
}

/** His clock: 120 f right, 30 still, 120 left, 30 still — only his room reads it. */
export const OX_FAN_CLOCK: FanClock = { blowF: OX_BLOW_F, stillF: OX_STILL_F }

/** The frames into his cycle, 0 to `OX_CYCLE_F`. */
function cycleAt(frame: number): number {
  return ((frame % OX_CYCLE_F) + OX_CYCLE_F) % OX_CYCLE_F
}

/** Which way the air goes on `frame` of his clock: +1 right, -1 left, 0 still. */
export function oxWind(frame: number): -1 | 0 | 1 {
  return fanDirection(frame, 1, OX_FAN_CLOCK)
}

/** The way it blows, or blew before this still time: +1 right, -1 left. */
export function oxLastWind(frame: number): 1 | -1 {
  const now = oxWind(frame)
  if (now !== 0) return now
  // In the still time, back to the last frame the wind blew.
  for (let back = 1; back <= OX_STILL_F; back++) {
    const w = oxWind(frame - back)
    if (w !== 0) return w
  }
  return oxWind(frame - OX_STILL_F - 1) as 1 | -1
}

/** The lever's place on `frame`: +1 at the right, -1 at the left, between while it swings across. */
export function oxLever(frame: number): number {
  const t = cycleAt(frame)
  if (t < OX_LEVER_F) return 1
  if (t < OX_BLOW_F) return 1 - 2 * ((t - OX_LEVER_F) / OX_LEVER_F)
  if (t < OX_HALF_F + OX_LEVER_F) return -1
  if (t < OX_HALF_F + OX_BLOW_F) return -1 + 2 * ((t - OX_HALF_F - OX_LEVER_F) / OX_LEVER_F)
  return 1
}

// --- The lids --------------------------------------------------------------------------------------

/** True while the wind blows at `side` (0 left, 1 right) or has just turned away from it. */
export function oxLidOpen(frame: number, side: number): boolean {
  const d = side === 0 ? -1 : 1
  return oxLastWind(frame) === d || oxLastWind(frame - OX_COAST_F) === d
}

/** True while the lid is still up only because the generator runs on: it flickers then. */
export function oxLidCoasting(frame: number, side: number): boolean {
  const d = side === 0 ? -1 : 1
  return oxLidOpen(frame, side) && oxLastWind(frame) !== d
}

/** True on the frames the glow shows while the lid is up: steady under the wind, flickering as it coasts. */
export function oxLidGlow(frame: number, side: number): boolean {
  if (!oxLidOpen(frame, side)) return false
  if (!oxLidCoasting(frame, side)) return true
  return Math.floor(cycleAt(frame) / 4) % 2 === 0
}

// --- Round 2: the floor, he turns the belts round -------------------------------------------------

/** The belts stop for this long at the start of round 2: the announcement, while the arrows flip. */
export const OX_BELT_STOP_F = 60
/**
 * Round 2: the outward belt pulls Pip at this speed, px/f — half the world's 1 px/f, so Pip (2.25
 * px/f without the run key) walks against it at 1.75 px/f instead of 1.25, and is not pinned at the
 * wall corner. Echoes keep the belt's own 1 px/f. Every other room and round keeps the world's 1 px/f.
 */
export const OX_BELT_PIP_PX_F = 0.5
/** The two blades' boxes at the belt ends, px from the wall: x 16-48 and 336-368. */
export const OX_BLADE_BOXES = [[16, 48], [336, 368]] as const
/** A blade is this tall above the floor; a jump clears it. */
export const OX_BLADE_H = 14
/** A blade's edge forgives this many px, as the model's did. */
export const OX_BLADE_INSET = 2
/** One blade cycle, as every saw in the game: 45 f out, 90 in, 45 warning. */
export const OX_BLADE_PERIOD_F = 180
/**
 * The round's frame at which the first blade comes out: 239. The belts start running outwards at
 * frame 60; a player carried to the wall end (x 16) who reacts 1 s (60 f) later walks back to the
 * still strip (x 144) against the belt: measured through the real step, 119 f of walking after the
 * reaction at the world's 1 px/f pull, and 88 f with round 2's weaker 0.5 px/f pull. So the first
 * blade may come out at 239 and no sooner (31 f to spare at the weaker pull).
 */
export const OX_FIRST_BLADE_F = 239
/** Between two rounds: a short pause in which nothing can hurt and the change is shown. */
export const OX_PAUSE_F = 90
/**
 * In round 1, the dashed ride shows from the round's start (its first lever swing is the round's
 * first, frame 60) and again every 5 s without a hit. Starting at 0 puts the whole hint (250 f) and
 * its cast point (57 f in) before the first slam blow (elapsed 354): an idle Pip at the spawn sees
 * the ride before a blow can kill him, and a death resets the hint to the same start.
 */
export const OX_HINT_AFTER_F = 0
/** How long the dashed ride shows: the jump and the apex cast, the ride, the leap and the landing on the open generator. */
export const OX_HINT_F = 250
/**
 * The dashed ride's own numbers, measured in the room: it starts at the lever's swing (60 f before
 * the wind stops), the jump rises for 27 f to the jump apex (the feet at `OX_HINT_CAST_FEET_Y`, 70 px
 * above the floor), the apex cast pose — the dashed Pip with the C mark — is held 30 f to copy, and
 * the Echo is left at frame 57. It rises at the room's lift (`OX_ECHO_RISE_PX_F`) to
 * `OX_RIDE_TOP_Y` in 23 f, the new wind carries it from frame 91, and the leap starts when its middle
 * is `OX_HINT_LEAP_DRIFT` px inside the open generator's middle.
 */
export const OX_HINT_JUMP_F = 27
/** Frames the apex cast pose with the C mark is held, so a player can copy it. */
export const OX_HINT_C_HOLD_F = 30
/** The frame the Echo is left: after the jump to the apex and the hold with the C mark. */
export const OX_HINT_CAST_P = OX_HINT_JUMP_F + OX_HINT_C_HOLD_F
/** The feet at the jump apex in the updraft: 70 px above the floor. */
export const OX_HINT_CAST_FEET_Y = OX_FLOOR_Y - 70
export const OX_HINT_WIND_P = 91
export const OX_HINT_LEAP_DRIFT = 6
/** The leap holds jump for this many frames, as the scripted player does. */
export const OX_HINT_JUMP_HOLD_F = 28
/** The Echo's top when it stops rising in the updraft: the updraft's top row (y 96) less the Echo's 4 px height. */
export const OX_RIDE_TOP_Y = 92
/**
 * Round 3: how long the ox looks at an Echo up in the fan wind before he hauls the lever, f. The
 * lever travels across during the look (no jump), and the pull pose shows at the haul; 20 f (1/3 s)
 * is long enough to read and leaves the scripted player 24 f of Echo life after a 1 s reaction on
 * every grid run (the 30 f look left 4 f, the 24 f look 16 f).
 */
export const OX_LOOK_F = 20
/** Round 3: how long the pull pose (both hands on the lever, the short puff of steam) shows, f. */
export const OX_PULL_F = 30
/** In round 2 a hit and a clang both throw Pip this fast towards the middle, px/f. */
export const OX_THROW_VX = 3
/** The clang's upward push in round 2. */
export const OX_THROW_VY = -2

// --- The aimed fist slam: one beat in every round, on the round's own elapsed frames ----------------

/** Half the width of the floor band the fist slams: the band is 96 px wide, [place - 48, place + 48]. */
export const OX_SLAM_HALF_W = 48
/** The band's place stays this far inside the walls: 16 + 48 to 368 - 48. */
export const OX_SLAM_MIN_X = 16 + OX_SLAM_HALF_W
export const OX_SLAM_MAX_X = OX_ROOM_W - 16 - OX_SLAM_HALF_W
/** The band's height above the floor: y [194, 208]. A jump above y 194 clears it. */
export const OX_SLAM_H = 14
export const OX_SLAM_TOP_Y = OX_FLOOR_Y - OX_SLAM_H
/** Frames the wind-up (the shadow band and the raised fist) shows before the blow. */
export const OX_SLAM_WINDUP_F = 44
/** Frames the blow's shock lasts: the hitbox. */
export const OX_SLAM_BLOW_F = 6
/** Round 1: the early heads-up (he closes his fist) shows this many frames before the wind-up. */
export const OX_SLAM_HEADS_UP_F = 40
/** Round 1: the first wind-up is at 310, then every OX_CYCLE_F; the heads-up at 270. */
export const OX_SLAM_R1_WINDUP = 310
/** Round 2: the wind-up is at 290 mod OX_BLADE_PERIOD_F (290, 470, 650, ...), the blow at 334..339. */
export const OX_SLAM_R2_WINDUP = 290
/** Round 3: the floor beat's wind-up is at 160 mod OX_HALF_F (160, 310, 460, ...), the blow at 204..209. */
export const OX_SLAM_R3_WINDUP = 160
/** Round 3: the haul's steam strip: x [128, 256], y [76, 96], hit in the last 6 frames of the pull. */
export const OX_STRIP_X0 = 128
export const OX_STRIP_X1 = 256
export const OX_STRIP_Y0 = 76
export const OX_STRIP_Y1 = 96
/** The pull's frames in which the steam hits: 24..29 of OX_PULL_F. */
export const OX_STRIP_FROM_F = 24
export const OX_STRIP_TO_F = 29

/** The first wind-up of the round's floor beat, in the round's elapsed frames. */
function slamWindupAt(round: OxRound): number {
  return round === 1 ? OX_SLAM_R1_WINDUP : round === 2 ? OX_SLAM_R2_WINDUP : OX_SLAM_R3_WINDUP
}

/** The round's floor-beat period: the wind cycle, the blade period, the half wind. */
function slamPeriod(round: OxRound): number {
  return round === 1 ? OX_CYCLE_F : round === 2 ? OX_BLADE_PERIOD_F : OX_HALF_F
}

/** True on the elapsed frame a floor beat's wind-up starts (round 1's first is 310, not 10). */
export function oxSlamWindupAt(round: OxRound, elapsedF: number): boolean {
  const first = slamWindupAt(round)
  return elapsedF >= first && (elapsedF - first) % slamPeriod(round) === 0
}

/** Round 1: the heads-up shows on these elapsed frames — the 40 f before each wind-up (270..309, 570..609, ...). */
export function oxSlamHeadsUpAt(round: OxRound, elapsedF: number): boolean {
  if (round !== 1) return false
  const first = OX_SLAM_R1_WINDUP - OX_SLAM_HEADS_UP_F
  return elapsedF >= first && (elapsedF - first) % OX_CYCLE_F < OX_SLAM_HEADS_UP_F
}

// --- The fight -------------------------------------------------------------------------------------

/** Hits that win the round. */
export const OX_HITS_TO_WIN = 2
/** Six lamps in the floor under the grate, one for each hit of the fight; two count in round 1. */
export const OX_LAMPS = 6
/** How many frames the hit pose (his yelp, the hat jump) shows. */
export const OX_HIT_POSE_F = 18
/** A push off a shut or dark generator: towards the middle, unhurt. */
export const OX_BUMP_VX = 1.5
export const OX_BUMP_VY = -2

export type OxBumpReason = 'shut' | 'dark'

/** 1: the wind, 2: the floor, 3: the duel. */
export type OxRound = 1 | 2 | 3

/** What the ending starts its rundown from: the paint of the last live frame at the sixth hit. */
export interface OxEndPaint {
  /** The way the streaks were going: +1 right, -1 left. */
  readonly way: 1 | -1
  /** 1 while the air was blowing, 0 in still air: a still room has nothing to coast down. */
  readonly strength: number
}

export interface OxState {
  /** The round under way. */
  round: OxRound
  /** Rounds won: 0 to 3. Three is the fight won. */
  roundsWon: number
  /** Frames into the pause between two rounds, -1 when no pause is running. */
  pauseF: number
  /** Round 1: frames since the round started or the last hit, for the dashed ride's hint. */
  hintF: number
  /** Frames into the dashed ride's showing, -1 before it has shown, -2 once it has. */
  hintAt: number
  /**
   * Round 3, presentation only — the rules never read it: true once a steam haul has been jumped
   * over (Pip above the strip through its blow), so the hop hint is done for the round. Set back
   * at the round's start and on a death.
   */
  hopCleared: boolean
  /** Round 3, presentation only: during the current haul's steam blow, Pip has been above the strip on every blow frame so far. */
  hopJumped: boolean
  /** Round 3, presentation only: the side of the frame's middle the hop hint's dashed Pip stands on (+1 right, -1 left), latched at the look's first frame. */
  hopSide: 1 | -1
  /** Hits landed in this round: 0, 1, then 2 to win it. */
  hits: number
  /** Each generator still lit: a hit makes its side dark for the round. */
  lit: [boolean, boolean]
  clangs: number
  lastBump: OxBumpReason | null
  /** Frames into the round's clock, 0 to `OX_CYCLE_F`. A death puts it back to 0. */
  frames: number
  /** Frames since the last hit, -1 when there has been none. */
  hitAge: number
  /** The generator the last hit landed on: 0 left, 1 right, -1 none yet. */
  hitSide: number
  /** Frames since the last clang, -1 when there has been none. */
  clangAge: number
  /** The generator the last clang landed on: 0 left, 1 right, -1 none yet. */
  clangSide: number
  /** How fast the drawn streaks go, -1..1 px a frame: it eases towards the rule's wind. */
  paintSpeed: number
  /** How far the drawn streaks have travelled, px. */
  paintTravel: number
  /** Frames since the round started (round 2's belts: stopped for the first `OX_BELT_STOP_F`). */
  beltF: number
  /** Round 3: true while an Echo is in the room for his eyes and head to follow. */
  echoAlive: boolean
  /** Round 3: the followed Echo's middle x and top y. */
  echoX: number
  echoY: number
  /** Round 3: the wind he is looking at (+1 right, -1 left), 0 when he is not looking. */
  lookWind: -1 | 0 | 1
  /** Round 3: frames he has looked at that wind so far, 0 when he is not looking. */
  lookF: number
  /** Round 3: the lever's place when the look began, for the travel across during the look. */
  lookFrom: number
  /** Round 3: frames the look's lever travel takes: always `OX_LOOK_F` while he looks. */
  lookSpan: number
  /** Round 3: true once he has answered the Echo up there — he hauled, its blow ended by itself, or it arrived too late for a look. */
  answered: boolean
  /** Round 3: frames into the pull pose, -1 when none. */
  pullF: number
  /** Frames the round has run: 0 at its start, +1 each frame it runs (not the pause, not once defeated). */
  elapsedF: number
  /**
   * The blow that killed Pip on the step just run, kept one step through the respawn so the view,
   * the sound and the shake still show the impact (0 none, 1 the floor band, 2 the steam strip).
   * Cleared on the next step, a death, a new round and `?phase=`; never a live hitbox.
   */
  impact: 0 | 1 | 2
  /** The latched place of the floor band in that one-step record (0 when none or the strip). */
  impactPlace: number
  /** Frames into the floor slam's wind-up (0..43) and blow (44..49), -1 when none runs. */
  slamF: number
  /** The latched place of the floor slam: the middle x of its band, clamped to [64, 320]. */
  slamPlace: number
  /** Pip's middle x on the latest step, for the slam's latch (the field keeps it from `hits`). */
  pipMid: number
  /**
   * Round 3: the generator on the side of the wind he turned, shut at once when he hauls (0 left,
   * 1 right), -1 when none — it stays shut until the wind blows towards that side again.
   */
  shut: number
  /** The live paint of the frame of the sixth hit: the ending's rundown starts from it. */
  endPaint: OxEndPaint
}

export function createOxState(): OxState {
  return {
    round: 1,
    roundsWon: 0,
    pauseF: -1,
    hintF: 0,
    hintAt: -1,
    hopCleared: false,
    hopJumped: false,
    hopSide: 1,
    hits: 0,
    lit: [true, true],
    clangs: 0,
    lastBump: null,
    frames: 0,
    hitAge: -1,
    hitSide: -1,
    clangAge: -1,
    clangSide: -1,
    paintSpeed: 0,
    paintTravel: 0,
    beltF: 0,
    echoAlive: false,
    echoX: 0,
    echoY: 0,
    lookWind: 0,
    lookF: 0,
    lookFrom: 0,
    lookSpan: 0,
    answered: false,
    pullF: -1,
    shut: -1,
    elapsedF: 0,
    impact: 0,
    impactPlace: 0,
    slamF: -1,
    slamPlace: OX_MIDDLE_X,
    pipMid: 176 + 12 / 2,
    endPaint: { way: 1, strength: 0 },
  }
}

/** Clear his memory of the Echo: a death, a new round and `?phase=` all start from this. */
function clearEcho(s: OxState): void {
  s.echoAlive = false
  s.echoX = 0
  s.echoY = 0
  s.lookWind = 0
  s.lookF = 0
  s.lookFrom = 0
  s.lookSpan = 0
  s.answered = false
  s.pullF = -1
  s.shut = -1
  s.endPaint = { way: 1, strength: 0 }
}

/** Clear the floor slam and its telegraph: a death, a new round, `?phase=` and round 3's haul. */
function clearSlam(s: OxState): void {
  s.slamF = -1
  s.slamPlace = OX_MIDDLE_X
}

/** True while he is looking at an Echo up in the fan wind. */
export function oxLookingNow(s: OxState): boolean {
  return s.lookWind !== 0 && s.lookSpan > 0
}

/** Three rounds won: the fight is over. */
export function oxDefeated(s: OxState): boolean {
  return s.roundsWon >= 3
}

/** True while the pause between two rounds runs: nothing can hurt. */
export function oxPausing(s: OxState): boolean {
  return s.pauseF >= 0
}

/** Lamps lit in the floor under the grate: two for each round won, and one for each hit of this round. */
export function oxLamps(s: OxState): number {
  return Math.min(s.roundsWon * OX_HITS_TO_WIN + s.hits, OX_LAMPS)
}

/** The streaks' drawn speed changes by at most this much a frame: they slow to a stop, then start the other way. */
export const OX_PAINT_RAMP = 0.1

/** One frame of his clock, the pose timers and the drawn streaks. */
export function advanceOx(s: OxState): void {
  // The record of a killing blow lasts one step: gone on the next one.
  s.impact = 0
  s.impactPlace = 0
  s.frames = (s.frames + 1) % OX_CYCLE_F
  if (s.hitAge >= 0) {
    s.hitAge += 1
    if (s.hitAge >= OX_HIT_POSE_F) s.hitAge = -1
  }
  if (s.clangAge >= 0) {
    s.clangAge += 1
    if (s.clangAge >= OX_HIT_POSE_F) s.clangAge = -1
  }
  if (s.pullF >= 0) {
    s.pullF += 1
    if (s.pullF >= OX_PULL_F) s.pullF = -1
  }
  // Round 3: the box he shut opens again once the wind blows towards that side.
  if (s.shut >= 0 && oxWind(s.frames) === (s.shut === 1 ? 1 : -1)) s.shut = -1
  // The drawn streaks ease towards the rule's wind and never jump, even when the clock does: they
  // slow down, stop and start the other way. Once the fight is won the fans run down to nothing.
  const target = oxDefeated(s) ? 0 : oxWind(s.frames)
  const delta = Math.max(-OX_PAINT_RAMP, Math.min(OX_PAINT_RAMP, target - s.paintSpeed))
  s.paintSpeed += delta
  s.paintTravel += s.paintSpeed
  if (s.pauseF >= 0) {
    // Between two rounds: the pause runs out and the next round begins.
    s.pauseF += 1
    if (s.pauseF >= OX_PAUSE_F) oxBeginRound(s, (s.round + 1) as OxRound)
    return
  }
  if (oxDefeated(s)) return
  // The round's own frame counter: the attack's clock. It never jumps, unlike the wind clock.
  s.elapsedF += 1
  if (s.slamF >= 0) {
    s.slamF += 1
    if (s.slamF >= OX_SLAM_WINDUP_F + OX_SLAM_BLOW_F) clearSlam(s)
  } else if (oxSlamWindupAt(s.round, s.elapsedF)) {
    // The wind-up's first frame: latch the place on Pip's middle (the field's last step), clamped
    // so the whole band stays in the room.
    s.slamF = 0
    s.slamPlace = Math.max(OX_SLAM_MIN_X, Math.min(OX_SLAM_MAX_X, s.pipMid))
  }
  // Round 3: a beat that overlaps his look or haul at an Echo is skipped — no wind-up, no blow.
  if (s.round === 3 && s.slamF >= 0 && (oxLookingNow(s) || s.pullF >= 0)) clearSlam(s)
  if (s.round === 2) s.beltF += 1
  if (s.round === 1) {
    s.hintF += 1
    // The dashed ride starts at the lever's swing, so the ride it shows is the ride that works
    // against this wind: the Echo rises while the old wind still blows and is carried by the new
    // wind to the generator that opens next. It starts from the round's start (its first lever
    // swing is the round's first, elapsed 60), so the ride and its cast point come before the
    // first slam blow (elapsed 354), and a death restarts it there. While there has been no hit in
    // the round it shows again every 5 s without a hit: the count restarts at each showing (the
    // lever swings every 150 f, so 300 f later it is at the same swing again).
    if (s.hintAt >= 0) {
      s.hintAt += 1
      if (s.hintAt >= OX_HINT_F) s.hintAt = -1
    } else if (s.hintAt === -1 && s.hits === 0 && s.hintF >= OX_HINT_AFTER_F) {
      const t = cycleAt(s.frames)
      if (t === OX_BLOW_F - OX_LEVER_F || t === OX_HALF_F + OX_BLOW_F - OX_LEVER_F) {
        s.hintAt = 0
        s.hintF = 0
      }
    }
  }
}

/** Start a round from its beginning: both generators lit, the clock at wind right, the streaks still. */
export function oxBeginRound(s: OxState, round: OxRound): void {
  s.round = round
  s.hits = 0
  s.lit[0] = true
  s.lit[1] = true
  s.frames = 0
  s.hitAge = -1
  s.hitSide = -1
  s.clangAge = -1
  s.clangSide = -1
  s.lastBump = null
  s.paintSpeed = 0
  s.paintTravel = 0
  s.beltF = 0
  s.pauseF = -1
  s.hintF = 0
  s.hintAt = -1
  s.hopCleared = false
  s.hopJumped = false
  s.hopSide = 1
  s.elapsedF = 0
  s.impact = 0
  s.impactPlace = 0
  clearSlam(s)
  clearEcho(s)
}

/**
 * Round 2: the belts stand still for the round's first `OX_BELT_STOP_F` frames (1 to 60, the same
 * numbering as the sim's own frames). `n` is the round frame; the view reads `beltF`, and the force
 * pass reads the frame of the step it is in (`beltF + 1`, because the step advances the counter after).
 */
export function oxBeltsStoppedAt(s: OxState, n: number): boolean {
  return s.pauseF >= 0 || (s.round === 2 && n <= OX_BELT_STOP_F)
}

/** Round 2: once the stop is over the belts run outwards, away from the grate. */
export function oxBeltsOutAt(s: OxState, n: number): boolean {
  return s.pauseF < 0 && s.round === 2 && n > OX_BELT_STOP_F
}

/** The way a belt of the room runs on round frame `n`: its tile's own, or the other way in round 2. */
export function oxBeltDirAt(s: OxState, zoneDir: 1 | -1, n: number): 1 | -1 {
  if (!oxBeltsOutAt(s, n)) return zoneDir
  return zoneDir === 1 ? -1 : 1
}

/**
 * How fast a belt of the room pulls Pip on round frame `n`, px/f: the world's 1 px/f, except round
 * 2's outward belt, which pulls him at `OX_BELT_PIP_PX_F` so he can walk against it. Echoes keep
 * the belt's own pull. Undefined means the world's own `CONVEYOR_PIP_SPEED_PX_F`.
 */
export function oxBeltPipSpeedAt(s: OxState, n: number): number | undefined {
  return oxBeltsOutAt(s, n) ? OX_BELT_PIP_PX_F : undefined
}

/** The view's belt state at the round's frame `beltF`. */
export function oxBeltsStopped(s: OxState): boolean {
  return oxBeltsStoppedAt(s, s.beltF)
}

/** The view's belt state at the round's frame `beltF`. */
export function oxBeltsOut(s: OxState): boolean {
  return oxBeltsOutAt(s, s.beltF)
}

/**
 * Whether the drawn belt arrows show the outward way this frame: they flip while the belts stand
 * still — the pause before round 2 and round 2 itself, its stop and after — and the pause before
 * round 3 shows them back inward.
 */
export function oxBeltsFlipped(s: OxState): boolean {
  return (s.round === 2 && s.pauseF < 0) || (s.round === 1 && s.pauseF >= 0)
}

/**
 * Round 2's blades: 45 f out, 90 in, 45 warning, on the game's saw clock; absent in the other rounds.
 * The cycle is anchored on `OX_FIRST_BLADE_F`: before it the blades are in, with no warning yet.
 */
export function oxBladeState(s: OxState): 'out' | 'in' | 'warning' | null {
  if (s.round !== 2 || oxDefeated(s) || s.pauseF >= 0) return null
  if (s.beltF < OX_FIRST_BLADE_F - (OX_BLADE_PERIOD_F - SAW_CUT_F - SAW_WARN_F)) return 'in'
  return sawState(s.beltF - OX_FIRST_BLADE_F)
}

/** True when an out blade touches Pip this frame: his body over a blade's box, low over the floor. */
export function oxBladeHits(s: OxState, px: number, py: number, pw: number, ph: number): boolean {
  if (oxBladeState(s) !== 'out') return false
  if (py + ph <= OX_FLOOR_Y - OX_BLADE_H) return false
  for (let i = 0; i < OX_BLADE_BOXES.length; i++) {
    const [a, b] = OX_BLADE_BOXES[i]
    if (px + pw > a + OX_BLADE_INSET && px < b - OX_BLADE_INSET) return true
  }
  return false
}

/** True while the floor slam's blow is on: the 6 frames of the shock band, y [194, 208]. */
export function oxSlamBlowing(s: OxState): boolean {
  return s.slamF >= OX_SLAM_WINDUP_F && s.slamF < OX_SLAM_WINDUP_F + OX_SLAM_BLOW_F
}

/**
 * The floor slam's hitbox this frame: the band [place - 48, place + 48] x [194, 208], only on the
 * blow's 6 frames. A Pip on the floor whose box overlaps the band is hit; above y 194, outside the
 * band, or not on the floor is not.
 */
export function oxSlamHits(s: OxState, px: number, py: number, pw: number, ph: number): boolean {
  if (s.pauseF >= 0 || oxDefeated(s) || !oxSlamBlowing(s)) return false
  return px + pw > s.slamPlace - OX_SLAM_HALF_W && px < s.slamPlace + OX_SLAM_HALF_W && py + ph > OX_SLAM_TOP_Y && py < OX_FLOOR_Y
}

/** Round 3: the haul's steam strip, x [128, 256] x y [76, 96], hit only in the last 6 frames of the pull. */
export function oxStripHits(s: OxState, px: number, py: number, pw: number, ph: number): boolean {
  if (s.round !== 3 || s.pauseF >= 0 || oxDefeated(s)) return false
  if (s.pullF < OX_STRIP_FROM_F || s.pullF > OX_STRIP_TO_F) return false
  return px + pw > OX_STRIP_X0 && px < OX_STRIP_X1 && py + ph > OX_STRIP_Y0 && py < OX_STRIP_Y1
}

/**
 * Round 3's steam hop hint, presentation only — the rules never read it. The field calls this on
 * every fixed step with Pip's box (beside the hit check), so a slow computer's extra steps all
 * count and no picture is needed to see them:
 * - at the look's first frame the dashed Pip's side is latched, clear of the real Echo;
 * - on each of the blow's six frames Pip counts as over the strip when his whole box is above its
 *   top and he overlaps its columns; he must be over on every blow frame;
 * - on the step after the blow (the pull cleared) a haul whose blow he was over on every frame is
 *   cleared: the hint is done until the round restarts. A haul that passes while he is elsewhere —
 *   on the floor, or the Echo up there without him — never clears it.
 * Nothing is allocated.
 */
export function oxNoticeHop(s: OxState, px: number, py: number, pw: number, ph: number): void {
  if (s.round !== 3 || s.pauseF >= 0 || oxDefeated(s)) return
  if (oxLookingNow(s) && s.lookF === 1) s.hopSide = s.echoX <= OX_MIDDLE_X ? 1 : -1
  if (s.pullF >= OX_STRIP_FROM_F && s.pullF <= OX_STRIP_TO_F) {
    const over = px + pw > OX_STRIP_X0 && px < OX_STRIP_X1 && py + ph <= OX_STRIP_Y0
    s.hopJumped = s.pullF === OX_STRIP_FROM_F ? over : s.hopJumped && over
    return
  }
  if (s.pullF < 0 && s.hopJumped) {
    // The blow is over and the round did not restart (a death clears `hopJumped`): he jumped it.
    s.hopCleared = true
    s.hopJumped = false
  }
}

/**
 * Round 3: haul the lever while the wind blows — the blow stops at once, 30 f of still, then the wind
 * blows the OTHER way than it does now. Returns true when he turned the clock (the caller moves the
 * fan clock's offset to match the new frame). He only hauls through `oxWatch`; the blow that blows
 * when the haul happens is the one he turns.
 */
export function oxCastTurn(s: OxState): boolean {
  if (s.round !== 3) return false
  const w = oxWind(s.frames)
  if (w === 0) return false
  // The last frame before the 30 f still that precedes the other wind: 119 before the left wind
  // (starts at 150), 269 before the right wind (starts at 300 = 0).
  s.frames = w === 1 ? OX_BLOW_F - 1 : OX_HALF_F + OX_BLOW_F - 1
  return true
}

/**
 * Round 3: the ox watches the Echo his eyes follow. `alive` is true while an Echo is in the room,
 * `echoX` its middle x and `echoY` its top edge. A cast alone changes nothing: only an Echo that has
 * risen into the fan wind (its ride height, `OX_RIDE_TOP_Y`) is looked at, and only when the blow
 * has at least `OX_LOOK_F` frames left — fewer and he never starts a look (no stare, no strip, no
 * haul), and that wind's end is his answer: the same Echo gets no look on the next wind. He looks at
 * it for `OX_LOOK_F` frames of the first wind that blows on it — waiting in the
 * still time — and then hauls the lever (`oxCastTurn`). If that blow ends by itself while he is
 * still looking, that end is his answer and he does not haul. Once per Echo: when no Echo is up there, or a new Echo is still
 * below the ride height, he forgets the old answer and the fans run on his clock. Returns true when
 * he hauled (the caller moves the fan clock's offset to match the new frame). Nothing is allocated.
 */
export function oxWatch(s: OxState, alive: boolean, echoX: number, echoY: number): boolean {
  if (s.round !== 3 || oxDefeated(s) || s.pauseF >= 0) {
    s.echoAlive = false
    s.lookWind = 0
    s.lookF = 0
    s.lookFrom = 0
    s.lookSpan = 0
    s.answered = false
    return false
  }
  s.echoAlive = alive
  if (alive) {
    s.echoX = echoX
    s.echoY = echoY
  }
  const up = alive && echoY <= OX_RIDE_TOP_Y
  if (!up) {
    // No Echo up in the fan wind: the fans run on his clock, and a new Echo gets a new answer.
    s.answered = false
    s.lookWind = 0
    s.lookF = 0
    s.lookFrom = 0
    s.lookSpan = 0
    return false
  }
  if (s.answered) return false
  const w = oxWind(s.frames)
  if (s.lookWind === 0) {
    // The first wind that blows on the Echo up there begins the look; in the still time he waits.
    if (w === 0) return false
    // The frames left in this blow, this one included: both blows are the first 120 f of a half.
    const left = OX_BLOW_F - (s.frames % OX_HALF_F)
    // Fewer than OX_LOOK_F blowing frames left: he cannot finish the look before the blow ends, so
    // he does not start one at all — no stare, no strip, no haul. The wind's end is his answer to this
    // Echo: it rides on un-answered, and the next wind does not start a look at it (the old fight's
    // first-wind answer). Without that the next wind would haul and turn under the same ride.
    if (left < OX_LOOK_F) {
      s.answered = true
      return false
    }
    s.lookWind = w
    s.lookF = 1
    // Round 3: a floor beat overlapping the look at the Echo is skipped.
    if (s.round === 3 && s.slamF >= 0) clearSlam(s)
    s.lookFrom = oxLever(s.frames)
    s.lookSpan = OX_LOOK_F
    return false
  }
  if (w !== s.lookWind) {
    // The blow ended by itself while he was still looking: that end is his answer.
    s.answered = true
    s.lookWind = 0
    s.lookF = 0
    s.lookFrom = 0
    s.lookSpan = 0
    return false
  }
  s.lookF += 1
  if (s.lookF < OX_LOOK_F) return false
  // The look is over: he hauls the lever and the blow ends at once. The box on the side of the wind
  // he turned shuts at once — no 45 f coast for it — until the wind blows towards it again.
  s.answered = true
  s.pullF = 0
  if (s.round === 3 && s.slamF >= 0) clearSlam(s)
  s.shut = w === 1 ? 1 : 0
  s.lookWind = 0
  s.lookF = 0
  s.lookFrom = 0
  s.lookSpan = 0
  return oxCastTurn(s)
}

/** The lever's place at the end of a look at `w`: the last blowing frame before the still. */
function lookTarget(w: 1 | -1): number {
  return oxLever(w === 1 ? OX_BLOW_F - 1 : OX_HALF_F + OX_BLOW_F - 1)
}

/** Jump straight to a round (the debug `?phase=`): the rounds before it count as won, nothing else. */
export function oxStartRound(s: OxState, round: OxRound): void {
  s.roundsWon = round - 1
  s.clangs = 0
  oxBeginRound(s, round)
}

/**
 * The generator a falling Pip is landing on this frame, 0 left, 1 right, -1 for none. He must be
 * falling, his feet must cross the generator's top this frame, and his body must overlap the drawn
 * generator at all: his middle within half the generator's width plus half his own width of its
 * middle. The drawn body is the promise the landing keeps; one pixel outside falls past.
 */
export function oxLandingSide(px: number, pw: number, feet: number, prevFeet: number, falling: boolean): number {
  if (!falling || !(prevFeet <= OX_GEN_TOP_Y + OX_LAND_SLOP) || feet < OX_GEN_TOP_Y) return -1
  const middle = px + pw / 2
  for (let side = 0; side < OX_GEN_X.length; side++) {
    if (Math.abs(middle - OX_GEN_X[side]) <= OX_GEN_REACH + pw / 2) return side
  }
  return -1
}

/** A landing on an open, lit generator: the hit. Returns true only when a hit landed. */
export function oxStrike(s: OxState, px: number, py: number, pw: number, ph: number, falling: boolean, prevFeet: number): boolean {
  if (oxDefeated(s) || s.pauseF >= 0) return false
  const side = oxLandingSide(px, pw, py + ph, prevFeet, falling)
  if (side < 0) return false
  if (!s.lit[side] || s.shut === side || !oxLidOpen(s.frames, side)) return false
  s.lit[side] = false
  s.hits += 1
  s.hitAge = 0
  s.hitSide = side
  s.lastBump = null
  if (s.round === 1) {
    s.hintF = 0
    s.hintAt = -1
  }
  if (s.hits >= OX_HITS_TO_WIN) {
    // The round is won: its two lamps count from `roundsWon` now, and between the rounds a short
    // pause runs in which nothing can hurt.
    s.hits = 0
    s.roundsWon += 1
    if (s.roundsWon < 3) s.pauseF = 0
    else {
      // The sixth hit: the fans run down from the paint of this last live frame — the way the air was
      // going and its strength; still air seeds none, so nothing coasts the wrong way.
      const live = livePaint(s)
      s.endPaint = { way: live.way, strength: oxWind(s.frames) !== 0 ? live.strength : 0 }
      s.paintSpeed = 0
    }
  }
  return true
}

/**
 * A landing on a shut or dark generator: a clang and a push towards the middle, unhurt. The velocity
 * is written into `out`; true when the push applies.
 */
export function oxBump(
  s: OxState, px: number, py: number, pw: number, ph: number, falling: boolean, prevFeet: number, out: { vx: number; vy: number },
): boolean {
  if (oxDefeated(s) || s.pauseF >= 0) return false
  const side = oxLandingSide(px, pw, py + ph, prevFeet, falling)
  if (side < 0) return false
  s.clangs += 1
  s.clangAge = 0
  s.clangSide = side
  s.lastBump = s.lit[side] ? 'shut' : 'dark'
  // Round 2 throws him towards the middle hard, so that no landing leaves him less than 1 s
  // before a blade; the other rounds only nudge him off the generator.
  const vx = s.round === 2 ? OX_THROW_VX : OX_BUMP_VX
  out.vx = px + pw / 2 < OX_MIDDLE_X ? vx : -vx
  out.vy = s.round === 2 ? OX_THROW_VY : OX_BUMP_VY
  return true
}

/**
 * A death restarts only the round, as at the Baron: the round's own hits are taken back, so both
 * generators are lit again and the round's lamps go out; the clang count stays. The clock goes back
 * to the start of the round (wind right), where Pip comes back — on the grate, the room's spawn.
 */
export function respawnOx(s: OxState): void {
  // The blow that killed him keeps its picture, sound and shake for this one step: the floor band
  // at its latched place, or the steam strip. A death with no blow active clears any old record.
  const blown = oxSlamBlowing(s)
  const stripped = s.round === 3 && s.pullF >= OX_STRIP_FROM_F && s.pullF <= OX_STRIP_TO_F
  s.impact = blown ? 1 : stripped ? 2 : 0
  s.impactPlace = blown ? s.slamPlace : 0
  // The rounds before stay won (their lamps stay lit); this round starts from its beginning: its
  // hits gone, both generators lit, its clock, belts, blades and lids as at the round's start.
  s.hits = 0
  s.lit[0] = true
  s.lit[1] = true
  s.frames = 0
  s.hitAge = -1
  s.hitSide = -1
  s.clangAge = -1
  s.clangSide = -1
  s.lastBump = null
  s.paintSpeed = 0
  s.paintTravel = 0
  s.beltF = 0
  s.pauseF = -1
  s.hintF = 0
  s.hintAt = -1
  s.hopCleared = false
  s.hopJumped = false
  s.hopSide = 1
  s.elapsedF = 0
  clearSlam(s)
  clearEcho(s)
}

// --- What the picture reads ------------------------------------------------------------------------

/** The drawn wind of the fans' air in his room: what the streaks point, where they are and how strong they read. */
export interface OxPaint {
  /** Where the streaks are along their way, px: smooth even when the clock jumps. */
  readonly travel: number
  /** The way they point: the wind's way, the way they are still drifting, or the way it blows next. */
  readonly way: 1 | -1
  /** 1 while the wind blows; dimmed while they slow and stop; bright again as they turn to the next wind. */
  readonly strength: number
  /** True once they have stopped and already point the way the air goes next. */
  readonly turning: boolean
  /** How strong the updraft over the grate still is, 1 when absent: in his ending it dies down with the fans. */
  readonly lift?: number
  /** Frames the updraft's streaks lie behind the room's clock: they rise in his entrance too, while that clock stands. */
  readonly late?: number
}

/** Everything the plain-shape drawing of the ox reads, as of this frame. */
export interface OxView {
  readonly round: OxRound
  /** Rounds won so far: 0 to 3. */
  readonly roundsWon: number
  /** True during the short pause between two rounds: nothing can hurt and the change is shown. */
  readonly pausing: boolean
  /** Frames into that pause, -1 when none runs. */
  readonly pause: number
  /** Frames into his ending after the sixth hit (`ox-show.ts`); absent while he fights. */
  readonly ending?: number
  /** Frames into his entrance before round 1 (`ox-show.ts`); absent once he fights. */
  readonly entrance?: number
  /** Round 1: frames into the dashed ride's hint (0 to `OX_HINT_F`), or -1 when it is not showing. */
  readonly hint: number
  /** The updraft's lift of an Echo this frame, px: the rule and the drawn arrows read the same number. */
  readonly echoRise: number
  /** Frames into his clock, 0 to `OX_CYCLE_F`. */
  readonly frames: number
  readonly hits: number
  /** The drawn streaks of the fans' air. */
  readonly paint: OxPaint
  /** The lamps lit in the floor under the grate: two for each round won, one per hit of this round. */
  readonly lamps: number
  readonly lit: readonly [boolean, boolean]
  /** Each lid is up and drawn open this frame: the wind opens it, and never on a dark or shut side. */
  readonly open: readonly [boolean, boolean]
  /** The warm glow shows this frame (steady under the wind, flickering as it coasts; never on a dark or shut side). */
  readonly glow: readonly [boolean, boolean]
  /** The red arrow shows this frame: open and lit. */
  readonly arrow: readonly [boolean, boolean]
  /**
   * The lever's place: +1 right, -1 left, between while it swings — and, in round 3, travelling
   * across during the look so it stands on the other side at the end of it, never jumping.
   */
  readonly lever: number
  /** The way the air goes this frame: +1 right, -1 left, 0 still (and 0 once the fight is won). */
  readonly wind: -1 | 0 | 1
  /** Round 3: true while an Echo is in the room: his eyes and head follow it from the cast on. */
  readonly following: boolean
  /** Round 3: the followed Echo's middle x and top y (0 outside round 3 or without an Echo). */
  readonly echoX: number
  readonly echoY: number
  /** Round 3: true while he looks at the Echo up in the fan wind. */
  readonly looking: boolean
  /** Round 3: frames into the look so far, 0 when he is not looking. */
  readonly look: number
  /** Round 3: -1..1, how far he leans in towards the Echo while looking (0 when not looking). */
  readonly lean: number
  /** Round 3: frames into the pull pose (both hands on the lever, the steam puff), -1 when none. */
  readonly pull: number
  /** Round 3, presentation only: true once a steam haul has been jumped over — the hop hint is done for the round. */
  readonly hopCleared: boolean
  /** Round 3, presentation only: the side of the frame's middle the hop hint's dashed Pip stands on: +1 right, -1 left. */
  readonly hopSide: 1 | -1
  /** Round 3: true once he has answered the Echo up there (he hauled, its blow ended by itself, or it arrived too late for a look). */
  readonly answered: boolean
  /** Round 2: the belts stand still (the first 60 f). */
  readonly beltsStopped: boolean
  /** Round 2: the belts run outwards, away from the grate. */
  readonly beltsOut: boolean
  /** The drawn belt arrows show the outward way (they flip while the belts stand still, before they run). */
  readonly beltsFlipped: boolean
  /** Round 2's blades this frame, or null in the other rounds. */
  readonly blade: 'out' | 'in' | 'warning' | null
  /** Frames since the last hit, -1 when there is no hit pose. */
  readonly hitAge: number
  /** The generator the last hit landed on: 0 left, 1 right, -1 none yet. */
  readonly hitSide: number
  readonly clangAge: number
  /** The generator the last clang landed on: 0 left, 1 right, -1 none yet. */
  readonly clangSide: number
  readonly lastBump: OxBumpReason | null
  readonly clangs: number
  readonly defeated: boolean
  /** The floor slam this frame: 'windup' (shadow band and raised fist), 'blow' (bright shock band), or 'none'. */
  readonly slam: OxSlamPhase
  /** The latched place of the floor slam: the middle x of its band, 0 when there is no slam. */
  readonly slamPlace: number
  /** Round 1: the early heads-up (he closes his fist beside him), 40 f before the wind-up. */
  readonly headsUp: boolean
  /** Round 3: the haul's steam strip: 'warn' (outline from the look to the blow), 'blow' (bright, the hit), or 'none'. */
  readonly strip: OxStripPhase
}

/** The floor slam as the picture sees it. */
export type OxSlamPhase = 'none' | 'windup' | 'blow'
/** Round 3's steam strip as the picture sees it. */
export type OxStripPhase = 'none' | 'warn' | 'blow'

/** The wind as the rule and the picture see it: nothing once the fight is won, the fans run down. */
export function oxWindNow(s: OxState): -1 | 0 | 1 {
  return oxDefeated(s) ? 0 : oxWind(s.frames)
}

/** The live paint of the fight (the fans running): what the streaks point, how strong they read. */
function livePaint(s: OxState): OxPaint {
  const wind = oxWind(s.frames)
  const moving = Math.abs(s.paintSpeed) > 0.02
  const way: 1 | -1 = moving ? (s.paintSpeed > 0 ? 1 : -1) : wind !== 0 ? wind : (-oxLastWind(s.frames) as 1 | -1)
  const stopped = wind === 0 && Math.abs(s.paintSpeed) <= 0.02
  const strength = wind !== 0 ? 1 : stopped ? 0.95 : 0.9
  return { travel: s.paintTravel, way, strength, turning: stopped }
}

/** The drawn streaks of the fans' air on this state: smooth, whatever the clock did. */
export function oxPaint(s: OxState): OxPaint {
  // The sixth hit: the fans run down — the streaks hang stopped and faint.
  if (oxDefeated(s)) return { travel: s.paintTravel, way: (-oxLastWind(s.frames)) as 1 | -1, strength: 0.15, turning: true }
  return livePaint(s)
}

/** The view of the fight at this frame. */
export function oxView(s: OxState): OxView {
  // A side that has been hit this round is dark: its lid stays down, with no glow and no arrow,
  // until the round ends, whatever the wind does. Nothing is open during the pause or once won.
  const awake = !oxDefeated(s) && s.pauseF < 0
  // Round 3: the box on the side of the wind he turned is shut at once on the haul, though its lid
  // would still be coasting open: no open lid, no glow and no arrow until the wind blows at it again.
  const open: [boolean, boolean] = [
    awake && s.lit[0] && s.shut !== 0 && oxLidOpen(s.frames, 0),
    awake && s.lit[1] && s.shut !== 1 && oxLidOpen(s.frames, 1),
  ]
  const glow: [boolean, boolean] = [
    awake && s.lit[0] && s.shut !== 0 && oxLidGlow(s.frames, 0),
    awake && s.lit[1] && s.shut !== 1 && oxLidGlow(s.frames, 1),
  ]
  const hint = s.round === 1 && awake && s.hintAt >= 0 && s.hintAt < OX_HINT_F ? s.hintAt : -1
  const looking = awake && s.lookWind !== 0 && s.lookSpan > 0
  // A killing blow keeps its picture one step through the respawn: the band at its place, or the strip.
  const slam: OxSlamPhase =
    awake && s.impact === 1 ? 'blow' : awake && s.slamF >= 0 ? (s.slamF < OX_SLAM_WINDUP_F ? 'windup' : 'blow') : 'none'
  const headsUp = awake && oxSlamHeadsUpAt(s.round, s.elapsedF)
  const strip: OxStripPhase =
    awake && s.round === 3 && (s.impact === 2 || (s.pullF >= OX_STRIP_FROM_F && s.pullF <= OX_STRIP_TO_F))
      ? 'blow'
      : awake && s.round === 3 && (looking || s.pullF >= 0)
        ? 'warn'
        : 'none'
  const lean = looking ? (s.lookF / s.lookSpan) * (s.echoX < OX_MIDDLE_X ? -1 : 1) : 0
  const lever = looking
    ? s.lookFrom + (lookTarget(s.lookWind as 1 | -1) - s.lookFrom) * (s.lookF / s.lookSpan)
    : oxLever(s.frames)
  return {
    round: s.round,
    roundsWon: s.roundsWon,
    pausing: s.pauseF >= 0,
    pause: s.pauseF,
    hint,
    echoRise: oxEchoRise(s),
    frames: s.frames,
    paint: oxPaint(s),
    hits: s.hits,
    lamps: oxLamps(s),
    lit: [s.lit[0], s.lit[1]],
    open,
    glow,
    arrow: [open[0], open[1]],
    lever,
    wind: oxWindNow(s),
    following: awake && s.round === 3 && s.echoAlive,
    echoX: s.echoX,
    echoY: s.echoY,
    looking,
    look: looking ? s.lookF : 0,
    lean,
    pull: awake ? s.pullF : -1,
    hopCleared: s.hopCleared,
    hopSide: s.hopSide,
    answered: s.answered,
    beltsStopped: oxBeltsStopped(s),
    beltsOut: oxBeltsOut(s),
    beltsFlipped: oxBeltsFlipped(s),
    blade: oxBladeState(s),
    hitAge: s.hitAge,
    hitSide: s.hitSide,
    clangAge: s.clangAge,
    clangSide: s.clangSide,
    lastBump: s.lastBump,
    clangs: s.clangs,
    defeated: oxDefeated(s),
    slam,
    slamPlace: slam === 'none' ? 0 : s.impact === 1 ? s.impactPlace : s.slamPlace,
    headsUp,
    strip,
  }
}
