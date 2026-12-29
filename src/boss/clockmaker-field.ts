// The bridge between the Clockmaker's rules (`clockmaker.ts`) and the level sim. It owns the fight's
// state, answers the sim's step / hits / strike / solids / status verbs, and hands the sim the room's
// wind (room 4) and the pendulum clock (room 3) so the real force pass and the real pendulum read the
// boss's own clock.

import type { BossEcho, BossHook, BossStatus } from '../game/sim.ts'
import type { Box } from '../physics/collision.ts'
import type { ForceControl, ForceZone } from '../game/forces.ts'
import {
  CM4_BOTTOM_FILLER,
  CM4_SHUTTER,
  CM4_TOP_FILLER,
  CM4_WIND,
  cm3ThrowAt,
  cm4ShutterPush,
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
  CM2_PASSAGE,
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
/**
 * Room 2's low passage override (test-only): undefined = the map's own CM2_PASSAGE, null = no passage
 * (the old map, for the red-first test), a box = a sweep setting.
 */
let cm2Passage: Box | null | undefined = undefined

export function setCm2Passage(box: Box | null | undefined): void {
  cm2Passage = box
}

export function createClockmakerField(
  room: ClockmakerRoomId,
  from?: { readonly state: ClockmakerState; readonly feetNow?: number; readonly feetBefore?: number; readonly pendulumFrame?: number },
  old = false,
): ClockmakerField {
  // The birds and the gears are mutated in place by the step, so a copied sim gets its own arrays.
  const state: ClockmakerState =
    from === undefined
      ? createClockmakerState(room)
      : { ...from.state, birds: from.state.birds.map((b) => ({ ...b })), gears: from.state.gears.map((g) => ({ ...g })) }
  const pendulumClock = { frame: from?.pendulumFrame ?? (room === 3 ? 38 : 0) }
  // The force pass runs before this step's `stepClockmaker`, so the wind it applies is the wind the
  // last step set (one frame behind the clock's own frame). The model measures the real sim, so the
  // numbers in the tests are the sim's own.
  // Room 4's duct wind: left at 2.25 px/f for Pip and Echo alike, off while the lever is held (or the
  // room is won). The same speed for both: no rule only for the ghost.
  const wind: ForceControl = {
    windPipSpeed: (_z: ForceZone): number | undefined => (state.room === 4 ? (state.roomWon || state.leverHeld ? 0 : CM4_WIND) : undefined),
    windEchoSpeed: (_z: ForceZone): number | undefined => (state.room === 4 ? (state.roomWon || state.leverHeld ? 0 : CM4_WIND) : undefined),
    windEchoSlipsPip: (_z: ForceZone): boolean => state.room === 4,
  }
  // A copied sim carries the previous feet height: the key stomp tests the crossing (prevFeet <= key.y + 4
  // and feet >= key.y), so a copy that lost it would never stomp on its first frame.
  let feetNow = from?.feetNow ?? Number.NaN
  let feetBefore = from?.feetBefore ?? Number.NaN
  const spec = clockmakerRoomSpec(room)
  // The pre-review geometry (3d7756d7): room 1's barrier 80 px tall and room 2's key at mark+135, used
  // only by the search's known-positive check that it still finds the old ghostless ways.
  const oldBarrier = { x: spec.barrier.x, y: CM_FLOOR_Y - 80, w: spec.barrier.w, h: 80 }
  const oldKey = { x: 8 * 16 + 135, y: CM_FLOOR_Y - 64, w: 45, h: 12 }
  const barrierBox = old && room <= 2 ? oldBarrier : spec.barrier
  return {
    state,
    get view(): ClockmakerView {
      return clockmakerView(state)
    },
    barrier(): Box | null {
      // Room 4's barrier is the shutter: it is open while a ghost holds the lever.
      if (state.roomWon) return null
      if (state.room === 4 && state.leverHeld) return null
      return barrierBox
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
      if (hit !== null) state.hitCount += 1
      return hit !== null
    },
    strike(px: number, py: number, pw: number, ph: number, falling: boolean): boolean {
      if (!clockmakerKeyStrike(state, px, py, pw, ph, falling, feetBefore, old && room === 2 ? oldKey : undefined)) return false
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
      if (!state.roomWon && state.room !== 4) out.push(barrierBox)
      if (state.room === 2 && !old) {
        const passage = cm2Passage === undefined ? CM2_PASSAGE : cm2Passage
        if (passage !== null) out.push(passage)
      }
      if (state.room === 4) {
        // The duct's 13 px slit: the wall fillers above and below it, and the shutter in front of the
        // key while the lever is not held (the shutter's solid never changes on the beat 4 tap).
        out.push(CM4_TOP_FILLER)
        out.push(CM4_BOTTOM_FILLER)
        if (!state.leverHeld) out.push(CM4_SHUTTER)
      }
    },
    pushOut(player): void {
      if (state.room !== 4 || state.roomWon || state.leverHeld) return
      cm4ShutterPush(player)
    },
    defeated(): boolean {
      return state.roomWon
    },
    copy(): BossHook {
      return createClockmakerField(room, { state, feetNow, feetBefore, pendulumFrame: pendulumClock.frame }, old)
    },
    key(): string {
      const s = state
      return [
        s.room, s.cycleF, s.stepped ? 1 : 0, s.roomWon ? 1 : 0, s.wonF,
        s.leverHeld ? 1 : 0, s.leverHeldF, s.windSpeed,
        s.birds.map((b) => `${Math.round(b.x)}`).join(','),
        s.outlineShown ? 1 : 0,
        Number.isNaN(feetNow) ? 'n' : Math.round(feetNow),
        Number.isNaN(feetBefore) ? 'n' : Math.round(feetBefore),
        Math.round(pendulumClock.frame),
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
