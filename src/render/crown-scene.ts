// The sky over the Crown of Hours: always five minutes before sunset. The sun stands on the horizon and never goes down;
// it is the middle of half a dial, whose one hand does not move. Clouds drift and the light breathes, nothing else.
//
// The Echo is pale glass, so nothing behind the play height is as pale as he is: the clouds there are a warm middle tone,
// and only thin rims, the sun and the sky's own light are brighter. There is no blue in any of it.

import { CROWN_PAINT as P } from './art/palette.ts'
import { VIEW_H } from './camera.ts'
import { PALACE_W, paintPalace } from './crown-palace.ts'
import { HAZE_TOP } from './parallax.ts'
import { blob, poly, rect, rng, shade, type Ctx, type SceneLayer } from './scene-brush.ts'
import { shine } from './tempest-landmarks.ts'

const SUN_W = 1200
const BAR_W = 900
const ISLE_W = 1100
const SEA_W = 1000
const NEAR_W = 1300
const DEEP_W = 1100
/** The screen row where the dusk under the clouds begins. */
const DEEP_Y = 162
const DRY = { fadeFrom: HAZE_TOP - 22, fadeTo: HAZE_TOP } as const

/** The sun hardly moves over a whole level: 200 tiles carry it 64 px across the view. */
export const CROWN_SUN = { x: 252, y: 126, r: 33 } as const
/** The half dial round it: its outer reach, and how wide its band is. */
export const DIAL = { r: 108, band: 19 } as const

const at = (angle: number, r: number): readonly [number, number] => [CROWN_SUN.x + Math.sin(angle) * r, CROWN_SUN.y - Math.cos(angle) * r]
function arc(c: Ctx, colour: string, w: number, r: number): void {
  c.strokeStyle = colour
  c.lineWidth = w
  c.beginPath()
  c.arc(CROWN_SUN.x, CROWN_SUN.y, r, Math.PI * 0.92, Math.PI * 2.08)
  c.stroke()
}

function paintSun(c: Ctx): void {
  const { x, y, r } = CROWN_SUN
  shine(c, P.sun, x, y, 150, 0.85)
  // The band, lit from its middle, with a dark line on both sides.
  const middle = DIAL.r - DIAL.band / 2
  arc(c, P.dialMark, DIAL.band + 2.4, middle)
  arc(c, P.dialShade, DIAL.band, middle)
  arc(c, P.dial, DIAL.band - 5, middle)
  arc(c, P.dialLit, 1.8, DIAL.r - 1.6)
  arc(c, P.dialLit, 1.2, DIAL.r - DIAL.band + 1.2)
  for (let m = -30; m <= 30; m++) {
    const a = (m / 30) * Math.PI
    if (Math.abs(a) > Math.PI * 0.56) continue
    const hour = m % 5 === 0
    c.strokeStyle = P.dialMark
    c.lineWidth = hour ? 4 : 1
    c.beginPath()
    c.moveTo(...at(a, DIAL.r - (hour ? 4.6 : 5)))
    c.lineTo(...at(a, DIAL.r - (hour ? 14 : 8.4)))
    c.stroke()
  }
  // The hand stands five minutes before the full hour.
  const a = -Math.PI / 6
  const side = (r0: number, w: number): readonly [number, number] => [at(a, r0)[0] + Math.cos(a) * w, at(a, r0)[1] + Math.sin(a) * w]
  poly(c, P.hand, side(r, -1.4), side(58, -1.6), side(66, -5), side(84, 0), side(66, 5), side(58, 1.6), side(r, 1.4))
  blob(c, P.sun, x, y, r)
  blob(c, P.sunCore, x, y, r - 4)
}

/** Long thin bars of evening cloud, high up. */
function paintBars(c: Ctx): void {
  const r = rng(8)
  for (let i = 0; i < 30; i++) {
    const x = r() * BAR_W
    const y = 14 + r() * 84
    const w = 18 + r() * 40
    c.globalAlpha = 0.5
    blob(c, P.barShade, x + 3, y + 1.6, w, 1.5)
    c.globalAlpha = 0.7
    blob(c, P.barLit, x, y, w, 1.3)
  }
  c.globalAlpha = 1
}

/** A bank of cloud, row over row: a thin bright rim, a lit shoulder, and a body that is a calm middle tone. */
export function bank(c: Ctx, width: number, seed: number, rows: readonly (readonly [y: number, size: number, n: number])[], tones: readonly [string, string, string, string]): void {
  const r = rng(seed)
  const [rim, lit, body, shade] = tones
  for (const [y, size, n] of rows) {
    const puffs = Array.from({ length: n }, (_, i) => ({ x: ((i + 0.8 * r()) / n) * width, y: y + (r() - 0.5) * size * 0.8, r: size * (0.65 + 0.7 * r()) }))
    for (const p of puffs) blob(c, rim, p.x, p.y - 0.9, p.r * 1.5, p.r * 0.86)
    for (const p of puffs) blob(c, lit, p.x + 0.8, p.y + 0.6, p.r * 1.48, p.r * 0.85)
    for (const p of puffs) blob(c, body, p.x + 2, p.y + size * 0.26, p.r * 1.42, p.r * 0.84)
    for (const p of puffs) blob(c, shade, p.x + 3, p.y + size * 0.62, p.r * 1.36, p.r * 0.8)
    rect(c, shade, 0, y + size * 0.6, width, VIEW_H - y)
  }
}

function paintSea(c: Ctx): void {
  bank(c, SEA_W, 31, [[127, 10, 34], [134, 12, 30], [144, 14, 26]], [P.cloudRim, P.cloudLit, P.cloud, P.cloudShade])
}
function paintNear(c: Ctx): void {
  bank(c, NEAR_W, 12, [[152, 14, 32], [164, 15, 30]], [P.cloudLit, P.cloud, P.cloudShade, P.cloudDeep])
}

/** Below the clouds: more of them, row under row, smaller and darker, down into the dusk. It is what a pit shows. */
function paintDeep(c: Ctx): void {
  c.fillStyle = shade(c, 0, DEEP_Y, 0, VIEW_H, P.cloudDeep, P.deep, P.deeper, P.deepest)
  c.fillRect(0, DEEP_Y, DEEP_W, VIEW_H - DEEP_Y)
  const r = rng(77)
  for (const [y, size, n, rim, body] of [[176, 10, 40, P.cloudShade, P.deepLit], [190, 8, 46, P.deepLit, P.deep], [203, 6.4, 54, P.deep, P.deeper], [214, 5, 60, P.deeper, P.deepest]] as const) {
    const puffs = Array.from({ length: n }, (_, i) => ({ x: ((i + 0.8 * r()) / n) * DEEP_W, y: y + (r() - 0.5) * size * 0.7, r: size * (0.65 + 0.7 * r()) }))
    for (const p of puffs) blob(c, rim, p.x, p.y - 0.8, p.r * 1.7, p.r * 0.8)
    for (const p of puffs) blob(c, body, p.x + 1.4, p.y + 0.8, p.r * 1.66, p.r * 0.8)
    c.fillStyle = shade(c, 0, y, 0, y + 14, body, `${body}00`)
    c.fillRect(0, y, DEEP_W, 14)
  }
}

type Sort = 'bare' | 'mill' | 'light' | 'crystal' | 'works'
const TOPS: Readonly<Record<Sort, string>> = { bare: P.isleLit, mill: P.meadow, light: P.shore, crystal: P.crystal, works: P.worksLit }
/** A far island: a flat top, rock that ends in a point, and on four of them a piece of a world Pip has come through. */
function isle(c: Ctx, sort: Sort, x: number, y: number, w: number): void {
  const s = w / 24
  const p = (u: number, v: number): readonly [number, number] => [x + u * s, y - v * s]
  const box = (ink: string, u: number, v: number, wide: number, high: number): void => rect(c, ink, x + u * s, y - v * s, wide * s, high * s)
  poly(c, P.isle, p(-24, 0), p(24, 0), p(18, -5), p(13, -9), p(5, -12), p(-1, -21), p(-7, -13), p(-14, -10), p(-19, -5))
  poly(c, P.isleShade, p(3, 0), p(24, 0), p(18, -5), p(13, -9), p(5, -12), p(-1, -21), p(1, -9))
  if (sort === 'mill') {
    poly(c, P.wall, p(-5, 0), p(-3.4, 15), p(3.4, 15), p(5, 0))
    poly(c, P.shore, p(1, 0), p(0.8, 15), p(3.4, 15), p(5, 0))
    poly(c, P.isleShade, p(-4.4, 15), p(0, 20), p(4.4, 15))
    for (let i = 0; i < 4; i++) {
      const a = 0.5 + (i * Math.PI) / 2
      const [u, v] = [Math.cos(a), Math.sin(a)]
      poly(c, P.sail, p(u * 2, 14 + v * 2), p(u * 14 - v * 1.8, 14 + v * 14 + u * 1.8), p(u * 14 + v * 1.8, 14 + v * 14 - u * 1.8))
    }
  } else if (sort === 'light') {
    poly(c, P.wall, p(-3.6, 0), p(-2.4, 19), p(2.4, 19), p(3.6, 0))
    for (const v of [6, 14]) box(P.sail, -3, v, 6, 3)
    box(P.lamp, -2.2, 23, 4.4, 4)
    poly(c, P.isleShade, p(-3.4, 23), p(0, 27), p(3.4, 23))
  } else if (sort === 'crystal') {
    for (const [u, v, half] of [[-9, 11, 3], [8, 13, 3], [0, 21, 4]] as const) {
      poly(c, P.crystal, p(u - half, 0), p(u - half, v * 0.7), p(u, v), p(u + half, v * 0.7), p(u + half, 0))
      poly(c, P.crystalLit, p(u - half, 0), p(u - half, v * 0.7), p(u, v), p(u, 0))
    }
  } else if (sort === 'works') {
    for (const [u, v, half] of [[-9, 13, 4.4], [5, 21, 5]] as const) {
      poly(c, P.works, p(u - half, 0), p(u - half * 0.6, v), p(u + half * 0.6, v), p(u + half, 0))
      poly(c, P.worksLit, p(u - half, 0), p(u - half * 0.6, v), p(u - half * 0.1, v), p(u - half * 0.3, 0))
      box(P.lamp, u - 0.6, v * 0.6, 2, 2.6)
    }
    for (const [u, v, r] of [[7, 25, 3], [12, 28, 4], [19, 30, 3]] as const) blob(c, P.barShade, ...p(u, v), r * s)
  }
  box(TOPS[sort], -24.6, 1, 49.2, 2)
}
const ISLES: readonly (readonly [Sort, number, number, number])[] = [
  ['mill', 74, 60, 24], ['bare', 156, 36, 12], ['light', 418, 66, 22], ['bare', 492, 100, 15], ['crystal', 640, 48, 22], ['bare', 728, 92, 13], ['works', 880, 62, 24], ['bare', 976, 104, 16], ['bare', 1040, 34, 12],
]
function paintIsles(c: Ctx): void {
  for (const [sort, x, y, w] of ISLES) isle(c, sort, x, y, w)
}

/** Sunlight lying in the haze. */
export function paintCrownLight(c: Ctx, viewW: number): void {
  shine(c, P.sun, viewW * 0.55, 146, viewW * 0.6, 0.35, 24)
}

/** The kit's strips, far to near. */
export const CROWN_LAYERS: readonly SceneLayer[] = [
  { name: 'sun', factor: 0.02, width: SUN_W, blur: 0.5, fixed: true, ...DRY, paint: paintSun },
  { name: 'clouds', factor: 0.05, width: BAR_W, blur: 0.8, ...DRY, drift: 0.02, paint: paintBars },
  { name: 'isles', factor: 0.09, width: ISLE_W, blur: 0.6, ...DRY, paint: paintIsles },
  { name: 'sea', factor: 0.13, width: SEA_W, blur: 0.5, ...DRY, drift: 0.015, paint: paintSea },
  { name: 'palace', factor: 0.28, width: PALACE_W, blur: 0.35, ...DRY, paint: paintPalace },
  { name: 'deep', factor: 0.36, width: DEEP_W, blur: 0.4, fadeFrom: VIEW_H, fadeTo: VIEW_H + 1, paint: paintDeep },
  { name: 'near', factor: 0.42, width: NEAR_W, blur: 0.4, ...DRY, drift: 0.02, paint: paintNear },
]

/** The sun's rays, wide and faint, each breathing at its own pace. Frame 0 is what reduced motion shows. */
export function drawCrownLive(c: Ctx, layer: string, frames: number): void {
  if (layer !== 'sun') return
  c.save()
  c.fillStyle = P.ray
  for (let i = -5; i <= 5; i++) {
    const a = (i / 5.4) * Math.PI * 0.5
    c.globalAlpha = 0.13 + 0.05 * Math.sin(frames / 90 + i * 1.9)
    c.beginPath()
    c.moveTo(...at(a - 0.03, DIAL.r + 3))
    c.lineTo(...at(a - 0.055, 300))
    c.lineTo(...at(a + 0.055, 300))
    c.lineTo(...at(a + 0.03, DIAL.r + 3))
    c.closePath()
    c.fill()
  }
  c.restore()
}
