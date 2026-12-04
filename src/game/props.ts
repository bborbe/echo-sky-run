// Pistons and windmills, from the game description § 4 and § 5. Both move on the fixed 60 Hz step
// from a fixed per-level phase, so the same frame number always yields the same extension or angle —
// that determinism is what the headless sim test asserts.

import type { Box } from '../physics/collision.ts'

export const PISTON_W = 32
export const PISTON_H = 32
/** A piston extends 48 px at full reach. */
export const PISTON_EXTEND_PX = 48
/** One 2 s cycle: 1 s out, 1 s in. */
export const PISTON_CYCLE_F = 120
export const PISTON_HALF_F = 60

/**
 * The wheel is 64 px — four tiles. Sized on the mill wall of 1-3 (2026-12-04): at 48 px a full jump
 * cleared it at every phase, so the blades never mattered; at 80 px it cleared at 60 % and moved the
 * level's pinned route times. 64 px clears at 88 %.
 */
export const WINDMILL_W = 64
export const WINDMILL_H = 64
/** Blades turn once per 3 s, clockwise on screen — the top of the wheel moves the way Pip runs. */
export const WINDMILL_CYCLE_F = 180
/** The solid hub radius, in px. */
export const WINDMILL_HUB_R = 8
/** A blade reaches this far from the centre. */
export const WINDMILL_BLADE_R = 32
/** Half-width of a blade's hazard wedge. */
export const WINDMILL_BLADE_HALF_ANGLE = Math.PI / 12

export type PropKind = 'piston' | 'windmill'

export interface Prop {
  readonly kind: PropKind
  x: number
  y: number
  w: number
  h: number
  /** Fixed per-level phase offset, in frames. */
  readonly phase: number
}

export interface PropField {
  props: Prop[]
}

/** A cell a prop stands in, as `findPistonSpawns` / `findWindmillSpawns` report it. */
export interface PropSpawn {
  readonly x: number
  readonly y: number
}

/**
 * Build the level's props once, at level load, from the cells its tiles place. Never called from the
 * step loop: the prop state is a pure function of the frame, so nothing here changes after load.
 */
export function createPropField(
  pistons: readonly PropSpawn[] = [],
  windmills: readonly PropSpawn[] = [],
): PropField {
  const props: Prop[] = []
  for (const spawn of pistons) props.push(createPiston(spawn.x, spawn.y))
  for (const spawn of windmills) props.push(createWindmill(spawn.x, spawn.y))
  return { props }
}

export function createPiston(x: number, y: number, phase = 0): Prop {
  return { kind: 'piston', x, y, w: PISTON_W, h: PISTON_H, phase }
}

export function createWindmill(x: number, y: number, phase = 0): Prop {
  return { kind: 'windmill', x, y, w: WINDMILL_W, h: WINDMILL_H, phase }
}

/** The frame's position in the prop's own cycle, always in [0, period). */
function cycle(frame: number, phase: number, period: number): number {
  return (((frame + phase) % period) + period) % period
}

/** Piston extension in px: 0→48 over the first second, 48→0 over the second. */
export function pistonExtension(p: Prop, frame: number): number {
  const t = cycle(frame, p.phase, PISTON_CYCLE_F)
  return t <= PISTON_HALF_F
    ? (t / PISTON_HALF_F) * PISTON_EXTEND_PX
    : ((PISTON_CYCLE_F - t) / PISTON_HALF_F) * PISTON_EXTEND_PX
}

/**
 * Solid from full extension through the retraction half (t ∈ [60, 120)); it crushes only while
 * extending, so solid and crushing are disjoint. The decision (2026-11-22) widened this from the
 * old "fully extended only" point so a piston is a standable platform, as the spec reads.
 */
export function pistonSolid(p: Prop, frame: number): boolean {
  const t = cycle(frame, p.phase, PISTON_CYCLE_F)
  return t >= PISTON_HALF_F
}

/** Crushes while extending, before it reaches full reach. */
export function pistonCrushing(p: Prop, frame: number): boolean {
  const t = cycle(frame, p.phase, PISTON_CYCLE_F)
  return t > 0 && t < PISTON_HALF_F
}

/**
 * A box a caller fills in place. The fixed step runs at 60 Hz under a zero-allocation budget, so a
 * caller that reads a box every frame passes a scratch one here instead of receiving a fresh object.
 */
export interface BoxOut {
  x: number
  y: number
  w: number
  h: number
}

/** The piston's collision box: the retracted rectangle moved up by however far it has extended. */
export function pistonBox(p: Prop, frame: number, out: BoxOut = { x: 0, y: 0, w: 0, h: 0 }): Box {
  out.x = p.x
  out.y = p.y - pistonExtension(p, frame)
  out.w = p.w
  out.h = p.h
  return out
}

/** Blade angle in radians, one full turn per 3 s. */
export function windmillAngle(p: Prop, frame: number): number {
  return (2 * Math.PI * cycle(frame, p.phase, WINDMILL_CYCLE_F)) / WINDMILL_CYCLE_F
}

/** The hub, which is solid ground. */
export function windmillHubBox(p: Prop, out: BoxOut = { x: 0, y: 0, w: 0, h: 0 }): Box {
  out.x = p.x + p.w / 2 - WINDMILL_HUB_R
  out.y = p.y + p.h / 2 - WINDMILL_HUB_R
  out.w = WINDMILL_HUB_R * 2
  out.h = WINDMILL_HUB_R * 2
  return out
}

/**
 * True when `box` touches a spinning blade: outside the hub, inside the blade radius, and within a
 * blade's wedge. The hub is solid ground, not a hazard, so a box inside it is not hit.
 */
export function windmillBladeHits(p: Prop, frame: number, box: Box): boolean {
  const cx = p.x + p.w / 2
  const cy = p.y + p.h / 2
  const dx = box.x + box.w / 2 - cx
  const dy = box.y + box.h / 2 - cy
  const dist = Math.hypot(dx, dy)
  if (dist <= WINDMILL_HUB_R || dist > WINDMILL_BLADE_R) return false

  const angle = Math.atan2(dy, dx)
  const blade = windmillAngle(p, frame)
  for (let k = 0; k < 4; k++) {
    const a = blade + (k * Math.PI) / 2
    const diff = Math.abs(((angle - a + Math.PI) % (2 * Math.PI)) - Math.PI)
    if (diff <= WINDMILL_BLADE_HALF_ANGLE) return true
  }
  return false
}
