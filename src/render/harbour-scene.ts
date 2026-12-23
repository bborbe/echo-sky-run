// Brasswater Harbour's painted horizon: open water under warm light, with the harbour's landmarks on it.
//
// Seven strips, far to near — clouds, the headlands, the sea, the giant airship at its mooring, the
// striped lighthouse, the quay across the water with its cranes, and the swell just off the dock. The one
// thing a gap in the dock shows is water: the sea and the swell run to the bottom of the view, and
// nothing else is painted below HAZE_TOP, so nothing down there can pass for a place to land.
//
// As in the meadow, distance is pale and soft and the play layer is dark-edged and crisp.

import { HARBOUR_PAINT as P } from './art/palette.ts'
import { VIEW_H } from './camera.ts'
import { HAZE_TOP } from './parallax.ts'
import { blob, cumulus, poly, rect, ridge, rng, shade, type Ctx, type SceneLayer } from './scene-brush.ts'

/** The screen row where the sea meets the sky. */
export const SEA_Y = 134
/** The sun, as a share of the view's width and a screen row: low over the harbour mouth. */
export const HARBOUR_SUN = { x: 0.635, y: 106 } as const
/** Frames per rise and fall of whatever is afloat or aloft. */
export const BOB_F = 420

const CLOUD_W = 900
const COAST_W = 860
const SEA_W = 840
const LIGHT_W = 1000
const SHIP_W = 1100
const QUAY_W = 1060
const SWELL_W = 820

function line(c: Ctx, colour: string, w: number, ...pts: readonly (readonly [number, number])[]): void {
  c.strokeStyle = colour
  c.lineWidth = w
  c.beginPath()
  pts.forEach(([x, y], i) => (i === 0 ? c.moveTo(x, y) : c.lineTo(x, y)))
  c.stroke()
}

/** Dashes of light and shade lying on the water, longer and further apart the nearer they are. */
function ripples(c: Ctx, width: number, from: number, to: number, count: number, seed: number, lit: string, dark: string): void {
  const r = rng(seed)
  for (let i = 0; i < count; i++) {
    const t = r()
    const y = from + t * t * (to - from)
    const near = (y - SEA_Y) / (VIEW_H - SEA_Y)
    c.globalAlpha = 0.35 + 0.4 * r()
    blob(c, r() > 0.45 ? lit : dark, r() * width, y, 3 + near * 16 * (0.5 + r()), 0.35 + near * 0.9)
  }
  c.globalAlpha = 1
}

function paintClouds(c: Ctx): void {
  const cloud = (x: number, y: number, s: number, seed: number): void => cumulus(c, x, y, s, seed, P.cloudShade, P.cloudWarm)
  cloud(316, 40, 0.62, 5)
  cloud(372, 50, 0.4, 14)
  cloud(520, 58, 0.8, 8)
  cloud(690, 34, 0.6, 27)
  cloud(840, 66, 0.55, 31)
  // Long bars of evening cloud lying over the sea.
  const r = rng(6)
  for (let i = 0; i < 26; i++) {
    c.globalAlpha = 0.5
    blob(c, r() > 0.5 ? P.cloudWarm : P.canvas, r() * CLOUD_W, 92 + r() * 26, 24 + r() * 46, 1 + r() * 1.6)
  }
  c.globalAlpha = 1
}

/** A sail on the horizon: the shape alone. */
function farSail(c: Ctx, x: number, s: number): void {
  poly(c, P.canvas, [x, SEA_Y - 13 * s], [x, SEA_Y - 2 * s], [x + 7 * s, SEA_Y - 2 * s])
  poly(c, P.canvasShade, [x - 0.8 * s, SEA_Y - 11 * s], [x - 0.8 * s, SEA_Y - 2 * s], [x - 5 * s, SEA_Y - 2 * s])
  poly(c, P.navyLit, [x - 6 * s, SEA_Y - 1.4 * s], [x + 8 * s, SEA_Y - 1.4 * s], [x + 5 * s, SEA_Y + 1], [x - 4 * s, SEA_Y + 1])
}

function paintCoast(c: Ctx): void {
  const land = (colour: string, base: number, ...waves: readonly (readonly [number, number, number])[]): void => {
    const top = ridge(COAST_W, base, ...waves)
    c.fillStyle = colour
    c.beginPath()
    c.moveTo(0, SEA_Y + 2)
    for (let x = 0; x <= COAST_W; x += 2) c.lineTo(x, Math.min(SEA_Y + 2, top(x)))
    c.lineTo(COAST_W, SEA_Y + 2)
    c.closePath()
    c.fill()
  }
  land(P.coastFar, 128, [2, 13, 0.9], [5, 5, 2.2], [11, 1.6, 0.4])
  land(P.coastNear, 134, [2, 10, 1.3], [7, 3, 1.1])
  for (const [x, s] of [[214, 0.9], [236, 0.6], [470, 1], [640, 0.7], [664, 1]] as const) farSail(c, x, s)
}

function paintSea(c: Ctx): void {
  c.fillStyle = shade(c, 0, SEA_Y, 0, VIEW_H, P.waterPale, P.water, P.waterDeep, P.waterNear)
  c.fillRect(0, SEA_Y, SEA_W, VIEW_H - SEA_Y)
  rect(c, P.waterLit, 0, SEA_Y, SEA_W, 0.8)
  ripples(c, SEA_W, SEA_Y + 2, 200, 420, 11, P.waterLit, P.waterDeep)
}

/** The striped lighthouse on its rock, keeper's cottage beside it. */
function lighthouse(c: Ctx, x: number, base: number, s: number): void {
  const X = (u: number): number => x + u * s
  const Y = (v: number): number => base - v * s
  // The rock, and the foam round it.
  blob(c, P.foam, X(-2), Y(-1), 44 * s, 3 * s)
  poly(c, P.rockShade, [X(-38), Y(-1)], [X(-32), Y(5)], [X(-20), Y(8)], [X(-10), Y(12)], [X(14), Y(12)], [X(24), Y(7)], [X(34), Y(4)], [X(38), Y(-1)])
  poly(c, P.rock, [X(-36), Y(1)], [X(-30), Y(6)], [X(-19), Y(9)], [X(-9), Y(13)], [X(12), Y(13)], [X(4), Y(7)], [X(-8), Y(5)], [X(-14), Y(1)])
  // The cottage.
  rect(c, P.canvasShade, X(-28), Y(20), 17 * s, 13 * s)
  rect(c, P.canvas, X(-28), Y(20), 8 * s, 13 * s)
  poly(c, P.roof, [X(-30), Y(19.5)], [X(-25), Y(27)], [X(-13), Y(27)], [X(-9), Y(19.5)])
  poly(c, P.roofLit, [X(-30), Y(19.5)], [X(-25), Y(27)], [X(-22), Y(27)], [X(-20), Y(19.5)])
  rect(c, P.pane, X(-17), Y(16), 3 * s, 4 * s)
  // The tower: bands of cream and navy, lit from the sun's side.
  const top = 88
  const foot = 12
  const wide = (v: number): number => 11.5 - ((v - foot) / (top - foot)) * 4.8
  const bands = 7
  for (let i = 0; i < bands; i++) {
    const v0 = foot + (i * (top - foot)) / bands
    const v1 = foot + ((i + 1) * (top - foot)) / bands
    const fill = i % 2 === 0
      ? shade(c, X(-11), 0, X(11), 0, P.navyLit, P.navy, P.navy)
      : shade(c, X(-11), 0, X(11), 0, P.canvas, P.canvas, P.canvasShade)
    poly(c, fill, [X(-wide(v0)), Y(v0)], [X(-wide(v1)), Y(v1) - 0.3], [X(wide(v1)), Y(v1) - 0.3], [X(wide(v0)), Y(v0)])
  }
  for (const v of [34, 56, 77]) rect(c, P.pane, X(-1.6), Y(v + 4), 3.2 * s, 5 * s)
  rect(c, P.wood, X(-3.4), Y(foot + 9), 6.8 * s, 9 * s)
  // Gallery, lantern and brass dome.
  rect(c, P.navy, X(-11), Y(top + 1), 22 * s, 2.6 * s)
  rect(c, P.navyLit, X(-11), Y(top + 1), 22 * s, 0.9 * s)
  for (let u = -10.4; u <= 10.4; u += 3.4) rect(c, P.navy, X(u), Y(top + 6), 0.8 * s, 5 * s)
  rect(c, P.navyLit, X(-11), Y(top + 6.4), 22 * s, 0.8 * s)
  rect(c, P.giltLit, X(-6), Y(top + 13), 12 * s, 12 * s)
  rect(c, '#FFFFFF', X(-3), Y(top + 11), 6 * s, 8 * s)
  for (const u of [-6, -2, 2, 5]) rect(c, P.giltShade, X(u), Y(top + 13), 0.9 * s, 12 * s)
  c.save()
  c.beginPath()
  c.rect(X(-12), Y(top + 28), 24 * s, 15 * s)
  c.clip()
  blob(c, P.giltShade, X(0), Y(top + 13), 8.4 * s, 9 * s)
  blob(c, P.gilt, X(-1), Y(top + 13), 7 * s, 8.4 * s)
  blob(c, P.giltLit, X(-3), Y(top + 14), 2.6 * s, 5.6 * s)
  c.restore()
  rect(c, P.gilt, X(-0.6), Y(top + 28), 1.2 * s, 7 * s)
}

function paintLighthouse(c: Ctx): void {
  // Gulls wheeling round the lantern.
  for (const [x, y, w] of [[246, 72, 4], [257, 61, 3], [312, 86, 4], [325, 74, 3], [500, 70, 4], [514, 80, 3]] as const) {
    c.strokeStyle = '#FFFFFF'
    c.lineWidth = 1.1
    c.beginPath()
    c.moveTo(x - w, y - w * 0.5)
    c.quadraticCurveTo(x - w * 0.4, y - w * 0.7, x, y)
    c.quadraticCurveTo(x + w * 0.4, y - w * 0.7, x + w, y - w * 0.5)
    c.stroke()
  }
  lighthouse(c, 281, 153, 0.92)
  lighthouse(c, 760, 150, 0.7)
  // Cranes of the far docks: silhouettes, one flat tone.
  for (const [x, s, dir] of [[404, 0.5, 1], [446, 0.42, -1], [520, 0.5, -1], [560, 0.4, 1]] as const) {
    crane(c, x, 148, s, dir, P.navyPale, P.navyPale)
  }
  rect(c, P.coastNear, 384, 145, 210, 5)
  rect(c, P.waterLit, 384, 149.6, 210, 0.8)
}

/** A luffing harbour crane: portal legs, a cab, a lattice jib reaching out over the water. */
function crane(c: Ctx, x: number, base: number, s: number, dir: 1 | -1, dark: string, lit: string, load = false): void {
  const p = (u: number, v: number): readonly [number, number] => [x + dir * u * s, base - v * s]
  const strut = (w: number, colour: string, ...pts: readonly (readonly [number, number])[]): void =>
    line(c, colour, w * s, ...pts.map(([u, v]) => p(u, v)))
  c.lineJoin = 'round'
  // The portal.
  strut(3.4, dark, [-15, 0], [-9, 34])
  strut(3.4, dark, [15, 0], [9, 34])
  strut(2, dark, [-12, 16], [12, 16])
  strut(1.2, dark, [-12, 16], [9, 34])
  strut(1.2, dark, [12, 16], [-9, 34])
  poly(c, dark, p(-15, 33), p(15, 33), p(15, 38), p(-15, 38))
  // The slewing house with its counterweight.
  poly(c, dark, p(-20, 39), p(10, 39), p(10, 55), p(-14, 55), p(-20, 50))
  poly(c, lit, p(-18, 49), p(-13, 53.6), p(8, 53.6), p(8, 49))
  if (load) poly(c, P.pane, p(3, 42), p(8, 42), p(8, 48), p(3, 48))
  // The A-frame, the jib and its stays.
  strut(2.2, dark, [-12, 55], [-6, 82])
  strut(2.2, dark, [2, 55], [-6, 82])
  const jib = (t: number, off: number): readonly [number, number] => [8 + 62 * t - off * 0.62 * (1 - t), 48 + 62 * t + off * 0.78 * (1 - t)]
  strut(1.9, dark, jib(0, 0), jib(1, 0))
  strut(1.9, lit, jib(0, 9), jib(1, 0))
  for (let i = 0; i < 9; i++) strut(1, dark, jib(i / 9, i % 2 ? 9 : 0), jib((i + 1) / 9, i % 2 ? 0 : 9))
  strut(0.9, dark, [-6, 82], jib(1, 0))
  strut(0.9, dark, [-6, 82], jib(0.55, 9))
  strut(0.9, dark, [-6, 82], [-18, 52])
  // The fall, and what hangs on it.
  if (load) {
    strut(0.8, dark, [70, 110], [70, 62])
    strut(0.8, dark, [70, 66], [61, 58])
    strut(0.8, dark, [70, 66], [79, 58])
    poly(c, P.wood, p(60, 44), p(80, 44), p(80, 58), p(60, 58))
    poly(c, P.woodLit, p(60, 55.5), p(80, 55.5), p(80, 58), p(60, 58))
    poly(c, P.woodShade, p(69, 44), p(71, 44), p(71, 58), p(69, 58))
  } else strut(0.8, dark, [70, 110], [70, 80])
}

/** The giant airship: a panelled hull of canvas and turquoise, a brass prow, a ship's gondola below. */
function airship(c: Ctx, x: number, y: number, s: number): void {
  const X = (u: number): number => x + u * s
  const Y = (v: number): number => y + v * s
  const L = 100
  const R = 29
  // The hull's half depth along its length: blunt at the prow (left), fine at the stern.
  const half = (u: number): number => {
    const t = u / L
    return R * (t < -0.2 ? Math.sqrt(Math.max(0, 1 - ((t + 0.2) / 0.8) ** 2)) : Math.pow(Math.max(0, 1 - ((t + 0.2) / 1.2) ** 2), 0.8))
  }
  const hull = (top: number, bottom: number): void => {
    c.beginPath()
    for (let u = -L; u <= L; u += 2) c.lineTo(X(u), Y(half(u) * top))
    for (let u = L; u >= -L; u -= 2) c.lineTo(X(u), Y(half(u) * bottom))
    c.closePath()
  }
  // Tail fins, behind the hull.
  poly(c, P.navy, [X(60), Y(-14)], [X(80), Y(-37)], [X(100), Y(-37)], [X(95), Y(-2)])
  poly(c, P.navyLit, [X(66), Y(-16)], [X(81), Y(-34)], [X(88), Y(-34)], [X(82), Y(-8)])
  poly(c, P.navy, [X(62), Y(14)], [X(82), Y(33)], [X(100), Y(33)], [X(95), Y(2)])
  // The hull, light from above and warm from below, where the sun is.
  hull(-1, 1)
  c.fillStyle = shade(c, 0, Y(-R), 0, Y(R), '#FFFFFF', P.canvas, P.canvasShade, P.giltLit)
  c.fill()
  c.save()
  c.clip()
  // Turquoise gores along the crown and keel, a brass band amidships.
  hull(-1, -0.52)
  c.fillStyle = shade(c, 0, Y(-R), 0, Y(-R * 0.4), P.roofLit, P.roof)
  c.fill()
  hull(0.6, 1)
  c.fillStyle = shade(c, 0, Y(R * 0.5), 0, Y(R), P.navyLit, P.navy)
  c.fill()
  hull(0.52, 0.62)
  c.fillStyle = P.gilt
  c.fill()
  // The ribs under the canvas.
  for (let u = -84; u <= 84; u += 14) {
    c.globalAlpha = 0.4
    c.strokeStyle = P.navy
    c.lineWidth = 0.7 * s
    c.beginPath()
    c.ellipse(X(u), Y(0), 5 * s, half(u) * s, 0, Math.PI / 2, (Math.PI * 3) / 2, u > 0)
    c.stroke()
  }
  c.globalAlpha = 0.55
  hull(-0.92, -0.8)
  c.fillStyle = '#FFFFFF'
  c.fill()
  c.globalAlpha = 1
  // The brass prow, with its mooring ring.
  c.beginPath()
  c.rect(X(-L - 2), Y(-R), 15 * s, 2 * R * s)
  c.fillStyle = shade(c, 0, Y(-R * 0.6), 0, Y(R * 0.6), P.giltLit, P.gilt, P.giltShade)
  c.fill()
  c.restore()
  blob(c, P.giltShade, X(-L), Y(0), 2.6 * s)
  // The harbour's sign on her side: a brass sun-gear.
  c.save()
  c.translate(X(-8), Y(0))
  for (let i = 0; i < 8; i++) {
    c.rotate(Math.PI / 4)
    rect(c, P.gilt, -1.8 * s, -12 * s, 3.6 * s, 5 * s)
  }
  c.restore()
  blob(c, P.gilt, X(-8), Y(0), 9 * s)
  blob(c, P.canvas, X(-8), Y(0), 5.4 * s)
  blob(c, P.navy, X(-8), Y(0), 2.6 * s)
  // The stern fin, over the hull.
  poly(c, P.navy, [X(58), Y(-1.4)], [X(80), Y(-4)], [X(102), Y(-5)], [X(102), Y(5)], [X(80), Y(4)], [X(58), Y(1.6)])
  poly(c, P.gilt, [X(58), Y(-1.4)], [X(80), Y(-4)], [X(102), Y(-5)], [X(102), Y(-3.4)], [X(80), Y(-2.4)], [X(58), Y(-0.4)])
  // The gondola: a small ship slung on lines, timber over navy, every pane lit.
  for (const u of [-44, -32, -20, -8, 4, 16, 26]) line(c, P.woodShade, 0.7 * s, [X(u), Y(half(u) - 2)], [X(-9 + (u + 9) * 0.86), Y(38)])
  poly(c, P.wood, [X(-52), Y(37)], [X(30), Y(37)], [X(26), Y(48)], [X(-40), Y(48)], [X(-48), Y(43)])
  poly(c, P.navy, [X(-44), Y(46)], [X(27), Y(46)], [X(20), Y(52)], [X(-32), Y(52)])
  rect(c, P.woodLit, X(-52), Y(36), 82 * s, 2 * s)
  rect(c, P.gilt, X(-46), Y(45), 73 * s, 1 * s)
  for (let u = -40; u <= 20; u += 9) {
    rect(c, P.woodShade, X(u - 0.7), Y(39.4), 5.4 * s, 4.8 * s)
    rect(c, P.pane, X(u), Y(40), 4 * s, 3.6 * s)
  }
  // The after propeller on its bracket, at rest.
  rect(c, P.gilt, X(30), Y(41.5), 7 * s, 2 * s)
  blob(c, P.woodShade, X(38), Y(36.5), 1.5 * s, 6 * s)
  blob(c, P.woodLit, X(38), Y(48.5), 1.5 * s, 6 * s)
}

/** Where the airship's prow meets the mast. */
const PROW = { x: 30, y: 54 } as const

function paintAirship(c: Ctx): void {
  // The mooring mast: a lattice tower with a brass head.
  const mast = (x: number, top: number, foot: number): void => {
    line(c, P.navy, 1.8, [x - 2, top], [x - 8, foot])
    line(c, P.navy, 1.8, [x + 2, top], [x + 8, foot])
    for (let i = 0; i < 9; i++) {
      const at = (k: number, side: number): readonly [number, number] => [x + side * (2 + (6 * k) / 9), top + ((foot - top) * k) / 9]
      line(c, P.navyLit, 0.9, at(i, i % 2 ? 1 : -1), at(i + 1, i % 2 ? -1 : 1))
      line(c, P.navy, 0.9, at(i, -1), at(i, 1))
    }
    rect(c, P.gilt, x - 4, top - 5, 8, 5)
    rect(c, P.giltLit, x - 4, top - 5, 8, 1.4)
    rect(c, P.giltShade, x - 0.6, top - 12, 1.2, 7)
  }
  mast(PROW.x - 6, PROW.y + 2, 160)
  airship(c, PROW.x + 100, PROW.y, 1)
  // Lines from the gondola down to the quay.
  line(c, P.hempShade, 0.7, [PROW.x + 54, PROW.y + 46], [PROW.x + 34, 160])
  line(c, P.hempShade, 0.7, [PROW.x + 126, PROW.y + 46], [PROW.x + 150, 160])
  // A smaller one far down the harbour, and a third running in.
  airship(c, 432, 60, 0.42)
  airship(c, 700, 52, 0.62)
}

/** A quayside warehouse: boarded front, turquoise gable, a hoist beam over the loading door. */
function warehouse(c: Ctx, x: number, base: number, w: number, h: number, wood: boolean): void {
  const wall = wood ? P.wood : P.canvasShade
  const pale = wood ? P.woodLit : P.canvas
  c.fillStyle = shade(c, x, 0, x + w, 0, wall, pale)
  c.fillRect(x, base - h, w, h)
  for (let i = 4; i < w; i += 5) {
    c.globalAlpha = 0.35
    rect(c, P.woodShade, x + i, base - h, 0.7, h)
    c.globalAlpha = 1
  }
  const peak = base - h - w * 0.32
  poly(c, wall, [x, base - h], [x + w / 2, peak], [x + w, base - h])
  poly(c, P.roof, [x - 3, base - h + 2], [x + w / 2, peak - 2.6], [x + w / 2, peak + 1.4], [x + 1, base - h + 4])
  poly(c, P.roofLit, [x + w / 2, peak - 2.6], [x + w + 3, base - h + 2], [x + w - 1, base - h + 4], [x + w / 2, peak + 1.4])
  rect(c, P.woodShade, x + w / 2 - 5, base - 13, 10, 13)
  rect(c, P.navyLit, x + w / 2 - 4, base - 12, 3.6, 12)
  rect(c, P.navyLit, x + w / 2 + 0.4, base - 12, 3.6, 12)
  for (const u of [0.2, 0.8]) rect(c, P.pane, x + w * u - 2, base - h + 4, 4, 5)
  rect(c, P.pane, x + w / 2 - 2, base - h - 3, 4, 5)
}

/** A sailing lighter at her berth, sails brailed up. */
function lighter(c: Ctx, x: number, base: number, s: number): void {
  poly(c, P.navy, [x - 26 * s, base - 8 * s], [x + 24 * s, base - 8 * s], [x + 18 * s, base + 1], [x - 20 * s, base + 1])
  rect(c, P.gilt, x - 26 * s, base - 9 * s, 50 * s, 1.6 * s)
  rect(c, P.woodLit, x - 14 * s, base - 14 * s, 16 * s, 5 * s)
  for (const [u, h] of [[-8, 58], [10, 46]] as const) {
    rect(c, P.woodShade, x + u * s, base - h * s, 1.4 * s, (h - 8) * s)
    poly(c, P.canvas, [x + (u + 1.6) * s, base - (h - 4) * s], [x + (u + 1.6) * s, base - 16 * s], [x + (u + 15) * s, base - 17 * s])
    poly(c, P.canvasShade, [x + (u + 1.6) * s, base - 22 * s], [x + (u + 1.6) * s, base - 16 * s], [x + (u + 15) * s, base - 17 * s])
    poly(c, P.flagCoral, [x + u * s, base - (h + 1) * s], [x + u * s, base - (h - 4) * s], [x + (u - 7) * s, base - (h - 1) * s])
  }
}

/** The quay's own row: its walls stand on this line and the water starts there. */
const QUAY_Y = 166

function paintQuay(c: Ctx): void {
  /** A run of stone quay with its foam line. */
  const quay = (x0: number, x1: number): void => {
    rect(c, P.rock, x0, QUAY_Y - 1, x1 - x0, 7)
    rect(c, P.canvasShade, x0, QUAY_Y - 1, x1 - x0, 1.6)
    rect(c, P.foam, x0 - 2, QUAY_Y + 5.4, x1 - x0 + 4, 1)
  }
  warehouse(c, -8, QUAY_Y, 38, 25, true)
  warehouse(c, 34, QUAY_Y, 32, 20, false)
  warehouse(c, 70, QUAY_Y, 40, 28, true)
  quay(-16, 118)
  crane(c, 390, QUAY_Y, 1, -1, P.navyHaze, P.navyPale)
  quay(350, 480)
  warehouse(c, 418, QUAY_Y, 40, 26, true)
  lighter(c, 512, QUAY_Y + 5, 0.9)
  warehouse(c, 560, QUAY_Y, 36, 22, false)
  warehouse(c, 600, QUAY_Y, 42, 30, true)
  quay(552, 760)
  crane(c, 676, QUAY_Y, 1.05, 1, P.navyHaze, P.navyPale, true)
  lighter(c, 822, QUAY_Y + 5, 1)
  quay(890, 1010)
  warehouse(c, 900, QUAY_Y, 40, 26, false)
  crane(c, 972, QUAY_Y, 0.9, -1, P.navyHaze, P.navyPale)
}

/** The swell off the dock: bands of deeper water with scalloped, foam-lit crests. */
function paintSwell(c: Ctx): void {
  for (const [y, n, amp, colour] of [
    [184, 20, 1.6, P.waterDeep],
    [198, 15, 2.2, P.waterNear],
  ] as const) {
    const top = ridge(SWELL_W, y, [n, amp, y], [n * 2 + 1, amp * 0.4, 1])
    c.fillStyle = colour
    c.beginPath()
    c.moveTo(0, VIEW_H)
    for (let x = 0; x <= SWELL_W; x += 2) c.lineTo(x, top(x))
    c.lineTo(SWELL_W, VIEW_H)
    c.closePath()
    c.fill()
    c.strokeStyle = P.waterLit
    c.lineWidth = 0.9
    c.beginPath()
    for (let x = 0; x <= SWELL_W; x += 2) c.lineTo(x, top(x))
    c.stroke()
  }
  ripples(c, SWELL_W, 186, VIEW_H, 160, 29, P.water, P.waterDeep)
}

/**
 * The light on the water: a path of glints under the sun, widening as it comes. Painted for the view,
 * not scrolled, because the reflection of a low sun follows whoever is looking.
 */
export function paintHarbourLight(c: Ctx, viewW: number): void {
  const x = viewW * HARBOUR_SUN.x
  const r = rng(53)
  for (let y = SEA_Y + 1; y < VIEW_H; y += 2 + (y - SEA_Y) * 0.045) {
    const t = (y - SEA_Y) / (VIEW_H - SEA_Y)
    for (let i = 0; i < 4; i++) {
      c.globalAlpha = 0.85 - 0.45 * t
      blob(c, i % 3 === 0 ? P.giltLit : P.glint, x + (r() + r() - 1) * (12 + 34 * t), y + r(), 2 + r() * (5 + 9 * t), 0.5 + 0.6 * t)
    }
  }
  c.globalAlpha = 1
}

const DRY = { fadeFrom: HAZE_TOP - 2, fadeTo: HAZE_TOP } as const
/** Water does not fade: it is what a gap shows. */
const WET = { fadeFrom: VIEW_H, fadeTo: VIEW_H + 1 } as const

/** The strips that are open water, and so may run below the haze line. */
export const WATER_LAYERS: readonly string[] = ['sea', 'swell']

/** The kit's strips, far to near. */
export const HARBOUR_LAYERS: readonly SceneLayer[] = [
  { name: 'clouds', factor: 0.03, width: CLOUD_W, blur: 0.5, ...DRY, drift: 0.02, paint: paintClouds },
  { name: 'coast', factor: 0.06, width: COAST_W, blur: 0.7, ...DRY, paint: paintCoast },
  { name: 'sea', factor: 0.1, width: SEA_W, blur: 0.3, ...WET, paint: paintSea },
  { name: 'airship', factor: 0.24, width: SHIP_W, blur: 0.3, ...DRY, bob: 1.6, once: 1000, paint: paintAirship },
  { name: 'lighthouse', factor: 0.27, width: LIGHT_W, blur: 0.35, ...DRY, once: LIGHT_W, paint: paintLighthouse },
  { name: 'quay', factor: 0.32, width: QUAY_W, blur: 0.35, ...DRY, once: 1030, paint: paintQuay },
  { name: 'swell', factor: 0.62, width: SWELL_W, blur: 0.3, ...WET, bob: 0.8, paint: paintSwell },
]
