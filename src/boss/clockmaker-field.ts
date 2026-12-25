// The bridge between the Clockmaker's rules (`clockmaker.ts`) and the level sim. It owns the fight's
// state, answers the sim's step / hits / strike / solids / status verbs, and hands the sim the room's
// wind (room 4) and the pendulum clock (room 3) so the real force pass and the real pendulum read the
// boss's own clock.

import type { BossEcho, BossHook, BossStatus } from '../game/sim.ts'
import type { Box } from '../physics/collision.ts'
import type { ForceControl, ForceZone } from '../game/forces.ts'
import {
  CM4_LEVER_POST,
  CM4_STRONG_FROM_X,
  cm3ThrowAt,
  cm4ZoneWindAt,
  CM_FLOOR_Y,
  clockmakerBeat,
  clockmakerRoomSpec,
  clockmakerHit,
  clockmakerKeyStrike,
  clockmakerStomp,
  clockmakerView,
  createClockmakerState,
  respawnClockmaker,
  stepClockmaker,
  type ClockmakerRoomId,
  type ClockmakerState,
  type ClockmakerView,
} from './clockmaker.ts'

export interface ClockmakerField extends BossHook {
  readonly state: ClockmakerState
  readonly view: ClockmakerView
  /** The room's spec's barrier box this frame, or null once won. */
  barrier(): Box | null
  /** Start the room's clock at a cycle frame (the player arrived mid-cycle): the cycle never waits. */
  startAtPhase(cycleF: number): void
}

/**
 * Build the fight for one room of one sim. Allocates once; the step reuses its scratch objects.
 * `from` copies another field, so a copied sim fights on alone.
 */
export function createClockmakerField(room: ClockmakerRoomId, from?: { readonly state: ClockmakerState }): ClockmakerField {
  const state: ClockmakerState = from === undefined ? createClockmakerState(room) : { ...from.state, birds: from.state.birds.map((b) => ({ ...b })) }
  const pendulumClock = { frame: room === 3 ? 38 : 0 }
  // The force pass runs before this step's `stepClockmaker`, so the wind it applies is the wind the
  // last step set (one frame behind the clock's own frame). The model measures the real sim, so the
  // numbers in the tests are the sim's own.
  const wind: ForceControl = {
    windPipSpeed: (z: ForceZone): number | undefined =>
      state.room === 4 ? (state.leverHeld ? 0 : cm4ZoneWindAt(state.cycleF, z.x >= CM4_STRONG_FROM_X)) : undefined,
    windEchoSpeed: (z: ForceZone): number | undefined =>
      state.room === 4 ? (state.leverHeld ? 0 : cm4ZoneWindAt(state.cycleF, z.x >= CM4_STRONG_FROM_X)) : undefined,
  }
  let feetNow = Number.NaN
  let feetBefore = Number.NaN
  const spec = clockmakerRoomSpec(room)
  return {
    state,
    get view(): ClockmakerView {
      return clockmakerView(state)
    },
    barrier(): Box | null {
      return state.roomWon ? null : spec.barrier
    },
    startAtPhase(cycleF: number): void {
      state.cycleF = ((cycleF % 480) + 480) % 480
      state.stepped = true
      pendulumClock.frame = state.cycleF + 1 + 38
    },
    forceControl: wind,
    pendulumClock,
    pendulumBlow(): boolean {
      return state.room === 3 ? cm3ThrowAt(state.cycleF) : true
    },
    sealsGoal: true,
    step(echoes: readonly BossEcho[]): void {
      stepClockmaker(state, echoes)
      // The next step's pendulum clock: the cycle frame it will be at plus the room 3 phase (38), so
      // the bob's low passes fall at cycle frames 162, 242, 322 and 402.
      pendulumClock.frame = state.cycleF + 1 + 38
    },
    hits(px: number, py: number, pw: number, ph: number, echoes?: readonly BossEcho[]): boolean {
      feetBefore = feetNow
      feetNow = py + ph
      state.pipX = px
      void echoes
      // The lever is read in `step` (the echoes as the step left them); the hit test reads the model.
      const hit = clockmakerHit(state, px, py, pw, ph, Math.abs(py + ph - CM_FLOOR_Y) < 0.01)
      state.hitBy = hit
      return hit !== null
    },
    strike(px: number, py: number, pw: number, ph: number, falling: boolean): boolean {
      if (!clockmakerKeyStrike(state, px, py, pw, ph, falling, feetBefore)) return false
      clockmakerStomp(state)
      return true
    },
    respawn(): void {
      respawnClockmaker(state)
      feetNow = Number.NaN
      feetBefore = Number.NaN
      pendulumClock.frame = 38
    },
    solidsFor(_player, out: Box[]): void {
      if (!state.roomWon) out.push(spec.barrier)
      if (state.room === 4) out.push(CM4_LEVER_POST)
    },
    defeated(): boolean {
      return state.roomWon
    },
    copy(): BossHook {
      return createClockmakerField(room, { state })
    },
    key(): string {
      const s = state
      return [
        s.room, s.cycleF, s.stepped ? 1 : 0, s.roomWon ? 1 : 0, s.wonF,
        s.leverHeld ? 1 : 0, s.leverHeldF, s.windSpeed,
        s.birds.map((b) => `${Math.round(b.x)}`).join(','),
        s.outlineShown ? 1 : 0,
      ].join(':')
    },
    status(): BossStatus {
      const v = clockmakerView(state)
      return {
        phase: state.roomWon ? 1 : 0,
        hp: state.roomWon ? 0 : 1,
        telegraph: v.tellMarks.length > 0 ? 'windup' : null,
        frames: v.cycleF,
        hitsLanded: state.roomWon ? 1 : 0,
        damageTaken: 0,
        intro: false,
        invulnFrames: 0,
        window: v.tellMarks.length > 0 ? 'windup' : v.showing ? 'recovery' : null,
        sprites: [],
        ownHitSound: true,
      }
    },
  }
}

export { clockmakerBeat }
