// Tempest Works by night, "Night Shift": what stands in the windows of the hall. A full moon in the storm's eye, lit
// edges of cloud, and the works outside as dark shapes with a warm lamp on every stack.
//
// The windows are the brightest thing in the hall, so the scene is lighter than the wall round it, and still dark
// enough for the Echo's glass to shine on it.

import { NIGHT_PAINT as P } from './art/palette.ts'
import { VIEW_H } from './camera.ts'
import { HAZE_TOP } from './parallax.ts'
import { blob, rect, ridge, rng, type Ctx, type SceneLayer } from './scene-brush.ts'
import { ballOf, cable, chuteBoxes, collector, paintChuteStreaks, plume, shine, spillway, stack, turbineFan, type Turbine } from './tempest-landmarks.ts'
import { drawStrike, strikeAt } from './tempest-weather.ts'

const SKY_W = 1200
const CLOUD_W = 1100
const FAR_W = 1000
const WORKS_W = 1160
const MASTS_W = 1240
const DRY = { fadeFrom: HAZE_TOP - 24, fadeTo: HAZE_TOP } as const

/** Rows of cloud whose upper edges catch the moon. */
function clouds(c: Ctx, width: number, seed: number, rows: readonly (readonly [y: number, size: number, n: number])[]): void {
  const r = rng(seed)
  for (const [y, size, n] of rows) {
    const puffs = Array.from({ length: n }, (_, i) => ({ x: ((i + 0.8 * r()) / n) * width, y: y + (r() - 0.5) * size * 0.7, r: size * (0.7 + 0.7 * r()) }))
    for (const p of puffs) blob(c, P.cloudLit, p.x, p.y - 1.8, p.r * 1.7, p.r * 0.72)
    for (const p of puffs) blob(c, P.cloudPale, p.x, p.y, p.r * 1.68, p.r * 0.72)
    for (const p of puffs) blob(c, P.cloudMid, p.x + 1, p.y + size * 0.2, p.r * 1.62, p.r * 0.7)
    for (const p of puffs) blob(c, P.cloudDark, p.x + 2, p.y + size * 0.52, p.r * 1.6, p.r * 0.7)
  }
}

/** The moon hardly moves, so it stands in the same window for a whole hall. */
export const MOON = { x: 264, y: 50, r: 23 } as const
function paintMoon(c: Ctx): void {
  for (const x of [MOON.x, MOON.x + SKY_W / 2]) {
    shine(c, P.cloudLit, x, MOON.y, 118, 0.7)
    blob(c, P.ray, x, MOON.y, MOON.r)
    c.globalAlpha = 0.5
    for (const [u, v, s] of [[-7, -5, 4.4], [5, 4, 5.4], [-3, 9, 2.8], [9, -7, 2.6]] as const) blob(c, P.cloudLit, x + u, MOON.y + v, s, s * 0.85)
    c.globalAlpha = 1
  }
}

function paintClouds(c: Ctx): void {
  clouds(c, CLOUD_W, 14, [[4, 19, 24], [104, 11, 15], [124, 15, 17]])
}

function paintFar(c: Ctx): void {
  for (const [x, h, w] of [[70, 84, 36], [122, 64, 28], [430, 90, 40], [486, 66, 30], [806, 86, 38], [856, 62, 28]] as const) stack(c, P, x, 164, h, w, true)
  for (const [x, h, s] of [[236, 76, 0.55], [330, 60, 0.45], [640, 78, 0.55], [720, 62, 0.45]] as const) collector(c, P, x, 164, h, s, true)
  c.fillStyle = P.farShade
  const land = ridge(FAR_W, 156, [2, 4, 1], [5, 2, 0.3])
  c.beginPath()
  c.moveTo(0, VIEW_H)
  for (let x = 0; x <= FAR_W; x += 4) c.lineTo(x, land(x))
  c.lineTo(FAR_W, VIEW_H)
  c.closePath()
  c.fill()
}

const DAMS = [[178, 92, 160, 70, 5], [742, 96, 140, 66, 4]] as const
export const NIGHT_CHUTES = DAMS.flatMap(([x, y, w, h, n]) => chuteBoxes(x, y, w, h, n))
const STACKS = [[60, 164, 138, 62], [470, 164, 142, 66], [556, 164, 104, 50], [1000, 164, 136, 62], [1080, 164, 98, 48]] as const
export const NIGHT_TURBINES: readonly Turbine[] = STACKS.map(([x, base, h, w]) => ({ x, y: base - h * 0.4, r: w * 0.23 }))

function paintWorks(c: Ctx): void {
  for (const [x, y, w, h, n] of DAMS) spillway(c, P, x, y, w, h, n)
  STACKS.forEach(([x, base, h, w], i) => {
    plume(c, P.cloudMid, x, base - h, w / 60, i * 7 + 2)
    stack(c, P, x, base, h, w)
    // Lit windows, two by two, up its side.
    for (let k = 0; k < 4; k++) for (const u of [-5, 2]) rect(c, P.lampLit, x + u, base - h * (0.58 + k * 0.055), 2.6, 3.4)
  })
  rect(c, P.waterDeep, 0, 162, WORKS_W, VIEW_H - 162)
}

const MASTS = [[384, 116, 0.9], [648, 106, 0.8], [936, 122, 0.95], [1150, 108, 0.85]] as const
const MAST_BASE = 176
export const NIGHT_BALLS = MASTS.map(([x, h, s]) => ({ x, y: ballOf(MAST_BASE, h, s) }))

function paintMasts(c: Ctx): void {
  for (let i = 0; i < MASTS.length; i++) {
    const [x, h, s] = MASTS[i]
    const [nx, nh, ns] = MASTS[(i + 1) % MASTS.length]
    const to = nx > x ? nx : nx + MASTS_W
    for (const lift of [0, 6]) cable(c, P.stackShade, x, MAST_BASE - h + lift * s, to, MAST_BASE - nh + lift * ns, 13 + (to - x) * 0.03)
  }
  for (const [x, h, s] of MASTS) collector(c, P, x, MAST_BASE, h, s)
}

/** Moonlight lying in the haze over the water. */
export function paintNightLight(c: Ctx, viewW: number): void {
  shine(c, P.water, viewW * 0.6, 158, viewW * 0.55, 0.4, 26)
  shine(c, P.cloudPale, viewW * 0.25, 150, viewW * 0.4, 0.3, 22)
}

/** The night's strips, far to near. */
export const NIGHT_LAYERS: readonly SceneLayer[] = [
  { name: 'moon', factor: 0.02, width: SKY_W, blur: 0.5, ...DRY, paint: paintMoon },
  { name: 'clouds', factor: 0.05, width: CLOUD_W, blur: 0.9, ...DRY, drift: 0.03, paint: paintClouds },
  { name: 'far', factor: 0.1, width: FAR_W, blur: 0.8, ...DRY, paint: paintFar },
  { name: 'works', factor: 0.2, width: WORKS_W, blur: 0.3, ...DRY, paint: paintWorks },
  { name: 'masts', factor: 0.32, width: MASTS_W, blur: 0.2, ...DRY, paint: paintMasts },
]

const FAN_TURN_F = 540
/** What moves on the strips by itself, in the strip's own pixels: fans, the warning lamps, lightning. */
export function drawNightLive(c: Ctx, layer: string, frames: number): void {
  if (layer === 'works') {
    for (const [i, t] of NIGHT_TURBINES.entries()) {
      turbineFan(c, P, t, (frames / FAN_TURN_F) * Math.PI * 2)
      const [x, base, h] = STACKS[i]
      const beat = 0.65 + 0.35 * Math.sin(frames / 40 + i * 1.7)
      shine(c, P.lamp, x, base - h - 6, 15, 0.8 * beat)
      blob(c, P.lampLit, x, base - h - 5, 1.9)
    }
  }
  if (layer !== 'masts') return
  const strike = strikeAt(frames)
  if (strike === null) return
  const ball = NIGHT_BALLS[strike.n % NIGHT_BALLS.length]
  shine(c, P.bolt, ball.x, ball.y, 46, 0.5 * strike.glow)
  drawStrike(c, strike, ball.x, ball.y, 0, P.bolt, P.water)
}

export function paintNightChute(c: Ctx, chute: { x: number; top: number; bottom: number; w: number }): void {
  paintChuteStreaks(c, P, chute)
}
