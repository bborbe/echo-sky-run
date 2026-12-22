// What Brasswater Harbour hears and shows of a run, read off the simulation after each fixed step: which
// bell buoy Pip or his Echo has just passed, which cargo signal has just lit up, and whether he stands in the
// shallows. It only looks. The simulation does not know the buoys and signals exist, so a run with them is the
// run without them, frame for frame.

import type { BuoyLine, CargoSignal, Shallows } from '../levels/art-kit.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { cargoFarF, type Cargo } from './cargo.ts'
import type { SimState } from './sim.ts'

/** The notes of a buoy row, in semitones over its first bell: one higher each time, in the harbour track's own key. */
export const BUOY_NOTES: readonly number[] = [0, 2, 4, 7, 9, 12]

/** The nth bell's note. A longer row goes on an octave up. */
export function buoyNote(nth: number): number {
  const last = BUOY_NOTES.length - 1
  return BUOY_NOTES[nth % last] + 12 * Math.floor(nth / last)
}

/** A step longer than this is a respawn, not a way he went. */
const LEAP_PX = 12
/** A landing in the water at this speed or faster is heard. */
const SPLASH_MIN_VY = 1.5

/** A signal further away than this is not heard: about the edge of the picture. */
export const SIGNAL_EARSHOT_PX = 240
/** A signal's note over the buoys' first bell: brighter than any of a short row. */
export const SIGNAL_NOTE = 12

/** How many frames a signal has been lit on `frame`, 0 as it lights up; -1 while it is dark. */
export function signalLitF(signal: CargoSignal, cargo: readonly Cargo[], frame: number): number {
  const c = cargo[signal.cargo]
  const spec = c.spec
  if (spec.look === 'ship') throw new Error('harbour: a ship has no clock for a signal')
  // A called piece lights from its own state: a rider-called one while Pip stands on it at its far end.
  if (spec.calls !== undefined) return c.callFarF < 0 ? -1 : Math.max(-1, c.callFarF - (signal.afterF ?? 0))
  return Math.max(-1, cargoFarF(spec.path, frame) - (signal.afterF ?? 0))
}

export interface HarbourParts {
  readonly buoys?: BuoyLine
  readonly signals?: readonly CargoSignal[]
  readonly shallows?: readonly Shallows[]
}

export class HarbourWatch {
  /** The frame each buoy last rang on, left to right; -1 while it has not rung in this crossing. */
  readonly rungAt: number[]
  /** How far over the first bell's note the buoy rang that this step passed; null when none did. */
  rang: number | null = null
  /** A signal within earshot lit up on this step. */
  signalled = false
  /** Pip stands on the sand in the shallows. */
  wading = false
  /** He came down into the water on this step. */
  splashed = false

  private readonly at: readonly number[]
  private readonly shallows: readonly Shallows[]
  private readonly signals: readonly CargoSignal[]
  private rings = 0
  private deaths: number
  private pipX: number
  private vy: number
  private grounded: boolean

  constructor(parts: HarbourParts, sim: SimState) {
    this.at = (parts.buoys?.cols ?? []).map((col) => (col + 0.5) * TILE)
    this.shallows = parts.shallows ?? []
    this.signals = parts.signals ?? []
    this.rungAt = this.at.map(() => -1)
    this.deaths = sim.deaths
    this.pipX = sim.player.x + PLAYER_W / 2
    this.vy = sim.player.vy
    this.grounded = sim.player.grounded
  }

  /** Look at what one fixed step did. Call it right after `stepSim`. */
  step(sim: SimState): void {
    const p = sim.player
    const x = p.x + PLAYER_W / 2
    const from = this.pipX
    this.rang = null
    // The row is silent and dark again for a new crossing: after a death, and once he is back before the
    // first buoy with no Echo still on its way along it.
    const back = p.grounded && !p.onPlatform && this.at.length > 0 && x < this.at[0] && sim.field.echoes.length === 0
    if (sim.deaths !== this.deaths || (back && this.rings > 0)) {
      this.rungAt.fill(-1)
      this.rings = 0
    } else if (this.at.length > 0) {
      this.pass(from, x, sim.frames)
      for (const e of sim.field.echoes) this.pass((e.prevX ?? e.x) + e.w / 2, e.x + e.w / 2, sim.frames)
    }

    this.signalled = false
    for (const s of this.signals) {
      if (Math.abs(s.col * TILE - x) <= SIGNAL_EARSHOT_PX && signalLitF(s, sim.cargo.cargo, sim.frames) === 0) this.signalled = true
    }

    this.wading = false
    if (p.grounded && !p.onPlatform) {
      const feet = p.y + p.h
      const col = Math.floor(x / TILE)
      for (const s of this.shallows) if (feet === s.row * TILE && col >= s.fromCol && col <= s.toCol) this.wading = true
    }
    this.splashed = this.wading && !this.grounded && this.vy >= SPLASH_MIN_VY

    this.deaths = sim.deaths
    this.pipX = x
    this.vy = p.vy
    this.grounded = p.grounded
  }

  /** Ring every silent buoy between two places of whoever passes, in either direction. */
  private pass(from: number, to: number, frame: number): void {
    if (from === to || Math.abs(to - from) > LEAP_PX) return
    const low = Math.min(from, to)
    const high = Math.max(from, to)
    for (let i = 0; i < this.at.length; i++) {
      if (this.rungAt[i] >= 0 || this.at[i] <= low || this.at[i] > high) continue
      this.rungAt[i] = frame
      this.rang = buoyNote(this.rings)
      this.rings += 1
    }
  }
}
