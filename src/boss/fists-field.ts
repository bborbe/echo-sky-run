// The bridge between the FISTS rules and the level sim.
//
// `sim.ts` knows only `BossHook`; this file owns the fight state, the scratch boxes, the sprite list
// and the presentation timers (the entrance, the hit pose, the bubble after a wrong landing and the
// short clear ending), and answers the sim's step / hits / strike / bump / status verbs without
// allocating per step.

import type { BossBump, BossEcho, BossHook, BossSprite, BossStatus } from '../game/sim.ts'
import type { BoxOut, Prop } from '../game/props.ts'
import type { Box } from '../physics/collision.ts'
import {
  advanceFists,
  advanceFistsRounds,
  createFistsState,
  FISTS_BODY_H,
  FISTS_BODY_W,
  FISTS_BODY_X,
  FISTS_BODY_Y,
  FISTS_CAUGHT_ECHO_H,
  FISTS_CAUGHT_ECHO_W,
  FISTS_CENTER_X,
  FISTS_FIST_H,
  FISTS_FIST_W,
  FISTS_FLOOR_Y,
  FISTS_FIRST_ANNOUNCE_F,
  FISTS_HINT_CLEAR_F,
  FISTS_HINT_OFFSET,
  FISTS_HINT_W,
  FISTS_HITS_PER_ROUND,
  FISTS_HITS_TOTAL,
  FISTS_REST_F,
  FISTS_RING_STAY_F,
  FISTS_OPEN_ANNOUNCE_F,
  FISTS_OPEN_CLOCK_F,
  FISTS_STUCK_FIST_Y,
  FISTS_LAMP_H,
  FISTS_LAMP_W,
  FISTS_LAMP_X,
  FISTS_LAMP_Y,
  FISTS_LYING_BODY_TOP_Y,
  FISTS_RISE_F,
  FISTS_CHARGE_W,
  FISTS_CLAP_HALF_W,
  FISTS_RING_H,
  FISTS_RING_W,
  FISTS_RING_Y,
  FISTS_ROOM_LEFT,
  FISTS_ROOM_RIGHT,
  fistsBump,
  fistsDefeated,
  fistsShownBox,
  fistsHintBox,
  fistsHintDue,
  fistsHintShown,
  fistsHintSpotX,
  fistsHitsPlayer,
  fistsLampLit,
  fistsNearFistX,
  fistsPhase,
  fistsSlamIn,
  fistsSolidTop,
  fistsSpotIsNext,
  fistsStrike,
  observeFists,
  observeFistsRounds,
  respawnFists,
  setFistsRound,
  showRound1Fists,
  type FistsBumpReason,
  type FistsPhase,
  type FistsState,
} from './fists.ts'
import { fistsEntranceDone, fistsEntranceDropDy } from './fists-entrance.ts'
import { createFistsFall, fistsFall, fistsFallSkip, FISTS_ENDING_F, type FistsFall } from './fists-fall.ts'
import { FistsMoves, type FistsPath } from './fists-hint.ts'
import {
  createFistsPose,
  fistsPose,
  fistsShoulders,
  FISTS_CHANGE_F,
  FISTS_CHANGE_FRAME_F,
  FISTS_CHANGE_FRAME_FROM,
  FISTS_CHANGE_STEAM_F,
  FISTS_PRESSED_F,
  FISTS_RUN_STEP_F,
  FISTS_RUNNING_OUT_F,
  FISTS_STAMP_F,
  FISTS_TAIL_DX,
  FISTS_TAIL_H,
  FISTS_TAIL_W,
  FISTS_TRAIL_FAR_PX,
  FISTS_TRAIL_FAR_UP,
  FISTS_TRAIL_NEAR_PX,
  FISTS_TRAIL_NEAR_UP,
  type FistsPose,
} from './fists-pose.ts'

/** Frames the hit pose lasts: the crossed eyes, the squashed hat and the stars. */
export const FISTS_HIT_POSE_F = 18
/** Frames the speech bubble stays up after a CLANG or a CLONK. */
export const FISTS_BUBBLE_F = 90
/** Frames per quarter turn of the wind-up key while the fight runs. */
export const FISTS_KEY_TURN_F = 6
export { FISTS_RISE_F }

// --- Where the room's pictures stand, in level px (the room's middle is x 192, the floor y 192) ---
export const FISTS_HAT_X = FISTS_CENTER_X - 20
export const FISTS_HAT_Y = FISTS_LAMP_Y + FISTS_LAMP_H
export const FISTS_HAT_W = 40
export const FISTS_HAT_H = 24
export const FISTS_GLOW_X = FISTS_CENTER_X - 14
export const FISTS_GLOW_Y = FISTS_LAMP_Y - 8
export const FISTS_GLOW_W = 28
export const FISTS_GLOW_H = 24
export const FISTS_ARROW_X = FISTS_CENTER_X - 3
export const FISTS_ARROW_Y = FISTS_LAMP_Y - 13
export const FISTS_ARROW_W = 7
export const FISTS_ARROW_H = 5
export const FISTS_KEY_X = FISTS_CENTER_X + 18
export const FISTS_KEY_Y = FISTS_FLOOR_Y - 68
export const FISTS_KEY_W = 32
export const FISTS_KEY_H = 32
/** The chain arms' shoulder anchors: left and right, level px. */
export const FISTS_SHOULDER_LEFT_X = FISTS_CENTER_X - 24
export const FISTS_SHOULDER_RIGHT_X = FISTS_CENTER_X + 24
export const FISTS_SHOULDER_Y = FISTS_FLOOR_Y - 48
export const FISTS_STARS_X = FISTS_CENTER_X - 32
export const FISTS_STARS_Y = FISTS_FLOOR_Y - 120
export const FISTS_STARS_W = 64
export const FISTS_STARS_H = 26
/** The bubble right of him, clear of hat, lamp and arrow; mirrored when Pip is on the right. */
export const FISTS_BUBBLE_X = FISTS_CENTER_X + 22
export const FISTS_BUBBLE_Y = FISTS_FLOOR_Y - 108
export const FISTS_BUBBLE_W = 50
export const FISTS_BUBBLE_H = 36
export const FISTS_PLATE_X = FISTS_CENTER_X - 62
export const FISTS_PLATE_Y = FISTS_FLOOR_Y + 9
export const FISTS_PLATE_W = 124
export const FISTS_PLATE_H = 17
/** The board on the wall right of him: 115 × 82, its feet on the floor line, clear of his resting fist. */
export const FISTS_BOARD_X = FISTS_CENTER_X + 60
export const FISTS_BOARD_Y = FISTS_FLOOR_Y - 82
export const FISTS_BOARD_W = 115
export const FISTS_BOARD_H = 82
// --- The hint: a dashed Pip that shows the whole move, step by step ---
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
/** The lamps on the plate, two for each round: where a round's pair and its frame start, plate-local. */
export const FISTS_PIP_W = 9
export const FISTS_PIP_H = 9
export const FISTS_PIP_Y = FISTS_PLATE_Y + 3
const FISTS_PAIR_X = [25, 58, 91] as const
const FISTS_SLOT_DX = [5, 17] as const
const FISTS_PLATE_FRAME_W = 31
// --- What rounds 2 and 3 add ---
const FISTS_ARROW_BIG_W = 11
const FISTS_ARROW_ONE_H = 7
const FISTS_ARROW_TWO_H = 13
const FISTS_AWAY_W = 15
const FISTS_AWAY_H = 9
/** With less floor than this between the clap's middle and a wall there is no way out on that side. */
export const FISTS_AWAY_ROOM_PX = 84
const FISTS_SPEED_W = 26
const FISTS_SPEED_H = 22
const FISTS_STEAM_W = 18
const FISTS_STEAM_H = 14
const FISTS_STEAM_Y = FISTS_FLOOR_Y - 66
const FISTS_BANG_W = 48
const FISTS_BANG_H = 36
/** Frames a bang is up. */
const FISTS_BANG_F = 8
const FISTS_STAR_S = 9
/** The stars over a lying head, and the parts of the ring over a caught Echo: they go out with the opening. */
const STARS = 4
const OPENING_PARTS = 8

export interface FistsField extends BossHook {
  readonly state: FistsState
  /** The player's reduced-motion setting: no tremble on the raised fist, and the key stands still. */
  setReducedMotion(on: boolean): void
}

/** A sprite the field writes in place; `BossSprite` is its read-only view. */
interface MutableSprite {
  name: string
  x: number
  y: number
  w: number
  h: number
  frame?: number
  flip?: boolean
  ax?: number
  ay?: number
}

/** The presentation timers, one object mutated in place so a status read allocates nothing. */
interface Show {
  /** Frames into the entrance; -1 once it is over. */
  entranceFrame: number
  /** Frames into the clear ending; -1 before it starts. */
  endingFrame: number
  /** Frames since the last hit; -1 when no hit pose is up. */
  hitAge: number
  /** Frames since the last CLANG or CLONK; -1 when no bubble is up. */
  bumpAge: number
  bumpKind: FistsBumpReason | null
  /** The side Pip was on then: the bubble comes up on the other one. */
  bumpSide: -1 | 1
  /** The wind-up key's accumulated turn, in frames. */
  keyTurn: number
  /** Frames since the hit that began this round; -1 once the change has been shown. */
  changeAge: number
  /** Frames since he began to get up from lying; -1 when he does not. */
  riseAge: number
  /** The stage of the step before, to see it change. */
  lastStage: FistsPhase
  /** The stamps and steps he has made: a sound and dust for each. */
  steps: number
  /** Pip stands on the near fist: the way up is found. */
  onFist: boolean
  /** Round 3: the corners of the drawn fists, which trail behind him while he runs. */
  leftX: number
  leftY: number
  rightX: number
  rightY: number
}

/** The most a drawn fist of round 3 moves in a frame, on either axis. */
const SHOWN_FIST_SPEED = 14

function glide(from: number, to: number): number {
  return Math.max(from - SHOWN_FIST_SPEED, Math.min(from + SHOWN_FIST_SPEED, to))
}

/** The presentation's own step, after the rules' one. */
function stepShow(state: FistsState, show: Show): void {
  const stage = state.stage
  const f = state.stageFrame
  if (show.changeAge >= 0) show.changeAge = show.changeAge + 1 >= FISTS_CHANGE_F ? -1 : show.changeAge + 1
  if (stage === 'getup' && show.lastStage === 'lying') show.riseAge = 0
  else if (stage === 'getup' && show.riseAge >= 0) show.riseAge += 1
  else show.riseAge = -1
  if (state.round === 3) {
    if (stage === 'charge-announce') {
      for (const at of FISTS_STAMP_F) if (f === at) show.steps += 1
    } else if (stage === 'charge' && f % FISTS_RUN_STEP_F === 1) show.steps += 1
    // Running, the arms trail behind him and swing; the rules have no fist there that touches anybody.
    if (stage === 'charge' || (stage === 'crash' && f < FISTS_PRESSED_F)) {
      const back = -state.chargeDir
      const swing = Math.floor(f / FISTS_RUN_STEP_F) % 2 === 0 ? 4 : -4
      const near = state.bossX + back * (FISTS_TRAIL_NEAR_PX + swing) - FISTS_FIST_W / 2
      const far = state.bossX + back * (FISTS_TRAIL_FAR_PX - swing) - FISTS_FIST_W / 2
      const leftNear = back > 0
      show.leftX = glide(show.leftX, leftNear ? near : far)
      show.leftY = glide(show.leftY, FISTS_FLOOR_Y - (leftNear ? FISTS_TRAIL_NEAR_UP : FISTS_TRAIL_FAR_UP))
      show.rightX = glide(show.rightX, leftNear ? far : near)
      show.rightY = glide(show.rightY, FISTS_FLOOR_Y - (leftNear ? FISTS_TRAIL_FAR_UP : FISTS_TRAIL_NEAR_UP))
    } else {
      show.leftX = glide(show.leftX, fistInRoom(state, -1))
      show.leftY = glide(show.leftY, state.leftY)
      show.rightX = glide(show.rightX, fistInRoom(state, 1))
      show.rightY = glide(show.rightY, state.rightY)
    }
  } else {
    show.leftX = state.leftX
    show.leftY = state.leftY
    show.rightX = state.rightX
    show.rightY = state.rightY
  }
  show.lastStage = stage
}

/**
 * Where a fist of round 3 is drawn: on its rule place beside him, or, with a wall there, drawn in from the
 * wall as far as his face allows while he lies.
 */
function fistInRoom(state: FistsState, side: -1 | 1): number {
  const x = side < 0 ? state.leftX : state.rightX
  const face = state.stage === 'lying' ? FISTS_FIST_W + FISTS_HAT_W / 2 : 0
  if (side < 0) return Math.max(x, Math.min(FISTS_ROOM_LEFT, state.bossX - face))
  return Math.min(x, Math.max(FISTS_ROOM_RIGHT, state.bossX + face) - FISTS_FIST_W)
}

/** True while Pip stands on round 2's near fist. */
function onNearFist(state: FistsState, mid: number, feet: number): boolean {
  if (state.round !== 2 || state.stage !== 'stuck' || state.stuckSide === 0) return false
  const x = fistsNearFistX(state.stuckSide)
  return Math.abs(feet - FISTS_STUCK_FIST_Y) < 1 && mid > x - 6 && mid < x + FISTS_FIST_W + 6
}

/**
 * The bubble for the wrong landing that just happened: the clock for every one while the lamp is dark
 * from a hit, also from the one that began this round; else the reason the rules give.
 */
function bubbleFor(state: FistsState): FistsBumpReason | null {
  const fromHit = state.hp < FISTS_HITS_PER_ROUND || state.stage === 'between' || state.echoHold > 0
  return state.lampDark > 0 && fromHit ? 'lamp-dark' : state.lastBump
}

/**
 * What the hint shows, by what the player has done: `move` the whole move from the mark, `echo` the Echo
 * key while he is in the air over the mark, `leap` the way from the Echo he left.
 */
export type FistsHintStage = 'off' | 'move' | 'echo' | 'leap'

interface Hint {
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
function stepHint(
  hint: Hint, moves: FistsMoves, state: FistsState, mid: number, feet: number, echoes: readonly BossEcho[],
): void {
  // Round 1's hint belongs to round 1 only: rounds 2 and 3 keep a clean place for their own.
  if (state.round !== 1) {
    const height = FISTS_FLOOR_Y - feet
    hint.stage = 'off'
    hint.onMark = false
    hint.onEcho = false
    hint.falling = height < hint.height
    hint.height = height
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
  } else if (fistsHintShown(state) && (was !== 'off' || showingFits(moves, state, slamIn))) {
    hint.stage = 'move'
    hint.side = state.pipSide
  } else hint.stage = 'off'

  hint.clock = hint.stage === was ? hint.clock + 1 : 0
  // Where the next fist ends the showing, the figure does not stand about first.
  if (hint.stage === 'move' && was === 'off' && fistsSpotIsNext(state)) hint.clock = shortStart(moves)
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

/**
 * Build the FISTS fight for a level. Allocates once, at level load — the step itself allocates
 * nothing: the scratch boxes, the sprite objects and their list are reused every frame.
 */
export function createFistsField(): FistsField {
  const state = createFistsState()
  // Two scratch boxes: one for the harmful fist read in `hits`, one for the sprite read in `status`,
  // so `status` cannot clobber a hit check mid-frame.
  const hazardScratch: BoxOut = { x: 0, y: 0, w: 0, h: 0 }
  const spriteScratch: BoxOut = { x: 0, y: 0, w: 0, h: 0 }
  // The one-way top round 2's stuck near fist adds to the sim's platforms.
  const topScratch: BoxOut = { x: 0, y: 0, w: 0, h: 0 }
  // Last frame's feet, for the lamp band: a fast fall cannot skip it.
  let prevFeetY = Number.NaN
  let lastFeetY = Number.NaN
  // The presentation timers. The entrance opens with the field, so it plays once per visit; a
  // death's respawn closes it for good.
  const show: Show = {
    entranceFrame: 0, endingFrame: -1, hitAge: -1, bumpAge: -1, bumpKind: null, bumpSide: -1, keyTurn: 0,
    changeAge: -1, riseAge: -1, lastStage: state.stage, steps: 0, onFist: false,
    leftX: state.leftX, leftY: state.leftY, rightX: state.rightX, rightY: state.rightY,
  }
  // The hint's paths are stepped once here, by Pip's own physics; its state is mutated in place.
  const moves = new FistsMoves()
  const hint: Hint = {
    stage: 'off', clock: 0, side: -1, onMark: false, onEcho: false,
    height: 0, falling: false, echoX: Number.NaN, echoY: 0, usable: false,
  }
  // The sprite pool is fixed: the room, him, his effects, the marks, the hint with its dots and the
  // bubble. `visible` holds the same objects in order with its length set to the count shown this frame,
  // so neither list is rebuilt.
  const sprites: MutableSprite[] = Array.from({ length: 96 }, () => ({
    name: '',
    x: 0,
    y: 0,
    w: 0,
    h: 0,
  }))
  const visible: MutableSprite[] = []
  const stage: Stage = {
    show, hint, moves, pose: createFistsPose(), fall: createFistsFall(), sprites, visible, scratch: spriteScratch, reducedMotion: false,
  }

  /** The show starts clean in a round: after a death, and for a capture of it. */
  function resetShow(): void {
    show.entranceFrame = -1
    show.endingFrame = -1
    show.hitAge = -1
    show.bumpAge = -1
    show.bumpKind = null
    show.changeAge = -1
    show.riseAge = -1
    show.lastStage = state.stage
    show.onFist = false
    show.leftX = state.leftX
    show.leftY = state.leftY
    show.rightX = state.rightX
    show.rightY = state.rightY
    hint.stage = 'off'
    hint.onMark = false
  }

  const field: FistsField = {
    state,
    sealsGoal: true,
    hidesGoal: true,
    step(echoes: readonly BossEcho[], _props: readonly Prop[]): void {
      advanceFists(state)
      if (state.round !== 1) advanceFistsRounds(state, echoes)
      stepShow(state, show)
      if (show.entranceFrame >= 0) {
        show.entranceFrame += 1
        if (fistsEntranceDone(show.entranceFrame)) show.entranceFrame = -1
      } else if (state.hp > 0 && show.endingFrame < 0) {
        // Wound up again for the next round, the key flies round.
        show.keyTurn += show.changeAge >= 0 ? 4 : 1
      }
      if (show.hitAge >= 0) {
        show.hitAge += 1
        if (show.hitAge >= FISTS_HIT_POSE_F) show.hitAge = -1
      }
      if (show.bumpAge >= 0) {
        show.bumpAge += 1
        if (show.bumpAge >= FISTS_BUBBLE_F) show.bumpAge = -1
      }
    },
    entranceStep(skip: boolean): void {
      if (show.entranceFrame < 0) return
      if (skip) {
        show.entranceFrame = -1
        return
      }
      show.entranceFrame += 1
      if (fistsEntranceDone(show.entranceFrame)) show.entranceFrame = -1
    },
    beginEnding(): void {
      if (show.endingFrame >= 0) return
      show.endingFrame = 0
      show.bumpAge = -1
    },
    stepEnding(skip = false): boolean {
      if (show.endingFrame < 0) return false
      show.endingFrame = Math.max(show.endingFrame + 1, skip ? fistsFallSkip(show.endingFrame) : 0)
      if (show.hitAge >= 0) {
        show.hitAge += 1
        if (show.hitAge >= FISTS_HIT_POSE_F) show.hitAge = -1
      }
      show.keyTurn += stage.fall.key
      return show.endingFrame < FISTS_ENDING_F
    },
    hits(
      px: number,
      py: number,
      pw: number,
      ph: number,
      echoes: readonly BossEcho[] = NO_ECHOES,
      _props: readonly Prop[] = [],
    ): boolean {
      // This frame's position first: the ring follows it and the side is read from it, then the
      // feet for the lamp band are shifted one frame back for `strike` and `bump`.
      observeFists(state, px + pw / 2)
      observeFistsRounds(state, px + pw / 2)
      showRound1Fists(state)
      prevFeetY = lastFeetY
      lastFeetY = py + ph
      show.onFist = onNearFist(state, px + pw / 2, py + ph)
      stepHint(hint, moves, state, px + pw / 2, py + ph, echoes)
      return fistsHitsPlayer(state, px, py, pw, ph, hazardScratch)
    },
    respawn(): void {
      respawnFists(state)
      prevFeetY = Number.NaN
      lastFeetY = Number.NaN
      // After a death the fight starts at once: no entrance, no ending, no pose left over.
      resetShow()
    },
    solidTops(out: Box[]): void {
      if (fistsSolidTop(state, topScratch)) out.push(topScratch)
    },
    setPhase(index: number): void {
      setFistsRound(state, index)
      prevFeetY = Number.NaN
      lastFeetY = Number.NaN
      // A capture of a round starts at once: no entrance, no ending, no pose left over.
      resetShow()
    },
    strike(
      px: number,
      py: number,
      pw: number,
      ph: number,
      falling: boolean,
      echoes: readonly BossEcho[],
      _props: readonly Prop[],
    ): boolean {
      observeFists(state, px + pw / 2)
      const roundBefore = state.round
      const hit = fistsStrike(state, px, py, pw, ph, falling, prevFeetY)
      if (hit) {
        // A hit that ended a round starts the next one: the Echoes alive now are from the round
        // before and open nothing.
        if (state.round !== roundBefore) {
          state.staleEcho = echoes.length > 0 ? echoes[echoes.length - 1] : null
          state.seenEcho = null
          show.changeAge = 0
        }
        show.hitAge = 0
        // `hits` ran before the lamp went dark, so this step's hint is out of date.
        hint.stage = 'off'
      }
      return hit
    },
    bump(
      px: number,
      py: number,
      pw: number,
      ph: number,
      falling: boolean,
      _echoes: readonly BossEcho[],
      _props: readonly Prop[],
    ): BossBump | null {
      observeFists(state, px + pw / 2)
      const bump = fistsBump(state, px, py, pw, ph, falling, prevFeetY)
      if (bump !== null) {
        show.bumpAge = 0
        show.bumpKind = bubbleFor(state)
        show.bumpSide = state.pipSide
      }
      return bump
    },
    status(): BossStatus {
      const phase = fistsPhase(state)
      const idle = phase === 'rest' || phase === 'cover' || phase === 'ready' || phase === 'between'
      const windup = phase === 'announce' || phase === 'clap-announce' || phase === 'charge-announce'
      const active = phase === 'slam' || phase === 'floor' || phase === 'clap-close' || phase === 'clap-after' || phase === 'charge'
      return {
        phase: fistsDefeated(state) ? 3 : state.round - 1,
        hp: state.hp,
        telegraph: idle ? null : phase,
        frames: state.frames,
        hitsLanded: state.hitsLanded,
        damageTaken: state.damageTaken,
        intro: false,
        invulnFrames: state.lampDark,
        window: windup ? 'windup' : active ? 'active' : idle ? null : 'recovery',
        sprites: writeSprites(state, stage),
        clangs: state.clangs,
        clonks: state.clonks,
        lastBump: state.lastBump,
        entrance: show.entranceFrame >= 0,
        entranceFrame: show.entranceFrame >= 0 ? show.entranceFrame : 0,
        endingFrame: show.endingFrame,
        ownHitSound: true,
        lampLit: fistsLampLit(state),
        bossX: state.bossX,
        steps: show.steps,
      }
    },
    defeated(): boolean {
      return fistsDefeated(state)
    },
    setReducedMotion(on: boolean): void {
      stage.reducedMotion = on
    },
  }
  return field
}

const NO_ECHOES: readonly BossEcho[] = []

/** Take the next sprite object from the pool and reset the fields a caller may not set. */
function take(pool: MutableSprite[], n: number): MutableSprite {
  const s = pool[n]
  // Left undefined so a sprite's read-only view carries only the fields it uses (the tests compare
  // a plain sprite with `toEqual`, which ignores undefined properties).
  s.frame = undefined
  s.flip = undefined
  s.ax = undefined
  s.ay = undefined
  return s
}

/** What `writeSprites` works with beyond the rules' state: one object, built with the field. */
interface Stage {
  readonly show: Show
  readonly hint: Hint
  readonly moves: FistsMoves
  readonly pose: FistsPose
  readonly fall: FistsFall
  readonly sprites: MutableSprite[]
  readonly visible: MutableSprite[]
  readonly scratch: BoxOut
  reducedMotion: boolean
}

/** The board, the plate with a lamp for every hit still to win, and the frame around this round's pair. */
function writeRoom(state: FistsState, show: Show, reducedMotion: boolean, sprites: MutableSprite[], n: number): number {
  const board = state.round === 1 ? 'fists-board' : state.round === 2 ? 'fists-board-2' : 'fists-board-3'
  n = put(sprites, n, board, FISTS_BOARD_X, FISTS_BOARD_Y, FISTS_BOARD_W, FISTS_BOARD_H)
  n = put(sprites, n, 'fists-plate', FISTS_PLATE_X, FISTS_PLATE_Y, FISTS_PLATE_W, FISTS_PLATE_H)
  for (let i = 0; i < FISTS_HITS_TOTAL; i += 1) {
    const round = Math.floor(i / FISTS_HITS_PER_ROUND) + 1
    const landed = round < state.round || (round === state.round && (i % FISTS_HITS_PER_ROUND) < FISTS_HITS_PER_ROUND - state.hp)
    if (landed) continue
    const x = FISTS_PLATE_X + FISTS_PAIR_X[round - 1] + FISTS_SLOT_DX[i % FISTS_HITS_PER_ROUND]
    n = put(sprites, n, 'fists-pip-on', x, FISTS_PIP_Y, FISTS_PIP_W, FISTS_PIP_H)
  }
  // The frame moves on to the next pair while he changes.
  let pairX: number = FISTS_PAIR_X[state.round - 1]
  if (show.changeAge >= 0 && show.changeAge < FISTS_CHANGE_FRAME_FROM + FISTS_CHANGE_FRAME_F && state.round > 1) {
    const from = FISTS_PAIR_X[state.round - 2]
    const t = Math.max(0, show.changeAge - FISTS_CHANGE_FRAME_FROM) / FISTS_CHANGE_FRAME_F
    pairX = reducedMotion ? (t > 0 ? pairX : from) : Math.round(from + (pairX - from) * t)
  }
  return put(sprites, n, 'fists-plate-frame', FISTS_PLATE_X + pairX, FISTS_PLATE_Y, FISTS_PLATE_FRAME_W, FISTS_PLATE_H)
}

/** A chain arm from the shoulder at `ax`, `ay` to the middle of the box at `x`, `y`. */
function putChain(
  sprites: MutableSprite[], n: number, name: string, x: number, y: number, w: number, h: number, ax: number, ay: number,
): number {
  const next = put(sprites, n, name, x, y, w, h)
  sprites[n].ax = ax
  sprites[n].ay = ay
  return next
}

/** The floor where it is about to hurt: the slam's ring, the clap's zone with the ways out of it, the charge's way. */
function writeMarks(state: FistsState, phase: FistsPhase, reducedMotion: boolean, sprites: MutableSprite[], n: number): number {
  if (state.round === 1 && phase !== 'rest') {
    return put(sprites, n, 'fists-ring', state.ringX - FISTS_RING_W / 2, FISTS_RING_Y, FISTS_RING_W, FISTS_RING_H)
  }
  if (state.round === 2 && (phase === 'clap-announce' || phase === 'clap-close' || phase === 'clap-after')) {
    // The fists close from both sides: the floor under their whole way is one mark, in three pieces.
    n = put(sprites, n, 'fists-ring', state.targetX - FISTS_RING_W / 2, FISTS_RING_Y, FISTS_RING_W, FISTS_RING_H, 1)
    for (let side = -1; side <= 1; side += 2) {
      const x = stripeX(state.targetX + side * (FISTS_CLAP_HALF_W - FISTS_RING_W / 2) - FISTS_RING_W / 2)
      n = put(sprites, n, 'fists-ring', x, FISTS_RING_Y, FISTS_RING_W, FISTS_RING_H, 2, side > 0)
    }
    if (phase !== 'clap-announce') return n
    // The ways out. Towards a near wall there is none: he would stand in the clap with his back to it.
    const slide = reducedMotion ? 0 : (state.stageFrame >> 3) % 3 * 2
    for (let side = -1; side <= 1; side += 2) {
      const room = side < 0 ? state.targetX - FISTS_ROOM_LEFT : FISTS_ROOM_RIGHT - state.targetX
      if (room < FISTS_AWAY_ROOM_PX) continue
      const x = state.targetX + side * (FISTS_CLAP_HALF_W + 3 + FISTS_AWAY_W / 2 + slide) - FISTS_AWAY_W / 2
      n = put(sprites, n, 'fists-away', x, FISTS_MARK_Y, FISTS_AWAY_W, FISTS_AWAY_H, undefined, side > 0)
    }
    return n
  }
  if (state.round === 3 && (phase === 'charge-announce' || phase === 'charge')) {
    // Arrow heads along his way: from his own back, where his first step still hurts, to the wall.
    const back = FISTS_CENTER_X - (state.chargeDir * FISTS_CHARGE_W) / 2
    const way = state.chargeDir < 0 ? back - FISTS_ROOM_LEFT : FISTS_ROOM_RIGHT - back
    for (let d = way - FISTS_RING_W; d > -FISTS_RING_W; d -= FISTS_RING_W) {
      // Laid from the wall, so that the odd piece lies under his own feet.
      const from = Math.max(0, d)
      const x = state.chargeDir < 0 ? back - from - FISTS_RING_W : back + from
      n = put(sprites, n, 'fists-ring', x, FISTS_RING_Y, FISTS_RING_W, FISTS_RING_H, 3, state.chargeDir > 0)
    }
  }
  return n
}

/**
 * What FISTS draws this frame, written into the fixed sprite objects and the list's length set to
 * the count. Every box is the rule box of `fists.ts` where one exists (body, lamp, fists, ring,
 * hint), so the drawing and the fight cannot disagree.
 */
function writeSprites(state: FistsState, stage: Stage): readonly BossSprite[] {
  const { show, hint, moves, pose, fall, sprites, visible, scratch, reducedMotion } = stage
  let n = 0
  const entrance = show.entranceFrame >= 0
  const ending = show.endingFrame >= 0
  const phase = fistsPhase(state)
  const f = state.stageFrame
  const lit = !ending && state.hp > 0 && fistsLampLit(state)
  fistsPose(state, phase, show, reducedMotion, pose)
  if (ending) {
    fistsFall(show.endingFrame, fall)
    pose.frame = fall.frame
    pose.headDx = 0
    pose.headDy = fall.headDy
    pose.tail = fall.tail
    pose.dx = 0
    pose.dy = 0
    pose.low = fall.tail >= 0 ? 'lying' : 'no'
    pose.flip = pose.low === 'lying' && pose.facing > 0
    pose.hat = true
    fistsShoulders(pose)
  }
  const middle = state.bossX + pose.dx
  const dy = (entrance ? fistsEntranceDropDy(show.entranceFrame) : 0) + pose.dy
  const low = pose.low !== 'no'
  // The way his back points when he is down: his coat, his legs and the key are on that side.
  const behind = -pose.facing

  // What is about to come down or apart trembles in place (motion, so reduced motion keeps it still).
  let tremble = 0
  if (!reducedMotion && !entrance && !ending && state.hp > 0) {
    const announceAt = state.cycleFrameNow - (state.cycle === 0 ? FISTS_FIRST_ANNOUNCE_F : FISTS_REST_F)
    const up = state.round === 1 && phase === 'announce' && announceAt >= FISTS_RISE_F
    const aimed = phase === 'clap-announce' && f >= FISTS_OPEN_ANNOUNCE_F - FISTS_RING_STAY_F
    const opening = (phase === 'stuck' || phase === 'lying') && f >= FISTS_OPEN_CLOCK_F - FISTS_RUNNING_OUT_F
    if (up) tremble = announceAt % 4 < 2 ? 1 : -1
    else if (aimed || opening) tremble = f % 4 < 2 ? 1 : -1
  }

  // The room's fixed pictures, shown once he has landed.
  if (!entrance) n = writeRoom(state, show, reducedMotion, sprites, n)

  // The two fists wherever their round has them.
  fistsShownBox(state, -1, scratch)
  let leftX = scratch.x + (state.round !== 1 || state.announceSide === -1 ? tremble : 0)
  let leftY = scratch.y + dy
  fistsShownBox(state, 1, scratch)
  let rightX = scratch.x + (state.round !== 1 || state.announceSide === 1 ? tremble : 0)
  let rightY = scratch.y + dy
  if (state.round === 3) {
    leftX = show.leftX + tremble
    leftY = show.leftY
    rightX = show.rightX + tremble
    rightY = show.rightY
  }
  if (ending) {
    leftY -= fall.fistsUp
    rightY -= fall.fistsUp
  }

  // His coat and legs behind him, and the key on his back, when he is down on the floor.
  if (low) {
    const tailX = behind > 0 ? middle + FISTS_TAIL_DX : middle - FISTS_TAIL_DX - FISTS_TAIL_W
    n = put(sprites, n, 'fists-key', middle + behind * 30 - FISTS_KEY_W / 2, FISTS_FLOOR_Y - (pose.low === 'ram' ? 66 : 62) + dy, FISTS_KEY_W, FISTS_KEY_H, 3)
    n = put(sprites, n, 'fists-tail', tailX, FISTS_FLOOR_Y - FISTS_TAIL_H + dy, FISTS_TAIL_W, FISTS_TAIL_H, pose.tail, behind < 0)
  }

  // The chain arms run shoulder to fist in every position, behind the body and the fist. In the fall
  // they end in the empty sleeves.
  const shoulderY = FISTS_FLOOR_Y - pose.shoulderUp + dy
  const leftAx = middle + (pose.low === 'ram' ? behind : -1) * pose.shoulderDx
  const rightAx = middle + (pose.low === 'ram' ? behind : 1) * pose.shoulderDx
  if (ending && !fall.armed) {
    n = putChain(sprites, n, 'fists-chain-left', leftAx + fall.leftX, shoulderY + fall.leftY, 0, 0, leftAx, shoulderY)
    n = putChain(sprites, n, 'fists-chain-right', rightAx + fall.rightX, shoulderY + fall.rightY, 0, 0, rightAx, shoulderY)
  } else {
    n = putChain(sprites, n, 'fists-chain-left', leftX, leftY, FISTS_FIST_W, FISTS_FIST_H, leftAx, shoulderY)
    n = putChain(sprites, n, 'fists-chain-right', rightX, rightY, FISTS_FIST_W, FISTS_FIST_H, rightAx, shoulderY)
  }

  n = put(sprites, n, 'fists-body', FISTS_BODY_X - FISTS_CENTER_X + middle, FISTS_BODY_Y + dy, FISTS_BODY_W, FISTS_BODY_H, pose.frame, pose.flip)

  // The hat, squashed on a hit, and the lamp on it: lit with a glow and a red arrow above it, or dark.
  // Where he runs with the hat in front, both are part of the body's picture. The lamp is where the rules
  // have it from the frame he trips on, while the rest of him still falls towards it.
  const headX = middle + pose.headDx - FISTS_CENTER_X
  if (pose.hat) {
    const squashed = show.hitAge >= 0
    n = put(sprites, n, squashed ? 'fists-hat-squashed' : 'fists-hat', FISTS_HAT_X + headX, FISTS_HAT_Y + dy + pose.headDy, FISTS_HAT_W, FISTS_HAT_H)
    const lampY = FISTS_LAMP_Y + pose.headDy + (pose.low === 'lying' ? 0 : dy)
    if (lit) n = put(sprites, n, 'fists-lamp-glow', FISTS_GLOW_X + headX, lampY - 8, FISTS_GLOW_W, FISTS_GLOW_H)
    n = put(sprites, n, lit ? 'fists-lamp-lit' : 'fists-lamp-dark', FISTS_LAMP_X + headX, lampY, FISTS_LAMP_W, FISTS_LAMP_H)
    if (lit && state.round === 1) {
      n = put(sprites, n, 'fists-arrow', FISTS_ARROW_X + headX, lampY - 13, FISTS_ARROW_W, FISTS_ARROW_H)
    } else if (lit) {
      n = put(sprites, n, 'fists-arrow-two', middle + pose.headDx - FISTS_ARROW_BIG_W / 2, lampY - 22, FISTS_ARROW_BIG_W, FISTS_ARROW_TWO_H)
    }
  }

  // The wind-up key at his side, turning while he stands.
  if (!low) {
    const turn = reducedMotion ? 0 : Math.floor(show.keyTurn / FISTS_KEY_TURN_F) & 3
    n = put(sprites, n, 'fists-key', FISTS_KEY_X - FISTS_CENTER_X + middle, FISTS_KEY_Y + dy + Math.round(pose.headDy * 0.7), FISTS_KEY_W, FISTS_KEY_H, turn)
  }

  // The fists themselves, the right one mirrored so both thumbs face him.
  n = put(sprites, n, 'fists-fist', leftX, leftY, FISTS_FIST_W, FISTS_FIST_H)
  n = put(sprites, n, 'fists-fist', rightX, rightY, FISTS_FIST_W, FISTS_FIST_H, undefined, true)
  if (entrance) return shown(sprites, visible, n)

  if (!ending) {
    // The caught Echo, held between the two fists from the catch until the opening ends, so it is there
    // as long as the near fist is a step, with a ring over it that runs out with the opening.
    if (state.round === 2 && state.echoCaught !== null) {
      const echoX = (leftX + FISTS_FIST_W + rightX) / 2 - FISTS_CAUGHT_ECHO_W / 2
      const echoY = state.stage === 'clap-after' ? state.echoCaught.y : leftY
      n = put(sprites, n, 'echo-platform', echoX, echoY, FISTS_CAUGHT_ECHO_W, FISTS_CAUGHT_ECHO_H)
      n = put(sprites, n, 'echo-ghost', echoX + FISTS_CAUGHT_ECHO_W / 2 - 9, echoY - 17, 18, 18)
      if (phase === 'stuck') {
        const left = Math.ceil(((FISTS_OPEN_CLOCK_F - f) / FISTS_OPEN_CLOCK_F) * OPENING_PARTS)
        n = put(sprites, n, 'echo-timer-ring', echoX + FISTS_CAUGHT_ECHO_W / 2 - 6, echoY - 31, 13, 13, left)
        // The near fist is the way up, until he stands on it.
        if (!show.onFist && state.stuckSide !== 0) {
          const x = fistsNearFistX(state.stuckSide) + (FISTS_FIST_W - FISTS_ARROW_BIG_W) / 2
          n = put(sprites, n, 'fists-arrow-one', x, FISTS_STUCK_FIST_Y - 12, FISTS_ARROW_BIG_W, FISTS_ARROW_ONE_H)
        }
      }
    }
    n = writeEffects(state, phase, show, pose, leftX, leftY, rightX, reducedMotion, sprites, n)
    if (hint.stage !== 'off') n = writeHint(state, hint, moves, reducedMotion, sprites, n, scratch)
    // The floor's marks lie over the hint, which never hides them.
    if (state.hp > 0) n = writeMarks(state, phase, reducedMotion, sprites, n)
  }
  // Stars around the hat while the hit pose is up.
  if (show.hitAge >= 0 && (state.hp > 0 || ending)) {
    n = put(sprites, n, 'fists-stars', FISTS_STARS_X - FISTS_CENTER_X + middle, FISTS_STARS_Y + pose.headDy, FISTS_STARS_W, FISTS_STARS_H)
  }
  // The bubble after a wrong landing: a clock for a dark lamp, else what this round is missing.
  if (state.hp > 0 && !ending && show.bumpAge >= 0) {
    const x = show.bumpSide < 0 ? FISTS_BUBBLE_X - FISTS_CENTER_X + state.bossX : FISTS_CENTER_X + state.bossX - FISTS_BUBBLE_X - FISTS_BUBBLE_W
    n = put(sprites, n, BUBBLES[show.bumpKind ?? 'body'], x, FISTS_BUBBLE_Y, FISTS_BUBBLE_W, FISTS_BUBBLE_H, undefined, show.bumpSide > 0)
  }
  return shown(sprites, visible, n)
}

const BUBBLES: Readonly<Record<FistsBumpReason, string>> = {
  'lamp-dark': 'fists-bubble-clang',
  body: 'fists-bubble-clonk',
  'clap-echo': 'fists-bubble-clap',
  'charge-echo': 'fists-bubble-charge',
}

/**
 * The visible list holds the same objects in order, its length the count shown this frame: the list
 * object keeps its identity, so no per-frame array is built.
 */
function shown(sprites: MutableSprite[], visible: MutableSprite[], n: number): readonly BossSprite[] {
  for (let i = 0; i < n; i += 1) visible[i] = sprites[i]
  visible.length = n
  return visible as readonly BossSprite[]
}

/** Steam, streaks, bangs and the stars over a dazed head. */
function writeEffects(
  state: FistsState, phase: FistsPhase, show: Show, pose: FistsPose, leftX: number, leftY: number, rightX: number,
  reducedMotion: boolean, sprites: MutableSprite[], n: number,
): number {
  const f = state.stageFrame
  // Between two rounds he boils: steam from both sides of his collar.
  if (show.changeAge >= FISTS_CHANGE_STEAM_F) {
    const puff = reducedMotion ? 2 : Math.floor((show.changeAge - FISTS_CHANGE_STEAM_F) / 6) % 4
    if (puff < 3) {
      n = put(sprites, n, 'fists-steam', state.bossX - 18 - FISTS_STEAM_W, FISTS_STEAM_Y, FISTS_STEAM_W, FISTS_STEAM_H, puff)
      n = put(sprites, n, 'fists-steam', state.bossX + 18, FISTS_STEAM_Y, FISTS_STEAM_W, FISTS_STEAM_H, puff, true)
    }
  }
  if (phase === 'clap-close') {
    const y = leftY + (FISTS_FIST_H - FISTS_SPEED_H) / 2
    const from = leftX - FISTS_SPEED_W - 2
    const to = rightX + FISTS_FIST_W + 2
    // Not across his own face.
    if (clearOfBody(state, from)) n = put(sprites, n, 'fists-speed', from, y, FISTS_SPEED_W, FISTS_SPEED_H)
    if (clearOfBody(state, to)) n = put(sprites, n, 'fists-speed', to, y, FISTS_SPEED_W, FISTS_SPEED_H, undefined, true)
  }
  // Fist on fist, and the Echo that bursts when they come loose.
  if (phase === 'clap-after' || (phase === 'loose' && f < FISTS_BANG_F)) {
    n = putBang(sprites, n, (leftX + FISTS_FIST_W + rightX) / 2, leftY + FISTS_FIST_H / 2)
  }
  if (phase === 'charge' && !reducedMotion) {
    const x = state.bossX - state.chargeDir * 122 - FISTS_SPEED_W / 2
    n = put(sprites, n, 'fists-speed', x + (f % 4 < 2 ? 3 : 0), FISTS_FLOOR_Y - 34, FISTS_SPEED_W, FISTS_SPEED_H, undefined, state.chargeDir > 0)
  }
  // The hat against the wall, or into the Echo.
  if ((phase === 'crash' || phase === 'lying') && f < FISTS_BANG_F) {
    n = putBang(sprites, n, state.bossX + pose.facing * (FISTS_CHARGE_W / 2), FISTS_FLOOR_Y - 20)
  }
  // The stars over him go out one after the other, as the opening does.
  if (phase === 'lying' || (phase === 'crash' && f >= FISTS_BANG_F) || phase === 'miss') {
    const count = phase === 'lying' ? Math.ceil(((FISTS_OPEN_CLOCK_F - f) / FISTS_OPEN_CLOCK_F) * STARS) : 2
    const y = phase === 'lying' ? FISTS_LYING_BODY_TOP_Y + 10 : FISTS_HAT_Y + FISTS_HAT_H - 4
    for (let i = 0; i < count; i += 1) {
      const a = ((i / STARS) + (reducedMotion ? 0.06 : f / 100)) * Math.PI * 2
      n = put(sprites, n, 'fists-star', state.bossX + Math.cos(a) * 33 - 4, y + Math.sin(a) * 6 - 4, FISTS_STAR_S, FISTS_STAR_S)
    }
  }
  return n
}

function clearOfBody(state: FistsState, x: number): boolean {
  return x + FISTS_SPEED_W <= state.bossX - FISTS_BODY_W / 2 || x >= state.bossX + FISTS_BODY_W / 2
}

function putBang(sprites: MutableSprite[], n: number, x: number, y: number): number {
  return put(sprites, n, 'fists-bang', x - FISTS_BANG_W / 2, y - FISTS_BANG_H / 2, FISTS_BANG_W, FISTS_BANG_H)
}

/** A mark's x on the floor, moved in from the wall it would reach into. */
function stripeX(x: number): number {
  return Math.max(FISTS_ROOM_LEFT, Math.min(FISTS_ROOM_RIGHT - FISTS_RING_W, x))
}

/** Place one of the hint's sprites. */
function put(
  sprites: MutableSprite[], n: number, name: string, x: number, y: number, w: number, h: number, frame?: number, flip?: boolean,
): number {
  const s = take(sprites, n)
  s.name = name
  s.x = x
  s.y = y
  s.w = w
  s.h = h
  if (frame !== undefined) s.frame = frame
  if (flip === true) s.flip = true
  return n + 1
}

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

/** True while the cap of a press on step `at` is lit. */
function capLit(clock: number, at: number): boolean {
  return clock >= at - CAP_LEAD_F && clock < at - CAP_LEAD_F + CAP_LIT_F
}

/** The hint's pictures for its stage, appended to the sprite list. Returns the new count. */
function writeHint(
  state: FistsState, hint: Hint, moves: FistsMoves, reducedMotion: boolean, sprites: MutableSprite[], n: number, scratch: BoxOut,
): number {
  const side = hint.side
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
  n = put(sprites, n, 'fists-hint-mark', spotX - FISTS_MARK_W / 2, FISTS_MARK_Y, FISTS_MARK_W, FISTS_MARK_H)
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
