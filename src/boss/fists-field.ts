// The bridge between the FISTS rules and the level sim.
//
// `sim.ts` knows only `BossHook`; this file owns the fight state, the scratch boxes, the sprite list
// and the presentation timers (the entrance, the hit pose, the bubble after a wrong landing and the
// short clear ending), and answers the sim's step / hits / strike / bump / status verbs without
// allocating per step.

import type { BossBump, BossEcho, BossHook, BossSprite, BossStatus } from '../game/sim.ts'
import type { BoxOut, Prop } from '../game/props.ts'
import {
  advanceFists,
  createFistsState,
  FISTS_BODY_H,
  FISTS_BODY_W,
  FISTS_BODY_X,
  FISTS_BODY_Y,
  FISTS_CENTER_X,
  FISTS_FIST_H,
  FISTS_FIST_W,
  FISTS_FLOOR_Y,
  FISTS_FIRST_ANNOUNCE_F,
  FISTS_FIST_UP_PX,
  FISTS_HINT_W,
  FISTS_HITS_TO_WIN,
  FISTS_REST_F,
  FISTS_LAMP_H,
  FISTS_LAMP_W,
  FISTS_LAMP_X,
  FISTS_LAMP_Y,
  FISTS_RING_H,
  FISTS_RING_W,
  FISTS_RING_Y,
  fistsBump,
  fistsDefeated,
  fistsFistBox,
  fistsHintBox,
  fistsHintShown,
  fistsHitsPlayer,
  fistsLampLit,
  fistsPhase,
  fistsStrike,
  observeFists,
  respawnFists,
  type FistsState,
} from './fists.ts'
import { fistsEntranceDone, fistsEntranceDropDy } from './fists-entrance.ts'

/** Frames the hit pose lasts: the crossed eyes, the squashed hat and the stars. */
export const FISTS_HIT_POSE_F = 18
/** Frames the speech bubble stays up after a CLANG or a CLONK. */
export const FISTS_BUBBLE_F = 90
/** Frames the clear ending plays after the winning hit, before the results screen. */
export const FISTS_ENDING_F = 100
/** Frames per quarter turn of the wind-up key while the fight runs. */
export const FISTS_KEY_TURN_F = 6
/** Frames the announced fist takes to rise from its resting spot to its up position. */
export const FISTS_RISE_F = 12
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
export const FISTS_BUBBLE_X = FISTS_CENTER_X + 28
export const FISTS_BUBBLE_Y = FISTS_FLOOR_Y - 132
export const FISTS_BUBBLE_W = 44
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
/** The dashed Echo's ghost above its platform: 18 × 18, centred on the hint's 32-wide platform. */
export const FISTS_HINT_ECHO_W = 18
export const FISTS_HINT_ECHO_H = 18
/** Round 1's two lamp slots on the plate, plate-local x, and their y on the plate. */
export const FISTS_PIP_W = 9
export const FISTS_PIP_H = 9
export const FISTS_PIP_Y = FISTS_PLATE_Y + 3
const PIP_SLOT_X = [31, 46] as const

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
  bumpKind: 'lamp-dark' | 'body' | null
  /** The wind-up key's accumulated turn, in frames. */
  keyTurn: number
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
  // Last frame's feet, for the lamp band: a fast fall cannot skip it.
  let prevFeetY = Number.NaN
  let lastFeetY = Number.NaN
  let reducedMotion = false
  // The presentation timers. The entrance opens with the field, so it plays once per visit; a
  // death's respawn closes it for good.
  const show: Show = { entranceFrame: 0, endingFrame: -1, hitAge: -1, bumpAge: -1, bumpKind: null, keyTurn: 0 }
  // The sprite pool is fixed: board, plate, the lit pips, the two chains, body, hat, glow, lamp,
  // arrow, key, the two fists, ring, hint, hint ghost, stars, bubble. `visible` holds the same
  // objects in order with its length set to the count shown this frame, so neither list is rebuilt.
  const sprites: MutableSprite[] = Array.from({ length: 24 }, () => ({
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
    step(_echoes: readonly BossEcho[], _props: readonly Prop[]): void {
      advanceFists(state)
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
      _echoes: readonly BossEcho[] = [],
      _props: readonly Prop[] = [],
    ): boolean {
      // This frame's position first: the ring follows it and the side is read from it, then the
      // feet for the lamp band are shifted one frame back for `strike` and `bump`.
      observeFists(state, px + pw / 2)
      prevFeetY = lastFeetY
      lastFeetY = py + ph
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
    },
    strike(
      px: number,
      py: number,
      pw: number,
      ph: number,
      falling: boolean,
      _echoes: readonly BossEcho[],
      _props: readonly Prop[],
    ): boolean {
      observeFists(state, px + pw / 2)
      const hit = fistsStrike(state, px, py, pw, ph, falling, prevFeetY)
      if (hit) show.hitAge = 0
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
      }
      return bump
    },
    status(): BossStatus {
      const phase = fistsPhase(state)
      return {
        phase: state.hp > 0 ? 0 : 1,
        hp: state.hp,
        telegraph: phase === 'rest' ? null : phase,
        frames: state.frames,
        hitsLanded: state.hitsLanded,
        damageTaken: state.damageTaken,
        intro: false,
        invulnFrames: state.lampDark,
        window: phase === 'announce' ? 'windup' : phase === 'slam' || phase === 'floor' ? 'active' : phase === 'rest' ? null : 'recovery',
        sprites: writeSprites(state, show, reducedMotion, sprites, visible, spriteScratch),
        clangs: state.clangs,
        clonks: state.clonks,
        lastBump: state.lastBump,
        entrance: show.entranceFrame >= 0,
        entranceFrame: show.entranceFrame >= 0 ? show.entranceFrame : 0,
        endingFrame: show.endingFrame,
        ownHitSound: true,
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
  // The announced fist rises over the first frames of the announcement and then trembles in place
  // (the tremble is motion, so reduced motion keeps it still). The harmful box starts only at the
  // slam, from the up position the rise has reached.
  const restF = state.cycle === 0 ? FISTS_FIRST_ANNOUNCE_F : FISTS_REST_F
  const announceAt = state.cycleFrameNow - restF
  let riseDy = 0
  let trembleX = 0
  if (state.hp > 0 && !ending && !entrance && phase === 'announce' && announceAt >= 0) {
    if (announceAt < FISTS_RISE_F) {
      const t = (announceAt + 1) / FISTS_RISE_F
      riseDy = Math.round(FISTS_FIST_UP_PX * (1 - t * t))
    } else if (!reducedMotion) {
      trembleX = announceAt % 4 < 2 ? 1 : -1
    }
  }

  // The room's fixed pictures: the board on the wall and the plate on the floor, shown once he has
  // landed. Round 1's two lamps are the only ones that ever light on the plate.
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
    for (let i = FISTS_HITS_TO_WIN - state.hp; i < FISTS_HITS_TO_WIN; i += 1) {
      const pip = take(sprites, n++)
      pip.name = 'fists-pip-on'
      pip.x = FISTS_PLATE_X + PIP_SLOT_X[i]
      pip.y = FISTS_PIP_Y
      pip.w = FISTS_PIP_W
      pip.h = FISTS_PIP_H
    }
  }

  // The two fists wherever their cycle has them; the right one drops away in the ending.
  fistsFistBox(state, -1, scratch)
  const leftX = scratch.x + (state.announceSide === -1 ? trembleX : 0)
  const leftY = scratch.y + dy + (state.announceSide === -1 ? riseDy : 0)
  fistsFistBox(state, 1, scratch)
  const rightX = scratch.x + (state.announceSide === 1 ? trembleX : 0)
  let rightY = scratch.y + dy + (state.announceSide === 1 ? riseDy : 0)
  if (ending) {
    const t = Math.max(0, show.endingFrame - 4)
    rightY = scratch.y + Math.min(70, Math.round(0.12 * t * t))
  }

  // The chain arms run shoulder to fist in every position, behind the body and the fist. In the
  // ending the right arm is gone with its fist.
  const chainLeft = take(sprites, n++)
  chainLeft.name = 'fists-chain-left'
  chainLeft.x = leftX
  chainLeft.y = leftY
  chainLeft.w = FISTS_FIST_W
  chainLeft.h = FISTS_FIST_H
  chainLeft.ax = FISTS_SHOULDER_LEFT_X
  chainLeft.ay = FISTS_SHOULDER_Y + dy
  if (!ending) {
    const chainRight = take(sprites, n++)
    chainRight.name = 'fists-chain-right'
    chainRight.x = rightX
    chainRight.y = rightY
    chainRight.w = FISTS_FIST_W
    chainRight.h = FISTS_FIST_H
    chainRight.ax = FISTS_SHOULDER_RIGHT_X
    chainRight.ay = FISTS_SHOULDER_Y + dy
  }

  // Body: the hit face when hit or in the ending, the attacking face while a fist is on its way.
  const body = take(sprites, n++)
  const attacking = state.hp > 0 && (phase === 'announce' || phase === 'slam' || phase === 'floor')
  body.name = 'fists-body'
  // Frame 0 normal, 1 attacking, 2 hit (crosses).
  body.frame = ending || show.hitAge >= 0 ? 2 : attacking ? 1 : 0
  body.x = FISTS_BODY_X
  body.y = FISTS_BODY_Y + dy
  body.w = FISTS_BODY_W
  body.h = FISTS_BODY_H

  // The hat, squashed on a hit and as he winds down.
  const hat = take(sprites, n++)
  hat.name = ending ? (show.endingFrame >= 20 ? 'fists-hat-squashed' : 'fists-hat') : show.hitAge >= 0 ? 'fists-hat-squashed' : 'fists-hat'
  hat.x = FISTS_HAT_X
  hat.y = FISTS_HAT_Y + dy
  hat.w = FISTS_HAT_W
  hat.h = FISTS_HAT_H

  // The lamp: lit with a glow and the red arrow above it, or dark.
  if (lit) {
    const glow = take(sprites, n++)
    glow.name = 'fists-lamp-glow'
    glow.x = FISTS_GLOW_X
    glow.y = FISTS_GLOW_Y + dy
    glow.w = FISTS_GLOW_W
    glow.h = FISTS_GLOW_H
  }
  const lamp = take(sprites, n++)
  lamp.name = lit ? 'fists-lamp-lit' : 'fists-lamp-dark'
  lamp.x = FISTS_LAMP_X
  lamp.y = FISTS_LAMP_Y + dy
  lamp.w = FISTS_LAMP_W
  lamp.h = FISTS_LAMP_H
  if (lit) {
    const arrow = take(sprites, n++)
    arrow.name = 'fists-arrow'
    arrow.x = FISTS_ARROW_X
    arrow.y = FISTS_ARROW_Y + dy
    arrow.w = FISTS_ARROW_W
    arrow.h = FISTS_ARROW_H
  }

  // The turning wind-up key: slower and stopped in the ending.
  const key = take(sprites, n++)
  key.name = 'fists-key'
  key.frame = reducedMotion ? 0 : Math.floor(show.keyTurn / FISTS_KEY_TURN_F) & 3
  key.x = FISTS_KEY_X
  key.y = FISTS_KEY_Y + dy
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

  // The ring on the floor, shown while an attack is under way.
  if (state.hp > 0 && !entrance && !ending && phase !== 'rest') {
    const ring = take(sprites, n++)
    ring.name = 'fists-ring'
    ring.x = state.ringX - FISTS_RING_W / 2
    ring.y = FISTS_RING_Y
    ring.w = FISTS_RING_W
    ring.h = FISTS_RING_H
  }
  // The dashed Echo, while its 180 lit frames have run out, with its dashed ghost above.
  if (state.hp > 0 && !entrance && !ending && fistsHintShown(state)) {
    const hint = take(sprites, n++)
    fistsHintBox(state, scratch)
    hint.name = 'fists-hint'
    hint.x = scratch.x
    hint.y = scratch.y
    hint.w = scratch.w
    hint.h = scratch.h
    const ghost = take(sprites, n++)
    ghost.name = 'fists-hint-echo'
    ghost.x = scratch.x + (FISTS_HINT_W - FISTS_HINT_ECHO_W) / 2
    ghost.y = scratch.y - FISTS_HINT_ECHO_H
    ghost.w = FISTS_HINT_ECHO_W
    ghost.h = FISTS_HINT_ECHO_H
  }
  // Stars around the hat while the hit pose is up.
  if (state.hp > 0 && !ending && show.hitAge >= 0) {
    const stars = take(sprites, n++)
    stars.name = 'fists-stars'
    stars.x = FISTS_STARS_X
    stars.y = FISTS_STARS_Y
    stars.w = FISTS_STARS_W
    stars.h = FISTS_STARS_H
  }
  // The bubble after a wrong landing: an Echo with arrows for a CLONK, a clock for a dark lamp.
  if (state.hp > 0 && !ending && show.bumpAge >= 0) {
    const bubble = take(sprites, n++)
    bubble.name = show.bumpKind === 'lamp-dark' ? 'fists-bubble-clang' : 'fists-bubble-clonk'
    bubble.x = FISTS_BUBBLE_X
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
