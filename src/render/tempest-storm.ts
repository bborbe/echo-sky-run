// The storm of the moment (level 4-4 "Eye of the Storm"): while Pip rides the flood, one lightning lights the whole
// works. It is scenery: it hurts nobody and changes nothing in the simulation, and under reduced motion it stays calm.

import type { TempestKit } from '../levels/art-kit.ts'
import { TILE } from '../physics/constants.ts'
import { TEMPEST_PAINT as P } from './art/palette.ts'
import type { Ctx } from './scene-brush.ts'
import { drawStrike } from './tempest-weather.ts'

/** How long one lightning is seen, and its two strokes: the first bright one, a short dark, the second, then a slow fade. */
export const STORM_F = 84
export const STORM_FIRST_F = 10
export const STORM_SECOND_FROM_F = 16
export const STORM_SECOND_F = 24

/** How bright the lightning is `age` frames after it began: 0 to 1, never more than the two strokes. */
export function stormGlow(age: number): number {
  if (age < 0 || age >= STORM_F) return 0
  if (age < STORM_FIRST_F) return age < 3 ? (age + 1) / 3 : 1 - ((age - 2) / (STORM_FIRST_F - 2)) * 0.55
  if (age < STORM_SECOND_FROM_F) return 0.45 - ((age - STORM_FIRST_F) / (STORM_SECOND_FROM_F - STORM_FIRST_F)) * 0.3
  if (age < STORM_SECOND_F) return 0.15 + ((age - STORM_SECOND_FROM_F + 1) / (STORM_SECOND_F - STORM_SECOND_FROM_F)) * 0.85
  return 0.95 * (1 - (age - STORM_SECOND_F + 1) / (STORM_F - STORM_SECOND_F + 1))
}

export interface Storm {
  /** How many storms have been seen before this one: it picks the shape of the bolt. */
  readonly n: number
  readonly age: number
  /** How bright it is now, 0 to 1. */
  readonly glow: number
}

/** The storm `age` frames after it began, or null when nothing is on screen. */
export function stormAt(age: number, n: number): Storm | null {
  const glow = stormGlow(age)
  return glow <= 0 ? null : { n, age, glow }
}

/**
 * Whether Pip, at `pipX`, `pipY` (the top of his box) in level px, is in the storm's stretch of the level: between
 * its columns and above the flood's surface. Carried back under the flood after a fall he is below the surface, and
 * the storm stays calm.
 */
export function inStorm(kit: TempestKit, pipX: number, pipY: number): boolean {
  const s = kit.storm
  return s !== undefined && pipX >= s.fromCol * TILE && pipX <= s.toCol * TILE && pipY < s.surfaceRow * TILE
}

/** The least frames between two lightning starts: two seconds. One flash lasts STORM_F (84 f), so it has ended. */
export const STORM_GAP_F = 120

/** The storm clock as a value: when the last flash began, how many there have been, and whether it is cut off. */
export interface StormState {
  /** The frame the last flash began, or null before the first. */
  readonly from: number | null
  /** How many storms have begun: it picks the shape of the bolt. */
  readonly n: number
  /** True once Pip has been outside the storm's zone since the last flash began. */
  readonly left: boolean
  /** True once Pip left the zone during the running flash: it is over for good, and lights nothing again. */
  readonly cut: boolean
}

/** The storm before its first flash: nothing has begun, and Pip counts as having left the zone. */
export const STORM_START: StormState = { from: null, n: 0, left: true, cut: false }

/**
 * One frame of the storm clock; `inside` is `inStorm(kit, pipX, pipY)` for this frame. A new flash starts only when
 * Pip is inside the zone, he has left the zone since the last flash began, and at least STORM_GAP_F (two seconds)
 * have passed since the last start. Leaving the zone (going under the flood, or out of the columns) ends a running
 * flash for good (`cut`): it lights nothing more, not even its second stroke, and coming back before the pause is
 * over starts nothing — so bobbing in and out of the surface cannot flicker: one flash every two seconds
 * (STORM_GAP_F) at most. A new lightning starts on this frame when the returned state's `from` is `frame` and the
 * previous state's was not; the picture and the thunder sound both go through here, so the two cannot drift.
 *
 * A new run starts the storm over with STORM_START: the caller resets it (`WorldPainter.resetStorm`), because one
 * painter is kept per level and a new run starts `frame` at 0 again, so the old run's flash must not be carried in.
 */
export function stepStorm(was: StormState, inside: boolean, frame: number): StormState {
  if (!inside) {
    if (was.left && (was.from === null || was.cut)) return was
    return { ...was, left: true, cut: was.from !== null }
  }
  const waited = was.from === null || frame - was.from >= STORM_GAP_F
  return was.left && waited ? { from: frame, n: was.n + 1, left: false, cut: false } : was
}

/**
 * Draw the lightning: a pale wash over the whole works (the view the camera shows) and a bolt from the sky onto the
 * roof over the flood, at the middle of the storm's stretch, ending on the roof row `s.row`.
 */
export function drawStorm(c: Ctx, storm: Storm, kit: TempestKit, camX: number, viewW: number, viewTop: number, mapH: number): void {
  const s = kit.storm
  if (s === undefined) return
  const x = ((s.fromCol + s.toCol) / 2) * TILE
  c.save()
  // The whole works in the flash's light, then the bolt that brings it.
  c.globalAlpha = 0.5 * storm.glow
  c.fillStyle = P.waterLit
  c.fillRect(camX, viewTop, viewW, mapH)
  c.globalAlpha = 1
  drawStrike(c, storm, x, s.row * TILE, viewTop, P.bolt, P.waterLit)
  c.restore()
}
