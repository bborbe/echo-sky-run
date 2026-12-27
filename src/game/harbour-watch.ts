// What Brasswater Harbour hears and shows of a run, read off the simulation after each fixed step: which
// bell buoy Pip or his Echo has just passed, which cargo signal has just lit up, whether he stands in the
// shallows, and where a gull's dive has gone into the sea. It only looks. The simulation does not know the buoys and signals exist, so a run with them is the
// run without them, frame for frame.

import { withinEarshot } from '../audio/earshot.ts'
import type { BuoyLine, CargoSignal, CargoSpray, Departure, GullSea, Shallows } from '../levels/art-kit.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { blastAge, shipReady } from '../render/art/departure.ts'
import { cargoFarF, type Cargo } from './cargo.ts'
import type { Enemy } from './enemies.ts'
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
  // A signal with no piece behind it, or one on a ship, has no clock: it stays dark rather than
  // throwing from the per-frame draw path.
  if (c === undefined || c.spec.look === 'ship') return -1
  const spec = c.spec
  // A called piece lights from its own state: a rider-called one while Pip stands on it at its far end.
  if (spec.calls !== undefined) return c.callFarF < 0 ? -1 : Math.max(-1, c.callFarF - (signal.afterF ?? 0))
  return Math.max(-1, cargoFarF(spec.path, frame) - (signal.afterF ?? 0))
}

/** How far under the Echo a gull aims at the water lies at least, in px: it never sinks before it has passed the ghost. */
const SEA_UNDER_TARGET_PX = 14

/**
 * The height at which a gull meets the sea, in px under the level's top; `Infinity` where there is none under it. An
 * Echo that glides lower than `waterY` has the water under it all the same, so a gull that can still hurt its rider
 * is always drawn whole.
 */
export function gullSeaLine(sea: GullSea | undefined, gull: Enemy): number {
  if (sea === undefined || gull.kind !== 'hook-gull') return Infinity
  const col = Math.floor((gull.x + gull.w / 2) / TILE)
  if (col < sea.fromCol || col > sea.toCol) return Infinity
  return Math.max(sea.waterY, (gull.targetY ?? -Infinity) + SEA_UNDER_TARGET_PX)
}

/** Where and when a gull went into the sea. */
export interface GullPlunge {
  readonly x: number
  readonly y: number
  readonly frame: number
}

export interface HarbourParts {
  readonly buoys?: BuoyLine
  readonly signals?: readonly CargoSignal[]
  readonly shallows?: readonly Shallows[]
  readonly sprays?: readonly CargoSpray[]
  readonly gullSea?: GullSea
  /** The ships that leave as he leaps (2-4): their whistle is heard as she gets ready and as she casts off. */
  readonly departures?: readonly Departure[]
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
  /** He stepped into the curtain of spray under a lifted container on this step. */
  sprayed = false
  /** A sprayed container started up off its berth on this step, the water pouring off its underside. */
  poured = false
  /** A diving gull went into the sea on this step. */
  plunged = false
  /** The last such plunge, or null before the first. */
  plunge: GullPlunge | null = null
  /** A ship's whistle blew on this step: as she got ready to leave, or as she cast off. */
  whistled = false

  private readonly at: readonly number[]
  private readonly departures: readonly Departure[]
  /** The frame each ship got ready on, as the picture draws her; -1 while she is not ready. */
  private readonly readyAt: number[]
  /** Frames each ship had been sailing on the step before, for the whistle's cast-off blast. */
  private readonly sailedF: number[]
  private readonly shallows: readonly Shallows[]
  private readonly signals: readonly CargoSignal[]
  private readonly sprays: readonly CargoSpray[]
  private readonly inSpray: boolean[]
  private readonly sea: GullSea | undefined
  /** Whether each enemy, by its place in the sim's list, was in the sea on the step before. */
  private readonly inSea: boolean[] = []
  private rings = 0
  private deaths: number
  private pipX: number
  private vy: number
  private grounded: boolean

  constructor(parts: HarbourParts, sim: SimState) {
    this.at = (parts.buoys?.cols ?? []).map((col) => (col + 0.5) * TILE)
    this.shallows = parts.shallows ?? []
    this.signals = parts.signals ?? []
    this.sprays = parts.sprays ?? []
    this.sea = parts.gullSea
    this.departures = parts.departures ?? []
    this.readyAt = this.departures.map(() => -1)
    this.sailedF = this.departures.map(() => 0)
    this.inSpray = this.sprays.map(() => false)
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

    this.poured = false
    this.sprayed = false
    for (let i = 0; i < this.sprays.length; i++) {
      const c = sim.cargo.cargo[this.sprays[i].cargo]
      if (c === undefined || c.spec.look === 'ship') continue
      const home = c.spec.row * TILE
      if (c.prevY === home && c.y !== home) this.poured = true
      const bottom = c.y + c.h
      const floor = (c.spec.row + c.spec.rows) * TILE
      const inside =
        c.y !== home && bottom < floor && p.x + PLAYER_W > c.x && p.x < c.x + c.w && p.y + p.h > bottom && p.y < floor
      if (inside && !this.inSpray[i]) this.sprayed = true
      this.inSpray[i] = inside
    }

    this.plunged = false
    if (this.sea !== undefined) {
      const enemies = sim.enemies.enemies
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i]
        const line = gullSeaLine(this.sea, e)
        const under = !e.dead && e.y + e.h > line
        if (under && this.inSea[i] !== true && (e.dive ?? 0) > 0) {
          this.plunged = true
          this.plunge = { x: e.x + e.w / 2, y: line, frame: sim.frames }
        }
        this.inSea[i] = under
      }
    }

    this.wading = false
    if (p.grounded && !p.onPlatform) {
      const feet = p.y + p.h
      const col = Math.floor(x / TILE)
      for (const s of this.shallows) if (feet === s.row * TILE && col >= s.fromCol && col <= s.toCol) this.wading = true
    }
    this.splashed = this.wading && !this.grounded && this.vy >= SPLASH_MIN_VY

    // The ships' whistle: the frame a blast begins, as the picture draws it — every blast as she gets
    // ready, and one more as she casts off. `blastAge` is the picture's own clock. A ship out of the
    // picture is silent: after a death behind the mole's flag the tender sails again far behind Pip.
    this.whistled = false
    const playerFront = p.x + PLAYER_W
    const py = p.y + p.h / 2
    for (let i = 0; i < this.departures.length; i++) {
      const c = sim.cargo.cargo[this.departures[i].cargo]
      if (c === undefined || c.spec.look !== 'ship') continue
      if (!shipReady(c, playerFront)) {
        this.readyAt[i] = -1
        this.sailedF[i] = 0
        continue
      }
      if (this.readyAt[i] < 0 || this.readyAt[i] > sim.frames) this.readyAt[i] = sim.frames
      const age = sim.frames - this.readyAt[i]
      const sailedF = Math.round(c.sailed / c.spec.voyage.speed)
      if (blastAge(age, sailedF) === 0 || (sailedF > 0 && this.sailedF[i] === 0)) {
        if (withinEarshot(x, py, c)) this.whistled = true
      }
      this.sailedF[i] = sailedF
    }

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
