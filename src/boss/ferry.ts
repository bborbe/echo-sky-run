// The Ferrier, World 2's boss as a ferry: ride, glide, chase. Pure rules only — no DOM, no clock, no
// randomness, nothing allocated per step — so the same frame number always yields the same fight.
//
// One ferry lies in three berths, one per round. Pip stomps the lamp on her boiler; the burst blows him to
// the next pier while she steams past behind the wall. Her deck is the same in every round, in px from the
// stern: the first 64 are where he arrives and nothing ever reaches them, then comes the danger lane, then
// the boiler with the lamp, then the wheelhouse. Every landing on top of the boiler counts, the lamp only
// says when. Their sides are plain walls: whoever runs against one stops there and is thrown nowhere. A
// landing on the wheelhouse's roof is a CLONK, one on a dark lamp a CLANG: neither hurts, both push him back
// towards the stern, off the roof onto the boiler.

import type { BoxOut } from '../game/props.ts'
import { TILE } from '../physics/constants.ts'

// --- The arena, in tiles. `test-ferrier.level.ts` builds its map from these ------------------------

export const FERRY_DOCK_ROW = 20
/** The surface of every pier and of her deck, in level px. */
export const FERRY_DECK_Y = FERRY_DOCK_ROW * TILE
export const FERRY_COLS = 15
/** The left column of each round's berth. */
export const FERRY_BERTH_COLS = [38, 93, 139] as const
/** The flag of each round: where a death puts Pip, and where the steam sets him down. */
export const FERRY_FLAG_COLS = [4, 57, 113] as const
/** The first column of the walls between the rounds, each two wide. */
export const FERRY_WALL_COLS = [54, 110] as const
export const FERRY_ROUNDS = 3

/** Round 3's way out: off with a puff, a cough over the next stretch, and on. Px sailed. */
export const FERRY_PUFF_PX = 208
export const FERRY_COUGH_PX = 32
/** How far her cast-off runs: a puff and a cough. Catching her within it is an early start. */
export const FERRY_CAST_OFF_PX = FERRY_PUFF_PX + FERRY_COUGH_PX

// --- Her deck, in px from the stern ----------------------------------------------------------------

/** Nothing ever reaches the deck before this. */
export const FERRY_SAFE_PX = 64
export const FERRY_BOILER_PX = 144
export const FERRY_BOILER_W = 48
export const FERRY_BOILER_H = 40
export const FERRY_HOUSE_PX = 192
export const FERRY_HOUSE_W = 48
export const FERRY_HOUSE_H = 72
/** The lamp's middle; it stands on the boiler. */
export const FERRY_LAMP_PX = 168
export const FERRY_LAMP_W = 12
export const FERRY_LAMP_H = 8
/** Over the lamp, with Pip's middle this near to its own, a landing counts from the lamp's top; beside it from the boiler's. */
export const FERRY_LAMP_HALF_W = 20
/** How far his feet may be under the boiler’s top and still look to be on it. The lowest hop stays under that: it takes a stomp. */
export const FERRY_LEDGE_PX = 5
/**
 * Frames she lies in a berth before the lamp lights. Nobody can be on her that soon; what a player can land on
 * is the lamp that is dark in the chase until one whole attack has passed (`armed`).
 */
export const FERRY_LAMP_ON_F = 12

// --- The steam flight ------------------------------------------------------------------------------

export const FERRY_FLIGHT_F = 90
/** How high the arc rises over the straight line from the boiler to the flag. */
export const FERRY_FLIGHT_UP_PX = 96

// --- CLANG and CLONK -------------------------------------------------------------------------------

export const FERRY_BUMP_VX = -2.25
export const FERRY_BUMP_VY = -2.5
/**
 * Frames between two pushes: fewer than the 14 he is in the air for after one, so that whoever comes down on
 * the wheelhouse hops back over its roof to the boiler and never sinks into it.
 */
export const FERRY_BUMP_COOLDOWN_F = 10

// --- The attacks -----------------------------------------------------------------------------------

/** No warning may be shorter than this (the floor of the first Ferrier). */
export const FERRY_TELEGRAPH_MIN_F = 18
/** Frames Pip is on the deck before the first warning. */
export const FERRY_FIRST_F = 30

export const FERRY_CRATE_PX = 72
export const FERRY_CRATE_W = 48
export const FERRY_CRATE_H = 32
/** How high over the deck it hangs before it falls. */
export const FERRY_CRATE_UP_PX = 96
export const FERRY_CRATE_WARN_F = 48
export const FERRY_CRATE_FALL_F = 8
/** Frames it still hurts after it has hit the deck. */
export const FERRY_CRATE_CRASH_F = 6
export const FERRY_CRATE_WRECK_F = 40
export const FERRY_CRATE_REST_F = 66
const CRATE_F = FERRY_CRATE_WARN_F + FERRY_CRATE_FALL_F + FERRY_CRATE_CRASH_F + FERRY_CRATE_WRECK_F + FERRY_CRATE_REST_F

export const FERRY_BARREL_SIZE = 16
/** The hatch before the boiler it comes out of, and the one it drops through: their middles. */
export const FERRY_BARREL_FROM_PX = 136
export const FERRY_BARREL_TO_PX = 72
export const FERRY_BARREL_SPEED = 1.5
export const FERRY_BARREL_WARN_F = 42
export const FERRY_BARREL_ROLL_F = 43
export const FERRY_BARREL_REST_F = 70
/** It comes up at the foot of the boiler and rolls off: whoever stands there against the wall is left alone. */
export const FERRY_BARREL_MILD_F = 9
const BARREL_F = FERRY_BARREL_WARN_F + FERRY_BARREL_ROLL_F + FERRY_BARREL_REST_F

export type FerryAttack = 'crate' | 'barrel'
/** What each round throws, over and over. */
export const FERRY_ATTACKS: readonly (readonly FerryAttack[])[] = [['crate'], ['barrel'], ['crate', 'barrel']]

export type FerryPhase = 'rest' | 'warn' | 'live' | 'wreck'

export interface FerryState {
  /** 0, 1, 2; 3 once the fight is won. */
  round: number
  hitsLanded: number
  clangs: number
  clonks: number
  lastBump: 'lamp-dark' | 'body' | null
  /** Frames a crate or a barrel hurt Pip. */
  damageTaken: number
  /** Fixed steps since the fight started; a death does not reset it. */
  frames: number
  /** Her stern's x this frame, and how far she moved in it. */
  x: number
  dx: number
  /** Frames she has lain in or sailed from this round's berth; 0 while she is on her way to it. */
  mooredF: number
  /** Pip last stood on her deck, not on a pier, a container or an Echo. */
  aboard: boolean
  /** Frames until the next warning may start. */
  waitF: number
  /** Round 3: Pip has stood on her deck in this try; and a whole attack has passed since, so the lamp counts. */
  cameAboard: boolean
  armed: boolean
  /** Which attack of the round's list, and its frame; -1 between attacks. */
  attack: number
  attackF: number
  bumpCooldown: number
  /** Frames into the steam flight, -1 while Pip is his own man; and where it started. */
  flightF: number
  flightX: number
  flightFeet: number
}

export function createFerryState(): FerryState {
  return {
    round: 0,
    hitsLanded: 0,
    clangs: 0,
    clonks: 0,
    lastBump: null,
    damageTaken: 0,
    frames: 0,
    x: FERRY_BERTH_COLS[0] * TILE,
    dx: 0,
    mooredF: 0,
    aboard: false,
    waitF: FERRY_FIRST_F,
    cameAboard: false,
    armed: false,
    attack: 0,
    attackF: -1,
    bumpCooldown: 0,
    flightF: -1,
    flightX: 0,
    flightFeet: 0,
  }
}

export function ferryDefeated(s: FerryState): boolean {
  return s.round >= FERRY_ROUNDS
}

export function ferryLampLit(s: FerryState): boolean {
  if (ferryDefeated(s) || s.mooredF < FERRY_LAMP_ON_F) return false
  // In the chase the lamp waits for one whole attack since Pip came aboard in this try: until then it is
  // dark, as it already is before she moors, and a landing on it only clangs.
  return s.round !== FERRY_ROUNDS - 1 || s.armed
}

/** The attack that is under way, or null between attacks. */
export function ferryAttack(s: FerryState): FerryAttack | null {
  return s.attackF < 0 || ferryDefeated(s) ? null : FERRY_ATTACKS[s.round][s.attack]
}

export function ferryPhase(s: FerryState): FerryPhase {
  const kind = ferryAttack(s)
  if (kind === null) return 'rest'
  const f = s.attackF
  if (kind === 'crate') {
    if (f < FERRY_CRATE_WARN_F) return 'warn'
    if (f < FERRY_CRATE_WARN_F + FERRY_CRATE_FALL_F + FERRY_CRATE_CRASH_F) return 'live'
    return f < CRATE_F - FERRY_CRATE_REST_F ? 'wreck' : 'rest'
  }
  if (f < FERRY_BARREL_WARN_F) return 'warn'
  return f < FERRY_BARREL_WARN_F + FERRY_BARREL_ROLL_F ? 'live' : 'rest'
}

/** One frame of the timers and the attack cycle. */
export function advanceFerry(s: FerryState): void {
  s.frames += 1
  if (s.bumpCooldown > 0) s.bumpCooldown -= 1
  if (ferryDefeated(s) || s.flightF >= 0) return
  const chase = s.round === FERRY_ROUNDS - 1
  if (chase && s.aboard && !s.cameAboard) {
    s.cameAboard = true
    // Catching her early, still in her cast-off's puff and cough, starts the first attack at once with its
    // full warning. A later boarding keeps the usual wait.
    const out = s.x - FERRY_BERTH_COLS[FERRY_ROUNDS - 1] * TILE
    if (s.dx > 0 && out < FERRY_CAST_OFF_PX && s.attackF < 0) s.waitF = 1
  }
  const kind = ferryAttack(s)
  if (kind !== null) {
    s.attackF += 1
    const dangerEnd = kind === 'crate' ? FERRY_CRATE_WARN_F + FERRY_CRATE_FALL_F + FERRY_CRATE_CRASH_F : FERRY_BARREL_WARN_F + FERRY_BARREL_ROLL_F
    if (chase && s.cameAboard && s.attackF === dangerEnd) s.armed = true
    if (s.attackF < (kind === 'crate' ? CRATE_F : BARREL_F)) return
    // Its rest is over: the next one warns at once if he is still aboard.
    s.attack = (s.attack + 1) % FERRY_ATTACKS[s.round].length
    s.attackF = s.aboard ? 0 : -1
    s.waitF = FERRY_FIRST_F
    return
  }
  if (!s.aboard) {
    s.waitF = FERRY_FIRST_F
    return
  }
  s.waitF -= 1
  if (s.waitF <= 0) s.attackF = 0
}

function calm(s: FerryState): void {
  s.aboard = false
  s.waitF = FERRY_FIRST_F
  s.cameAboard = false
  s.armed = false
  s.attack = 0
  s.attackF = -1
  s.bumpCooldown = 0
}

/** After a death: the round starts over, finished rounds stay finished, and the counters keep counting. */
export function respawnFerry(s: FerryState): void {
  calm(s)
  s.flightF = -1
}

/** The crate's box this frame, written into `out`; false while there is none. */
export function ferryCrateBox(s: FerryState, out: BoxOut): boolean {
  if (ferryAttack(s) !== 'crate') return false
  const fall = s.attackF - FERRY_CRATE_WARN_F
  out.x = s.x + FERRY_CRATE_PX
  out.w = FERRY_CRATE_W
  out.h = FERRY_CRATE_H
  const up =
    fall < 0 ? FERRY_CRATE_UP_PX : fall < FERRY_CRATE_FALL_F ? (FERRY_CRATE_UP_PX * (FERRY_CRATE_FALL_F - 1 - fall)) / FERRY_CRATE_FALL_F : 0
  out.y = FERRY_DECK_Y - FERRY_CRATE_H - up
  return true
}

/** The rolling barrel's box this frame, written into `out`; false while none rolls. */
export function ferryBarrelBox(s: FerryState, out: BoxOut): boolean {
  const roll = s.attackF - FERRY_BARREL_WARN_F
  if (ferryAttack(s) !== 'barrel' || roll < 0 || roll >= FERRY_BARREL_ROLL_F) return false
  out.x = s.x + FERRY_BARREL_FROM_PX - FERRY_BARREL_SPEED * roll - FERRY_BARREL_SIZE / 2
  out.y = FERRY_DECK_Y - FERRY_BARREL_SIZE
  out.w = FERRY_BARREL_SIZE
  out.h = FERRY_BARREL_SIZE
  return true
}

function overlaps(px: number, py: number, pw: number, ph: number, x: number, y: number, w: number, h: number): boolean {
  return px < x + w && px + pw > x && py < y + h && py + ph > y
}

/** True when a falling crate or a rolling barrel touches Pip this frame; it counts on `damageTaken`. */
export function ferryHitsPlayer(s: FerryState, px: number, py: number, pw: number, ph: number, scratch: BoxOut): boolean {
  if (ferryPhase(s) !== 'live') return false
  if (ferryAttack(s) === 'barrel' && s.attackF < FERRY_BARREL_WARN_F + FERRY_BARREL_MILD_F) return false
  if (!(ferryAttack(s) === 'crate' ? ferryCrateBox(s, scratch) : ferryBarrelBox(s, scratch))) return false
  if (!overlaps(px, py, pw, ph, scratch.x, scratch.y, scratch.w, scratch.h)) return false
  s.damageTaken += 1
  return true
}

/** True when a falling Pip comes down on the top of the boiler, wherever on it: on the lamp or beside it. */
export function ferryLampBand(s: FerryState, px: number, py: number, pw: number, ph: number, falling: boolean, prevFeet: number): boolean {
  const left = s.x + FERRY_BOILER_PX
  if (!falling || px + pw <= left || px >= left + FERRY_BOILER_W) return false
  const onLamp = Math.abs(px + pw / 2 - (s.x + FERRY_LAMP_PX)) <= FERRY_LAMP_HALF_W
  const top = FERRY_DECK_Y - FERRY_BOILER_H - (onLamp ? FERRY_LAMP_H : 0)
  const bottom = FERRY_DECK_Y - FERRY_BOILER_H + FERRY_LEDGE_PX
  const feet = py + ph
  return (feet >= top && feet <= bottom) || (prevFeet <= bottom && feet >= top)
}

/**
 * A landing on the lit lamp, however he got there: the boiler bursts. The round is over at once; unless it
 * was the last, the steam flight to the next flag starts from where he is.
 */
export function ferryStrike(s: FerryState, px: number, py: number, pw: number, ph: number, falling: boolean, prevFeet: number): boolean {
  if (s.flightF >= 0 || !ferryLampLit(s) || !ferryLampBand(s, px, py, pw, ph, falling, prevFeet)) return false
  s.round += 1
  s.hitsLanded += 1
  s.mooredF = 0
  calm(s)
  if (ferryDefeated(s)) return true
  s.flightF = 0
  s.flightX = px
  s.flightFeet = py + ph
  return true
}

/**
 * The walls of the boiler and the wheelhouse, written into `boiler` and `house`. Neither has a top: a landing
 * there is the lamp's or a CLONK.
 */
export function ferryWalls(s: FerryState, boiler: BoxOut, house: BoxOut): void {
  boiler.x = s.x + FERRY_BOILER_PX
  boiler.y = FERRY_DECK_Y - FERRY_BOILER_H + FERRY_LEDGE_PX
  boiler.w = FERRY_BOILER_W
  boiler.h = FERRY_BOILER_H - FERRY_LEDGE_PX
  house.x = s.x + FERRY_HOUSE_PX
  house.y = FERRY_DECK_Y - FERRY_HOUSE_H
  house.w = FERRY_HOUSE_W
  house.h = FERRY_HOUSE_H
}

/** A push as the sim applies it. */
export interface FerryPush {
  vx: number
  vy: number
}

/**
 * A CLANG or a CLONK: at most one in `FERRY_BUMP_COOLDOWN_F` frames, written into `out`. He gets into the
 * wheelhouse through its roof, for the walls stop him everywhere else. On foot his speed counts from the deck,
 * in the air from the water.
 */
export function ferryBump(
  s: FerryState, px: number, py: number, pw: number, ph: number, falling: boolean, prevFeet: number, out: FerryPush,
): boolean {
  if (s.flightF >= 0 || s.mooredF === 0 || ferryDefeated(s) || s.bumpCooldown > 0) return false
  const onFoot = !falling && py + ph === FERRY_DECK_Y && s.aboard
  if (ferryLampBand(s, px, py, pw, ph, falling, prevFeet)) {
    if (ferryLampLit(s)) return false
    s.clangs += 1
    s.lastBump = 'lamp-dark'
  } else if (
    (falling || onFoot) &&
    (overlaps(px, py, pw, ph, s.x + FERRY_BOILER_PX, FERRY_DECK_Y - FERRY_BOILER_H, FERRY_BOILER_W, FERRY_BOILER_H) ||
      overlaps(px, py, pw, ph, s.x + FERRY_HOUSE_PX, FERRY_DECK_Y - FERRY_HOUSE_H, FERRY_HOUSE_W, FERRY_HOUSE_H))
  ) {
    s.clonks += 1
    s.lastBump = 'body'
  } else {
    return false
  }
  s.bumpCooldown = FERRY_BUMP_COOLDOWN_F
  out.vx = FERRY_BUMP_VX + (onFoot ? 0 : s.dx)
  out.vy = FERRY_BUMP_VY
  return true
}

/** The physics keeps every place on the 1/32 px lattice; the arc does too. */
const LATTICE = 32

/** Where the steam has Pip `f` frames into the flight: his left edge and his feet, written into `out`. */
export function ferryFlightAt(s: FerryState, f: number, out: { x: number; feet: number }): void {
  const t = f / FERRY_FLIGHT_F
  const toX = FERRY_FLAG_COLS[s.round] * TILE + 2
  const x = s.flightX + (toX - s.flightX) * t
  const feet = s.flightFeet + (FERRY_DECK_Y - s.flightFeet) * t - 4 * FERRY_FLIGHT_UP_PX * t * (1 - t)
  out.x = Math.round(x * LATTICE) / LATTICE
  out.feet = Math.round(feet * LATTICE) / LATTICE
}
