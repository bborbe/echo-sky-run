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
  FISTS_HITS_TOTAL,
  FISTS_REST_F,
  FISTS_LAMP_H,
  FISTS_LAMP_W,
  FISTS_LAMP_X,
  FISTS_LAMP_Y,
  FISTS_LYING_BODY_TOP_Y,
  FISTS_LYING_LAMP_TOP_Y,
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
  type FistsState,
} from './fists.ts'
import { fistsEntranceDone, fistsEntranceDropDy } from './fists-entrance.ts'
import { FistsMoves, type FistsPath } from './fists-hint.ts'

/** Frames the hit pose lasts: the crossed eyes, the squashed hat and the stars. */
export const FISTS_HIT_POSE_F = 18
/** Frames the speech bubble stays up after a CLANG or a CLONK. */
export const FISTS_BUBBLE_F = 90
/** Frames the clear ending plays after the winning hit, before the results screen. */
export const FISTS_ENDING_F = 100
/** Frames per quarter turn of the wind-up key while the fight runs. */
export const FISTS_KEY_TURN_F = 6
export { FISTS_RISE_F }
/** Frames the key slows to a stop over during the ending. */
export const FISTS_ENDING_KEY_STOP_F = 60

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
/** The board on the wall right of him: 115 × 82, its feet on the floor line. */
export const FISTS_BOARD_X = FISTS_CENTER_X + 50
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
/** The six lamp slots on the plate (two per round), plate-local x, and their y on the plate. */
export const FISTS_PIP_W = 9
export const FISTS_PIP_H = 9
export const FISTS_PIP_Y = FISTS_PLATE_Y + 3
const PIP_SLOT_X = [31, 46, 65, 79, 98, 112] as const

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
  let reducedMotion = false
  // The presentation timers. The entrance opens with the field, so it plays once per visit; a
  // death's respawn closes it for good.
  const show: Show = { entranceFrame: 0, endingFrame: -1, hitAge: -1, bumpAge: -1, bumpKind: null, bumpSide: -1, keyTurn: 0 }
  // The hint's paths are stepped once here, by Pip's own physics; its state is mutated in place.
  const moves = new FistsMoves()
  const hint: Hint = {
    stage: 'off', clock: 0, side: -1, onMark: false, onEcho: false,
    height: 0, falling: false, echoX: Number.NaN, echoY: 0, usable: false,
  }
  // The sprite pool is fixed: board, plate, the lit pips, the two chains, body, hat, glow, lamp,
  // arrow, key, the two fists, ring, the hint with its dots, stars, bubble. `visible` holds the same
  // objects in order with its length set to the count shown this frame, so neither list is rebuilt.
  const sprites: MutableSprite[] = Array.from({ length: 72 }, () => ({
    name: '',
    x: 0,
    y: 0,
    w: 0,
    h: 0,
  }))
  const visible: MutableSprite[] = []

  const field: FistsField = {
    state,
    sealsGoal: true,
    hidesGoal: true,
    step(echoes: readonly BossEcho[], _props: readonly Prop[]): void {
      advanceFists(state)
      if (state.round !== 1) advanceFistsRounds(state, echoes)
      if (show.entranceFrame >= 0) {
        show.entranceFrame += 1
        if (fistsEntranceDone(show.entranceFrame)) show.entranceFrame = -1
      } else if (state.hp > 0 && show.endingFrame < 0) {
        show.keyTurn += 1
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
      show.hitAge = -1
      show.bumpAge = -1
    },
    stepEnding(): boolean {
      if (show.endingFrame < 0) return false
      show.endingFrame += 1
      if (show.endingFrame <= FISTS_ENDING_KEY_STOP_F) {
        show.keyTurn += Math.max(0, 1 - show.endingFrame / FISTS_ENDING_KEY_STOP_F)
      }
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
      stepHint(hint, moves, state, px + pw / 2, py + ph, echoes)
      return fistsHitsPlayer(state, px, py, pw, ph, hazardScratch)
    },
    respawn(): void {
      respawnFists(state)
      prevFeetY = Number.NaN
      lastFeetY = Number.NaN
      // After a death the fight starts at once: no entrance, no ending, no pose left over.
      show.entranceFrame = -1
      show.endingFrame = -1
      show.hitAge = -1
      show.bumpAge = -1
      show.bumpKind = null
      hint.stage = 'off'
      hint.onMark = false
    },
    solidTops(out: Box[]): void {
      if (fistsSolidTop(state, topScratch)) out.push(topScratch)
    },
    setPhase(index: number): void {
      setFistsRound(state, index)
      prevFeetY = Number.NaN
      lastFeetY = Number.NaN
      // A capture of a round starts at once: no entrance, no ending, no pose left over.
      show.entranceFrame = -1
      show.endingFrame = -1
      show.hitAge = -1
      show.bumpAge = -1
      show.bumpKind = null
      hint.stage = 'off'
      hint.onMark = false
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
        show.bumpKind = state.lastBump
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
        sprites: writeSprites(state, show, hint, moves, reducedMotion, sprites, visible, spriteScratch),
        clangs: state.clangs,
        clonks: state.clonks,
        lastBump: state.lastBump,
        entrance: show.entranceFrame >= 0,
        entranceFrame: show.entranceFrame >= 0 ? show.entranceFrame : 0,
        endingFrame: show.endingFrame,
        ownHitSound: true,
        lampLit: fistsLampLit(state),
      }
    },
    defeated(): boolean {
      return fistsDefeated(state)
    },
    setReducedMotion(on: boolean): void {
      reducedMotion = on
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

/**
 * What FISTS draws this frame, written into the fixed sprite objects and the list's length set to
 * the count. Every box is the rule box of `fists.ts` where one exists (body, lamp, fists, ring,
 * hint), so the drawing and the fight cannot disagree.
 */
function writeSprites(
  state: FistsState,
  show: Show,
  hint: Hint,
  moves: FistsMoves,
  reducedMotion: boolean,
  sprites: MutableSprite[],
  visible: MutableSprite[],
  scratch: BoxOut,
): readonly BossSprite[] {
  let n = 0
  const entrance = show.entranceFrame >= 0
  const ending = show.endingFrame >= 0
  const dy = entrance ? fistsEntranceDropDy(show.entranceFrame) : 0
  const phase = fistsPhase(state)
  const lit = !ending && state.hp > 0 && fistsLampLit(state)
  // His middle x and how far down he is drawn lying flat in round 3.
  const dx = state.bossX - FISTS_CENTER_X
  const lying = state.round === 3 && state.stage === 'lying'
  const drop = lying ? FISTS_LYING_BODY_TOP_Y - FISTS_BODY_Y : 0
  // The announced fist rises over the first frames of the announcement and then trembles in place
  // (the tremble is motion, so reduced motion keeps it still). The harmful box starts only at the
  // slam, from the up position the rise has reached. Round 1 only.
  const restF = state.cycle === 0 ? FISTS_FIRST_ANNOUNCE_F : FISTS_REST_F
  const announceAt = state.cycleFrameNow - restF
  let trembleX = 0
  if (state.round === 1 && state.hp > 0 && !ending && !entrance && phase === 'announce' && announceAt >= 0) {
    if (announceAt >= FISTS_RISE_F && !reducedMotion) trembleX = announceAt % 4 < 2 ? 1 : -1
  }

  // The room's fixed pictures: the board on the wall and the plate on the floor, shown once he has
  // landed. The six lamp slots on the plate light with the hits landed, two per round.
  if (!entrance) {
    const board = take(sprites, n++)
    board.name = 'fists-board'
    board.x = FISTS_BOARD_X
    board.y = FISTS_BOARD_Y
    board.w = FISTS_BOARD_W
    board.h = FISTS_BOARD_H
    const plate = take(sprites, n++)
    plate.name = 'fists-plate'
    plate.x = FISTS_PLATE_X
    plate.y = FISTS_PLATE_Y
    plate.w = FISTS_PLATE_W
    plate.h = FISTS_PLATE_H
    const litPips = state.hitsLanded > FISTS_HITS_TOTAL ? FISTS_HITS_TOTAL : state.hitsLanded
    for (let i = 0; i < litPips; i += 1) {
      const pip = take(sprites, n++)
      pip.name = 'fists-pip-on'
      pip.x = FISTS_PLATE_X + PIP_SLOT_X[i]
      pip.y = FISTS_PIP_Y
      pip.w = FISTS_PIP_W
      pip.h = FISTS_PIP_H
    }
  }

  // The two fists wherever their round has them; the right one drops away in the ending.
  fistsShownBox(state, -1, scratch)
  const leftX = scratch.x + (state.announceSide === -1 ? trembleX : 0)
  const leftY = scratch.y + dy
  fistsShownBox(state, 1, scratch)
  const rightX = scratch.x + (state.announceSide === 1 ? trembleX : 0)
  let rightY = scratch.y + dy
  if (ending) {
    const t = Math.max(0, show.endingFrame - 4)
    rightY = scratch.y + Math.min(70, Math.round(0.12 * t * t))
  }

  // The chain arms run shoulder to fist in every position, behind the body and the fist. In the
  // ending the right arm is gone with its fist.
  const shoulderY = FISTS_SHOULDER_Y + dy + (lying ? 24 : 0)
  const chainLeft = take(sprites, n++)
  chainLeft.name = 'fists-chain-left'
  chainLeft.x = leftX
  chainLeft.y = leftY
  chainLeft.w = FISTS_FIST_W
  chainLeft.h = FISTS_FIST_H
  chainLeft.ax = FISTS_SHOULDER_LEFT_X + dx
  chainLeft.ay = shoulderY
  if (!ending) {
    const chainRight = take(sprites, n++)
    chainRight.name = 'fists-chain-right'
    chainRight.x = rightX
    chainRight.y = rightY
    chainRight.w = FISTS_FIST_W
    chainRight.h = FISTS_FIST_H
    chainRight.ax = FISTS_SHOULDER_RIGHT_X + dx
    chainRight.ay = shoulderY
  }

  // Body: the hit face when hit or in the ending, the attacking face while a fist, clap or charge
  // is on its way.
  const body = take(sprites, n++)
  const attacking =
    state.hp > 0 &&
    (phase === 'announce' || phase === 'slam' || phase === 'floor' ||
      phase === 'clap-announce' || phase === 'clap-close' || phase === 'clap-after' ||
      phase === 'charge-announce' || phase === 'charge')
  body.name = 'fists-body'
  // Frame 0 normal, 1 attacking, 2 hit (crosses).
  body.frame = ending || show.hitAge >= 0 ? 2 : attacking ? 1 : 0
  body.x = FISTS_BODY_X + dx
  body.y = FISTS_BODY_Y + dy + drop
  body.w = FISTS_BODY_W
  body.h = FISTS_BODY_H

  // The hat, squashed on a hit and as he winds down.
  const hat = take(sprites, n++)
  hat.name = ending ? (show.endingFrame >= 20 ? 'fists-hat-squashed' : 'fists-hat') : show.hitAge >= 0 ? 'fists-hat-squashed' : 'fists-hat'
  hat.x = FISTS_HAT_X + dx
  hat.y = FISTS_HAT_Y + dy + drop
  hat.w = FISTS_HAT_W
  hat.h = FISTS_HAT_H

  // The lamp: lit with a glow and the red arrow above it, or dark. Lying flat it is 53 over the floor.
  const lampY = (lying ? FISTS_LYING_LAMP_TOP_Y : FISTS_LAMP_Y) + dy
  if (lit) {
    const glow = take(sprites, n++)
    glow.name = 'fists-lamp-glow'
    glow.x = FISTS_GLOW_X + dx
    glow.y = lampY - 8
    glow.w = FISTS_GLOW_W
    glow.h = FISTS_GLOW_H
  }
  const lamp = take(sprites, n++)
  lamp.name = lit ? 'fists-lamp-lit' : 'fists-lamp-dark'
  lamp.x = FISTS_LAMP_X + dx
  lamp.y = lampY
  lamp.w = FISTS_LAMP_W
  lamp.h = FISTS_LAMP_H
  if (lit) {
    const arrow = take(sprites, n++)
    arrow.name = 'fists-arrow'
    arrow.x = FISTS_ARROW_X + dx
    arrow.y = lampY - 13
    arrow.w = FISTS_ARROW_W
    arrow.h = FISTS_ARROW_H
  }

  // The turning wind-up key: slower and stopped in the ending.
  const key = take(sprites, n++)
  key.name = 'fists-key'
  key.frame = reducedMotion ? 0 : Math.floor(show.keyTurn / FISTS_KEY_TURN_F) & 3
  key.x = FISTS_KEY_X + dx
  key.y = FISTS_KEY_Y + dy + drop
  key.w = FISTS_KEY_W
  key.h = FISTS_KEY_H

  // The fists themselves, the right one mirrored so both thumbs face him.
  const left = take(sprites, n++)
  left.name = 'fists-fist'
  left.x = leftX
  left.y = leftY
  left.w = FISTS_FIST_W
  left.h = FISTS_FIST_H
  const right = take(sprites, n++)
  right.name = 'fists-fist'
  right.x = rightX
  right.y = rightY
  right.w = FISTS_FIST_W
  right.h = FISTS_FIST_H
  right.flip = true

  // The caught Echo, held between the two fists from the catch until the opening ends, so it is there
  // as long as the near fist is a step (placeholder shapes).
  if (!entrance && !ending && state.round === 2 && state.echoCaught !== null) {
    const echoX = (leftX + FISTS_FIST_W + rightX) / 2 - FISTS_CAUGHT_ECHO_W / 2
    const echoY = state.stage === 'clap-after' ? state.echoCaught.y : leftY
    const platform = take(sprites, n++)
    platform.name = 'echo-platform'
    platform.x = echoX
    platform.y = echoY
    platform.w = FISTS_CAUGHT_ECHO_W
    platform.h = FISTS_CAUGHT_ECHO_H
    const ghost = take(sprites, n++)
    ghost.name = 'echo-ghost'
    ghost.x = echoX + FISTS_CAUGHT_ECHO_W / 2 - 9
    ghost.y = echoY - 18
    ghost.w = 18
    ghost.h = 18
  }
  if (!entrance && !ending && hint.stage !== 'off') n = writeHint(state, hint, moves, reducedMotion, sprites, n, scratch)
  // The ring on the floor (round 1's slam, round 2's clap) or round 3's stripes along his way, shown
  // while an attack is under way: over the hint, which never hides it.
  if (state.hp > 0 && !entrance && !ending) {
    if (state.round === 1 && phase !== 'rest') {
      const ring = take(sprites, n++)
      ring.name = 'fists-ring'
      ring.x = state.ringX - FISTS_RING_W / 2
      ring.y = FISTS_RING_Y
      ring.w = FISTS_RING_W
      ring.h = FISTS_RING_H
    } else if (state.round === 2 && (phase === 'clap-announce' || phase === 'clap-close' || phase === 'clap-after')) {
      const ring = take(sprites, n++)
      ring.name = 'fists-ring'
      ring.x = state.targetX - FISTS_RING_W / 2
      ring.y = FISTS_RING_Y
      ring.w = FISTS_RING_W
      ring.h = FISTS_RING_H
      // The fists close from both sides: the floor under their whole way is marked too.
      for (let side = -1; side <= 1; side += 2) {
        const mark = take(sprites, n++)
        mark.name = 'fists-ring'
        mark.x = stripeX(state.targetX + side * (FISTS_CLAP_HALF_W - FISTS_RING_W / 2) - FISTS_RING_W / 2)
        mark.y = FISTS_RING_Y
        mark.w = FISTS_RING_W
        mark.h = FISTS_RING_H
      }
    } else if (state.round === 3 && (phase === 'charge-announce' || phase === 'charge')) {
      // Stripes along his way: from his own back, where his first step still hurts, to the wall.
      const back = FISTS_CENTER_X - (state.chargeDir * FISTS_CHARGE_W) / 2
      const way = state.chargeDir < 0 ? back - FISTS_ROOM_LEFT : FISTS_ROOM_RIGHT - back
      for (let d = 0; d < way; d += FISTS_RING_W) {
        const x = stripeX(state.chargeDir < 0 ? back - d - FISTS_RING_W : back + d)
        const stripe = take(sprites, n++)
        stripe.name = 'fists-ring'
        stripe.x = x
        stripe.y = FISTS_RING_Y
        stripe.w = FISTS_RING_W
        stripe.h = FISTS_RING_H
      }
    }
  }
  // Stars around the hat while the hit pose is up.
  if (state.hp > 0 && !ending && show.hitAge >= 0) {
    const stars = take(sprites, n++)
    stars.name = 'fists-stars'
    stars.x = FISTS_STARS_X + dx
    stars.y = FISTS_STARS_Y + drop
    stars.w = FISTS_STARS_W
    stars.h = FISTS_STARS_H
  }
  // The bubble after a wrong landing: a clock for a dark lamp, an Echo otherwise.
  if (state.hp > 0 && !ending && show.bumpAge >= 0) {
    const bubble = take(sprites, n++)
    bubble.name = show.bumpKind === 'lamp-dark' ? 'fists-bubble-clang' : 'fists-bubble-clonk'
    bubble.x = show.bumpSide < 0 ? FISTS_BUBBLE_X + dx : 2 * state.bossX - FISTS_BUBBLE_X - FISTS_BUBBLE_W
    bubble.flip = show.bumpSide > 0 ? true : undefined
    bubble.y = FISTS_BUBBLE_Y
    bubble.w = FISTS_BUBBLE_W
    bubble.h = FISTS_BUBBLE_H
  }
  // The visible list holds the same objects in order, its length the count shown this frame: the
  // list object keeps its identity, so no per-frame array is built.
  for (let i = 0; i < n; i += 1) visible[i] = sprites[i]
  visible.length = n
  return visible as readonly BossSprite[]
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
