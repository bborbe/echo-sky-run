// The great pendulum of the Crown: pivot, chain and bob, and the strip on the floor that its throws have worn.
//
// It swings by the level's clock alone, and the numbers are those of its rules (5-3 § 5), repeated here until the rules
// are on this branch. It throws and does not hurt, so nothing on it is pointed or steel: a round, heavy, golden weight.

import { TILE } from '../physics/constants.ts'
import { CROWN_INKS } from './art/crown-machines.ts'
import type { Mask } from './art/mask.ts'
import { CROWN_DECOR, CROWN_TERRAIN } from './art/palette.ts'
import { Sketch } from './art/sketch.ts'
import { canvasOf } from './crown-machines.ts'

type Ctx = CanvasRenderingContext2D

/** The length from pivot to bob, half its swing in degrees, the frames of one swing there and back, and the bob's box. */
export const PENDULUM = { rod: 128, half: 50, period: 160, box: 32 } as const

/** Where the bob's middle is at a frame, from the pivot, and how far it hangs to the side, in radians. Left end at 0. */
export function pendulumAt(frame: number): { readonly x: number; readonly y: number; readonly turn: number } {
  const turn = (-PENDULUM.half * Math.PI * Math.cos((2 * Math.PI * frame) / PENDULUM.period)) / 180
  return { x: PENDULUM.rod * Math.sin(turn), y: PENDULUM.rod * Math.cos(turn), turn }
}

const BOB = PENDULUM.box + 2
/** The bob: a gilded rim, an ivory face with a sun of gold on it, lit from the upper left. */
export function bobMask(): Mask {
  const s = new Sketch(BOB, BOB)
  const c = (BOB - 1) / 2
  s.area(0, 0, BOB - 1, BOB - 1, (x, y) => {
    const [u, v] = [x - c, y - c]
    const d = Math.hypot(u, v)
    const light = -(u + v) / (d + 0.01)
    if (d > c + 0.2) return null
    if (d > c - 0.9) return 'o'
    if (d > c - 4.6) return light > 0.6 ? 'G' : light > -0.8 ? 'g' : 'd'
    if (d > c - 5.6) return 'D'
    const ray = 4.4 + 5 * Math.abs(Math.cos(Math.atan2(v, u) * 4)) ** 4
    if (d < 3.2) return 'G'
    if (d < 4.2) return 'd'
    return d < ray ? (light > 0 ? 'G' : 'g') : light > -0.3 ? 'I' : 'i'
  })
  // Rivets round the rim.
  for (let i = 0; i < 8; i++) s.dot(c + Math.cos(((i + 0.5) * Math.PI) / 4) * (c - 2.6), c + Math.sin(((i + 0.5) * Math.PI) / 4) * (c - 2.6), 'D')
  return s.rows
}

const LINK = 13
/** Px from one link's middle to the next. */
const LINK_STEP = 7
/** One link of the chain, turned: seen flat, an open ring; seen from its edge, a bar. */
export function linkMask(flat: boolean, turn: number): Mask {
  const s = new Sketch(LINK, LINK)
  const c = (LINK - 1) / 2
  s.area(0, 0, LINK - 1, LINK - 1, (x, y) => {
    // Along the chain `v`, across it `u`.
    const u = (x - c) * Math.cos(turn) - (y - c) * Math.sin(turn)
    const v = (x - c) * Math.sin(turn) + (y - c) * Math.cos(turn)
    if (!flat) return Math.abs(u) < 0.9 && Math.abs(v) < 4.4 ? (u < 0 ? 'G' : 'g') : null
    const d = Math.hypot(u / 2.9, Math.max(0, Math.abs(v) - 1.8) / 2.9)
    return d > 1 || d < 0.38 ? null : u < 0 ? 'g' : 'd'
  })
  return s.outline().rows
}

const PIVOT = 28
/** The pivot: a toothed wheel in a bracket that hangs from two arms, so one sees what holds all that weight. */
export function pivotMask(): Mask {
  const s = new Sketch(PIVOT, PIVOT)
  const c = (PIVOT - 1) / 2
  // The arms, up to the ceiling's side.
  for (let y = 0; y < c; y++) for (const dir of [-1, 1]) for (let k = 0; k < 3; k++) s.dot(c + dir * (4 + (c - y) * 0.42) + k - 1, y, k === 0 ? 'G' : k === 1 ? 'g' : 'd')
  s.area(0, 0, PIVOT - 1, PIVOT - 1, (x, y) => {
    const [u, v] = [x - c, y - c]
    const d = Math.hypot(u, v)
    const tooth = ((Math.atan2(v, u) / (Math.PI * 2)) * 10 + 10) % 1 < 0.5
    if (d > (tooth ? 10.4 : 8.6)) return null
    return d < 2 ? 'I' : d < 3.6 ? 'o' : d < 6.2 ? 'p' : u + v < 0 ? 'G' : u + v < 7 ? 'g' : 'd'
  })
  return s.outline().rows
}

/** The turned links are painted for these steps of the swing. */
const TURNS = 16
export class CrownPendulums {
  private readonly baked = new Map<string, HTMLCanvasElement>()
  private picture(key: string, make: () => Mask): HTMLCanvasElement {
    let img = this.baked.get(key)
    if (img === undefined) {
      img = canvasOf(make())
      this.baked.set(key, img)
    }
    return img
  }

  /** A pendulum whose pivot is at (px, py), `hang` px under what it is fixed to. `still` leaves the streak away. */
  draw(ctx: Ctx, px: number, py: number, hang: number, frame: number, still: boolean): void {
    const { x, y, turn } = pendulumAt(frame)
    // The beam it hangs from.
    for (const [dx, w, ink] of [[-10, 20, CROWN_INKS.o], [-9, 3, CROWN_INKS.G], [-6, 11, CROWN_INKS.g], [5, 4, CROWN_INKS.d]] as const) {
      ctx.fillStyle = ink
      if (hang > PIVOT / 2) ctx.fillRect(px + dx, py - hang, w, hang - PIVOT / 2 + 3)
    }
    // Fast through the middle, it draws pale rims behind it, on the side it comes from.
    const speed = Math.sin((2 * Math.PI * frame) / PENDULUM.period)
    if (!still && Math.abs(speed) > 0.45) {
      for (const back of [9, 6, 3]) {
        const was = pendulumAt(frame - back)
        ctx.globalAlpha = 0.26 - back * 0.02
        ctx.fillStyle = CROWN_INKS.G
        const [cx, cy, r] = [Math.round(px + was.x), Math.round(py + was.y), 15]
        for (let j = -r; j <= r; j++) {
          const half = Math.floor(Math.sqrt(r * r - j * j))
          ctx.fillRect(speed > 0 ? cx - half : cx + half - 3, cy + j, 3, 1)
        }
      }
      ctx.globalAlpha = 1
    }
    const step = Math.round((turn / ((PENDULUM.half * Math.PI) / 180)) * (TURNS / 2))
    const lean = (step / (TURNS / 2)) * ((PENDULUM.half * Math.PI) / 180)
    const links = Math.floor((PENDULUM.rod - 17) / LINK_STEP)
    for (const flat of [true, false]) {
      const img = this.picture(`link-${flat}-${step}`, () => linkMask(flat, lean))
      for (let i = flat ? 1 : 2; i <= links; i += 2) {
        const t = (i * LINK_STEP) / PENDULUM.rod
        ctx.drawImage(img, Math.round(px + x * t - LINK / 2), Math.round(py + y * t - LINK / 2))
      }
    }
    ctx.drawImage(this.picture('pivot', pivotMask), Math.round(px - PIVOT / 2), Math.round(py - PIVOT / 2))
    ctx.drawImage(this.picture('bob', bobMask), Math.round(px + x - BOB / 2), Math.round(py + y - BOB / 2))
  }

  /**
   * The strip its throws have worn: the ivory of the ledge is rubbed through to the gold under it, ragged at both ends
   * and polished white in the middle, and a small lamp stands at each end. `w` px from `x`, on the floor at `floor`.
   */
  drawStrip(ctx: Ctx, x: number, floor: number, w: number, clock: number): void {
    const rect = (ink: string, dx: number, dy: number, wide: number, high: number): void => {
      ctx.fillStyle = ink
      ctx.fillRect(x + dx, floor + dy, wide, high)
    }
    for (let v = 1; v < 4; v++) {
      const ragged = [5, 2, 7][v - 1]
      rect(v === 3 ? CROWN_TERRAIN.gold : CROWN_TERRAIN.goldLit, ragged, v, w - ragged * 2, 1)
      for (const [from, dir] of [[ragged - 2, -1], [w - ragged + 1, 1]] as const) for (let i = 0; i < 2; i++) rect(CROWN_TERRAIN.goldLit, from + dir * i * 3, v, 1, 1)
    }
    // Scuffs along the swing, and the shine where the bob passes lowest.
    for (let u = 9; u < w - 9; u += 6) rect(CROWN_TERRAIN.gold, u, 1 + ((u / 3) & 1), 3, 1)
    rect('#FFFFFF', Math.round(w * 0.32), 1, Math.round(w * 0.36), 1)
    rect(CROWN_TERRAIN.goldLit, 0, 5, w, 2)
    const lit = 0.75 + 0.25 * Math.sin(clock / 20)
    for (const at of [-3, w - 3]) {
      rect(CROWN_INKS.o, at - 1, -10, 8, 10)
      rect(CROWN_INKS.g, at, -2, 6, 1)
      rect(CROWN_INKS.g, at, -9, 6, 1)
      rect(CROWN_DECOR.giltLit, at, -8, 6, 6)
      ctx.globalAlpha = lit
      rect('#FFFFFF', at + 1, -7, 4, 4)
      ctx.globalAlpha = 0.22 * lit
      rect(CROWN_DECOR.giltLit, at - 4, -13, 14, 13)
      ctx.globalAlpha = 1
    }
  }
}

/** The strip's place in px, from its first and last column. */
export function stripBox(fromCol: number, toCol: number): { readonly x: number; readonly w: number } {
  return { x: fromCol * TILE, w: (toCol - fromCol + 1) * TILE }
}
