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
  FISTS_FIST_REST_OFFSET,
  FISTS_FIST_REST_Y,
  FISTS_FIST_W,
  FISTS_FLOOR_Y,
  FISTS_FIRST_ANNOUNCE_F,
  FISTS_HITS_PER_ROUND,
  FISTS_HITS_TOTAL,
  FISTS_REST_F,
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
  fistsHitsPlayer,
  fistsLampLit,
  fistsNearFistX,
  fistsOnNearFist,
  fistsPhase,
  fistsSolidTop,
  fistsStrike,
  observeFists,
  observeFistsJump,
  observeFistsRounds,
  respawnFists,
  setFistsRound,
  showRound1Fists,
  type FistsBumpReason,
  type FistsPhase,
  type FistsState,
} from './fists.ts'
import { fistsEntranceDone, fistsEntranceDropDy } from './fists-entrance.ts'
import {
  createFistsFall,
  fistsBurstTime,
  fistsFall,
  fistsFallSkip,
  fistsLampAt,
  fistsPartAt,
  FISTS_ENDING_F,
  FISTS_PARTS,
  type FistsFall,
  type FistsFlight,
} from './fists-fall.ts'
import { FistsMoves } from './fists-hint.ts'
import { askHint, createHint, FISTS_MARK_Y, hintAfterHit, restartHint, stepHint, writeHint, type Hint } from './fists-hint-show.ts'
import {
  createFistsPose,
  fistsPose,
  fistsShake,
  fistsShoulders,
  FISTS_AWAY_ROOM_PX,
  FISTS_CHANGE_F,
  FISTS_CHANGE_FRAME_F,
  FISTS_CHANGE_FRAME_FROM,
  FISTS_CHANGE_STEAM_F,
  FISTS_PLATE_PAIR_X,
  FISTS_PLATE_SLOT_DX,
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
import { put, type MutableSprite } from './fists-sprites.ts'

/** Frames the hit pose lasts: the crossed eyes, the squashed hat and the stars. */
export const FISTS_HIT_POSE_F = 18
/** Frames the speech bubble stays up after a CLANG or a CLONK. */
export const FISTS_BUBBLE_F = 90
/** Frames per quarter turn of the wind-up key while the fight runs. */
export const FISTS_KEY_TURN_F = 6
export { FISTS_RISE_F }
export { FISTS_LEAP_CLEAR_F, FISTS_MARK_Y, type FistsHintStage } from './fists-hint-show.ts'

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
/** The bubble without its tail; how high the ghost and its timer ring reach over an Echo; the most it goes up. */
const FISTS_BUBBLE_FACE_H = 28
const ECHO_SIGNS_PX = 32
const FISTS_BUBBLE_UP_MAX = 34
/** The board on the wall right of him: 115 × 82, its feet on the floor line, clear of his resting fist. */
export const FISTS_BOARD_X = FISTS_CENTER_X + 60
export const FISTS_BOARD_Y = FISTS_FLOOR_Y - 82
export const FISTS_BOARD_W = 115
export const FISTS_BOARD_H = 82
/** The lamps on the plate, two for each round: where a round's pair and its frame start, plate-local. */
export const FISTS_PIP_W = 9
export const FISTS_PIP_H = 9
export const FISTS_PIP_Y = FISTS_PLATE_Y + 3
const FISTS_PLATE_FRAME_W = 31
// --- What rounds 2 and 3 add ---
const FISTS_ARROW_BIG_W = 11
const FISTS_ARROW_ONE_H = 7
const FISTS_ARROW_TWO_H = 13
const FISTS_AWAY_W = 15
const FISTS_AWAY_H = 9
const FISTS_SPEED_W = 26
const FISTS_SPEED_H = 22
const FISTS_STEAM_W = 18
const FISTS_STEAM_H = 14
const FISTS_STEAM_Y = FISTS_FLOOR_Y - 66
const FISTS_BANG_W = 48
const FISTS_BANG_H = 36
/** Frames a drawn fist takes past his head when he trips. */
const FISTS_FIST_PASS_F = 12
/** The clouds he goes and comes in after a death far from the middle: this far, this long, this big. */
const FISTS_CLOUD_FROM_PX = 8
const FISTS_CLOUD_F = 24
const FISTS_CLOUD_W = 64
const FISTS_CLOUD_H = 48
const FISTS_CLOUD_UP = 31
/** The board behind him: how much of it is left, and how much it changes in a frame. */
const FISTS_FADED = 0.2
const FISTS_FADE_STEP = 0.1
/** Frames a bang is up. */
const FISTS_BANG_F = 8
const FISTS_STAR_S = 9
const FISTS_SPRING_W = 9
const FISTS_SPRING_H = 13
/** Frames the steam blows when his works go off. */
const FISTS_STEAM_BLOWS_F = 28
/** The stars over a lying head, and the parts of the ring over a caught Echo: they go out with the opening. */
const STARS = 4
const OPENING_PARTS = 8

export interface FistsField extends BossHook {
  readonly state: FistsState
  /** The player's reduced-motion setting: no tremble on the raised fist, and the key stands still. */
  setReducedMotion(on: boolean): void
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
  /** How far the bubble goes up to stay clear of an Echo's ghost and timer ring. */
  bumpUp: number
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
  /** The claps he has announced, one that a new Echo started over counted again: a sound for each. */
  claps: number
  /** Pip stands on the near fist: the way up is found. */
  onFist: boolean
  /** How far the board has faded, 0 to 1, because he lies or runs in front of it. */
  boardFade: number
  /** Frames since he went up in a cloud at `cloudX` and stood in the middle again, -1 without one. */
  cloudAge: number
  cloudX: number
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
  if (stage === 'clap-announce' && f === 0) show.claps += 1
  if (show.cloudAge >= 0) show.cloudAge = show.cloudAge + 1 >= FISTS_CLOUD_F ? -1 : show.cloudAge + 1
  // The board makes room for him: in front of it there is his face, the lamp and the stars to see.
  const before = state.round === 3 && state.stage !== 'ready' && state.bossX + FISTS_FIST_REST_OFFSET > FISTS_BOARD_X
  show.boardFade = Math.max(0, Math.min(1, show.boardFade + (before ? FISTS_FADE_STEP : -FISTS_FADE_STEP)))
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
      show.leftX = glide(show.leftX, fistInRoom(state, -1, state.leftX))
      show.leftY = glide(show.leftY, state.leftY)
      show.rightX = glide(show.rightX, fistInRoom(state, 1, state.rightX))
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
 * Where a fist of round 3 is drawn: on its rule place `x` beside him, or, with a wall there, drawn in from the
 * wall as far as his face allows while he lies.
 */
function fistInRoom(state: FistsState, side: -1 | 1, x: number): number {
  const face = state.stage === 'lying' ? FISTS_FIST_W + FISTS_HAT_W / 2 : 0
  if (side < 0) return Math.max(x, Math.min(FISTS_ROOM_LEFT, state.bossX - face))
  return Math.min(x, Math.max(FISTS_ROOM_RIGHT, state.bossX + face) - FISTS_FIST_W)
}

/**
 * The bubble for the wrong landing that just happened: the clock for every one while the lamp is dark
 * from a hit, also from the one that began this round; else the reason the rules give.
 */
function bubbleFor(state: FistsState): FistsBumpReason | null {
  const fromHit = state.hp < FISTS_HITS_PER_ROUND || state.stage === 'between' || state.echoHold > 0
  return state.lampDark > 0 && fromHit ? 'lamp-dark' : state.lastBump
}

/** The bubble's left edge: on the side of him Pip is not on. */
function bubbleX(state: FistsState, pipSide: -1 | 1): number {
  const right = FISTS_BUBBLE_X - FISTS_CENTER_X
  return pipSide < 0 ? state.bossX + right : state.bossX - right - FISTS_BUBBLE_W
}

/** How far the bubble has to go up for an Echo there: its ring would lie on the picture. */
function bubbleUp(state: FistsState, pipSide: -1 | 1, echoes: readonly BossEcho[]): number {
  const x = bubbleX(state, pipSide)
  let up = 0
  for (let i = 0; i < echoes.length; i += 1) {
    const e = echoes[i]
    if (e.x + e.w <= x || e.x >= x + FISTS_BUBBLE_W || e.y + e.h < FISTS_BUBBLE_Y) continue
    up = Math.max(up, FISTS_BUBBLE_Y + FISTS_BUBBLE_FACE_H - (e.y - ECHO_SIGNS_PX))
  }
  return Math.min(up, FISTS_BUBBLE_UP_MAX)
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
    entranceFrame: 0, endingFrame: -1, hitAge: -1, bumpAge: -1, bumpKind: null, bumpSide: -1, bumpUp: 0, keyTurn: 0,
    changeAge: -1, riseAge: -1, lastStage: state.stage, steps: 0, claps: 0, onFist: false,
    boardFade: 0, cloudAge: -1, cloudX: 0,
    leftX: state.leftX, leftY: state.leftY, rightX: state.rightX, rightY: state.rightY,
  }
  // The hint's paths are stepped once here, by Pip's own physics; its state is mutated in place.
  const moves = new FistsMoves()
  const hint = createHint()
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
    show.boardFade = 0
    show.cloudAge = -1
    show.leftX = state.leftX
    show.leftY = state.leftY
    show.rightX = state.rightX
    show.rightY = state.rightY
    restartHint(hint)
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
      // He may be hit while the fists are still on their way to the floor beside him.
      show.leftX = glide(show.leftX, fistInRoom(state, -1, state.bossX - FISTS_FIST_REST_OFFSET - FISTS_FIST_W / 2))
      show.leftY = glide(show.leftY, FISTS_FIST_REST_Y)
      show.rightX = glide(show.rightX, fistInRoom(state, 1, state.bossX + FISTS_FIST_REST_OFFSET - FISTS_FIST_W / 2))
      show.rightY = glide(show.rightY, FISTS_FIST_REST_Y)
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
      observeFistsJump(state, px + pw / 2, py + ph, echoes)
      show.onFist = fistsOnNearFist(state, px + pw / 2, py + ph)
      stepHint(hint, moves, state, px + pw / 2, py + ph, echoes)
      return fistsHitsPlayer(state, px, py, pw, ph, hazardScratch, echoes)
    },
    echoRefusedOnFloor(): void {
      askHint(hint)
    },
    respawn(): void {
      const from = state.bossX
      respawnFists(state)
      prevFeetY = Number.NaN
      lastFeetY = Number.NaN
      // After a death the fight starts at once: no entrance, no ending, no pose left over.
      resetShow()
      if (Math.abs(from - state.bossX) > FISTS_CLOUD_FROM_PX) {
        show.cloudAge = 0
        show.cloudX = from
      }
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
        // What a wrong landing before it said is answered, and may be the last round's lesson.
        show.bumpAge = -1
        // `hits` ran before the lamp went dark, so this step's hint is out of date.
        hintAfterHit(hint)
      }
      return hit
    },
    bump(
      px: number,
      py: number,
      pw: number,
      ph: number,
      falling: boolean,
      echoes: readonly BossEcho[],
      _props: readonly Prop[],
    ): BossBump | null {
      observeFists(state, px + pw / 2)
      const bump = fistsBump(state, px, py, pw, ph, falling, prevFeetY)
      // While an opening of round 2 or 3 stands, no step is missing: whoever drops off his Echo beside the
      // lying Baron is pushed off, but not told to do what he has just done.
      if (bump !== null && (state.round === 1 || !fistsLampLit(state))) {
        show.bumpAge = 0
        show.bumpKind = bubbleFor(state)
        show.bumpSide = state.pipSide
        show.bumpUp = bubbleUp(state, show.bumpSide, echoes)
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
        claps: show.claps,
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

/**
 * The board, the plate with a lamp for every hit still to win, and the frame around this round's pair. Won, all
 * lamps are lit once more and go out from the left: `lampsAgain` are left.
 */
function writeRoom(state: FistsState, show: Show, lampsAgain: number, reducedMotion: boolean, sprites: MutableSprite[], n: number): number {
  const board = state.round === 1 ? 'fists-board' : state.round === 2 ? 'fists-board-2' : 'fists-board-3'
  n = put(sprites, n, board, FISTS_BOARD_X, FISTS_BOARD_Y, FISTS_BOARD_W, FISTS_BOARD_H)
  if (show.boardFade > 0) sprites[n - 1].alpha = 1 - (1 - FISTS_FADED) * show.boardFade
  n = put(sprites, n, 'fists-plate', FISTS_PLATE_X, FISTS_PLATE_Y, FISTS_PLATE_W, FISTS_PLATE_H)
  for (let i = 0; i < FISTS_HITS_TOTAL; i += 1) {
    const round = Math.floor(i / FISTS_HITS_PER_ROUND) + 1
    const landed = round < state.round || (round === state.round && (i % FISTS_HITS_PER_ROUND) < FISTS_HITS_PER_ROUND - state.hp)
    if (landed && i < FISTS_HITS_TOTAL - lampsAgain) continue
    const x = FISTS_PLATE_X + FISTS_PLATE_PAIR_X[round - 1] + FISTS_PLATE_SLOT_DX[i % FISTS_HITS_PER_ROUND]
    n = put(sprites, n, 'fists-pip-on', x, FISTS_PIP_Y, FISTS_PIP_W, FISTS_PIP_H)
  }
  // The frame moves on to the next pair while he changes.
  let pairX: number = FISTS_PLATE_PAIR_X[state.round - 1]
  if (show.changeAge >= 0 && show.changeAge < FISTS_CHANGE_FRAME_FROM + FISTS_CHANGE_FRAME_F && state.round > 1) {
    const from = FISTS_PLATE_PAIR_X[state.round - 2]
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
    pose.dx = fall.rumbles ? fistsShake(show.endingFrame, reducedMotion) : 0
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
  const opening = !ending && (phase === 'stuck' || phase === 'lying') && f >= FISTS_OPEN_CLOCK_F - FISTS_RUNNING_OUT_F
  let tremble = 0
  if (!reducedMotion && !entrance && !ending && state.hp > 0) {
    const announceAt = state.cycleFrameNow - (state.cycle === 0 ? FISTS_FIRST_ANNOUNCE_F : FISTS_REST_F)
    const up = state.round === 1 && phase === 'announce' && announceAt >= FISTS_RISE_F
    // Round 2's clap trembles from the announcement's first frame: the aiming fists never sit still
    // around the Echo looking already stuck; the closed and stuck fists stay still.
    const aimed = phase === 'clap-announce'
    if (up) tremble = announceAt % 4 < 2 ? 1 : -1
    else if (aimed || opening) tremble = f % 4 < 2 ? 1 : -1
  }

  // The room's fixed pictures, shown once he has landed.
  if (!entrance) n = writeRoom(state, show, ending ? fall.lamps : 0, reducedMotion, sprites, n)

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
    n = put(sprites, n, 'fists-key', middle + behind * 30 - FISTS_KEY_W / 2, FISTS_FLOOR_Y - (pose.low === 'ram' ? 56 : 52) + dy, FISTS_KEY_W, FISTS_KEY_H, 3)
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
  const hat = show.hitAge >= 0 ? 'fists-hat-squashed' : 'fists-hat'
  if (pose.hat) {
    const hatUp = ending && !reducedMotion ? fall.hatUp : 0
    n = put(sprites, n, hat, FISTS_HAT_X + headX, FISTS_HAT_Y + dy + pose.headDy - hatUp, FISTS_HAT_W, FISTS_HAT_H)
    const lampY = FISTS_LAMP_Y + pose.headDy + (pose.low === 'lying' ? 0 : dy)
    // In its last second the lamp flickers; under reduced motion it goes low once and stays so.
    const goesOut = lit && opening && (reducedMotion || (f >> 3) % 2 === 0)
    if (lit && !goesOut) n = put(sprites, n, 'fists-lamp-glow', FISTS_GLOW_X + headX, lampY - 8, FISTS_GLOW_W, FISTS_GLOW_H)
    // Popped off, the lamp is on its own way, and the spring that threw it sticks out of the hat.
    if (ending && fall.burst >= 0) {
      n = put(sprites, n, 'fists-spring', FISTS_CENTER_X - FISTS_SPRING_W / 2 + headX, lampY + FISTS_LAMP_H - FISTS_SPRING_H - hatUp, FISTS_SPRING_W, FISTS_SPRING_H)
    } else n = put(sprites, n, lit ? 'fists-lamp-lit' : 'fists-lamp-dark', FISTS_LAMP_X + headX, lampY, FISTS_LAMP_W, FISTS_LAMP_H, lit ? (goesOut ? 1 : 0) : undefined)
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
  if (pose.low === 'ram' || (phase === 'lying' && !ending && f < FISTS_FIST_PASS_F)) {
    // Head and hat once more, over the fist that swings past them to his back, or forward as he falls.
    n = put(sprites, n, 'fists-body', FISTS_BODY_X - FISTS_CENTER_X + middle, FISTS_BODY_Y + dy, FISTS_BODY_W, FISTS_BODY_H, pose.frame, pose.flip)
    if (pose.hat) n = put(sprites, n, hat, FISTS_HAT_X + headX, FISTS_HAT_Y + dy + pose.headDy, FISTS_HAT_W, FISTS_HAT_H)
  }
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
        const left = openingLeft(f, OPENING_PARTS)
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
  if (ending && fall.burst >= 0) n = writeBurst(state, fall.burst, reducedMotion, sprites, n)
  // Stars around the hat while the hit pose is up.
  if (show.hitAge >= 0 && (state.hp > 0 || ending)) {
    n = put(sprites, n, 'fists-stars', FISTS_STARS_X - FISTS_CENTER_X + middle, FISTS_STARS_Y + pose.headDy, FISTS_STARS_W, FISTS_STARS_H)
  }
  // The bubble after a wrong landing: a clock for a dark lamp, else what this round is missing.
  if (state.hp > 0 && !ending && show.bumpAge >= 0) {
    const x = bubbleX(state, show.bumpSide)
    // Down where his head is while he lies.
    n = put(sprites, n, BUBBLES[show.bumpKind ?? 'body'], x, FISTS_BUBBLE_Y + (low ? 22 : 0) - show.bumpUp, FISTS_BUBBLE_W, FISTS_BUBBLE_H, show.bumpKind === 'lamp-dark' && show.bumpSide > 0 ? 1 : undefined, show.bumpSide > 0)
  }
  if (show.cloudAge >= 0) n = writeClouds(state, show, reducedMotion, sprites, n)
  return shown(sprites, visible, n)
}

/** Where he was a cloud, and where he is now one as high as he stands, thick at first and then coming apart. */
function writeClouds(state: FistsState, show: Show, reducedMotion: boolean, sprites: MutableSprite[], n: number): number {
  const frame = reducedMotion ? 1 : Math.floor((show.cloudAge * 3) / FISTS_CLOUD_F)
  const low = FISTS_FLOOR_Y - FISTS_CLOUD_H
  n = put(sprites, n, 'fists-cloud', show.cloudX - FISTS_CLOUD_W / 2, low, FISTS_CLOUD_W, FISTS_CLOUD_H, frame)
  n = put(sprites, n, 'fists-cloud', state.bossX - FISTS_CLOUD_W / 2, low, FISTS_CLOUD_W, FISTS_CLOUD_H, frame)
  n = put(sprites, n, 'fists-cloud', state.bossX - FISTS_CLOUD_W / 2, low - FISTS_CLOUD_UP, FISTS_CLOUD_W, FISTS_CLOUD_H, frame, true)
  return put(sprites, n, 'fists-cloud', state.bossX - FISTS_CLOUD_W / 2, low - 2 * FISTS_CLOUD_UP, FISTS_CLOUD_W, FISTS_CLOUD_H, frame)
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
    const count = phase === 'lying' ? openingLeft(f, STARS) : 2
    const y = phase === 'lying' ? FISTS_LYING_BODY_TOP_Y + 10 : FISTS_HAT_Y + FISTS_HAT_H - 4
    for (let i = 0; i < count; i += 1) {
      const a = ((i / STARS) + (reducedMotion ? 0.06 : f / 100)) * Math.PI * 2
      n = put(sprites, n, 'fists-star', state.bossX + Math.cos(a) * 33 - 4, y + Math.sin(a) * 6 - 4, FISTS_STAR_S, FISTS_STAR_S)
    }
  }
  return n
}

/** The flying thing's place: never allocated per frame. */
const FLIGHT: FistsFlight = { x: 0, y: 0, rests: false }

/** His works go off: the bang and steam, everything that flies out of him, and the lamp. */
function writeBurst(state: FistsState, burst: number, reducedMotion: boolean, sprites: MutableSprite[], n: number): number {
  const t = fistsBurstTime(burst, reducedMotion)
  if (t < FISTS_STEAM_BLOWS_F) {
    const puff = Math.min(2, Math.floor(t / 7))
    n = put(sprites, n, 'fists-steam', state.bossX - 18 - FISTS_STEAM_W, FISTS_STEAM_Y, FISTS_STEAM_W, FISTS_STEAM_H, puff)
    n = put(sprites, n, 'fists-steam', state.bossX + 18, FISTS_STEAM_Y, FISTS_STEAM_W, FISTS_STEAM_H, puff, true)
  }
  if (burst < FISTS_BANG_F) n = putBang(sprites, n, state.bossX, FISTS_LAMP_Y)
  for (let i = 0; i < FISTS_PARTS.length; i += 1) {
    const p = FISTS_PARTS[i]
    fistsPartAt(p, t, state.bossX, FLIGHT)
    // The stars go out where they come down; brass and steel stay on the floor.
    if (p.name === 'fists-star' && FLIGHT.y + p.h >= FISTS_FLOOR_Y) continue
    const turn = p.name === 'fists-gear' && !FLIGHT.rests ? Math.floor(t / 4) % 2 : 0
    n = put(sprites, n, p.name, FLIGHT.x, FLIGHT.y, p.w, p.h, turn, p.vx > 0)
  }
  // The lamp burns until it lies still.
  fistsLampAt(t, state.bossX, FISTS_LAMP_W, FLIGHT)
  return put(sprites, n, FLIGHT.rests ? 'fists-lamp-dark' : 'fists-lamp-lit', FLIGHT.x, FLIGHT.y, FISTS_LAMP_W, FISTS_LAMP_H)
}

/** How many of `parts` are left on frame `f` of an opening. The last one stays while it waits for Pip. */
function openingLeft(f: number, parts: number): number {
  return Math.max(1, Math.ceil(((FISTS_OPEN_CLOCK_F - f) / FISTS_OPEN_CLOCK_F) * parts))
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
