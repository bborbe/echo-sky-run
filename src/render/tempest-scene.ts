// The night over Tempest Works: what stands in the windows of its halls, and all round on its roofs. A full moon in the
// storm's eye, lit edges of cloud, thin rain, and the works as dark shapes with a warm lamp on every stack.
//
// In a hall the windows are the brightest thing, so the scene is lighter than the wall round them; on a roof it stands
// behind everything, so it stays darker than the tiles. The Echo's glass shines on all of it but moon and foam, and
// there his dark edge holds.

import { TEMPEST_PAINT as P } from './art/palette.ts'
import { VIEW_H } from './camera.ts'
import { HAZE_TOP } from './parallax.ts'
import { blob, poly, rect, ridge, rng, type Ctx, type SceneLayer } from './scene-brush.ts'
import { ballOf, cable, chuteBoxes, collector, paintChuteStreaks, plume, shine, spillway, stack, turbineFan, type Turbine } from './tempest-landmarks.ts'
import { drawStrike, strikeAt } from './tempest-weather.ts'

const SKY_W = 1000
const CLOUD_W = 1100
const FAR_W = 1000
const WORKS_W = 1160
const MASTS_W = 1240
const ROOFS_W = 1120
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

/**
 * The moon hardly moves, and it never sinks with the land when the camera climbs: who goes up comes nearer to it. In
 * 4-1 it stands in the second window of the first hall, and right over the last shaft.
 */
export const MOON = { x: 266, y: 48, r: 26 } as const
export const MOON_LAYER = 'moon'
function paintMoon(c: Ctx): void {
  {
    const { x } = MOON
    shine(c, P.cloudLit, x, MOON.y, 124, 0.75)
    blob(c, P.ray, x, MOON.y, MOON.r)
    c.globalAlpha = 0.5
    for (const [u, v, s] of [[-8, -6, 5], [6, 5, 6.2], [-4, 11, 3.2], [10, -8, 3]] as const) blob(c, P.cloudLit, x + u, MOON.y + v, s, s * 0.85)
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
export const TEMPEST_CHUTES = DAMS.flatMap(([x, y, w, h, n]) => chuteBoxes(x, y, w, h, n))
const STACKS = [[60, 164, 138, 62], [470, 164, 142, 66], [556, 164, 104, 50], [1000, 164, 136, 62], [1080, 164, 98, 48]] as const
export const TEMPEST_TURBINES: readonly Turbine[] = STACKS.map(([x, base, h, w]) => ({ x, y: base - h * 0.4, r: w * 0.23 }))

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
export const TEMPEST_BALLS = MASTS.map(([x, h, s]) => ({ x, y: ballOf(MAST_BASE, h, s) }))

function paintMasts(c: Ctx): void {
  for (let i = 0; i < MASTS.length; i++) {
    const [x, h, s] = MASTS[i]
    const [nx, nh, ns] = MASTS[(i + 1) % MASTS.length]
    const to = nx > x ? nx : nx + MASTS_W
    for (const lift of [0, 6]) cable(c, P.stackShade, x, MAST_BASE - h + lift * s, to, MAST_BASE - nh + lift * ns, 13 + (to - x) * 0.03)
  }
  for (const [x, h, s] of MASTS) collector(c, P, x, MAST_BASE, h, s)
}

/** The roof strip: only a level that stands outside has it. */
export const ROOF_LAYER = 'roofs'
/** The other roofs of the works, close by: tiled fronts with lit windows, saw-tooth glass, a tank, chimneys. */
function paintRoofs(c: Ctx): void {
  const front = (x: number, top: number, w: number, windows: number): void => {
    rect(c, P.stackDeep, x, top, w, VIEW_H - top)
    rect(c, P.stackShade, x, top, 3, VIEW_H - top)
    rect(c, P.stack, x - 2, top - 3, w + 4, 4)
    rect(c, P.stackLit, x - 2, top - 3, w + 4, 1)
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < windows; i++) {
        const wx = x + ((i + 0.5) * w) / windows - 3.5
        const lit = (i * 7 + row * 5 + Math.round(x)) % 4 !== 0
        rect(c, P.frameDark, wx - 1, top + 9 + row * 20, 9, 13)
        rect(c, lit ? P.lampLit : P.stackShade, wx, top + 10 + row * 20, 7, 11)
        if (lit) rect(c, P.lamp, wx, top + 17 + row * 20, 7, 4)
        rect(c, P.frameDark, wx + 3, top + 10 + row * 20, 1, 11)
      }
    }
  }
  const saw = (x: number, top: number, n: number): void => {
    for (let i = 0; i < n; i++) {
      const u = x + i * 34
      poly(c, P.stackDeep, [u, top + 24], [u + 9, top], [u + 34, top + 24])
      poly(c, P.waterDeep, [u + 1.5, top + 22], [u + 9, top + 2.5], [u + 11, top + 4.5], [u + 5, top + 22])
      rect(c, P.stackLit, u + 8.4, top, 1.2, 2)
    }
    rect(c, P.stackDeep, x, top + 24, n * 34, VIEW_H - top)
    rect(c, P.stackShade, x, top + 24, n * 34, 2)
  }
  const chimney = (x: number, top: number, h: number): void => {
    rect(c, P.stackDeep, x, top, 9, h)
    rect(c, P.stackShade, x, top, 2.4, h)
    rect(c, P.stack, x - 1.4, top - 2, 11.8, 3)
    plume(c, P.cloudDark, x + 4, top - 1, 0.55, Math.round(x))
  }
  chimney(66, 88, 40)
  front(20, 122, 92, 6)
  saw(150, 124, 4)
  chimney(392, 84, 60)
  front(330, 112, 74, 5)
  front(408, 130, 88, 6)
  // A water tank on legs.
  for (const u of [540, 562]) rect(c, P.stackDeep, u, 118, 2.4, 50)
  rect(c, P.stackDeep, 534, 96, 36, 24)
  rect(c, P.stackShade, 534, 96, 8, 24)
  poly(c, P.stack, [531, 96], [552, 84], [573, 96])
  saw(612, 128, 5)
  chimney(846, 90, 50)
  front(806, 118, 96, 7)
  front(930, 132, 120, 8)
}

/** Drops of rain on a strip, and the frames one takes to fall past the view. */
const DROPS = 150
/** Thin rain, slanting with the wind: pale and faint, so it never passes for the air's arrows. */
function drawRain(c: Ctx, width: number, frames: number): void {
  // Frame 0 is what reduced motion shows: no drop hangs in the air there.
  if (frames === 0) return
  const r = rng(77)
  c.save()
  c.strokeStyle = P.cloudPale
  c.lineWidth = 0.6
  c.globalAlpha = 0.34
  c.beginPath()
  for (let i = 0; i < DROPS; i++) {
    const speed = 3.6 + r() * 1.6
    const y = ((r() * 300 + frames * speed) % 300) - 60
    const x = r() * width - y * 0.2
    c.moveTo(x, y)
    c.lineTo(x - 1.8, y + 9)
  }
  c.stroke()
  c.restore()
}

/** Moonlight lying in the haze over the water. */
export function paintTempestLight(c: Ctx, viewW: number): void {
  shine(c, P.water, viewW * 0.6, 158, viewW * 0.55, 0.4, 26)
  shine(c, P.cloudPale, viewW * 0.25, 150, viewW * 0.4, 0.3, 22)
}

/** The night's strips, far to near. The last one is for the roofs alone (`TempestKit.setting`). */
export const TEMPEST_LAYERS: readonly SceneLayer[] = [
  { name: MOON_LAYER, factor: 0.026, width: SKY_W, blur: 0.5, ...DRY, paint: paintMoon },
  { name: 'clouds', factor: 0.05, width: CLOUD_W, blur: 0.9, ...DRY, drift: 0.03, paint: paintClouds },
  { name: 'far', factor: 0.1, width: FAR_W, blur: 0.8, ...DRY, paint: paintFar },
  { name: 'works', factor: 0.2, width: WORKS_W, blur: 0.3, ...DRY, paint: paintWorks },
  { name: 'masts', factor: 0.32, width: MASTS_W, blur: 0.2, ...DRY, paint: paintMasts },
  { name: ROOF_LAYER, factor: 0.46, width: ROOFS_W, blur: 0.3, ...DRY, paint: paintRoofs },
]

const FAN_TURN_F = 540
/** What moves on the strips by itself, in the strip's own pixels: fans, the warning lamps, rain, lightning. */
export function drawTempestLive(c: Ctx, layer: string, frames: number): void {
  if (layer === 'works') {
    for (const [i, t] of TEMPEST_TURBINES.entries()) {
      turbineFan(c, P, t, (frames / FAN_TURN_F) * Math.PI * 2)
      const [x, base, h] = STACKS[i]
      const beat = 0.65 + 0.35 * Math.sin(frames / 40 + i * 1.7)
      shine(c, P.lamp, x, base - h - 6, 15, 0.8 * beat)
      blob(c, P.lampLit, x, base - h - 5, 1.9)
    }
  }
  if (layer !== 'masts') return
  drawRain(c, MASTS_W, frames)
  const strike = strikeAt(frames)
  if (strike === null) return
  const ball = TEMPEST_BALLS[strike.n % TEMPEST_BALLS.length]
  shine(c, P.bolt, ball.x, ball.y, 46, 0.5 * strike.glow)
  drawStrike(c, strike, ball.x, ball.y, 0, P.bolt, P.water)
}

export function paintTempestChute(c: Ctx, chute: { x: number; top: number; bottom: number; w: number }): void {
  paintChuteStreaks(c, P, chute)
}
