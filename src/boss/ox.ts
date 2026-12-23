// The Stormwright's wind fight, round 1: the old ox who turns the fans. Pure rules only — no DOM, no
// clock of its own beyond the round's, no randomness, nothing allocated per step — so the same frame
// always yields the same wind, the same lids and the same hits.
//
// His clock: wind right 120 f, still 30, wind left 120, still 30. He owns it (`OX_FAN_CLOCK`), so the
// fan tiles of his room, the drawn wind and the rules all read `fanDirection` with his clock. The lids
// open on the side the wind blows at and stay up 45 f after the turn, flickering then. A landing on an
// open, lit generator is a hit; on a shut or dark one a clang and a push towards the middle, unhurt.
// Two hits win round 1 — and, for now, the fight.

import { fanDirection, type FanClock } from '../game/forces.ts'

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

export interface OxState {
  /** The round under way. */
  round: OxRound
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
  /** Frames since the last clang, -1 when there has been none. */
  clangAge: number
  /** How fast the drawn streaks go, -1..1 px a frame: it eases towards the rule's wind. */
  paintSpeed: number
  /** How far the drawn streaks have travelled, px. */
  paintTravel: number
}

export function createOxState(): OxState {
  return {
    round: 1,
    hits: 0,
    lit: [true, true],
    clangs: 0,
    lastBump: null,
    frames: 0,
    hitAge: -1,
    clangAge: -1,
    paintSpeed: 0,
    paintTravel: 0,
  }
}

export function oxDefeated(s: OxState): boolean {
  return s.hits >= OX_HITS_TO_WIN
}

/** The streaks' drawn speed changes by at most this much a frame: they slow to a stop, then start the other way. */
export const OX_PAINT_RAMP = 0.1

/** One frame of his clock, the pose timers and the drawn streaks. */
export function advanceOx(s: OxState): void {
  s.frames = (s.frames + 1) % OX_CYCLE_F
  if (s.hitAge >= 0) {
    s.hitAge += 1
    if (s.hitAge >= OX_HIT_POSE_F) s.hitAge = -1
  }
  if (s.clangAge >= 0) {
    s.clangAge += 1
    if (s.clangAge >= OX_HIT_POSE_F) s.clangAge = -1
  }
  // The drawn streaks ease towards the rule's wind and never jump, even when the clock does: they
  // slow down, stop and start the other way. The way they point follows the rule's wind.
  const target = oxWind(s.frames)
  const delta = Math.max(-OX_PAINT_RAMP, Math.min(OX_PAINT_RAMP, target - s.paintSpeed))
  s.paintSpeed += delta
  s.paintTravel += s.paintSpeed
}

/**
 * Round 3: the ox answers a cast. When Pip leaves an Echo while the wind blows, he stares, snorts,
 * hauls the lever: the blow stops at once, 30 f of still, then the wind blows the OTHER way than it
 * did last. A cast in the still time is not noticed — he is already turning, and the still ends with
 * the other wind. Returns true when he turned the clock (the caller moves the fan clock's offset to
 * match the new frame).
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

/** Start a round from its beginning: both generators lit, the clock at wind right, the streaks still. */
export function oxStartRound(s: OxState, round: OxRound): void {
  s.round = round
  s.hits = 0
  s.lit[0] = true
  s.lit[1] = true
  s.frames = 0
  s.hitAge = -1
  s.clangAge = -1
  s.lastBump = null
  s.paintSpeed = 0
  s.paintTravel = 0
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
  if (oxDefeated(s)) return false
  const side = oxLandingSide(px, pw, py + ph, prevFeet, falling)
  if (side < 0) return false
  if (!s.lit[side] || !oxLidOpen(s.frames, side)) return false
  s.lit[side] = false
  s.hits += 1
  s.hitAge = 0
  s.lastBump = null
  return true
}

/**
 * A landing on a shut or dark generator: a clang and a push towards the middle, unhurt. The velocity
 * is written into `out`; true when the push applies.
 */
export function oxBump(
  s: OxState, px: number, py: number, pw: number, ph: number, falling: boolean, prevFeet: number, out: { vx: number; vy: number },
): boolean {
  if (oxDefeated(s)) return false
  const side = oxLandingSide(px, pw, py + ph, prevFeet, falling)
  if (side < 0) return false
  s.clangs += 1
  s.clangAge = 0
  s.lastBump = s.lit[side] ? 'shut' : 'dark'
  out.vx = px + pw / 2 < OX_MIDDLE_X ? OX_BUMP_VX : -OX_BUMP_VX
  out.vy = OX_BUMP_VY
  return true
}

/**
 * A death restarts only the round, as at the Baron: the round's own hits are taken back, so both
 * generators are lit again and the round's lamps go out; the clang count stays. The clock goes back
 * to the start of the round (wind right), where Pip comes back — on the grate, the room's spawn.
 */
export function respawnOx(s: OxState): void {
  s.hits = 0
  s.lit[0] = true
  s.lit[1] = true
  s.frames = 0
  s.hitAge = -1
  s.clangAge = -1
  s.lastBump = null
  s.paintSpeed = 0
  s.paintTravel = 0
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
}

/** Everything the plain-shape drawing of the ox reads, as of this frame. */
export interface OxView {
  readonly round: OxRound
  /** Frames into his clock, 0 to `OX_CYCLE_F`. */
  readonly frames: number
  readonly hits: number
  /** The drawn streaks of the fans' air. */
  readonly paint: OxPaint
  /** The lamps lit in the floor under the grate: one per hit so far. */
  readonly lamps: number
  readonly lit: readonly [boolean, boolean]
  /** Each lid is up and drawn open this frame: the wind opens it, and never on a side that is dark. */
  readonly open: readonly [boolean, boolean]
  /** The warm glow shows this frame (steady under the wind, flickering as it coasts; never on a dark side). */
  readonly glow: readonly [boolean, boolean]
  /** The red arrow shows this frame: open and lit. */
  readonly arrow: readonly [boolean, boolean]
  /** The lever's place: +1 right, -1 left, between while it swings. */
  readonly lever: number
  /** The way the air goes this frame: +1 right, -1 left, 0 still. */
  readonly wind: -1 | 0 | 1
  /** Frames since the last hit, -1 when there is no hit pose. */
  readonly hitAge: number
  readonly clangAge: number
  readonly lastBump: OxBumpReason | null
  readonly clangs: number
  readonly defeated: boolean
}

/** The drawn streaks of the fans' air on this state: smooth, whatever the clock did. */
export function oxPaint(s: OxState): OxPaint {
  const wind = oxWind(s.frames)
  const moving = Math.abs(s.paintSpeed) > 0.02
  const way: 1 | -1 = moving ? (s.paintSpeed > 0 ? 1 : -1) : wind !== 0 ? wind : (-oxLastWind(s.frames) as 1 | -1)
  const stopped = wind === 0 && Math.abs(s.paintSpeed) <= 0.02
  const strength = wind !== 0 ? 1 : stopped ? 0.95 : 0.9
  return { travel: s.paintTravel, way, strength, turning: stopped }
}

/** The view of the fight at this frame. */
export function oxView(s: OxState): OxView {
  // A side that has been hit this round is dark: its lid stays down, with no glow and no arrow,
  // until the round ends, whatever the wind does.
  const open: [boolean, boolean] = [s.lit[0] && oxLidOpen(s.frames, 0), s.lit[1] && oxLidOpen(s.frames, 1)]
  const glow: [boolean, boolean] = [s.lit[0] && oxLidGlow(s.frames, 0), s.lit[1] && oxLidGlow(s.frames, 1)]
  return {
    round: s.round,
    frames: s.frames,
    paint: oxPaint(s),
    hits: s.hits,
    lamps: Math.min(s.hits, OX_LAMPS),
    lit: [s.lit[0], s.lit[1]],
    open,
    glow,
    arrow: [open[0], open[1]],
    lever: oxLever(s.frames),
    wind: oxWind(s.frames),
    hitAge: s.hitAge,
    clangAge: s.clangAge,
    lastBump: s.lastBump,
    clangs: s.clangs,
    defeated: oxDefeated(s),
  }
}
