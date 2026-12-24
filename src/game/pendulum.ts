// World 5's great pendulum (5-3 § 5): one size, one period, and the bob a pure function of the frame.
//
// Its pivot is the centre of an `o` cell in the air or an `O` cell inside a wall (which stays solid). It
// swings 128 px under its pivot, 50 degrees to each side, one swing there and back in 160 frames, the
// left end at frame 0 and the right end at frame 80. It passes through tiles and its rod touches nobody.
// A standing Pip is thrown, never hurt: the bob does not take his power or his life, only moves him.
// A ghost it touches is carried in front of it and set down at the turning point on the other side.
//
// Pure and DOM-free, a function of `sim.frames` alone, so the sim, the picture, the sound and the tests
// read one clock.

import { EPS, TILE } from '../physics/constants.ts'
import type { Box } from '../physics/collision.ts'

/** Rod 128 px, half swing 50 degrees, one swing there and back in 160 f, bob 32 x 32 px. */
export const PENDULUM = { rod: 128, half: 50, period: 160, box: 32 } as const

/** Frames between two turning points: the left end at frame 0, the right end at frame 80. */
export const PENDULUM_TURN_F = PENDULUM.period / 2

/** What a blow gives a Pip who stood: sideways speed and upward speed. */
export const PENDULUM_BLOW_VX = 2
export const PENDULUM_BLOW_VY = -8
/** Frames before the bob may blow again: after a blow, and after a warp. */
export const PENDULUM_BLOW_GAP_F = 40

/** How far in front of the bob a carried ghost hangs, and how far it sits from the pivot's side. */
export const PENDULUM_HANG_GAP_PX = 4
/** A carried ghost's left edge from the bob's left edge, on the side away from its pickup. */
export const PENDULUM_HANG_DX = PENDULUM.box + PENDULUM_HANG_GAP_PX

/** One pendulum: its pivot cell and the pivot centre in level px. */
export interface Pendulum {
  readonly col: number
  readonly row: number
  readonly x: number
  readonly y: number
}

/** Round to 1/32 px, the grid the rules put the bob centre on. */
function round32(v: number): number {
  return Math.round(v * 32) / 32
}

/**
 * The bob's offset from its pivot at `frame`, and its angle in radians. Left end at frame 0, right end
 * at frame 80, the period 160 f. Rounded to 1/32 px as the rules say.
 */
export function pendulumAt(frame: number): { readonly x: number; readonly y: number; readonly turn: number } {
  const turn = (-PENDULUM.half * Math.PI * Math.cos((2 * Math.PI * frame) / PENDULUM.period)) / 180
  return { x: round32(PENDULUM.rod * Math.sin(turn)), y: round32(PENDULUM.rod * Math.cos(turn)), turn }
}

/** A mutable box for the bob scratch: the per-frame path fills one instead of allocating. */
export interface PendulumBox {
  x: number
  y: number
  w: number
  h: number
}

/** Fill `out` with the bob's 32 x 32 box round its centre at `frame`, from a pivot in level px. */
export function pendulumBobInto(pivotX: number, pivotY: number, frame: number, out: PendulumBox): PendulumBox {
  const at = pendulumAt(frame)
  out.x = pivotX + at.x - PENDULUM.box / 2
  out.y = pivotY + at.y - PENDULUM.box / 2
  out.w = PENDULUM.box
  out.h = PENDULUM.box
  return out
}

/** The bob's 32 x 32 box round its centre at `frame`, from a pivot in level px. */
export function pendulumBob(pivot: { readonly x: number; readonly y: number }, frame: number): Box {
  return pendulumBobInto(pivot.x, pivot.y, frame, { x: 0, y: 0, w: 0, h: 0 })
}

/**
 * Which way the bob is going at `frame`: +1 right, -1 left. The bob is at its left end at frame 0 and
 * its right end at frame 80; at a turning point it is read as the way it leaves (right at 0, left at 80),
 * so a blow there is never a zero push.
 */
export function pendulumDirection(frame: number): 1 | -1 {
  const mod = ((frame % PENDULUM.period) + PENDULUM.period) % PENDULUM.period
  return mod < PENDULUM_TURN_F ? 1 : -1
}

/** True on a turning point: frame 0 (left), 80 (right), 160 (left) and so on — the beat the tick marks. */
export function pendulumTurning(frame: number): boolean {
  const mod = ((frame % PENDULUM_TURN_F) + PENDULUM_TURN_F) % PENDULUM_TURN_F
  return mod === 0
}

/** True when two boxes overlap on both axes. Touching exactly does not count. */
export function pendulumOverlaps(a: Box, b: Box): boolean {
  return a.x + a.w > b.x + EPS && a.x < b.x + b.w - EPS && a.y + a.h > b.y + EPS && a.y < b.y + b.h - EPS
}

/**
 * The side a ghost hangs on once the bob takes it: away from where it was picked up. A ghost picked up
 * left of the pivot hangs on the right of the bob (+1), one picked up right of it on the left (-1).
 */
export function pendulumSideFor(echo: { readonly x: number; readonly w: number }, pivotX: number): 1 | -1 {
  return echo.x + echo.w / 2 < pivotX ? 1 : -1
}

/**
 * The frame of the swing (mod 160) at which a ghost on `side` of the bob is set down: the turning point
 * on the other side of the pivot. Hanging right (+1) it goes to the right end (frame 80); hanging left
 * (-1) to the left end (frame 0).
 */
export function pendulumReleaseAt(side: 1 | -1): 0 | 80 {
  return side > 0 ? 80 : 0
}

/** The carried ghost's left edge: `side` +1 hangs 4 px in front of the bob on its right, -1 on its left. */
export function pendulumHangX(bobLeft: number, side: 1 | -1): number {
  return side > 0 ? bobLeft + PENDULUM_HANG_DX : bobLeft - PENDULUM_HANG_DX
}

/** The carried ghost's top edge: its top at the bob's centre. */
export function pendulumHangY(bobTop: number): number {
  return bobTop + PENDULUM.box / 2
}

/** A pendulum's pivot from its cell: the centre of the tile. */
export function pendulumPivotAt(col: number, row: number): { readonly col: number; readonly row: number; readonly x: number; readonly y: number } {
  return { col, row, x: col * TILE + TILE / 2, y: row * TILE + TILE / 2 }
}
