// Prism Hollow's painted cavern, in the two looks the world is being chosen from.
//
// A, "the drowned hall": a wide, almost empty dark. Rock pillars stand in still water, one great fall
// comes down in the distance and lights the mist from below, and a crystal bridge crosses in front of it.
// Crystal is rare here, which is what makes each piece a lamp.
//
// B, "inside the geode": there is no cave wall, only crystal. A cathedral of a geode stands open, spires
// lean in from every side, and daylight falls through the roof in shafts.
//
// Both show the world's three landmarks. Both obey the horizon's old rule: nothing is painted below
// HAZE_TOP, so a gap in the ground shows only glowing mist.

import type { PrismKitName } from '../levels/art-kit.ts'
import { PRISM_PAINT, type PrismPaint } from './art/palette.ts'
import { VIEW_H } from './camera.ts'
import { HAZE_TOP } from './parallax.ts'
import { blob, poly, rect, ridge, rng, shade, type Ctx, type SceneLayer } from './scene-brush.ts'

/** Falling water on a strip, in the strip's own pixels: the box its moving streaks fill. */
export interface Fall {
  readonly x: number
  readonly top: number
  readonly bottom: number
  readonly w: number
  /** The look whose water it is. */
  readonly look: PrismKitName
}
/** Frames a streak takes to run the whole height of a fall. */
export const FALL_FRAMES = 150

type Point = readonly [number, number]
type Tones = readonly [string, string, string]

/** `#rrggbb` at an alpha, for gradients that fade to nothing without going grey. */
export function fade(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`
}

/** A soft light: `hex` at its heart, nothing at its rim, squashed to `ry` where the light lies flat. */
function glow(c: Ctx, hex: string, x: number, y: number, r: number, alpha: number, ry = r): void {
  c.save()
  c.translate(x, y)
  c.scale(1, ry / r)
  const g = c.createRadialGradient(0, 0, 0, 0, 0, r)
  g.addColorStop(0, fade(hex, alpha))
  g.addColorStop(0.45, fade(hex, alpha * 0.4))
  g.addColorStop(1, fade(hex, 0))
  c.fillStyle = g
  c.fillRect(-r, -r, r * 2, r * 2)
  c.restore()
}

/** One great crystal from its root at (x, y), `lean` radians off upright: three faces and a cut point. */
function spire(c: Ctx, x: number, y: number, len: number, w: number, lean: number, tones: Tones, root: string = tones[2]): void {
  const [lit, mid, deep] = tones
  c.save()
  c.translate(x, y)
  c.rotate(lean)
  const s = Math.min(len * 0.5, w * 1.05)
  const l = -w / 2
  const a = -w * 0.14
  const b = w * 0.22
  const r = w / 2
  const tip: Point = [-w * 0.08, -len]
  poly(c, shade(c, 0, 0, 0, -len, root, mid, lit), [l, 0], [l, -len + s * 1.1], tip, [a, -len + s * 0.8], [a, 0])
  poly(c, shade(c, 0, 0, 0, -len, root, deep, mid), [a, 0], [a, -len + s * 0.8], tip, [b, -len + s * 0.9], [b, 0])
  poly(c, shade(c, 0, 0, 0, -len, root, root, deep), [b, 0], [b, -len + s * 0.9], tip, [r, -len + s * 1.2], [r, 0])
  // The edge between the lit face and the next catches the light.
  c.globalAlpha *= 0.75
  c.strokeStyle = lit
  c.lineWidth = Math.max(0.5, w * 0.045)
  c.beginPath()
  c.moveTo(a, -len * 0.25)
  c.lineTo(a, -len + s * 0.8)
  c.lineTo(tip[0], tip[1])
  c.stroke()
  c.restore()
}

/**
 * The outline of a geode standing like a church window: round below, a pointed arch above, and pushed
 * out of true the same way for every `k`, so the rings inside one another keep their distance. Few points
 * on purpose: a rind breaks in facets, and a smooth one reads as a fruit.
 */
const RIND_POINTS = 26
function lancet(R: number, rise: number, k: number, rough: number, seed: number): Point[] {
  const r = rng(seed)
  return Array.from({ length: RIND_POINTS }, (_, i): Point => {
    const t = (i / RIND_POINTS) * Math.PI * 2
    const bump = k * (1 + 0.06 * Math.sin(2 * t + seed) + 0.05 * Math.sin(3 * t + seed * 2) + (r() - 0.5) * rough)
    const u = Math.cos(t)
    const v = Math.sin(t)
    return v > 0 ? [u * R * bump, v * R * 0.8 * bump] : [u * R * bump, -R * rise * bump * (1 - Math.abs(u)) ** 0.56]
  })
}

/** A cathedral-sized geode, split open: rock, bands of agate, and a lit nave of crystal pointing inward. */
function geode(c: Ctx, x: number, y: number, R: number, rise: number, P: PrismPaint, near: Tones, far: Tones, seed: number): void {
  const at = (pts: readonly Point[]): Point[] => pts.map(([u, v]) => [x + u, y + v])
  const r = rng(seed)
  const outer = at(lancet(R, rise, 1.06, 0.2, seed))
  const inner = at(lancet(R, rise, 0.88, 0.07, seed))
  poly(c, P.rockNear, ...outer)
  // The rind, facet by facet: those turned up and to the left take the light.
  outer.forEach((from, i) => {
    const next = (i + 1) % outer.length
    const [ax, ay] = from
    const [bx, by] = outer[next]
    const facing = (y - (ay + by) / 2 + (x - (ax + bx) / 2)) / R + (r() - 0.5) * 0.7
    poly(c, facing > 0.75 ? P.rockRim : facing > 0.1 ? P.rockFar : facing > -0.6 ? P.rockMid : P.rockNear, from, outer[next], inner[next], inner[i])
  })
  // Agate, laid down ring by ring.
  const rings: readonly (readonly [number, string])[] = [
    [0.88, P.agateDark], [0.85, P.agate], [0.825, P.violetDeep], [0.8, P.violet], [0.775, P.agate], [0.755, P.roseDeep],
  ]
  for (const [k, colour] of rings) poly(c, colour, ...at(lancet(R, rise, k, 0.07, seed)))
  const cavity = at(lancet(R, rise, 0.735, 0.07, seed))
  c.save()
  poly(c, P.violetDeep, ...cavity)
  c.clip()
  glow(c, near[1], x, y, R * 1.05, 0.95)
  glow(c, P.heart, x, y + R * 0.12, R * 0.62, 1)
  // Crystals grow from the wall to the middle, long ones first. The far wall's stay in its shade.
  for (const [count, k, long, wide, tones] of [
    [30, 0.78, 0.46, 0.13, far],
    [26, 0.8, 0.3, 0.12, near],
    [30, 0.82, 0.16, 0.1, far],
  ] as const) {
    const ring = lancet(R, rise, k, 0.07, seed)
    for (let i = 0; i < count; i++) {
      const [u, v] = ring[Math.floor(((i + 0.6 * r()) / count) * ring.length) % ring.length]
      const lean = Math.atan2(-u, v - R * 0.1) + (r() - 0.5) * 0.4
      spire(c, x + u, y + v, R * long * (0.65 + 0.6 * r()), R * wide * (0.7 + 0.6 * r()), lean, tones)
    }
  }
  c.restore()
}

/** A fall: a body of lit water between ragged edges, brightest where it leaves the rock. */
function fall(c: Ctx, f: Fall, P: PrismPaint): void {
  const r = rng(f.x)
  const h = f.bottom - f.top
  c.save()
  c.beginPath()
  c.moveTo(f.x + f.w * 0.12, f.top)
  c.lineTo(f.x + f.w * 0.88, f.top)
  c.lineTo(f.x + f.w, f.bottom)
  c.lineTo(f.x, f.bottom)
  c.closePath()
  c.clip()
  rect(c, P.waterDeep, f.x, f.top, f.w, h)
  c.fillStyle = shade(c, 0, f.top, 0, f.bottom, P.water, P.waterDeep, P.water, P.waterLit)
  c.fillRect(f.x, f.top, f.w, h)
  for (let i = 0; i < f.w * 1.6; i++) {
    c.globalAlpha = 0.2 + 0.4 * r()
    const y = f.top + r() * h * 0.7
    rect(c, r() > 0.45 ? P.waterLit : P.waterDeep, f.x + r() * f.w, y, 0.6 + r() * 1.6, 20 + r() * h * 0.6)
  }
  c.restore()
  // Spray where it lands.
  glow(c, P.water, f.x + f.w / 2, f.bottom, f.w * 1.9, 0.7, 24)
  glow(c, P.waterLit, f.x + f.w / 2, f.bottom, f.w * 1.1, 0.85, 13)
}

/** The moving part of a fall: bright threads over twice its height, the halves alike, so the slide loops. */
export function paintFallStreaks(c: Ctx, f: Fall): void {
  const P = PRISM_PAINT[f.look]
  const h = f.bottom - f.top
  const r = rng(f.x + 7)
  for (let i = 0; i < f.w * 0.7; i++) {
    const x = f.w * (0.14 + 0.72 * r())
    const y = r() * h
    const len = 10 + r() * 26
    const w = 0.5 + r() * 0.9
    for (const dy of [-h, 0, h]) {
      const g = c.createLinearGradient(0, y + dy, 0, y + dy + len)
      g.addColorStop(0, fade(P.waterLit, 0))
      g.addColorStop(1, fade(P.waterLit, 0.6))
      c.fillStyle = g
      c.fillRect(x, y + dy, w, len)
    }
  }
}

/** The suspended bridge: planks of cut crystal on two sagging chains, slung between crystal pylons. */
function bridge(c: Ctx, x0: number, y0: number, x1: number, y1: number, sag: number, s: number, P: PrismPaint, deck: Tones, pylon: Tones): void {
  const span = x1 - x0
  const deckY = (t: number): number => y0 + (y1 - y0) * t + 4 * sag * t * (1 - t)
  const cableY = (t: number): number => deckY(t) - (5 + 34 * (2 * t - 1) ** 2) * s
  // Its own light, so the span stands off whatever is behind it.
  glow(c, deck[1], (x0 + x1) / 2, deckY(0.5), span * 0.6, 0.28, 26 * s)
  const run = (y: (t: number) => number, w: number, colour: string): void => {
    c.strokeStyle = colour
    c.lineWidth = w * s
    c.beginPath()
    for (let i = 0; i <= 40; i++) c.lineTo(x0 + (span * i) / 40, y(i / 40))
    c.stroke()
  }
  run((t) => cableY(t) - 2 * s, 0.9, P.chainShade)
  const n = Math.round(span / (7 * s))
  for (let i = 0; i <= n; i++) {
    const t = i / n
    rect(c, i % 2 ? P.chain : P.chainShade, x0 + span * t - 0.35 * s, cableY(t), 0.7 * s, deckY(t) - cableY(t))
  }
  run(cableY, 1.3, P.chainLit)
  const r = rng(Math.round(x0))
  for (let i = 0; i < n; i++) {
    const a = x0 + (span * (i + 0.06)) / n
    const b = x0 + (span * (i + 0.94)) / n
    const ya = deckY(i / n)
    const yb = deckY((i + 1) / n)
    // Under each plank the crystal it was cut from still hangs.
    const drop = (5 + 7 * r()) * s
    poly(c, deck[2], [a, ya], [b, yb], [(a + b) / 2 + 1.5 * s, yb + drop])
    poly(c, deck[1], [a, ya], [(a + b) / 2, (ya + yb) / 2], [(a + b) / 2 + 1.5 * s, yb + drop])
    poly(c, deck[0], [a, ya - 1.6 * s], [b, yb - 1.6 * s], [b, yb + 0.6 * s], [a, ya + 0.6 * s])
  }
  for (const [x, y, side] of [[x0, y0, -1], [x1, y1, 1]] as const) {
    spire(c, x + side * 9 * s, y + 30 * s, 58 * s, 13 * s, side * 0.22, pylon, P.rockNear)
    spire(c, x - side * 1 * s, y + 26 * s, 74 * s, 15 * s, side * 0.02, pylon, P.rockNear)
    spire(c, x + side * 5 * s, y + 28 * s, 34 * s, 10 * s, side * 0.42, deck, P.rockNear)
  }
}

/** Rock hanging from the roof: `n` teeth of uneven length across the strip, meeting itself at the seam. */
function roof(c: Ctx, width: number, base: number, reach: number, n: number, colour: string, rim: string, seed: number): void {
  const r = rng(seed)
  const step = width / n
  for (let i = 0; i < n; i++) {
    const x = (i + 0.2 + 0.6 * r()) * step
    const w = step * (0.6 + 0.8 * r())
    const len = base + reach * r() ** 1.6
    poly(c, colour, [x - w, -2], [x + w, -2], [x + w * 0.34, base + (len - base) * 0.35], [x + w * 0.06, len], [x - w * 0.12, len * 0.96], [x - w * 0.4, base + (len - base) * 0.3])
    c.globalAlpha = 0.6
    poly(c, rim, [x - w, -2], [x - w * 0.8, -2], [x - w * 0.32, base + (len - base) * 0.3], [x - w * 0.1, len * 0.96], [x - w * 0.4, base + (len - base) * 0.3])
    c.globalAlpha = 1
  }
  rect(c, colour, 0, -2, width, base * 0.6 + 2)
}

/** Broken basalt columns standing at the water's edge, each with its own cut top. */
function columns(c: Ctx, from: number, to: number, top: (x: number) => number, w: number, lit: string, body: string, low: string, seed: number): void {
  const r = rng(seed)
  for (let x = from; x < to; x += w) {
    const y = top(x + w / 2) + (r() - 0.5) * w * 1.3
    const cut = (r() - 0.5) * w * 0.5
    poly(c, shade(c, 0, y, 0, y + 60, body, low), [x, y + cut], [x + w * 0.62, y - cut], [x + w * 0.62, VIEW_H], [x, VIEW_H])
    poly(c, low, [x + w * 0.62, y - cut], [x + w, y + 1.4], [x + w, VIEW_H], [x + w * 0.62, VIEW_H])
    poly(c, lit, [x, y + cut], [x + w * 0.62, y - cut], [x + w, y + 1.4], [x + w * 0.4, y + 1.6 + cut])
  }
}

/** A giant glowcap of the far shore, tall as a tree. */
function giantCap(c: Ctx, x: number, base: number, s: number, P: PrismPaint): void {
  glow(c, P.cap, x, base - 40 * s, 46 * s, 0.5)
  c.strokeStyle = P.stemShade
  c.lineWidth = 3.4 * s
  c.beginPath()
  c.moveTo(x + 3 * s, base)
  c.quadraticCurveTo(x - 4 * s, base - 20 * s, x, base - 38 * s)
  c.stroke()
  blob(c, P.gill, x, base - 38 * s, 14 * s, 2.6 * s)
  c.save()
  c.beginPath()
  c.rect(x - 20 * s, base - 62 * s, 40 * s, 24.4 * s)
  c.clip()
  blob(c, P.capShade, x, base - 38 * s, 17 * s, 15 * s)
  blob(c, P.cap, x - 1.6 * s, base - 38.6 * s, 14.4 * s, 13.4 * s)
  blob(c, P.capLit, x - 5.4 * s, base - 43 * s, 6.4 * s, 6 * s)
  c.restore()
}

const DRY = { fadeFrom: HAZE_TOP - 22, fadeTo: HAZE_TOP } as const

// ---------------------------------------------------------------------------------------------------
// A: the drowned hall
// ---------------------------------------------------------------------------------------------------

const A = PRISM_PAINT['prism-hollow-a']
const A_ROSE: Tones = [A.roseLit, A.rose, A.roseDeep]
const A_CYAN: Tones = [A.cyanLit, A.cyan, A.cyanDeep]
const A_VIOLET: Tones = [A.violetLit, A.violet, A.violetDeep]
/** The far shore, where the hall's water begins. */
const SHORE_Y = 146
const A_HALL_W = 760
const A_FALL_W = 900
const A_GEODE_W = 980
const A_BRIDGE_W = 1040
const A_SHORE_W = 1000
const A_ROOF_W = 960

const A_FALLS: readonly Fall[] = [
  { x: 246, top: 16, bottom: 150, w: 54, look: 'prism-hollow-a' },
  { x: 560, top: 30, bottom: 150, w: 20, look: 'prism-hollow-a' },
  { x: 700, top: 22, bottom: 150, w: 34, look: 'prism-hollow-a' },
]

/** Pillars where roof and floor have grown together, each paler the further off it stands. */
function paintHall(c: Ctx): void {
  const pillar = (x: number, waist: number, colour: string): void => {
    c.fillStyle = colour
    c.beginPath()
    c.moveTo(x - waist * 4.4, -2)
    c.bezierCurveTo(x - waist * 1.2, 26, x - waist, 50, x - waist, 84)
    c.bezierCurveTo(x - waist, 116, x - waist * 1.4, 134, x - waist * 3, SHORE_Y + 6)
    c.lineTo(x + waist * 3, SHORE_Y + 6)
    c.bezierCurveTo(x + waist * 1.4, 134, x + waist, 116, x + waist, 84)
    c.bezierCurveTo(x + waist, 50, x + waist * 1.2, 26, x + waist * 4.4, -2)
    c.closePath()
    c.fill()
  }
  glow(c, A.waterDeep, 270, 120, 200, 0.85, 90)
  glow(c, A.waterDeep, 640, 126, 160, 0.6, 70)
  for (const [x, w] of [[24, 9], [122, 6], [196, 8], [372, 9], [452, 6], [540, 10], [660, 7]] as const) pillar(x, w, A.rockFar)
  for (const [x, w] of [[74, 7], [330, 6], [500, 8], [612, 6], [728, 8]] as const) pillar(x, w, A.rockMid)
}

function paintDrownedFalls(c: Ctx): void {
  // The still water, and the light lying on it under each fall.
  c.fillStyle = shade(c, 0, SHORE_Y - 2, 0, HAZE_TOP, A.waterDeep, A.cyanDeep, A.rockFar)
  c.fillRect(0, SHORE_Y, A_FALL_W, VIEW_H - SHORE_Y)
  for (const f of A_FALLS) {
    const mid = f.x + f.w / 2
    // The cleft it falls from: shoulders of rock either side.
    poly(c, A.rockMid, [f.x - f.w * 1.5, -2], [f.x + 8, -2], [f.x + 7, f.top + 26], [f.x - 3, 88], [f.x - 9, SHORE_Y + 2], [f.x - f.w * 0.9, SHORE_Y + 2], [f.x - f.w * 0.6, 96])
    poly(c, A.rockMid, [f.x + f.w - 8, -2], [f.x + f.w * 2.5, -2], [f.x + f.w * 1.6, 92], [f.x + f.w * 1.9, SHORE_Y + 2], [f.x + f.w + 8, SHORE_Y + 2], [f.x + f.w + 3, 84], [f.x + f.w - 6, f.top + 22])
    glow(c, A.water, mid, 104, f.w * 2.6, 0.42, 88)
    fall(c, f, A)
    poly(c, A.rockRim, [f.x + 2, f.top - 4], [f.x + f.w - 2, f.top - 5], [f.x + f.w - 8, f.top + 3], [f.x + f.w * 0.5, f.top + 1], [f.x + 9, f.top + 4])
  }
  const r = rng(12)
  for (let i = 0; i < 230; i++) {
    const f = A_FALLS[i % 3 === 0 ? 0 : Math.floor(r() * 3)]
    const y = SHORE_Y + 2 + r() * 24
    c.globalAlpha = 0.25 + 0.5 * r()
    blob(c, r() > 0.4 ? A.waterLit : A.water, f.x + f.w / 2 + (r() + r() - 1) * (f.w * 1.2 + (y - SHORE_Y) * 3), y, 2 + r() * 8, 0.5)
  }
  c.globalAlpha = 1
}

function paintDrownedGeodes(c: Ctx): void {
  const shelf = (x: number, w: number, y: number): void => {
    poly(c, A.rockNear, [x - w, HAZE_TOP], [x - w * 0.86, y + 12], [x - w * 0.5, y], [x + w * 0.52, y - 2], [x + w * 0.8, y + 10], [x + w, HAZE_TOP])
    poly(c, A.rockRim, [x - w * 0.86, y + 12], [x - w * 0.5, y], [x + w * 0.52, y - 2], [x + w * 0.5, y + 1], [x - w * 0.48, y + 3])
  }
  shelf(142, 74, 122)
  geode(c, 140, 84, 47, 1.45, A, A_ROSE, A_VIOLET, 21)
  shelf(505, 64, 128)
  geode(c, 505, 98, 39, 1.45, A, A_CYAN, A_VIOLET, 34)
  shelf(790, 80, 120)
  geode(c, 792, 80, 48, 1.45, A, A_ROSE, A_VIOLET, 48)
}

function paintDrownedBridge(c: Ctx): void {
  bridge(c, 206, 92, 392, 80, 13, 0.92, A, A_CYAN, A_VIOLET)
  bridge(c, 640, 84, 800, 96, 11, 0.85, A, A_CYAN, A_VIOLET)
}

function paintDrownedShore(c: Ctx): void {
  const top = ridge(A_SHORE_W, 166, [3, 7, 1.1], [7, 4, 0.3])
  columns(c, 0, A_SHORE_W, top, 10, A.rockRim, A.rockNear, A.rockNear, 71)
  for (const [x, s] of [[262, 0.72], [284, 0.46], [470, 0.85], [495, 0.5], [660, 0.6], [830, 0.8], [806, 0.5]] as const) giantCap(c, x, top(x) + 4, s, A)
}

function paintDrownedRoof(c: Ctx): void {
  roof(c, A_ROOF_W, 9, 50, 26, A.rockNear, A.rockRim, 17)
  // Old chains, their ends lost in the dark.
  for (const [x, len] of [[212, 58], [226, 40], [410, 66], [600, 48], [616, 70], [850, 54]] as const) {
    for (let y = 0; y < len; y += 5) {
      c.strokeStyle = y % 10 ? A.chain : A.chainShade
      c.lineWidth = 0.9
      c.beginPath()
      c.ellipse(x, y + 2.5, y % 10 ? 0.5 : 1.7, 3, 0, 0, Math.PI * 2)
      c.stroke()
    }
  }
}

/** Mist lit from under, along the water. */
function paintDrownedLight(c: Ctx, viewW: number): void {
  glow(c, A.water, viewW * 0.66, SHORE_Y + 6, viewW * 0.5, 0.42, 26)
  glow(c, A.waterDeep, viewW * 0.24, SHORE_Y + 12, viewW * 0.4, 0.5, 20)
}

// ---------------------------------------------------------------------------------------------------
// B: inside the geode
// ---------------------------------------------------------------------------------------------------

const B = PRISM_PAINT['prism-hollow-b']
const B_ROSE: Tones = [B.roseLit, B.rose, B.roseDeep]
const B_CYAN: Tones = [B.cyanLit, B.cyan, B.cyanDeep]
const B_VIOLET: Tones = [B.violetLit, B.violet, B.violetDeep]
/** Crystal seen through the haze: the same faces, drawn close together. */
const B_FAR: Tones = [B.rockRim, B.rockFar, B.rockMid]
const B_DUSK: Tones = [B.agateDark, B.violetDeep, B.rockMid]
const B_WALL_W = 820
const B_GEODE_W = 960
const B_SPIRE_W = 1080
const B_BRIDGE_W = 1040
const B_NEAR_W = 1000
const B_ROOF_W = 940

const B_FALLS: readonly Fall[] = [
  { x: 372, top: 0, bottom: 158, w: 15, look: 'prism-hollow-b' },
  { x: 398, top: 0, bottom: 156, w: 7, look: 'prism-hollow-b' },
  { x: 40, top: 0, bottom: 156, w: 9, look: 'prism-hollow-b' },
  { x: 742, top: 0, bottom: 158, w: 18, look: 'prism-hollow-b' },
]

/** The far wall is nothing but crystal, packed side by side and leaning every way. */
function paintCrystalWall(c: Ctx): void {
  const r = rng(301)
  for (let i = 0; i < 74; i++) {
    c.globalAlpha = 0.75
    spire(c, r() * B_WALL_W, 178, 60 + r() * 96, 14 + r() * 22, (r() - 0.5) * 0.7, B_FAR)
  }
  for (let i = 0; i < 46; i++) spire(c, r() * B_WALL_W, -6, 26 + r() * 56, 12 + r() * 18, Math.PI + (r() - 0.5) * 0.8, B_FAR)
  c.globalAlpha = 1
}

function paintCathedral(c: Ctx): void {
  for (const f of B_FALLS) fall(c, f, B)
  glow(c, B.rose, 236, 88, 170, 0.5)
  geode(c, 236, 106, 82, 1.32, B, B_ROSE, B_VIOLET, 5)
  glow(c, B.cyan, 610, 96, 130, 0.4)
  geode(c, 610, 104, 68, 1.36, B, B_CYAN, B_VIOLET, 66)
  geode(c, 860, 116, 50, 1.3, B, B_ROSE, B_VIOLET, 90)
}

/** Groups of great spires, in the open between the landmarks: each fans out from one root. */
function paintSpires(c: Ctx): void {
  const group = (x: number, h: number, lean: number, main: Tones, side: Tones): void => {
    glow(c, main[1], x, 178 - h * 0.5, h * 0.75, 0.35)
    spire(c, x - h * 0.2, 182, h * 0.74, h * 0.17, lean - 0.3, side)
    spire(c, x + h * 0.24, 182, h * 0.66, h * 0.16, lean + 0.36, side)
    spire(c, x, 184, h, h * 0.2, lean, main)
    spire(c, x - h * 0.32, 182, h * 0.4, h * 0.13, lean - 0.6, main)
    spire(c, x + h * 0.14, 182, h * 0.42, h * 0.13, lean + 0.2, main)
  }
  group(118, 118, -0.16, B_VIOLET, B_ROSE)
  group(384, 146, 0.14, B_CYAN, B_VIOLET)
  group(520, 92, -0.1, B_ROSE, B_VIOLET)
  group(720, 150, 0.1, B_VIOLET, B_ROSE)
  group(890, 104, -0.18, B_CYAN, B_VIOLET)
  group(1030, 84, 0.12, B_ROSE, B_VIOLET)
}

function paintHighBridge(c: Ctx): void {
  bridge(c, 150, 62, 350, 44, 17, 0.8, B, B_CYAN, B_DUSK)
  bridge(c, 560, 50, 770, 66, 18, 0.9, B, B_ROSE, B_DUSK)
}

function paintCrystalBank(c: Ctx): void {
  const r = rng(77)
  for (let i = 0; i < 96; i++) {
    const x = r() * B_NEAR_W
    const tall = 0.5 + 0.5 * Math.sin((x / B_NEAR_W) * Math.PI * 10)
    spire(c, x, 186, 16 + 30 * tall * r() + 10 * r(), 7 + r() * 9, (r() - 0.5) * 1.1, r() > 0.22 ? B_DUSK : B_ROSE, B.rockNear)
  }
}

function paintCrystalRoof(c: Ctx): void {
  const r = rng(140)
  for (let i = 0; i < 62; i++) {
    const x = r() * B_ROOF_W
    const tall = 0.5 + 0.5 * Math.cos((x / B_ROOF_W) * Math.PI * 6)
    spire(c, x, -8, 18 + 40 * tall * r() + 8 * r(), 8 + r() * 11, Math.PI + (r() - 0.5) * 0.7, r() > 0.2 ? B_DUSK : B_VIOLET, B.rockNear)
  }
}

/** Daylight through the broken roof: shafts slanting down from the upper left. */
function paintSkylight(c: Ctx, viewW: number): void {
  c.save()
  c.globalCompositeOperation = 'screen'
  for (const [at, w, spread, alpha] of [[0.1, 20, 46, 0.34], [0.26, 9, 24, 0.26], [0.42, 28, 60, 0.36], [0.7, 12, 34, 0.24]] as const) {
    const x = viewW * at
    const g = c.createLinearGradient(x, 0, x + 60, HAZE_TOP)
    g.addColorStop(0, fade(B.heart, alpha))
    g.addColorStop(0.55, fade(B.roseLit, alpha * 0.45))
    g.addColorStop(1, fade(B.rose, 0))
    poly(c, g, [x, -2], [x + w, -2], [x + w + spread + 76, HAZE_TOP], [x + 76 - spread * 0.3, HAZE_TOP])
  }
  c.restore()
}

/** Each look's scene: its strips far to near, its light, and its falling water. */
export const PRISM_SCENES: Readonly<
  Record<
    PrismKitName,
    {
      readonly layers: readonly SceneLayer[]
      readonly light: (c: Ctx, viewW: number) => void
      readonly lightOver: string
      readonly falls: { readonly over: string; readonly runs: readonly Fall[] }
    }
  >
> = {
  'prism-hollow-a': {
    layers: [
      { name: 'hall', factor: 0.07, width: A_HALL_W, blur: 1.4, ...DRY, paint: paintHall },
      { name: 'falls', factor: 0.16, width: A_FALL_W, blur: 0.5, ...DRY, paint: paintDrownedFalls },
      { name: 'geodes', factor: 0.26, width: A_GEODE_W, blur: 0.35, ...DRY, paint: paintDrownedGeodes },
      { name: 'bridge', factor: 0.34, width: A_BRIDGE_W, blur: 0.25, ...DRY, paint: paintDrownedBridge },
      { name: 'shore', factor: 0.5, width: A_SHORE_W, blur: 0.5, ...DRY, paint: paintDrownedShore },
      { name: 'roof', factor: 0.62, width: A_ROOF_W, blur: 0.7, ...DRY, paint: paintDrownedRoof },
    ],
    light: paintDrownedLight,
    lightOver: 'bridge',
    falls: { over: 'falls', runs: A_FALLS },
  },
  'prism-hollow-b': {
    layers: [
      { name: 'wall', factor: 0.06, width: B_WALL_W, blur: 1.6, ...DRY, paint: paintCrystalWall },
      { name: 'cathedral', factor: 0.18, width: B_GEODE_W, blur: 0.4, ...DRY, paint: paintCathedral },
      { name: 'spires', factor: 0.3, width: B_SPIRE_W, blur: 0.4, ...DRY, paint: paintSpires },
      { name: 'bridge', factor: 0.4, width: B_BRIDGE_W, blur: 0.25, ...DRY, paint: paintHighBridge },
      { name: 'bank', factor: 0.52, width: B_NEAR_W, blur: 0.5, ...DRY, paint: paintCrystalBank },
      { name: 'roof', factor: 0.64, width: B_ROOF_W, blur: 0.7, ...DRY, paint: paintCrystalRoof },
    ],
    light: paintSkylight,
    lightOver: 'spires',
    falls: { over: 'cathedral', runs: B_FALLS },
  },
}
