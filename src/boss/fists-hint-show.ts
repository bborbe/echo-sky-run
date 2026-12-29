// What the FISTS hint shows and when: the stage it is in, by what the player has done, and its pictures.
// The paths it shows are stepped in `fists-hint.ts`.

import type { BoxOut } from '../game/props.ts'
import type { BossEcho } from '../game/sim.ts'
import { RUN_MAX, SMALL_W } from '../physics/constants.ts'
import {
  clampClapX,
  FISTS_CENTER_X,
  FISTS_CHARGE_H,
  FISTS_CHARGE_SPEED,
  FISTS_CHARGE_W,
  FISTS_CLAP_HALF_W,
  FISTS_CRASH_F,
  FISTS_FLOOR_Y,
  FISTS_HINT_AFTER_F,
  FISTS_HINT_CLEAR_F,
  FISTS_HINT_OFFSET,
  FISTS_HINT_W,
  FISTS_HINT_Y,
  FISTS_LOOSE_F,
  FISTS_MISS_F,
  FISTS_NEAR_FIST_OFFSET,
  FISTS_OPEN_ANNOUNCE_F,
  FISTS_OPEN_CLOCK_F,
  FISTS_RING_FOLLOW_F,
  FISTS_ROOM_LEFT,
  FISTS_ROOM_RIGHT,
  FISTS_ROUND_REST_F,
  FISTS_STUCK_FIST_Y,
  FISTS_WALK_SPEED,
  fistsHintBox,
  fistsHintDue,
  fistsHintShown,
  fistsHintSpotX,
  fistsOnEcho,
  fistsSlamIn,
  fistsSpotIsNext,
  type BossEchoRef,
  type FistsRound,
  type FistsState,
} from './fists.ts'
import { FISTS_LYING_SPOT_PX, type FistsMoves, type FistsPath } from './fists-hint.ts'
import { FISTS_AWAY_ROOM_PX } from './fists-pose.ts'
import { put, type MutableSprite } from './fists-sprites.ts'

/** The mark on the floor's front edge, under the resting fist and never on the ring's own rows. */
export const FISTS_MARK_W = 40
export const FISTS_MARK_H = 9
export const FISTS_MARK_Y = FISTS_FLOOR_Y
/** The dashed figure's picture: 18 × 18, its feet on the second row from below. */
export const FISTS_FIGURE_W = 18
export const FISTS_FIGURE_H = 18
/** A dot of the path, and how many steps apart two dots are. */
export const FISTS_DOT = 4
const DOT_EVERY_F = 5
/** The last steps without dots, so none lies on the arrow over the lamp. */
const DOTS_END_F = 5
/** The still figure over the lamp hangs this many steps before the landing, clear of lamp and arrow. */
const STILL_F = 8
/** Frames the figure stays on the lamp before the move starts over. */
const FIGURE_HOLD_F = 34
/** The caps stand beside the spot, away from him: this far from its middle. */
const CAP_GAP = 21
export const FISTS_CAP_H = 17
/** Frames before a press on which its cap lights, and how long it stays lit. */
const CAP_LEAD_F = 12
const CAP_LIT_F = 20
/** Frames the figure stands on the player's Echo before it leaps. */
const LEAP_WAIT_F = 14
/** Pip is on the mark within this many px, and in the air over ground that works within these. */
const ON_MARK_PX = 10
const NEAR_MIN_PX = 36
const NEAR_MAX_PX = 78
/** On the way down below this height an Echo no longer leads to the lamp. */
const ECHO_LOW_PX = 34
/** Frames of life an Echo needs for the leap, and to be climbed from the floor first. */
const LEAP_LIFE_F = 50
const CLIMB_LIFE_F = 110
/** With a fist due where he is, the leap is offered until this many frames before the slam. */
export const FISTS_LEAP_CLEAR_F = 25
/** The same for leaving the Echo: he still has to land on it and leap. */
const ECHO_CLEAR_F = 60
/** The dashed Echo's ghost above its platform: 18 × 18, centred on the hint's 32-wide platform. */
export const FISTS_HINT_ECHO_W = 18
export const FISTS_HINT_ECHO_H = 18
/** The arrow over the mark while nobody stands on it. */
const HERE_W = 13
const HERE_H = 9
/** The card behind the Echo and its keys: this far past the mark's middle towards him, and this far over the Echo. */
const CARD_IN_PX = 19
const CARD_UP_PX = 32
/** As wide as two keys of the usual names, and as one. */
const CARD_WIDE_PX = 100
const CARD_NARROW_PX = 62
/** The top of the key over Pip's head, over his feet: clear of the timer ring of an Echo he stands on. */
const OVER_HEAD_PX = 52

// --- Rounds 2 and 3 ---
/** How long the player is left alone in a round, counted from its first attack: 8 seconds. The same after a hit. */
export const FISTS_LATER_HINT_F = 480
/** How long the jump is shown to somebody who asked for an Echo on the floor, and the frames it takes to get one out. */
const ASKED_F = 120
const DROP_NEEDS_F = 35
/** Nobody is asked onto the mark in the last frames before he is struck there: he still has to jump and leave the Echo. */
export const FISTS_BAIT_CLEAR_F = 64
/** Frames of the opening it takes to get up onto the near fist and onto the lamp, and from the near fist alone. */
const CLIMB_NEEDS_F = 100
const CLIMB_ON_NEEDS_F = 45
const LYING_NEEDS_F = 60
/** Pip's half width, and a little more. */
const PIP_REACH_PX = 8
const PIP_HALF_W = SMALL_W / 2
/** Round 2: Pip is this far on the Baron's side of the clap's middle before the inward way is the shorter one. */
const INWARD_PX = 24
/** Beyond an Echo in the charge's way by this much nothing reaches him; so much room it takes there. */
const BEYOND_ECHO_PX = 10
const BEYOND_ROOM_PX = 16
/** Round 3: frames the figure stands on its Echo before the move starts over: he has to wait there. */
const WAIT_SHOWN_F = 70
/** The clock over the head of a Pip who waits where he should: 13 × 13. */
const WAIT_S = 13

/**
 * What the hint shows, by what the player has done: `move` the whole move from the mark, `echo` the Echo
 * key while he is in the air over the mark, `leap` the way from the Echo he left. In rounds 2 and 3: `bait`
 * the Echo he leaves (in round 2 he gets away from it, in round 3 he stays on it), `air` its key while he is in the air, `flee` the key that takes him
 * out of danger, `drop` the jump for an Echo right where he is (round 3 comes too fast to run from), `wait` the
 * clock over a Pip who stands on the Echo the charge will trip on, `climb` the way over the near fist, `floor`
 * the jump onto the lying lamp.
 */
export type FistsHintStage = 'off' | 'move' | 'echo' | 'leap' | 'bait' | 'air' | 'flee' | 'drop' | 'wait' | 'climb' | 'floor'

export interface Hint {
  stage: FistsHintStage
  /** Fixed steps into the stage's picture. */
  clock: number
  /** The side of him it is shown on. */
  side: -1 | 1
  /** Pip stood on the mark on the latest step. */
  onMark: boolean
  /** Pip stands on the Echo he left, so the leap is due now. */
  onEcho: boolean
  /** Pip's feet over the floor on the latest step, and whether he was falling. */
  height: number
  falling: boolean
  /** The newest Echo looked at, and whether a leap from it lands on the lamp. */
  echoX: number
  echoY: number
  usable: boolean
  /** Rounds 2 and 3: the round the clocks below belong to, and whether its first attack has come. */
  round: FistsRound
  begun: boolean
  /** Frames he has had in this round, across deaths, since its first attack or his last hit in it. */
  alone: number
  /** Frames left in which the jump is shown to somebody who has just asked for an Echo on the floor. */
  asked: number
  /** Frames since the round started or started over. */
  sinceStart: number
  /** Where Pip is, for the key that follows him. */
  mid: number
  feet: number
  /** Where the lying Baron is that `moves.own` was aimed at; NaN before. */
  aimedX: number
  aimedSide: -1 | 1
  /**
   * True while the way out is a jump and a direction together (round 2's clap: out of the closing fists):
   * the hint draws the jump key beside the direction, as round 1's leap does. False for a walk-only flee.
   */
  jumpWay: boolean
}

export function createHint(): Hint {
  return {
    stage: 'off', clock: 0, side: -1, onMark: false, onEcho: false, height: 0, falling: false,
    echoX: Number.NaN, echoY: 0, usable: false, round: 1, begun: false, alone: 0, asked: 0, sinceStart: 0,
    mid: 0, feet: 0, aimedX: Number.NaN, aimedSide: -1, jumpWay: false,
  }
}

/** The round starts over, or another one starts: nothing is shown, but the time he has had alone stays. */
export function restartHint(hint: Hint): void {
  hint.stage = 'off'
  hint.onMark = false
  hint.asked = 0
  hint.sinceStart = 0
}

/**
 * Rounds 2 and 3: he has pressed the Echo key on the floor, where none can be left. He knows what he wants and
 * not how, so he is shown the jump at once, and from now on the whole move, without the 8 seconds alone.
 */
export function askHint(hint: Hint): void {
  if (hint.round === 1) return
  hint.asked = ASKED_F
  hint.alone = Math.max(hint.alone, FISTS_LATER_HINT_F + 1)
}

/** A hit: he knows the move, so he is left alone for as long again. */
export function hintAfterHit(hint: Hint): void {
  hint.stage = 'off'
  hint.alone = 0
  hint.asked = 0
}

/** The step a short showing starts on: the jump's cap lights with it. */
function shortStart(moves: FistsMoves): number {
  return moves.left.jumpAt - CAP_LEAD_F
}

/**
 * True when a showing that starts now gets its figure onto the lamp. Where the next fist comes down on the
 * mark it is cut short before the slam, so there it only starts early enough: never a flash of it.
 */
function showingFits(moves: FistsMoves, state: FistsState, slamIn: number): boolean {
  return !fistsSpotIsNext(state) || slamIn - FISTS_HINT_CLEAR_F >= moves.left.length - shortStart(moves)
}

/** Decide what the hint shows after this step, from where Pip is and the Echoes that are alive. */
export function stepHint(
  hint: Hint, moves: FistsMoves, state: FistsState, mid: number, feet: number, echoes: readonly BossEcho[],
): void {
  hint.mid = mid
  hint.feet = feet
  if (state.round !== 1) {
    stepLaterHint(hint, moves, state, mid, feet, echoes)
    return
  }
  const was = hint.stage
  const echo = echoes.length > 0 ? echoes[echoes.length - 1] : null
  if (echo === null) {
    hint.usable = false
    hint.echoX = Number.NaN
  } else if (echo.x !== hint.echoX || echo.y !== hint.echoY) {
    // Stepped once per Echo: an Echo in this room never moves.
    hint.usable = moves.aimFrom(echo.x, echo.y)
    hint.echoX = echo.x
    hint.echoY = echo.y
  }

  const slamIn = fistsSlamIn(state)
  const off = Math.abs(mid - FISTS_CENTER_X)
  const height = FISTS_FLOOR_Y - feet
  hint.onEcho = false
  const onMark = height < 1 && Math.abs(mid - fistsHintSpotX(state)) <= ON_MARK_PX
  if (!fistsHintDue(state)) hint.stage = 'off'
  else if (
    echo !== null && hint.usable && slamIn >= FISTS_LEAP_CLEAR_F &&
    (echo.life ?? CLIMB_LIFE_F) >= (feet <= echo.y + 1 ? LEAP_LIFE_F : CLIMB_LIFE_F)
  ) {
    hint.stage = 'leap'
    hint.side = echo.x + echo.w / 2 < FISTS_CENTER_X ? -1 : 1
    hint.onEcho = Math.abs(feet - echo.y) < 1 && mid > echo.x - 6 && mid < echo.x + echo.w + 6
  } else if (echo === null && height > 4 && off >= NEAR_MIN_PX && off <= NEAR_MAX_PX && slamIn >= ECHO_CLEAR_F) {
    hint.stage = 'echo'
    hint.side = state.pipSide
  } else if (fistsHintShown(state) && (was === 'move' || showingFits(moves, state, slamIn))) {
    hint.stage = 'move'
    hint.side = state.pipSide
  } else hint.stage = 'off'

  hint.clock = hint.stage === was ? hint.clock + 1 : 0
  // Where the next fist ends the showing, the figure does not stand about first.
  if (hint.stage === 'move' && was !== 'move' && fistsSpotIsNext(state)) hint.clock = shortStart(moves)
  if (hint.stage === 'move') {
    const path = moves.onSide(hint.side)
    // He has just stepped onto the mark: the figure starts from there with him.
    if (onMark && !hint.onMark) hint.clock = path.jumpAt - CAP_LEAD_F
    if (hint.clock >= path.length + FIGURE_HOLD_F) hint.clock = 0
  } else if (hint.stage === 'leap' && hint.clock >= LEAP_WAIT_F + moves.own.length + FIGURE_HOLD_F) hint.clock = 0
  hint.onMark = onMark
  hint.falling = height < hint.height
  hint.height = height
}

// --- Rounds 2 and 3: what is shown when ------------------------------------------------------------

/** Frames until he can hurt Pip, were Pip to do nothing; Infinity while he is open. */
export function fistsHarmIn(state: FistsState): number {
  const f = state.stageFrame
  const again = FISTS_ROUND_REST_F + FISTS_OPEN_ANNOUNCE_F
  const walk = Math.abs(state.bossX - FISTS_CENTER_X) / FISTS_WALK_SPEED
  switch (state.stage) {
    case 'cover':
    case 'ready':
      return state.roundRest + FISTS_OPEN_ANNOUNCE_F
    case 'clap-announce':
    case 'charge-announce':
      return FISTS_OPEN_ANNOUNCE_F - f
    case 'miss':
      return FISTS_MISS_F - f + again
    case 'loose':
      return FISTS_LOOSE_F - f + again
    case 'crash':
      return FISTS_CRASH_F - f + walk + again
    case 'getup':
      return walk + again
    case 'clap-close':
    case 'clap-after':
    case 'charge':
      return 0
    default:
      return Number.POSITIVE_INFINITY
  }
}

/** True when his next attack goes over the mark on `side`, with Pip where he is. */
function baitSpotIsNext(state: FistsState, side: -1 | 1, mid: number): boolean {
  if (state.round === 3) return state.stage !== 'charge-announce' || state.chargeDir === side
  const x = state.stage === 'clap-announce' ? state.targetX : clampClapX(mid)
  return Math.abs(x - (FISTS_CENTER_X + side * FISTS_HINT_OFFSET)) < FISTS_CLAP_HALF_W + PIP_REACH_PX
}

/** True when `echo` is still there when the charge gets to it. */
function lastsUntilTheCharge(state: FistsState, echo: BossEchoRef): boolean {
  const running = state.stage === 'charge'
  const way = (echo.x + echo.w / 2 - state.bossX) * state.chargeDir - FISTS_CHARGE_W / 2
  const wait = running ? 0 : FISTS_OPEN_ANNOUNCE_F - state.stageFrame
  return (echo.life ?? Number.POSITIVE_INFINITY) > wait + Math.max(1, way / FISTS_CHARGE_SPEED)
}

/** Round 3: true while Pip stands on the Echo the charge is aimed at, which saves him as long as it lasts. */
function waitsOnEcho(state: FistsState, mid: number, feet: number): boolean {
  const echo = state.targetEcho
  if (echo === null || (state.stage !== 'charge-announce' && state.stage !== 'charge')) return false
  return fistsOnEcho(echo, mid - PIP_HALF_W, feet, 2 * PIP_HALF_W) && lastsUntilTheCharge(state, echo)
}

/** The way out of the announced attack for a Pip who is in it, or 0 for one who is safe where he is. */
export function fistsFleeWay(state: FistsState, mid: number, feet: number): -1 | 0 | 1 {
  if (state.stage === 'clap-announce') {
    // While the clap still follows him there is nothing to run from.
    if (state.targetEcho === null && state.stageFrame < FISTS_RING_FOLLOW_F) return 0
    const off = mid - state.targetX
    if (Math.abs(off) >= FISTS_CLAP_HALF_W + PIP_REACH_PX) return 0
    // Never towards a wall that is near: there he would still stand in the clap.
    if (state.targetX - FISTS_ROOM_LEFT < FISTS_AWAY_ROOM_PX) return 1
    if (FISTS_ROOM_RIGHT - state.targetX < FISTS_AWAY_ROOM_PX) return -1
    // To the outside, as the figure goes, where he has the near fist before him again; inward only for
    // somebody who is well on that way already.
    const outside: -1 | 1 = state.targetX < FISTS_CENTER_X ? -1 : 1
    return off * outside < -INWARD_PX ? (outside < 0 ? 1 : -1) : outside
  }
  const running = state.stage === 'charge'
  // On his way to an Echo there is still time for a Pip who is running ahead of him.
  if ((state.stage === 'charge-announce' || (running && state.targetEcho !== null)) && state.chargeDir !== 0) {
    const dir = state.chargeDir
    if (running && (mid - state.bossX) * dir <= 0) return 0
    if ((mid - FISTS_CENTER_X) * dir <= -(FISTS_CHARGE_W / 2 + PIP_REACH_PX)) return 0
    const back: -1 | 1 = dir < 0 ? 1 : -1
    if (state.targetEcho === null) return back
    const echoX = state.targetEcho.x + state.targetEcho.w / 2
    // On the Echo, or about to come down on it: there he is safe, and all he has to do is wait.
    const over = fistsOnEcho(state.targetEcho, mid - PIP_HALF_W, feet, 2 * PIP_HALF_W) ||
      (feet < state.targetEcho.y + 1 && Math.abs(mid - echoX) < state.targetEcho.w / 2)
    if (over && lastsUntilTheCharge(state, state.targetEcho)) return 0
    // Above his lowered head, or behind the Echo he will trip on.
    if (!over && FISTS_FLOOR_Y - feet > FISTS_CHARGE_H + 4) return 0
    // With the Echo close to him his first step hurts beyond it as well, so there Pip has to be clear of that too.
    const beyond = Math.max((echoX - FISTS_CENTER_X) * dir + BEYOND_ECHO_PX, FISTS_CHARGE_W / 2 + FISTS_CHARGE_SPEED + PIP_REACH_PX)
    const ahead = (mid - FISTS_CENTER_X) * dir
    if (ahead >= beyond) return 0
    const wall = dir < 0 ? FISTS_ROOM_LEFT : FISTS_ROOM_RIGHT
    if (Math.abs(wall - echoX) < BEYOND_ROOM_PX) return back
    if (running) return dir
    // The quicker way: behind the Echo, or behind his own back. To the Echo Pip has longer, until he gets there.
    const longer = Math.max(0, beyond - FISTS_CHARGE_W) * (RUN_MAX / FISTS_CHARGE_SPEED)
    return ahead + FISTS_CHARGE_W / 2 + PIP_REACH_PX < beyond - ahead - longer ? back : dir
  }
  return 0
}

function stepLaterHint(
  hint: Hint, moves: FistsMoves, state: FistsState, mid: number, feet: number, echoes: readonly BossEcho[],
): void {
  if (hint.round !== state.round) {
    hint.round = state.round
    hint.begun = false
    hint.alone = 0
    hint.sinceStart = 0
  }
  if (hint.begun) hint.alone += 1
  // He stands about at first; the player's own time begins with his first attack.
  if (state.stage !== 'between' && state.roundRest === 0) hint.begun = true
  hint.sinceStart += 1
  if (hint.asked > 0) hint.asked -= 1

  const was = hint.stage
  const wasSide = hint.side
  const height = FISTS_FLOOR_Y - feet
  const wasOnEcho = hint.onEcho
  hint.onEcho = false
  let spotX = Number.NaN
  hint.stage = 'off'
  hint.jumpWay = false
  if (state.hp > 0 && (hint.asked > 0 || (hint.alone > FISTS_LATER_HINT_F && hint.sinceStart >= FISTS_HINT_AFTER_F))) {
    const left = FISTS_OPEN_CLOCK_F - state.stageFrame
    if (state.stage === 'stuck') {
      const side = state.stuckSide < 0 ? -1 : 1
      spotX = FISTS_CENTER_X + side * FISTS_NEAR_FIST_OFFSET
      hint.onEcho = Math.abs(feet - FISTS_STUCK_FIST_Y) < 1 && Math.abs(mid - spotX) < 22
      if (left >= (feet <= FISTS_STUCK_FIST_Y + 1 ? CLIMB_ON_NEEDS_F : CLIMB_NEEDS_F)) {
        hint.stage = 'climb'
        hint.side = side
      }
    } else if (state.stage === 'lying') {
      if (left >= LYING_NEEDS_F && aimLying(hint, moves, state, mid)) {
        hint.stage = 'floor'
        hint.side = hint.aimedSide
        spotX = state.bossX + hint.side * FISTS_LYING_SPOT_PX
      }
    } else hint.stage = baitStage(hint, moves, state, mid, feet, echoes, was)
    if (hint.stage === 'bait') spotX = FISTS_CENTER_X + hint.side * FISTS_HINT_OFFSET
  }

  hint.clock = hint.stage === was && (hint.side === wasSide || hint.stage === 'flee' || hint.stage === 'air') ? hint.clock + 1 : 0
  const onMark = height < 1 && Math.abs(mid - spotX) <= ON_MARK_PX
  if (hint.stage === 'bait' || hint.stage === 'climb') {
    const path = hint.stage === 'bait' ? moves.bait(hint.side, state.round) : moves.climb(hint.side)
    const rest = hint.stage === 'bait' && state.round === 3 ? WAIT_SHOWN_F : FIGURE_HOLD_F
    if (hint.clock === 0 || (onMark && !hint.onMark)) hint.clock = path.jumpAt - CAP_LEAD_F
    if (hint.onEcho && !wasOnEcho) hint.clock = path.leapAt - CAP_LEAD_F
    if (hint.clock >= path.length + rest) hint.clock = hint.onEcho ? path.leapAt - CAP_LEAD_F : path.jumpAt - CAP_LEAD_F
  } else if (hint.stage === 'floor') {
    if (onMark && !hint.onMark) hint.clock = 0
    if (hint.clock >= LEAP_WAIT_F + moves.own.length + FIGURE_HOLD_F) hint.clock = 0
  }
  hint.onMark = onMark
  hint.falling = height < hint.height
  hint.height = height
}

/** True when Pip stands on something he can jump from: the floor or an Echo's top. */
function standsOnGround(feet: number, mid: number, echoes: readonly BossEcho[]): boolean {
  if (FISTS_FLOOR_Y - feet < 1) return true
  for (let i = 0; i < echoes.length; i++) {
    const e = echoes[i]
    if (Math.abs(feet - e.y) < 1 && mid - PIP_HALF_W + 2 * PIP_HALF_W > e.x && mid - PIP_HALF_W < e.x + e.w) return true
  }
  return false
}

/** Before he is open: the Echo to leave, its key in the air, or the way out of what is coming. Sets the side. */
function baitStage(
  hint: Hint, moves: FistsMoves, state: FistsState, mid: number, feet: number, echoes: readonly BossEcho[],
  was: FistsHintStage,
): FistsHintStage {
  const harmIn = fistsHarmIn(state)
  const way = fistsFleeWay(state, mid, feet)
  if (echoes.length > 0) {
    if (way === 0) return state.round === 3 && waitsOnEcho(state, mid, feet) ? 'wait' : 'off'
    hint.side = way
    // Round 2's clap closes on the floor: out of it is a jump and the way together, never the walk alone.
    hint.jumpWay = state.round === 2 && standsOnGround(feet, mid, echoes)
    return 'flee'
  }
  if (FISTS_FLOOR_Y - feet > 4 && harmIn > 0 && harmIn < Number.POSITIVE_INFINITY) {
    // Any Echo will do, wherever he is, but there is no room for one against a wall.
    const offWall = wallWay(mid)
    hint.side = offWall !== 0 ? offWall : state.pipSide
    return offWall !== 0 ? 'flee' : 'air'
  }
  // He asked for one here: the jump, if there is time for it and room.
  if (hint.asked > 0 && FISTS_FLOOR_Y - feet < 1 && harmIn > DROP_NEEDS_F) {
    const offWall = wallWay(mid)
    if (offWall !== 0) hint.side = offWall
    return offWall !== 0 ? 'flee' : 'drop'
  }
  const side = state.pipSide
  const spare = baitSpotIsNext(state, side, mid) ? harmIn - FISTS_BAIT_CLEAR_F : harmIn
  const path = moves.bait(side, state.round)
  const fits = harmIn > 0 && harmIn < Number.POSITIVE_INFINITY && spare >= (was === 'bait' ? 0 : path.length - path.jumpAt + CAP_LEAD_F)
  // In danger he is shown the way out before anything else; on the mark the mark's own key is one.
  if (way !== 0 && !(fits && hint.onMark)) {
    const offWall = wallWay(mid)
    hint.side = state.round === 3 && offWall !== 0 ? offWall : way
    if (state.round === 3 && offWall === 0) return 'drop'
    // Round 2's clap closes on the floor: out of it is a jump and the way together, never the walk alone.
    hint.jumpWay = state.round === 2 && standsOnGround(feet, mid, echoes)
    return 'flee'
  }
  if (!fits) return 'off'
  hint.side = side
  return 'bait'
}

/** The way off a wall too near for an Echo, which is as wide as the hint's; 0 where one fits. */
function wallWay(mid: number): -1 | 0 | 1 {
  if (mid < FISTS_ROOM_LEFT + FISTS_HINT_W / 2) return 1
  return mid > FISTS_ROOM_RIGHT - FISTS_HINT_W / 2 ? -1 : 0
}

/** Aim the jump at the lying lamp, from the side Pip is on unless a wall leaves no room there. Once per opening and side. */
function aimLying(hint: Hint, moves: FistsMoves, state: FistsState, mid: number): boolean {
  let side: -1 | 1 = mid < state.bossX ? -1 : 1
  const spotX = state.bossX + side * FISTS_LYING_SPOT_PX
  if (spotX < FISTS_ROOM_LEFT + PIP_REACH_PX || spotX > FISTS_ROOM_RIGHT - PIP_REACH_PX) side = side < 0 ? 1 : -1
  if (hint.aimedX !== state.bossX || hint.aimedSide !== side) {
    hint.aimedX = state.bossX
    hint.aimedSide = side
    hint.usable = moves.aimLying(state.bossX, side)
  }
  return hint.usable
}

// --- The pictures ---------------------------------------------------------------------------------

/** The dashed figure as it is on a step of a path: in the air with its arms up, else standing. */
function putFigure(sprites: MutableSprite[], n: number, path: FistsPath, at: number, side: -1 | 1, inAir: boolean): number {
  const x = Math.round(path.mid[at] - FISTS_FIGURE_W / 2)
  const y = Math.round(path.feet[at]) - FISTS_FIGURE_H + 1
  return put(sprites, n, 'fists-hint-pip', x, y, FISTS_FIGURE_W, FISTS_FIGURE_H, inAir ? 1 : 0, side > 0)
}

/** The path's dots from one step to another, leaving out where the figure stands still. */
function putDots(sprites: MutableSprite[], n: number, path: FistsPath, from: number, to: number): number {
  for (let i = from + DOT_EVERY_F; i < to; i += DOT_EVERY_F) {
    n = put(sprites, n, 'fists-hint-dot', Math.round(path.mid[i]) - 2, Math.round(path.feet[i]) - 9, FISTS_DOT, FISTS_DOT)
  }
  return n
}

/**
 * A key cap beside the spot. `frame` is 1 while its key is due, 0 before and after, and 2 in the still
 * pictures of reduced motion, where every cap is plain. `x` is the end next to him: the cap is as wide as
 * its key's name, which only the renderer knows, and grows away from him.
 */
function putCap(sprites: MutableSprite[], n: number, name: string, side: -1 | 1, spotX: number, y: number, frame: number): number {
  return put(sprites, n, name, spotX + side * CAP_GAP, y, FISTS_CAP_H, FISTS_CAP_H, frame, side > 0)
}

/** The mark at `spotX`, and an arrow over the figure's head for as long as nobody has come. */
function putMark(sprites: MutableSprite[], n: number, spotX: number, clock: number, here: boolean): number {
  n = put(sprites, n, 'fists-hint-mark', spotX - FISTS_MARK_W / 2, FISTS_MARK_Y, FISTS_MARK_W, FISTS_MARK_H)
  if (!here) return n
  const hop = (clock >> 3) % 2 === 0 ? 0 : 2
  return put(sprites, n, 'fists-hint-here', spotX - HERE_W / 2, FISTS_FLOOR_Y - FISTS_FIGURE_H - HERE_H - 4 + hop, HERE_W, HERE_H)
}

/** The pale card behind the Echo and the keys beside it: over window, board and arm they are hard to make out. */
function putCard(sprites: MutableSprite[], n: number, spotX: number, side: -1 | 1, w: number): number {
  const x = side < 0 ? spotX + CARD_IN_PX - w : spotX - CARD_IN_PX
  return put(sprites, n, 'fists-hint-card', x, FISTS_HINT_Y - CARD_UP_PX, w, CARD_UP_PX + 14)
}

/** True while the cap of a press on step `at` is lit. */
function capLit(clock: number, at: number): boolean {
  return clock >= at - CAP_LEAD_F && clock < at - CAP_LEAD_F + CAP_LIT_F
}

/** The hint's pictures for its stage, appended to the sprite list. Returns the new count. */
export function writeHint(
  state: FistsState, hint: Hint, moves: FistsMoves, reducedMotion: boolean, sprites: MutableSprite[], n: number, scratch: BoxOut,
): number {
  const side = hint.side
  if (hint.stage !== 'move' && hint.stage !== 'echo' && hint.stage !== 'leap') {
    return writeLaterHint(state, hint, moves, reducedMotion, sprites, n)
  }
  if (hint.stage === 'leap') {
    // From the Echo he left himself.
    const path = moves.own
    const spotX = hint.echoX + FISTS_HINT_W / 2
    const last = path.length - 1
    n = putDots(sprites, n, path, 0, last - DOTS_END_F)
    const at = Math.max(0, Math.min(last, hint.clock - LEAP_WAIT_F))
    if (reducedMotion) n = putFigure(sprites, n, path, last - STILL_F, side, true)
    else if (at > 0) n = putFigure(sprites, n, path, at, side, true)
    return putCap(sprites, n, 'fists-cap-leap', side, spotX, hint.echoY - 28, hint.onEcho || hint.height > FISTS_FLOOR_Y - hint.echoY ? 1 : 0)
  }

  const path = moves.onSide(side)
  const spotX = FISTS_CENTER_X + side * FISTS_HINT_OFFSET
  const last = path.length - 1
  fistsHintBox(state, scratch)
  n = putCard(sprites, n, spotX, side, CARD_WIDE_PX)
  n = putMark(sprites, n, spotX, reducedMotion ? 0 : hint.clock, hint.stage === 'move' && !hint.onMark && (reducedMotion || hint.clock < path.jumpAt))
  n = putDots(sprites, n, path, path.jumpAt, path.echoAt - 2)
  n = put(sprites, n, 'fists-hint', scratch.x, scratch.y, scratch.w, scratch.h)
  const echoY = scratch.y
  if (hint.stage === 'echo') {
    // He is in the air: only the key that is due now.
    const due = !hint.falling || hint.height > ECHO_LOW_PX
    return putCap(sprites, n, 'fists-cap-echo', side, spotX, echoY - 7, due ? 1 : 0)
  }

  n = putDots(sprites, n, path, path.leapAt, last - DOTS_END_F)
  const at = Math.min(last, hint.clock)
  if (reducedMotion || (at > path.echoAt && at >= path.leapAt)) {
    n = put(sprites, n, 'fists-hint-echo', spotX - FISTS_HINT_ECHO_W / 2, echoY - FISTS_HINT_ECHO_H, FISTS_HINT_ECHO_W, FISTS_HINT_ECHO_H)
  }
  if (reducedMotion) {
    n = putFigure(sprites, n, path, 0, side, false)
    n = putFigure(sprites, n, path, last - STILL_F, side, true)
  } else {
    n = putFigure(sprites, n, path, at, side, (at >= path.jumpAt && at < path.landAt) || at >= path.leapAt)
  }
  // The caps light with the figure; once Pip is on the mark himself, his own next key is the one that is lit.
  const jump = reducedMotion ? 2 : hint.onMark || capLit(hint.clock, path.jumpAt) ? 1 : 0
  const echo = reducedMotion ? 2 : !hint.onMark && capLit(hint.clock, path.echoAt) ? 1 : 0
  const leap = reducedMotion ? 2 : !hint.onMark && capLit(hint.clock, path.leapAt) ? 1 : 0
  n = putCap(sprites, n, 'fists-cap-jump', side, spotX, FISTS_FLOOR_Y - FISTS_CAP_H - 1, jump)
  n = putCap(sprites, n, 'fists-cap-echo', side, spotX, echoY - 7, echo)
  return putCap(sprites, n, 'fists-cap-leap', side, spotX, echoY - 28, leap)
}

/** The key that is due, lit, over Pip's head. */
function putOverHead(sprites: MutableSprite[], n: number, name: string, hint: Hint): number {
  const w = name === 'fists-cap-jump' ? 2 * FISTS_CAP_H : FISTS_CAP_H
  return put(sprites, n, name, hint.mid - w / 2, hint.feet - OVER_HEAD_PX, FISTS_CAP_H, FISTS_CAP_H, 1, true)
}

/**
 * The jump key and the way together, over Pip's head: the way's cap stands over his middle and the jump
 * cap beside it, as round 1's leap pair does. `flip` is the way: true left, false right (the renderer
 * reads it the same way as the leap's).
 */
function putOverHeadPair(sprites: MutableSprite[], n: number, hint: Hint, side: -1 | 1): number {
  return put(sprites, n, 'fists-cap-run', hint.mid + side * FISTS_CAP_H, hint.feet - OVER_HEAD_PX, FISTS_CAP_H, FISTS_CAP_H, 1, side < 0)
}

/** The pictures of rounds 2 and 3. */
function writeLaterHint(
  state: FistsState, hint: Hint, moves: FistsMoves, reducedMotion: boolean, sprites: MutableSprite[], n: number,
): number {
  const side = hint.side
  const away = side < 0 ? 1 : -1
  // One key over his own head, wherever he is; out of round 2's clap it is the jump key and the way together.
  if (hint.stage === 'flee') {
    if (hint.jumpWay) return putOverHeadPair(sprites, n, hint, side)
    return putOverHead(sprites, n, side < 0 ? 'fists-cap-left' : 'fists-cap-right', hint)
  }
  if (hint.stage === 'drop') return putOverHead(sprites, n, 'fists-cap-jump', hint)
  if (hint.stage === 'wait') return put(sprites, n, 'fists-hint-wait', hint.mid - WAIT_S / 2, hint.feet - OVER_HEAD_PX, WAIT_S, WAIT_S)
  const off = Math.abs(hint.mid - FISTS_CENTER_X)
  if (hint.stage === 'air' && (off < NEAR_MIN_PX || off > NEAR_MAX_PX)) return putOverHead(sprites, n, 'fists-cap-echo', hint)
  if (hint.stage === 'floor') {
    const path = moves.own
    const spotX = state.bossX + side * FISTS_LYING_SPOT_PX
    const last = path.length - 1
    const at = Math.max(0, Math.min(last, hint.clock - LEAP_WAIT_F))
    n = putMark(sprites, n, spotX, reducedMotion ? 0 : hint.clock, !hint.onMark && (reducedMotion || at === 0))
    n = putDots(sprites, n, path, 0, last - DOTS_END_F)
    if (reducedMotion) n = putFigure(sprites, n, path, 0, side, false)
    n = putFigure(sprites, n, path, reducedMotion ? last - STILL_F : at, side, reducedMotion || at > 0)
    const lit = hint.onMark || capLit(hint.clock, LEAP_WAIT_F)
    return putCap(sprites, n, 'fists-cap-leap', side, spotX, FISTS_FLOOR_Y - FISTS_CAP_H - 1, reducedMotion ? 2 : lit ? 1 : 0)
  }
  if (hint.stage === 'climb') {
    const path = moves.climb(side)
    const spotX = FISTS_CENTER_X + side * FISTS_NEAR_FIST_OFFSET
    const last = path.length - 1
    const at = Math.min(last, hint.clock)
    n = putMark(sprites, n, spotX, 0, false)
    if (!hint.onEcho) n = putDots(sprites, n, path, path.jumpAt, path.landAt - DOTS_END_F)
    // From above the red arrow over the near fist.
    n = putDots(sprites, n, path, path.leapAt + 2 * DOT_EVERY_F, last - DOTS_END_F)
    if (reducedMotion) n = putFigure(sprites, n, path, 0, side, false)
    const inAir = (at >= path.jumpAt && at < path.landAt) || at >= path.leapAt
    n = putFigure(sprites, n, path, reducedMotion ? last - STILL_F : at, side, reducedMotion || inAir)
    const jump = !hint.onEcho && (hint.onMark || capLit(hint.clock, path.jumpAt))
    const leap = hint.onEcho || (!hint.onMark && capLit(hint.clock, path.leapAt))
    n = putCap(sprites, n, 'fists-cap-jump', side, spotX, FISTS_FLOOR_Y - FISTS_CAP_H - 1, reducedMotion ? 2 : jump ? 1 : 0)
    return putCap(sprites, n, 'fists-cap-leap', side, spotX, FISTS_STUCK_FIST_Y - 54, reducedMotion ? 2 : leap ? 1 : 0)
  }

  // The bait: jump, the Echo, and off to the outside; in round 3 down onto the Echo, to wait there.
  const waits = state.round === 3
  const path = moves.bait(side, state.round)
  const spotX = FISTS_CENTER_X + side * FISTS_HINT_OFFSET
  const last = path.length - 1
  const at = Math.min(last, hint.clock)
  const still = hint.stage === 'bait' && reducedMotion
  // Not over his face while he walks past in round 3.
  if (Math.abs(state.bossX - spotX) > FISTS_HINT_OFFSET - 8) n = putCard(sprites, n, spotX, side, CARD_NARROW_PX)
  n = putMark(sprites, n, spotX, still ? 0 : hint.clock, hint.stage === 'bait' && !hint.onMark && (still || hint.clock < path.jumpAt))
  n = putDots(sprites, n, path, path.jumpAt, path.echoAt - 2)
  n = put(sprites, n, 'fists-hint', spotX - FISTS_HINT_W / 2, FISTS_HINT_Y, FISTS_HINT_W, 4)
  if (hint.stage === 'air') return putCap(sprites, n, 'fists-cap-echo', side, spotX, FISTS_HINT_Y - 7, 1)
  if (!waits) n = putDots(sprites, n, path, path.leapAt, last - DOTS_END_F)
  // In round 3 the figure itself stands where the Echo's ghost is.
  if (!waits && (reducedMotion || at > path.echoAt)) {
    n = put(sprites, n, 'fists-hint-echo', spotX - FISTS_HINT_ECHO_W / 2, FISTS_HINT_Y - FISTS_HINT_ECHO_H, FISTS_HINT_ECHO_W, FISTS_HINT_ECHO_H)
  }
  if (reducedMotion) n = putFigure(sprites, n, path, 0, side, false)
  const inAir = at >= path.jumpAt && path.feet[at] < FISTS_FLOOR_Y && !(waits && at >= path.landAt)
  const turned = !waits && (at > path.echoAt || reducedMotion)
  n = putFigure(sprites, n, path, reducedMotion ? last : at, turned ? away : side, !reducedMotion && inAir)
  if (waits && (reducedMotion || at >= path.landAt)) {
    n = put(sprites, n, 'fists-hint-wait', spotX - WAIT_S / 2, FISTS_HINT_Y - FISTS_HINT_ECHO_H - WAIT_S + 1, WAIT_S, WAIT_S)
  }
  const jump = hint.onMark || capLit(hint.clock, path.jumpAt)
  const echo = !hint.onMark && capLit(hint.clock, path.echoAt)
  const run = !hint.onMark && hint.clock >= path.leapAt && at < last
  n = putCap(sprites, n, 'fists-cap-jump', side, spotX, FISTS_FLOOR_Y - FISTS_CAP_H - 1, reducedMotion ? 2 : jump ? 1 : 0)
  n = putCap(sprites, n, 'fists-cap-echo', side, spotX, FISTS_HINT_Y - 7, reducedMotion ? 2 : echo ? 1 : 0)
  if (waits) return n
  return putCap(sprites, n, side < 0 ? 'fists-cap-left' : 'fists-cap-right', side, spotX, FISTS_HINT_Y - 28, reducedMotion ? 2 : run ? 1 : 0)
}
