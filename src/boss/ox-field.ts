// The bridge between the ox's rules (`ox.ts`) and the level sim. It owns the fight's state, the
// scratch boxes and the clock the fan tiles read, and answers the sim's step / hits / strike / bump /
// status verbs without allocating per step.
//
// The fan clock is an offset on the sim's own frame count (`FanClock.offset`), so the forces, the
// drawn wind and the rules all read `fanDirection` with the same frame number in the same step. A
// death puts the offset where the round's clock starts at 0 again (wind right); the sim's own frame
// count is never reset.

import type { BossBump, BossCarry, BossEcho, BossHook, BossStatus } from '../game/sim.ts'
import type { Box } from '../physics/collision.ts'
import { oxEndingCue, oxEntranceCue } from '../audio/ox-sounds.ts'
import type { FanClock, ForceControl, ForceZone } from '../game/forces.ts'
import { STOMP_BOUNCE } from '../game/enemies.ts'
import { PLAYER_W } from '../physics/constants.ts'
import { oxEndingPip, oxEndingView, oxEntranceView, stepOxEnding, stepOxEntrance, type OxShow } from './ox-show.ts'
import {
  advanceOx,
  createOxState,
  OX_BLOW_F,
  oxBeltsStoppedAt,
  oxBeltDirAt,
  oxBeltPipSpeedAt,
  oxBladeHits,
  oxNoticeHop,
  oxSlamHits,
  oxStripHits,
  OX_THROW_VX,
  OX_CYCLE_F,
  OX_FLOOR_Y,
  OX_GEN_X,
  OX_GEN_TOP_Y,
  OX_HITS_TO_WIN,
  OX_MIDDLE_X,
  OX_ROOF,
  OX_STILL_F,
  oxBump,
  oxDefeated,
  oxEchoRise,
  oxStartRound,
  oxStrike,
  oxWatch,
  respawnOx,
  type OxRound,
  type OxState,
} from './ox.ts'

export interface OxField extends BossHook {
  readonly state: OxState
  /** The round's clock as a fan clock, for the sim's forces and the picture. */
  readonly fanClock: FanClock
  /** What of the fight decides the next steps, for the solver's state key. */
  key(): string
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
  /** Echoes already alive when the running round began: cast in the round before, never watched. */
  const stale: BossEcho[] = []
  /** His entrance and his ending: only shown, never read by a rule. A copied fight is under way. */
  const show: OxShow = { entranceF: from === undefined ? 0 : -1, endingF: -1, wonX: 0, wonFeet: 0 }
  const winner = { x: 0, feet: 0, cheers: false }
  let pipX = 0
  const roof: Box = { x: OX_ROOF.x, y: OX_ROOF.y, w: OX_ROOF.w, h: OX_ROOF.h }
  // Round 2: the belts of this room read the fight's own state — stopped for 60 f, then outwards,
  // pulling Pip at half the world's speed so he can walk against them (Echoes keep 1 px/f).
  // Absent in every other room, so no other level's belts change.
  const belts: ForceControl = {
    // The force pass runs before this step's `advanceOx`, so the step's own round frame is beltF + 1.
    beltDir: (z: ForceZone): 1 | -1 | undefined => (state.round === 2 ? oxBeltDirAt(state, z.dir, state.beltF + 1) : undefined),
    beltStopped: (): boolean => oxBeltsStoppedAt(state, state.beltF + 1),
    beltPipSpeed: (): number | undefined => oxBeltPipSpeedAt(state, state.beltF + 1),
    // The updraft lifts an Echo faster in his room, in every round; other rooms keep the world's 1 px/f.
    echoRise: (): number | undefined => oxEchoRise(state),
  }
  return {
    state,
    fanClock: clock,
    forceControl: belts,
    sealsGoal: true,
    step(echoes: readonly BossEcho[]): void {
      // A round change (the pause running out) puts the clock back to the new round's start: the
      // offset moves so that the next step reads frame 1 again, as at the round's first step.
      // Whoever steps the fight without a shell that holds it (a test, a tool) plays without the entrance.
      show.entranceF = -1
      const roundBefore = state.round
      const framesBefore = state.frames
      advanceOx(state)
      if (state.round !== roundBefore) {
        clock.offset = wrap(clock.offset - framesBefore - 1)
        // A round starts: every Echo still alive was cast in the round before. He does not watch it —
        // not looked at, not followed, never answered — until a new one is cast in this round.
        stale.length = 0
        for (let i = 0; i < echoes.length; i++) stale.push(echoes[i])
      }
      // Round 3: the ox watches the newest Echo — his eyes and head follow it from the cast on, and
      // when it has risen into the fan wind he looks at it and hauls the lever. A haul turns the wind
      // through the same clock the rule and the picture read: the offset moves to the new frame.
      // Only an Echo cast in the running round counts: a leftover from the round before is ignored.
      let alive = false
      let echoX = 0
      let echoY = 0
      if (echoes.length > 0) {
        const newest = echoes[echoes.length - 1]
        if (!stale.includes(newest)) {
          alive = true
          echoX = newest.x + newest.w / 2
          echoY = newest.y
        }
      }
      const before = state.frames
      if (oxWatch(state, alive, echoX, echoY)) clock.offset = wrap(clock.offset + state.frames - before)
    },
    setPhase(index: number): void {
      const round: OxRound = index >= 2 ? 3 : index === 1 ? 2 : 1
      show.entranceF = -1
      clock.offset = wrap(clock.offset - state.frames)
      oxStartRound(state, round)
      stale.length = 0
      feetBefore = Number.NaN
      feetNow = Number.NaN
    },
    hits(px: number, py: number, pw: number, ph: number): boolean {
      feetBefore = feetNow
      feetNow = py + ph
      pipX = px
      // The slam latches on Pip's middle from the previous step.
      state.pipMid = px + pw / 2
      // Round 3's hop hint, presentation only: the jump is counted per step here, never from the
      // pictures drawn, so a slow computer's extra steps all count.
      oxNoticeHop(state, px, py, pw, ph)
      // The aimed fist slam's floor band in every round, round 3's steam strip on the haul, and round
      // 2's out blades.
      return oxSlamHits(state, px, py, pw, ph) || oxStripHits(state, px, py, pw, ph) || oxBladeHits(state, px, py, pw, ph)
    },
    strike(px: number, py: number, pw: number, ph: number, falling: boolean): boolean {
      return oxStrike(state, px, py, pw, ph, falling, feetBefore)
    },
    strikeBump(px: number, _py: number, pw: number, _ph: number): BossBump | null {
      // Round 2: a hit throws him towards the middle, as a clang does, so no landing leaves him
      // less than 1 s before a blade. The other rounds keep the plain stomp bounce.
      if (state.round !== 2 || state.pauseF >= 0) return null
      push.vx = px + pw / 2 < OX_MIDDLE_X ? OX_THROW_VX : -OX_THROW_VX
      push.vy = -STOMP_BOUNCE
      return push
    },
    bump(px: number, py: number, pw: number, ph: number, falling: boolean): BossBump | null {
      return oxBump(state, px, py, pw, ph, falling, feetBefore, push) ? push : null
    },
    solidsFor(_player, out: Box[]): void {
      // The roof at the picture's top edge: the one solid the fight adds. Nothing else stands between
      // Pip and a generator — horn, lid, arm, lever and fan are picture only.
      out.push(roof)
    },
    entranceStep(skip: boolean): void {
      stepOxEntrance(show, skip)
    },
    beginEnding(): void {
      if (show.endingF >= 0) return
      show.endingF = 0
      show.wonX = pipX
      show.wonFeet = feetNow
    },
    stepEnding(skip = false): boolean {
      return stepOxEnding(show, skip)
    },
    endingPip(): BossCarry & { readonly cheers: boolean } {
      oxEndingPip(show, winner)
      return winner
    },
    respawn(): void {
      // The clock starts the round over at 0 (wind right) without touching the sim's own frame count.
      show.entranceF = -1
      clock.offset = wrap(clock.offset - state.frames)
      respawnOx(state)
      stale.length = 0
      feetBefore = Number.NaN
      feetNow = Number.NaN
    },
    clearImpact(): void {
      state.impact = 0
      state.impactPlace = 0
    },
    defeated(): boolean {
      return oxDefeated(state)
    },
    copy(): BossHook {
      return createOxField({ state, offset: clock.offset })
    },
    key(): string {
      const s = state
      return [
        s.round, s.roundsWon, s.hits, s.lit[0] ? 1 : 0, s.lit[1] ? 1 : 0, s.clangs, s.frames, s.beltF, s.pauseF, s.hintAt,
        s.hitSide, s.clangSide, clock.offset,
        // Round 3's answer state: his look at the Echo up there, the pull pose and the Echo followed.
        s.echoAlive ? 1 : 0, s.echoX, s.echoY, s.lookWind, s.lookF, s.lookFrom, s.lookSpan, s.answered ? 1 : 0, s.pullF, s.shut,
        // The slam's own clock, telegraph and latched place, and Pip's middle for its latch.
        s.elapsedF, s.slamF, s.slamPlace, s.pipMid,
      ].join(':')
    },
    status(): BossStatus {
      const total = Math.min(state.roundsWon * OX_HITS_TO_WIN + state.hits, OX_HITS_TO_WIN * 3)
      return {
        phase: state.round - 1,
        hp: OX_HITS_TO_WIN * 3 - total,
        telegraph: null,
        frames: state.frames,
        hitsLanded: total,
        damageTaken: 0,
        intro: false,
        invulnFrames: 0,
        window: null,
        sprites: [],
        clangs: state.clangs,
        lastBump: null,
        ownHitSound: true,
        // Only his entrance and his ending name their sounds here; in the fight the sound watcher reads his view (`oxSounds`).
        cue: show.entranceF >= 0 ? oxEntranceCue(show.entranceF) : oxEndingCue(show.endingF),
        // The clang's sparks fly from the generator that was landed on: its middle and its top.
        cueX: state.clangSide >= 0 ? OX_GEN_X[state.clangSide] : undefined,
        cueY: state.clangSide >= 0 ? OX_GEN_TOP_Y : undefined,
        fanClock: clock,
        entrance: show.entranceF >= 0,
        entranceFrame: Math.max(0, show.entranceF),
        ribbon: 'ox-ribbon',
        endingFrame: show.endingF,
        ox: show.entranceF >= 0 ? oxEntranceView(state, show.entranceF) : oxEndingView(state, show.endingF),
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
