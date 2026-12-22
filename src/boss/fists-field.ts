// The bridge between the FISTS rules and the level sim.
//
// `sim.ts` knows only `BossHook`; this file owns the fight state, the scratch boxes and the sprite
// list, and answers the sim's step / hits / strike / bump / status verbs without allocating per step.

import type { BossBump, BossEcho, BossHook, BossSprite, BossStatus } from '../game/sim.ts'
import type { BoxOut, Prop } from '../game/props.ts'
import {
  advanceFists,
  createFistsState,
  FISTS_BODY_H,
  FISTS_BODY_W,
  FISTS_BODY_X,
  FISTS_BODY_Y,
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

export interface FistsField extends BossHook {
  readonly state: FistsState
}

/** A sprite the field writes in place; `BossSprite` is its read-only view. */
interface MutableSprite {
  name: string
  x: number
  y: number
  w: number
  h: number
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
  // The sprite pool is fixed: body, lamp, left fist, right fist, ring, hint. `visible` holds the
  // same objects in order with its length set to the count shown this frame, so neither list is
  // rebuilt per frame.
  const sprites: MutableSprite[] = [
    { name: 'fists-body', x: 0, y: 0, w: 0, h: 0 },
    { name: 'fists-lamp-lit', x: 0, y: 0, w: 0, h: 0 },
    { name: 'fists-fist', x: 0, y: 0, w: 0, h: 0 },
    { name: 'fists-fist', x: 0, y: 0, w: 0, h: 0 },
    { name: 'fists-ring', x: 0, y: 0, w: 0, h: 0 },
    { name: 'fists-hint', x: 0, y: 0, w: 0, h: 0 },
  ]
  const visible: MutableSprite[] = []

  const field: FistsField = {
    state,
    sealsGoal: true,
    step(_echoes: readonly BossEcho[], _props: readonly Prop[]): void {
      advanceFists(state)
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
      return fistsStrike(state, px, py, pw, ph, falling, prevFeetY)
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
      return fistsBump(state, px, py, pw, ph, falling, prevFeetY)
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
        sprites: writeSprites(state, sprites, visible, spriteScratch),
        clangs: state.clangs,
        clonks: state.clonks,
        lastBump: state.lastBump,
      }
    },
    defeated(): boolean {
      return fistsDefeated(state)
    },
  }
  return field
}

/**
 * What FISTS draws this frame, written into the fixed sprite objects and the list's length set to
 * the count. Body, lamp (lit or dark), both fists, the ring while an attack is running, and the
 * dashed Echo while it is shown.
 */
function writeSprites(
  state: FistsState,
  sprites: MutableSprite[],
  visible: MutableSprite[],
  scratch: BoxOut,
): readonly BossSprite[] {
  let n = 0
  // Body: torso, head and hat, 56 wide from the hat's top down to the floor.
  const body = sprites[n++]
  body.name = 'fists-body'
  body.x = FISTS_BODY_X
  body.y = FISTS_BODY_Y
  body.w = FISTS_BODY_W
  body.h = FISTS_BODY_H
  // Lamp: lit or dark, sitting on the hat.
  const lamp = sprites[n++]
  lamp.name = fistsLampLit(state) ? 'fists-lamp-lit' : 'fists-lamp-dark'
  lamp.x = FISTS_LAMP_X
  lamp.y = FISTS_LAMP_Y
  lamp.w = FISTS_LAMP_W
  lamp.h = FISTS_LAMP_H
  // The two fists, the attacking one wherever its cycle has it.
  const left = sprites[n++]
  fistsFistBox(state, -1, scratch)
  left.name = 'fists-fist'
  left.x = scratch.x
  left.y = scratch.y
  left.w = scratch.w
  left.h = scratch.h
  const right = sprites[n++]
  fistsFistBox(state, 1, scratch)
  right.name = 'fists-fist'
  right.x = scratch.x
  right.y = scratch.y
  right.w = scratch.w
  right.h = scratch.h
  // The ring on the floor, shown while an attack is under way.
  const phase = fistsPhase(state)
  if (state.hp > 0 && phase !== 'rest') {
    const ring = sprites[n++]
    ring.name = 'fists-ring'
    ring.x = state.ringX - FISTS_RING_W / 2
    ring.y = FISTS_RING_Y
    ring.w = FISTS_RING_W
    ring.h = FISTS_RING_H
  }
  // The dashed Echo, while its 180 lit frames have run out.
  if (fistsHintShown(state)) {
    const hint = sprites[n++]
    fistsHintBox(state, scratch)
    hint.name = 'fists-hint'
    hint.x = scratch.x
    hint.y = scratch.y
    hint.w = scratch.w
    hint.h = scratch.h
  }
  // The visible list holds the same objects in order, its length the count shown this frame: the
  // list object keeps its identity, so no per-frame array is built.
  for (let i = 0; i < n; i += 1) visible[i] = sprites[i]
  visible.length = n
  return visible as readonly BossSprite[]
}
