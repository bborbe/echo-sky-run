// The bridge between the Ferrier and the level sim.
//
// `sim.ts` knows only `BossHook` — advance, report contact, reset on a death — so the game layer
// carries no dependency on this folder and a level without a boss pays nothing. This file is the one
// place the Ferrier meets the sim: it owns the fight state, the hazard buffer and the spot the crate
// was aimed at, and it decides which of them the step advances.

import type { BossEcho, BossHook, BossStatus } from '../game/sim.ts'
import type { BoxOut, Prop } from '../game/props.ts'
import {
  applyFerrierHit,
  createFerrierHazardField,
  createFerrierState,
  ferrierHitsPlayer,
  ferrierWeakPointStruck,
  respawnFerrier,
  stepFerrier,
  type FerrierHazardField,
  type FerrierState,
} from './ferrier.ts'

export interface FerrierField extends BossHook {
  readonly state: FerrierState
  readonly hazards: FerrierHazardField
}

/**
 * Build the Ferrier for a level. Allocates once, at level load — the step itself allocates nothing,
 * which is what the fixed step's budget requires.
 */
export function createFerrierField(): FerrierField {
  const state = createFerrierState()
  const hazards = createFerrierHazardField()
  // One scratch box for the weak-point read, so a strike allocates nothing in the fixed step.
  const strikeScratch: BoxOut = { x: 0, y: 0, w: 0, h: 0 }
  // The spot the crate is aimed at, captured when the windup opens and held until the cycle ends. Null
  // means no cargo-drop is in flight.
  let crateTargetX: number | null = null

  return {
    state,
    hazards,
    step(echoes: readonly BossEcho[], _props: readonly Prop[]): void {
      void echoes
      stepFerrier(state)
    },
    hits(
      px: number,
      py: number,
      pw: number,
      ph: number,
      echoes: readonly BossEcho[] = [],
      props: readonly Prop[] = [],
    ): boolean {
      void echoes
      void props
      // The crate lands where the player stood when the telegraph opened: capture it on the windup's
      // first frame, and drop it when the attack's cycle closes. Reading it every frame instead would
      // let a moving player drag the crate along with him, which is the opposite of the dodge.
      if (state.telegraph === 'cargo-drop' && crateTargetX === null) crateTargetX = px + pw / 2
      if (state.attackFrame === 0) crateTargetX = null
      return ferrierHitsPlayer(state, hazards, px, py, pw, ph, crateTargetX ?? px + pw / 2)
    },
    respawn(): void {
      respawnFerrier(state)
      crateTargetX = null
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
      const source = ferrierWeakPointStruck(state, px, py, pw, ph, falling, echoes, strikeScratch)
      if (source === 'ground') return false
      return applyFerrierHit(state, source)
    },
    status(): BossStatus {
      return {
        phase: state.phaseIndex,
        hp: state.hp,
        telegraph: state.telegraph,
        frames: state.frames,
        hitsLanded: state.hitsLanded,
        damageTaken: state.damageTaken,
        // The Ferrier has no intro stage: its exam is taught by the Drift Relay, not by a room.
        intro: false,
      }
    },
  }
}
