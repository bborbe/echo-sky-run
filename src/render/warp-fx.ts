// What the warp looks like, one fixed step at a time: the rope to the ghost, how tight a held key has
// pulled it, the trip back, and the hint that names the key. It only reads the simulation, so a run is the
// same with and without it, and a replay shows the same frames. It allocates nothing after it is built.

import { ECHO_BLINK_F, WARP_HOLD_F, warpTarget } from '../echo/echo.ts'
import { warpReady, type SimInput, type SimState } from '../game/sim.ts'
import { TILE } from '../physics/constants.ts'
import type { PipPose } from './art/pip.ts'
import { WAKE_END_F } from './well-draw.ts'

/** Frames Pip is seen travelling back. The simulation has him there from the first of them. */
export const TRIP_F = 10
/** Frames the ghost platform takes to fall apart once he has arrived. */
export const SHATTER_F = 14
/** Frames the view takes to catch up with a warp: a little longer than Pip, so he leads it and never leaves it. */
export const VIEW_CATCH_UP_F = 13
/** A warp shorter than this, from right beside the ghost, is no trip to be seen and nothing learned. */
export const TRIP_MIN_PX = 40
/** How fast a rope let go of falls slack again, in shares of its tension per frame. */
const SLACKEN = 0.2

/** The hint's words, with the Echo key's name on the input in hand. */
export function warpHintText(key: string): string {
  return `HOLD ${key}: BACK TO YOUR GHOST`
}

/**
 * The glow well whose light has woken under the ghost at `x`, or -1. A lit well owns the columns its
 * light fills; the ghost stands over the chamber it is returning to, so its own well is the one whose
 * light span holds that x.
 */
function litWellNear(sim: SimState, x: number, wakeGateCols: readonly number[]): number {
  if (wakeGateCols.length === 0) return -1
  for (let i = 0; i < sim.wells.length; i++) {
    const well = sim.wells[i]
    const light = well.spec.light
    if (light === undefined || !well.coin.collected || well.sinceF < 0) continue
    if (!wakeGateCols.includes(Math.round(well.gate.x / TILE))) continue
    if (x >= light.firstCol * TILE - 2 * TILE && x <= (light.lastCol + 1) * TILE + 2 * TILE) return i
  }
  return -1
}

/** How far along the trip Pip is at `age` frames: quick off the mark, soft at the end. */
export function tripShare(age: number): number {
  const t = Math.max(0, Math.min(1, age / TRIP_F))
  return 1 - (1 - t) * (1 - t)
}

/** How far the view has caught up `age` frames after a warp, 0 where it was to 1 on Pip. */
export function viewShare(age: number): number {
  return tripShare((age * TRIP_F) / VIEW_CATCH_UP_F)
}

export class WarpFx {
  /** The rope: where it is tied, on the frames there is something to go back to. */
  readonly rope = { on: false, x: 0, y: 0, prevX: 0, prevY: 0, life: 0 }
  /** 0 slack to 1 tight. It is full on the frame the warp fires. */
  tension = 0
  /**
   * The last warp: where from, the platform it went to, and its age in frames; -1 when it is over.
   * `well` is the lit glow well whose light has woken near the ghost, or -1: the painter shows that
   * light climbing the shaft for a moment after the trip, so a quick warp still shows what it did.
   */
  readonly trip = { age: -1, fromX: 0, fromY: 0, toX: 0, toY: 0, life: 0, pose: 'jump' as PipPose, facing: 1 as -1 | 1, superForm: false, well: -1 }
  /** How many warps were long enough to be a trip. The view reads it to notice a new one. */
  trips = 0
  /**
   * Gate columns of the wells whose room asks for the climbing-light cue after a warp back (the
   * level's kit names them). Empty on every other room: no trip records a well and no cue plays.
   */
  wakeGateCols: readonly number[] = []
  /**
   * Frames the hint has been up, 0 while it is not. It shows from the first rope to the first trip
   * back. In the Prism Keeper's cage it shows whenever a hold begun now warps Pip out, and only then.
   */
  hintF = 0
  private fired = false
  private deaths = 0

  reset(): void {
    this.rope.on = false
    this.tension = 0
    this.trip.age = -1
    this.trip.well = -1
    this.trips = 0
    this.hintF = 0
    this.fired = false
    this.deaths = 0
  }

  /** True while Pip is drawn on his way back. */
  travelling(): boolean {
    return this.trip.age >= 0 && this.trip.age < TRIP_F
  }

  /** True on the one step he is seen to arrive. */
  arrived(): boolean {
    return this.trip.age === TRIP_F
  }

  /** True in the rope's last second. */
  fraying(): boolean {
    return this.rope.on && this.rope.life <= ECHO_BLINK_F
  }

  /**
   * One frame of the trip back. `step` counts it; a boss's end scene, which holds the sim, counts it too, or a
   * warp that lands the winning hit would leave Pip drawn in mid-flight for good.
   */
  ageTrip(): void {
    const { trip } = this
    // The trip lives its base length unless this warp carries the climbing-light cue.
    const cue = trip.well >= 0 ? WAKE_END_F : 0
    if (trip.age >= 0 && ++trip.age > Math.max(TRIP_F + SHATTER_F, VIEW_CATCH_UP_F, cue)) trip.age = -1
  }

  /** Read one fixed step that has just run. `fromX`, `fromY` is Pip's top-left before it. */
  step(sim: SimState, input: SimInput, fromX: number, fromY: number, pose: PipPose, facing: -1 | 1): void {
    const { rope, trip } = this
    this.ageTrip()

    if (sim.deaths !== this.deaths) {
      this.deaths = sim.deaths
      trip.age = -1
      trip.well = -1
    } else if (sim.warpFired && !this.fired && !sim.warpRefused && rope.on) {
      if (Math.hypot(sim.player.x - fromX, sim.player.y - fromY) >= TRIP_MIN_PX) {
        trip.age = 0
        trip.fromX = fromX
        trip.fromY = fromY
        trip.toX = rope.x
        trip.toY = rope.y
        trip.life = Math.max(rope.life, ECHO_BLINK_F + 1)
        trip.pose = pose
        trip.facing = facing
        trip.superForm = sim.power === 'super'
        trip.well = litWellNear(sim, rope.x, this.wakeGateCols)
        this.trips += 1
      }
    }
    this.fired = sim.warpFired

    const target = !sim.goalReached && warpReady(sim) ? warpTarget(sim.field) : null
    rope.on = target !== null
    if (target !== null) {
      rope.x = target.x + target.w / 2
      rope.y = target.y
      rope.prevX = (target.prevX ?? target.x) + target.w / 2
      rope.prevY = target.prevY ?? target.y
      rope.life = target.life
    }
    const held = input.echoHeldF ?? 0
    if (rope.on && held > 0 && !sim.warpFired && !sim.placingHold) this.tension = Math.min(1, held / WARP_HOLD_F)
    else this.tension = rope.on ? Math.max(0, this.tension - SLACKEN) : 0
    this.hintF = rope.on && (sim.boss?.cageHint?.() ?? this.trips === 0) ? this.hintF + 1 : 0
  }
}
