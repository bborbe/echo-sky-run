// Tempest Works by day, "Storm Break": the works stand outside in a wide flooded valley. A heavy ceiling of cloud
// is breaking up and the first light falls through the hole on turbine stacks, collectors and the white spillway.
//
// Far things are pale and soft and the play layer is dark-edged, as in every daylit kit. Nothing but the flood's
// open water is painted below HAZE_TOP, so a gap in the floor shows only water, as in the harbour.

import { STORM_PAINT as P } from './art/palette.ts'
import { VIEW_H } from './camera.ts'
import { HAZE_TOP } from './parallax.ts'
import { blob, cumulus, poly, rect, ridge, rng, shade, type Ctx, type SceneLayer } from './scene-brush.ts'
import { ballOf, cable, chuteBoxes, collector, paintChuteStreaks, plume, shine, spillway, stack, turbineFan, type Turbine } from './tempest-landmarks.ts'
import { drawStrike, strikeAt } from './tempest-weather.ts'

/** The hole in the clouds the light comes through, as a share of the view's width and a screen row. */
export const STORM_SUN = { x: 0.66, y: 62 } as const

const CEILING_W = 1100
const HEADS_W = 1000
const FAR_W = 1060
const WORKS_W = 1240
const MASTS_W = 1320
const BANK_W = 1000
const DRY = { fadeFrom: HAZE_TOP - 26, fadeTo: HAZE_TOP } as const

/** The storm's ceiling: rolls of cloud, darkest at the top, each one's underside lit from the valley. */
function paintCeiling(c: Ctx): void {
  // It hangs low in places and draws back in others.
  const low = ridge(CEILING_W, 26, [2, 13, 2.4], [5, 6, 0.7])
  const r = rng(9)
  for (const [tone, drop, size] of [[P.cloudPale, 15, 15], [P.cloudMid, 9, 17], [P.cloudDark, 1, 19], [P.cloudDeep, -9, 21]] as const) {
    for (let i = 0; i < 46; i++) {
      const x = ((i + r() * 0.8) / 46) * CEILING_W
      blob(c, tone, x, low(x) + drop - size * 0.6 + (r() - 0.5) * 7, size * (1.2 + 0.9 * r()), size * (0.6 + 0.3 * r()))
    }
  }
  rect(c, P.cloudDeep, 0, -10, CEILING_W, 16)
}

/** Thunderheads on the horizon, their crowns in the light. */
function paintHeads(c: Ctx): void {
  const head = (x: number, y: number, s: number, seed: number): void => {
    cumulus(c, x + 14 * s, y - 44 * s, 0.8 * s, seed + 2, P.cloudPale, P.cloudLit)
    cumulus(c, x - 6 * s, y - 24 * s, 1.15 * s, seed + 1, P.cloudPale, P.cloudLit)
    cumulus(c, x, y, 1.6 * s, seed, P.cloudMid, P.cloudPale)
  }
  head(96, 142, 0.78, 3)
  head(360, 146, 0.6, 11)
  head(560, 144, 0.95, 21)
  head(812, 146, 0.7, 34)
}

function paintFar(c: Ctx): void {
  for (const [x, h, w] of [[60, 74, 34], [104, 58, 28], [452, 82, 38], [500, 62, 30], [540, 50, 26], [866, 78, 36], [912, 60, 30]] as const) stack(c, P, x, 158, h, w, true)
  for (const [x, h, s] of [[218, 62, 0.5], [286, 52, 0.42], [680, 66, 0.52], [752, 54, 0.44]] as const) collector(c, P, x, 158, h, s, true)
  const land = ridge(FAR_W, 154, [2, 4, 1], [5, 2, 0.3])
  c.fillStyle = P.farShade
  c.beginPath()
  c.moveTo(0, VIEW_H)
  for (let x = 0; x <= FAR_W; x += 4) c.lineTo(x, land(x))
  c.lineTo(FAR_W, VIEW_H)
  c.closePath()
  c.fill()
}

/** The spillway's place on its strip: its crest's left end, its row, its width and height, and its chutes. */
const DAMS = [[196, 98, 150, 62, 5], [812, 104, 120, 56, 4]] as const
export const STORM_CHUTES = DAMS.flatMap(([x, y, w, h, n]) => chuteBoxes(x, y, w, h, n))

const WORKS_STACKS = [[70, 160, 126, 58], [500, 160, 132, 62], [574, 160, 98, 48], [1056, 160, 128, 60], [1128, 160, 92, 46]] as const
export const STORM_TURBINES: readonly Turbine[] = WORKS_STACKS.map(([x, base, h, w]) => ({ x, y: base - h * 0.4, r: w * 0.23 }))

function paintWorks(c: Ctx): void {
  for (const [x, y, w, h, n] of DAMS) spillway(c, P, x, y, w, h, n)
  WORKS_STACKS.forEach(([x, base, h, w], i) => {
    plume(c, P.cloudLit, x, base - h, w / 60, i * 7 + 2)
    stack(c, P, x, base, h, w)
  })
  for (const [x, , w] of DAMS) shine(c, P.waterLit, x + w / 2, 162, w * 0.7, 0.9, 9)
}

/** The flooded valley: open water down to the bottom of the view, the one thing a gap in the floor shows. */
const FLOOD_Y = 153
function paintFlood(c: Ctx): void {
  c.fillStyle = shade(c, 0, FLOOD_Y, 0, VIEW_H, P.water, P.waterDeep, P.stackShade)
  c.fillRect(0, FLOOD_Y, WORKS_W, VIEW_H - FLOOD_Y)
  const r = rng(4)
  for (let i = 0; i < 300; i++) {
    const t = r()
    const y = FLOOD_Y + 2 + t * t * (VIEW_H - FLOOD_Y)
    c.globalAlpha = 0.25 + 0.4 * r()
    blob(c, r() > 0.4 ? P.waterLit : P.stack, r() * WORKS_W, y, 4 + t * 20 * (0.4 + r()), 0.4 + t * 0.7)
  }
  c.globalAlpha = 1
}

/** The collectors of the middle distance: x, height, size. */
const MASTS = [[390, 104, 0.9], [676, 96, 0.8], [760, 112, 0.95], [1218, 100, 0.85]] as const
const MAST_BASE = 170
export const STORM_BALLS = MASTS.map(([x, h, s]) => ({ x, y: ballOf(MAST_BASE, h, s) }))

function paintMasts(c: Ctx): void {
  for (let i = 0; i < MASTS.length; i++) {
    const [x, h, s] = MASTS[i]
    const [nx, nh, ns] = MASTS[(i + 1) % MASTS.length]
    const to = nx > x ? nx : nx + MASTS_W
    for (const lift of [0, 6]) cable(c, P.stackShade, x, MAST_BASE - h + lift * s, to, MAST_BASE - nh + lift * ns, 13 + (to - x) * 0.03)
  }
  for (const [x, h, s] of MASTS) collector(c, P, x, MAST_BASE, h, s)
}

/** The near bank: a quay wall of the works with a pipeline along it. */
function paintBank(c: Ctx): void {
  const top = ridge(BANK_W, 164, [3, 3, 0.4], [7, 1.4, 2])
  c.fillStyle = P.stackShade
  c.beginPath()
  c.moveTo(0, VIEW_H)
  for (let x = 0; x <= BANK_W; x += 4) c.lineTo(x, top(x))
  c.lineTo(BANK_W, VIEW_H)
  c.closePath()
  c.fill()
  for (let x = 20; x < BANK_W; x += 62) {
    rect(c, P.stackDeep, x, 152, 3, 18)
    rect(c, P.stack, x, 152, 1, 18)
  }
  rect(c, P.stackDeep, 0, 149, BANK_W, 7)
  rect(c, P.stack, 0, 149, BANK_W, 4)
  rect(c, P.stackLit, 0, 149.6, BANK_W, 1.2)
  for (let x = 51; x < BANK_W; x += 62) {
    rect(c, P.stackDeep, x, 147.6, 4, 9.8)
    rect(c, P.stackLit, x, 147.6, 1.2, 9.8)
  }
}

/** The light through the hole: a fan of beams down into the valley. Laid on once the thunderheads stand. */
export function paintStormLight(c: Ctx, viewW: number): void {
  const x = viewW * STORM_SUN.x
  const { y } = STORM_SUN
  shine(c, P.ray, x, y, 74, 0.95)
  shine(c, P.ray, x, y + 6, 150, 0.5, 90)
  for (const [lean, wide, alpha] of [[-1.25, 26, 0.3], [-0.72, 34, 0.42], [-0.18, 22, 0.34], [0.3, 40, 0.44], [0.86, 26, 0.3]] as const) {
    const g = c.createLinearGradient(0, y, 0, HAZE_TOP)
    const n = parseInt(P.ray.slice(1), 16)
    const at = (a: number): string => `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
    g.addColorStop(0, at(alpha))
    g.addColorStop(1, at(0))
    const far = HAZE_TOP - y
    poly(c, g, [x - 5 + lean * 4, y], [x + 5 + lean * 4, y], [x + lean * far + wide, HAZE_TOP], [x + lean * far - wide, HAZE_TOP])
  }
}

/** The day's strips, far to near. */
export const STORM_LAYERS: readonly SceneLayer[] = [
  { name: 'heads', factor: 0.03, width: HEADS_W, blur: 0.8, ...DRY, paint: paintHeads },
  { name: 'clouds', factor: 0.05, width: CEILING_W, blur: 1.2, ...DRY, drift: 0.02, paint: paintCeiling },
  { name: 'far', factor: 0.1, width: FAR_W, blur: 0.8, ...DRY, paint: paintFar },
  { name: 'flood', factor: 0.16, width: WORKS_W, blur: 0.5, fadeFrom: VIEW_H, fadeTo: VIEW_H + 1, paint: paintFlood },
  { name: 'works', factor: 0.2, width: WORKS_W, blur: 0.3, ...DRY, paint: paintWorks },
  { name: 'masts', factor: 0.32, width: MASTS_W, blur: 0.2, ...DRY, paint: paintMasts },
  { name: 'bank', factor: 0.48, width: BANK_W, blur: 0.4, ...DRY, paint: paintBank },
]

/** Frames of one turn of a stack's fan. */
const FAN_TURN_F = 540
/** What moves on the strips by itself, in the strip's own pixels. */
export function drawStormLive(c: Ctx, layer: string, frames: number): void {
  if (layer === 'works') for (const t of STORM_TURBINES) turbineFan(c, P, t, (frames / FAN_TURN_F) * Math.PI * 2)
  if (layer !== 'masts') return
  const strike = strikeAt(frames)
  if (strike === null) return
  const ball = STORM_BALLS[strike.n % STORM_BALLS.length]
  shine(c, P.bolt, ball.x, ball.y, 40, 0.5 * strike.glow)
  drawStrike(c, strike, ball.x, ball.y, 4, P.bolt, P.cloudLit)
}
export function paintStormChute(c: Ctx, chute: { x: number; top: number; bottom: number; w: number }): void {
  paintChuteStreaks(c, P, chute)
}
