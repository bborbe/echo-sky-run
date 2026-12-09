// The bridge between the Clockwork Baron and the level sim.
//
// `sim.ts` knows only `BossHook` — advance, report contact, reset on a death — so the game layer
// carries no dependency on this folder and a level without a boss pays nothing. This file is the one
// place the two meet: it owns the boss state, the hazard buffer and the phase-2 intro, and it decides
// which of them the step advances.

import type { Box } from '../physics/collision.ts'
import type { BossHook, BossStatus } from '../game/sim.ts'
import {
  baronHitsPlayer,
  baronInIntro,
  baronIntroShown,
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
  return {
    state,
    hazards,
    intro,
    step(echoes: readonly Box[]): void {
      // Phase 2 opens with the teach: no attack runs until the jam has been shown.
      if (baronInIntro(state)) {
        stepBaronIntro(intro, echoes)
        if (intro.done) baronIntroShown(state)
        return
      }
      stepBaron(state)
    },
    hits(px: number, py: number, pw: number, ph: number): boolean {
      // The intro room has no hazard of any kind, so it cannot hurt the player it is teaching.
      if (baronInIntro(state)) return false
      return baronHitsPlayer(state, hazards, px, py, pw, ph)
    },
    respawn(): void {
      respawnBaron(state)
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
      }
    },
  }
}
