// The landmarks of Tempest Works, for both of its looks: turbine stacks, lightning collectors and the overflowing
// spillway. A look hands in its own colours and says where each one stands.

import { blob, poly, rect, rng, shade, type Ctx } from './scene-brush.ts'
import type { STORM_PAINT } from './art/palette.ts'

/** The scenery colours of a look, by name. */
export type TempestTones = Readonly<Record<keyof typeof STORM_PAINT, string>>

/** The intake fan in a stack's face, in its strip's own pixels. */
export interface Turbine {
  readonly x: number
  readonly y: number
  readonly r: number
}
/** Falling water on a strip: the box its moving streaks fill. */
export interface Chute {
  readonly x: number
  readonly top: number
  readonly bottom: number
  readonly w: number
}

function line(c: Ctx, colour: string, w: number, ...pts: readonly (readonly [number, number])[]): void {
  c.strokeStyle = colour
  c.lineWidth = w
  c.beginPath()
  pts.forEach(([x, y], i) => (i === 0 ? c.moveTo(x, y) : c.lineTo(x, y)))
  c.stroke()
}

/** `#rrggbb` at an alpha, for light that fades to nothing without going grey. */
export function thin(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`
}

export function shine(c: Ctx, hex: string, x: number, y: number, r: number, alpha: number, ry = r): void {
  c.save()
  c.translate(x, y)
  c.scale(1, ry / r)
  const g = c.createRadialGradient(0, 0, 0, 0, 0, r)
  g.addColorStop(0, thin(hex, alpha))
  g.addColorStop(0.5, thin(hex, alpha * 0.35))
  g.addColorStop(1, thin(hex, 0))
  c.fillStyle = g
  c.fillRect(-r, -r, r * 2, r * 2)
  c.restore()
}

/** Steam blown off to the right: puffs that grow and thin out. */
export function plume(c: Ctx, tone: string, x: number, y: number, s: number, seed: number): void {
  const r = rng(seed)
  for (let i = 0; i < 8; i++) {
    c.globalAlpha = 0.85 - i * 0.09
    blob(c, tone, x + i * 9 * s + r() * 5 * s, y - 5 * s - i * 0.9 * s - r() * 2 * s, (6 + i * 1.5 + r() * 3) * s, (4.4 + i * 0.7 + r() * 1.5) * s)
  }
  c.globalAlpha = 1
}

/**
 * A turbine stack: a waisted tower `h` px tall and `w` wide at its foot, banded in warning orange under its crown,
 * with a round intake in its face. Returns that intake, whose fan turns.
 */
export function stack(c: Ctx, T: TempestTones, x: number, base: number, h: number, w: number, far = false): Turbine {
  const [lit, mid, dark] = far ? [T.farLit, T.far, T.farShade] : [T.stackLit, T.stack, T.stackShade]
  const half = (t: number): number => (w / 2) * (1 - 0.5 * Math.sin(Math.min(1, t * 1.08) * Math.PI * 0.62) + 0.16 * Math.max(0, t - 0.72) * 3)
  const body = (from: number, to: number): void => {
    c.beginPath()
    for (let i = 0; i <= 16; i++) c.lineTo(x - half(from + ((to - from) * i) / 16), base - h * (from + ((to - from) * i) / 16))
    for (let i = 16; i >= 0; i--) c.lineTo(x + half(from + ((to - from) * i) / 16), base - h * (from + ((to - from) * i) / 16))
    c.closePath()
    c.fill()
  }
  c.fillStyle = shade(c, x - w / 2, 0, x + w / 2, 0, mid, lit, mid, dark, dark)
  body(0, 1)
  // Ribs, and the seams between the rings it was built from.
  c.globalAlpha = 0.5
  for (const u of [-0.62, -0.25, 0.2, 0.6]) line(c, u < 0 ? lit : dark, 0.8, ...Array.from({ length: 13 }, (_, i) => [x + u * half(i / 12), base - (h * i) / 12] as const))
  for (let t = 0.12; t < 0.8; t += 0.14) rect(c, dark, x - half(t), base - h * t, half(t) * 2, 0.9)
  c.globalAlpha = 1
  c.fillStyle = shade(c, x - w / 2, 0, x + w / 2, 0, T.band, T.band, dark)
  if (!far) body(0.84, 0.9)
  // The crown.
  const top = base - h
  const r = half(1)
  rect(c, mid, x - r - 2, top - 3, r * 2 + 4, 5)
  rect(c, lit, x - r - 2, top - 3, r * 2 + 4, 1.4)
  rect(c, dark, x - r - 2, top + 1.4, r * 2 + 4, 0.8)
  const t: Turbine = { x, y: base - h * 0.4, r: w * 0.23 }
  blob(c, dark, t.x, t.y, t.r + 3)
  blob(c, lit, t.x - 0.8, t.y - 0.8, t.r + 2)
  blob(c, T.stackDeep, t.x, t.y, t.r)
  return t
}

/** The fan in an intake at `turn` radians. */
export function turbineFan(c: Ctx, T: TempestTones, t: Turbine, turn: number): void {
  c.save()
  c.translate(t.x, t.y)
  c.rotate(turn)
  for (let i = 0; i < 5; i++) {
    c.rotate((Math.PI * 2) / 5)
    c.fillStyle = T.stackLit
    c.beginPath()
    c.moveTo(0, 0)
    c.quadraticCurveTo(t.r * 0.2, -t.r * 0.6, t.r * 0.62, -t.r * 0.7)
    c.quadraticCurveTo(t.r * 0.3, -t.r * 0.95, -t.r * 0.06, -t.r * 0.92)
    c.closePath()
    c.fill()
  }
  c.restore()
  blob(c, T.stackShade, t.x, t.y, t.r * 0.2)
}

/** A lightning collector: a lattice mast, ringed insulators, and a great ball on top. */
export function collector(c: Ctx, T: TempestTones, x: number, base: number, h: number, s: number, far = false): void {
  const [lit, mid, dark] = far ? [T.farLit, T.far, T.farShade] : [T.stackLit, T.stackShade, T.stackDeep]
  const top = base - h
  const wide = (y: number): number => (2 + ((y - top) / h) * 13) * s
  line(c, dark, 2.2 * s, [x + wide(top), top], [x + wide(base), base])
  line(c, mid, 2.2 * s, [x - wide(top), top], [x - wide(base), base])
  let side = 1
  let y = top + 6 * s
  while (y < base - 4) {
    const next = Math.min(base, y + (8 + ((y - top) / h) * 12) * s)
    line(c, mid, 1 * s, [x + side * wide(y), y], [x - side * wide(next), next])
    line(c, dark, 1 * s, [x - side * wide(y), y], [x + side * wide(next), next])
    line(c, mid, 1 * s, [x - wide(next), next], [x + wide(next), next])
    side = -side
    y = next
  }
  // The insulators, wide to narrow, and the ball.
  for (let i = 0; i < 4; i++) {
    const w = (11 - i * 1.8) * s
    const at = top - i * 4.4 * s
    blob(c, dark, x, at + 0.8 * s, w, 2.3 * s)
    blob(c, lit, x, at, w, 1.9 * s)
  }
  const ball = top - 24 * s
  rect(c, dark, x - 1 * s, ball, 2 * s, 24 * s - 12 * s)
  blob(c, dark, x, ball, 8 * s)
  blob(c, mid, x - 0.7 * s, ball - 0.7 * s, 7 * s)
  blob(c, lit, x - 2.6 * s, ball - 2.8 * s, 3 * s)
}

/** Where a collector's ball is hit. */
export function ballOf(base: number, h: number, s: number): number {
  return base - h - 24 * s
}

/** A cable from one mast to another. */
export function cable(c: Ctx, colour: string, x0: number, y0: number, x1: number, y1: number, sag: number): void {
  c.strokeStyle = colour
  c.lineWidth = 0.9
  c.beginPath()
  c.moveTo(x0, y0)
  c.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 + sag * 2, x1, y1)
  c.stroke()
}

/**
 * The overflowing spillway: a dam between two gatehouses, and `chutes` sheets of white water over its face.
 * `chuteBoxes` gives the same boxes to the moving streaks.
 */
export function chuteBoxes(x: number, y: number, w: number, h: number, chutes: number): readonly Chute[] {
  const step = w / chutes
  return Array.from({ length: chutes }, (_, i) => ({ x: x + step * i + step * 0.14, top: y + 3, bottom: y + h, w: step * 0.72 }))
}

export function spillway(c: Ctx, T: TempestTones, x: number, y: number, w: number, h: number, chutes: number): void {
  const foot = y + h
  // The wall leans back; its crest is a walkway.
  poly(c, shade(c, 0, y, 0, foot, T.damLit, T.dam, T.damShade), [x - 18, y], [x + w + 18, y], [x + w + 40, foot], [x - 40, foot])
  const step = w / chutes
  for (const chute of chuteBoxes(x, y, w, h, chutes)) {
    rect(c, T.waterDeep, chute.x - 1, chute.top, chute.w + 2, h - 3)
    c.fillStyle = shade(c, 0, chute.top, 0, foot, T.waterLit, T.water, T.water, T.waterLit)
    c.fillRect(chute.x, chute.top, chute.w, h - 3)
    blob(c, T.waterLit, chute.x + chute.w / 2, chute.top + 1, chute.w / 2, 2.6)
  }
  for (let i = 0; i <= chutes; i++) {
    const px = x + step * i
    poly(c, T.damLit, [px - step * 0.1, y - 9], [px + step * 0.06, y - 9], [px + step * 0.06, foot], [px - step * 0.12, foot])
    poly(c, T.damShade, [px + step * 0.04, y - 9], [px + step * 0.11, y - 9], [px + step * 0.12, foot], [px + step * 0.04, foot])
  }
  rect(c, T.damShade, x - 22, y - 10, w + 44, 1.2)
  rect(c, T.damLit, x - 22, y - 12, w + 44, 3)
  for (let u = x - 20; u < x + w + 20; u += 6) rect(c, T.dam, u, y - 17, 0.9, 5)
  rect(c, T.dam, x - 22, y - 17.6, w + 44, 1)
  // The gatehouses, a warm window in each.
  for (const gx of [x - 38, x + w + 14]) {
    rect(c, T.dam, gx, y - 26, 24, h + 26)
    rect(c, T.damLit, gx, y - 26, 8, h + 26)
    rect(c, T.damShade, gx + 19, y - 26, 5, h + 26)
    poly(c, T.stackShade, [gx - 3, y - 26], [gx + 4, y - 36], [gx + 20, y - 36], [gx + 27, y - 26])
    poly(c, T.stackLit, [gx - 3, y - 26], [gx + 4, y - 36], [gx + 8, y - 36], [gx + 4, y - 26])
    rect(c, T.lampLit, gx + 9, y - 19, 6, 8)
    rect(c, T.damShade, gx + 11.6, y - 19, 0.8, 8)
  }
  shine(c, T.waterLit, x + w / 2, foot, w * 0.62, 0.95, 16)
}

/** The streaks that run down one chute, twice its height, so the slide loops. */
export function paintChuteStreaks(c: Ctx, T: TempestTones, f: Chute): void {
  const h = f.bottom - f.top
  const r = rng(Math.round(f.x) + 3)
  for (let i = 0; i < f.w * 0.9; i++) {
    const x = f.w * r()
    const y = r() * h
    const len = 7 + r() * 20
    const pale = r() > 0.35
    const w = 0.5 + r() * 1.1
    for (const dy of [-h, 0, h]) {
      const g = c.createLinearGradient(0, y + dy, 0, y + dy + len)
      g.addColorStop(0, thin(pale ? T.waterLit : T.waterDeep, 0))
      g.addColorStop(1, thin(pale ? T.waterLit : T.waterDeep, 0.8))
      c.fillStyle = g
      c.fillRect(x, y + dy, w, len)
    }
  }
}
