// The bridge between the ox's rules (`ox.ts`) and the level sim. It owns the fight's state, the
// scratch boxes and the clock the fan tiles read, and answers the sim's step / hits / strike / bump /
// status verbs without allocating per step.
//
// The fan clock is an offset on the sim's own frame count (`FanClock.offset`), so the forces, the
// drawn wind and the rules all read `fanDirection` with the same frame number in the same step. A
// death puts the offset where the round's clock starts at 0 again (wind right); the sim's own frame
// count is never reset.

import type { BossBump, BossEcho, BossHook, BossStatus } from '../game/sim.ts'
import type { Box } from '../physics/collision.ts'
import type { FanClock } from '../game/forces.ts'
import { PLAYER_W } from '../physics/constants.ts'
import {
  advanceOx,
  createOxState,
  OX_BLOW_F,
  OX_CYCLE_F,
  OX_FLOOR_Y,
  OX_GEN_X,
  OX_GEN_TOP_Y,
  OX_HITS_TO_WIN,
  OX_MIDDLE_X,
  OX_ROOF,
  OX_STILL_F,
  oxBump,
  oxCastTurn,
  oxDefeated,
  oxStartRound,
  oxStrike,
  oxView,
  respawnOx,
  type OxRound,
  type OxState,
} from './ox.ts'

export interface OxField extends BossHook {
  readonly state: OxState
  /** The round's clock as a fan clock, for the sim's forces and the picture. */
  readonly fanClock: FanClock
}

/** The clock object the sim and the picture share: its offset moves on a death, nothing else does. */
interface OxClock extends FanClock {
  offset: number
}

function wrap(frame: number): number {
  return ((frame % OX_CYCLE_F) + OX_CYCLE_F) % OX_CYCLE_F
}

/**
 * Build the fight for one sim. Allocates once; the step reuses its scratch objects. `from` copies
 * another field, so a copied sim fights on alone.
 */
export function createOxField(from?: { readonly state: OxState; readonly offset: number }): OxField {
  const state: OxState = from === undefined ? createOxState() : { ...from.state, lit: [from.state.lit[0], from.state.lit[1]] }
  const clock: OxClock = { blowF: OX_BLOW_F, stillF: OX_STILL_F, offset: from?.offset ?? 0 }
  /** Pip's feet on the latest step and the one before: a fast fall cannot skip a generator's top. */
  let feetNow = Number.NaN
  let feetBefore = Number.NaN
  const push = { vx: 0, vy: 0 }
  const roof: Box = { x: OX_ROOF.x, y: OX_ROOF.y, w: OX_ROOF.w, h: OX_ROOF.h }
  /** The Echoes alive last step, so a new one — a cast — is told from an old one that expired. */
  const seenEchoes: BossEcho[] = []
  let seenCount = 0

  return {
    state,
    fanClock: clock,
    sealsGoal: true,
    step(echoes: readonly BossEcho[]): void {
      advanceOx(state)
      // Round 3: the ox answers a cast. A new Echo while the wind blows turns it, through the same
      // clock the rule and the picture read: the offset moves to the new frame.
      let fresh = false
      if (echoes.length > 0) {
        const newest = echoes[echoes.length - 1]
        fresh = true
        for (let i = 0; i < seenCount; i++) if (seenEchoes[i] === newest) fresh = false
      }
      seenCount = 0
      for (let i = 0; i < echoes.length; i++) seenEchoes[seenCount++] = echoes[i]
      if (fresh && state.round === 3) {
        const before = state.frames
        if (oxCastTurn(state)) clock.offset = wrap(clock.offset + state.frames - before)
      }
    },
    setPhase(index: number): void {
      const round: OxRound = index >= 2 ? 3 : index === 1 ? 2 : 1
      clock.offset = wrap(clock.offset - state.frames)
      oxStartRound(state, round)
      state.clangs = 0
      seenCount = 0
      feetBefore = Number.NaN
      feetNow = Number.NaN
    },
    hits(px: number, py: number, _pw: number, ph: number): boolean {
      feetBefore = feetNow
      feetNow = py + ph
      void px
      return false
    },
    strike(px: number, py: number, pw: number, ph: number, falling: boolean): boolean {
      return oxStrike(state, px, py, pw, ph, falling, feetBefore)
    },
    bump(px: number, py: number, pw: number, ph: number, falling: boolean): BossBump | null {
      return oxBump(state, px, py, pw, ph, falling, feetBefore, push) ? push : null
    },
    solidsFor(_player, out: Box[]): void {
      // The roof at the picture's top edge: the one solid the fight adds. Nothing else stands between
      // Pip and a generator — horn, lid, arm, lever and fan are picture only.
      out.push(roof)
    },
    respawn(): void {
      // The clock starts the round over at 0 (wind right) without touching the sim's own frame count.
      clock.offset = wrap(clock.offset - state.frames)
      respawnOx(state)
      seenCount = 0
      feetBefore = Number.NaN
      feetNow = Number.NaN
    },
    defeated(): boolean {
      return oxDefeated(state)
    },
    copy(): BossHook {
      return createOxField({ state, offset: clock.offset })
    },
    key(): string {
      const s = state
      return [s.round, s.hits, s.lit[0] ? 1 : 0, s.lit[1] ? 1 : 0, s.clangs, s.frames, clock.offset].join(':')
    },
    status(): BossStatus {
      const hit = state.hitAge === 0
      const clang = state.clangAge === 0
      return {
        phase: state.round - 1,
        hp: OX_HITS_TO_WIN - state.hits,
        telegraph: null,
        frames: state.frames,
        hitsLanded: state.hits,
        damageTaken: 0,
        intro: false,
        invulnFrames: 0,
        window: null,
        sprites: [],
        clangs: state.clangs,
        lastBump: null,
        ownHitSound: true,
        cue: hit ? 'fists-hit' : clang ? 'fists-clang' : null,
        fanClock: clock,
        ox: oxView(state),
      }
    },
  }
}

/** The room's fixed places, re-exported for the tests and the drawing. */
export const OX_ROOM = {
  floorY: OX_FLOOR_Y,
  middleX: OX_MIDDLE_X,
  genX: OX_GEN_X,
  genTopY: OX_GEN_TOP_Y,
  playerW: PLAYER_W,
} as const
