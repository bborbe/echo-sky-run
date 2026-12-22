// The bridge between the Stormwright and the level sim, the sibling of `field.ts` (the Baron's).
//
// `sim.ts` knows only `BossHook`; this file owns the Stormwright state and hazard buffer and decides
// which of them the step advances.

import type { BossEcho, BossHook, BossSprite, BossStatus } from '../game/sim.ts'
import type { Prop } from '../game/props.ts'
import {
  applyStormwrightHit,
  createStormwrightHazardField,
  createStormwrightState,
  respawnStormwright,
  stepStormwright,
  stormwrightAttackWindow,
  stormwrightDefeated,
  stormwrightHitsPlayer,
  stormwrightWeakPointStruck,
  STORMWRIGHT_PHASES,
  STORMWRIGHT_WEAK_POINT,
  type StormwrightHazardField,
  type StormwrightState,
} from './stormwright.ts'

/** The hull sprite is 24×24 (`src/render/art/stormwright.ts`), centred on the 32×32 weak point. */
const HULL_W = 24
const HULL_H = 24

export interface StormwrightField extends BossHook {
  readonly state: StormwrightState
  readonly hazards: StormwrightHazardField
}

/** Build the Stormwright for a level. Allocates once, at level load; the step allocates nothing. */
export function createStormwrightField(): StormwrightField {
  const state = createStormwrightState()
  const hazards = createStormwrightHazardField()
  // One scratch box for the weak-point read, so a strike allocates nothing in the fixed step.
  const strikeScratch = { x: 0, y: 0, w: 0, h: 0 }
  // The hull is one held pose at the weak point: preallocated so `status()` allocates nothing.
  const sprites: BossSprite[] = [
    {
      name: 'stormwright-hull',
      x: STORMWRIGHT_WEAK_POINT.x + (STORMWRIGHT_WEAK_POINT.w - HULL_W) / 2,
      y: STORMWRIGHT_WEAK_POINT.y + (STORMWRIGHT_WEAK_POINT.h - HULL_H) / 2,
      w: HULL_W,
      h: HULL_H,
    },
  ]
  const noSprites: readonly BossSprite[] = []
  return {
    state,
    hazards,
    step(_echoes: readonly BossEcho[], _props: readonly Prop[]): void {
      stepStormwright(state)
    },
    hits(
      px: number,
      py: number,
      pw: number,
      ph: number,
      _echoes: readonly BossEcho[] = [],
      _props: readonly Prop[] = [],
    ): boolean {
      return stormwrightHitsPlayer(state, hazards, px, py, pw, ph)
    },
    respawn(): void {
      respawnStormwright(state)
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
      if (!stormwrightWeakPointStruck(state, px, py, pw, ph, falling, strikeScratch)) return false
      return applyStormwrightHit(state)
    },
    status(): BossStatus {
      return {
        phase: state.phaseIndex,
        hp: state.hp,
        telegraph: state.telegraph,
        frames: state.frames,
        hitsLanded: state.hitsLanded,
        damageTaken: state.damageTaken,
        intro: false,
        invulnFrames: state.invulnFrames,
        window: stormwrightAttackWindow(state),
        // The Stormwright draws its own hull sprite at the weak point (never the Baron's single-box
        // fallback): the renderer places these boxes, so the art and the fight cannot disagree.
        sprites: stormwrightDefeated(state) ? noSprites : sprites,
      }
    },
    defeated(): boolean {
      return stormwrightDefeated(state)
    },
    setPhase(index: number): void {
      const phase = STORMWRIGHT_PHASES[index]
      if (phase === undefined) return
      state.phaseIndex = index
      state.hp = phase.hp
      state.invulnFrames = 0
      state.attackIndex = 0
      state.attackFrame = 0
      state.telegraph = null
    },
  }
}
