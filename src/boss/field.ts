// The bridge between the Clockwork Baron and the level sim.
//
// `sim.ts` knows only `BossHook` — advance, report contact, reset on a death — so the game layer
// carries no dependency on this folder and a level without a boss pays nothing. This file is the one
// place the two meet: it owns the boss state, the hazard buffer and the phase-2 intro, and it decides
// which of them the step advances.

import type { Box } from '../physics/collision.ts'
import type { Prop } from '../game/props.ts'
import type { BossHook, BossStatus } from '../game/sim.ts'
import {
  BARON_PHASES,
  applyBaronHit,
  baronAttackWindow,
  baronDefeated,
  baronHitsPlayer,
  baronInIntro,
  baronIntroShown,
  baronWeakPointStruck,
  createBaronHazardField,
  createBaronState,
  respawnBaron,
  stepBaron,
  type BaronHazardField,
  type BaronState,
} from './baron.ts'
import { createBaronIntro, stepBaronIntro, type BaronIntro } from './intro.ts'

export interface BossField extends BossHook {
  readonly state: BaronState
  readonly hazards: BaronHazardField
  readonly intro: BaronIntro
}

/**
 * Build a boss for a level. Allocates once, at level load — the step itself allocates nothing, which
 * is what the fixed step's budget requires.
 */
export function createBossField(): BossField {
  const state = createBaronState()
  const hazards = createBaronHazardField()
  const intro = createBaronIntro()
  // One scratch box for the weak-point read, so a strike allocates nothing in the fixed step.
  const strikeScratch = { x: 0, y: 0, w: 0, h: 0 }
  return {
    state,
    hazards,
    intro,
    sealsGoal: true,
    step(echoes: readonly Box[], _props: readonly Prop[]): void {
      // Phase 2 opens with the teach: no attack runs until the jam has been shown.
      if (baronInIntro(state)) {
        stepBaronIntro(intro, echoes)
        if (intro.done) baronIntroShown(state)
        return
      }
      stepBaron(state)
    },
    hits(
      px: number,
      py: number,
      pw: number,
      ph: number,
      echoes: readonly Box[] = [],
      props: readonly Prop[] = [],
    ): boolean {
      // The intro room has no hazard of any kind, so it cannot hurt the player it is teaching.
      if (baronInIntro(state)) return false
      return baronHitsPlayer(state, hazards, px, py, pw, ph, echoes, props)
    },
    respawn(): void {
      respawnBaron(state)
    },
    strike(
      px: number,
      py: number,
      pw: number,
      ph: number,
      falling: boolean,
      echoes: readonly Box[],
      props: readonly Prop[],
    ): boolean {
      // The intro is a lesson, not a fight: nothing hurts the Baron there either.
      if (baronInIntro(state)) return false
      const source = baronWeakPointStruck(state, px, py, pw, ph, falling, echoes, strikeScratch, props)
      if (source === 'ground') return false
      return applyBaronHit(state, source)
    },
    setPhase(index: number): void {
      const phase = BARON_PHASES[index]
      if (phase === undefined) return
      state.phaseIndex = index
      state.hp = phase.hp
      state.invulnFrames = 0
      state.attackIndex = 0
      state.attackFrame = 0
      state.telegraph = null
      // The intro room is a one-time lesson; a capture of a phase must not sit in it.
      state.introDone = true
    },
    status(): BossStatus {
      return {
        phase: state.phaseIndex,
        hp: state.hp,
        telegraph: state.telegraph,
        frames: state.frames,
        hitsLanded: state.hitsLanded,
        damageTaken: state.damageTaken,
        intro: baronInIntro(state),
        invulnFrames: state.invulnFrames,
        window: baronAttackWindow(state),
      }
    },
    defeated(): boolean {
      return baronDefeated(state)
    },
  }
}
