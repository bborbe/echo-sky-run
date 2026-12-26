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
