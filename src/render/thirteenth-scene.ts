// The sky over The Thirteenth Hour: the blue hour before sunrise, the hour the clock never shows. Deep
// navy with the stars still out and no moon; a thin pale-gold line on the horizon that never lifts; the
// hilltop town asleep under its first snow.
//
// It is a dark kit: the Echo's pale glass is the brightest thing at play height, and nothing behind him
// is as bright as his glass.

import { THIRTEENTH_PAINT as P } from './art/palette.ts'
import { artCanvas } from './art-store.ts'
import { VIEW_H } from './camera.ts'
import { HAZE_TOP } from './parallax.ts'
import { blob, poly, rect, rng, shade, type Ctx, type SceneLayer } from './scene-brush.ts'

const STARS_W = 900
const HORIZON_W = 1200
const HILLS_W = 1100
const TOWN_W = 1300
const NEAR_W = 1200
const DRY = { fadeFrom: HAZE_TOP - 22, fadeTo: HAZE_TOP } as const

/** The horizon line's row: the pale-gold line that never lifts. */
export const THIRTEENTH_HORIZON_Y = 126

/** The stars: small points, a few warm, a few brighter with a tiny cross. No moon. */
function paintStars(c: Ctx): void {
  const r = rng(17)
  for (let i = 0; i < 120; i++) {
    const x = r() * STARS_W
    const y = 2 + r() * 108
    const rad = 0.35 + r() * 0.7
    const ink = r() > 0.86 ? P.starWarm : r() > 0.5 ? P.star : P.starDim
    c.globalAlpha = 0.45 + 0.5 * r()
    blob(c, ink, x, y, rad)
  }
  for (let i = 0; i < 8; i++) {
    const x = 40 + r() * (STARS_W - 80)
    const y = 8 + r() * 70
    c.globalAlpha = 0.95
    blob(c, P.star, x, y, 1.1)
    rect(c, P.star, x - 2.6, y - 0.35, 5.2, 0.7)
    rect(c, P.star, x - 0.35, y - 2.6, 0.7, 5.2)
  }
  c.globalAlpha = 1
}

/** The thin pale-gold horizon line, over the first far ridge. */
function paintHorizon(c: Ctx): void {
  const y = THIRTEENTH_HORIZON_Y
  const glow = c.createLinearGradient(0, y - 14, 0, y + 6)
  glow.addColorStop(0, `${P.horizonGlow}00`)
  glow.addColorStop(0.7, `${P.horizonLine}30`)
  glow.addColorStop(1, `${P.horizonGlow}00`)
  c.fillStyle = glow
  c.fillRect(0, y - 14, HORIZON_W, 20)
  rect(c, P.horizonLine, 0, y, HORIZON_W, 1.3)
  // The first far ridge, a snow line catching the last of the dark.
  const line = (x: number): number => y + 6 + Math.sin((x / HORIZON_W) * Math.PI * 2 * 2) * 4 + Math.sin((x / HORIZON_W) * Math.PI * 2 * 5 + 1.3) * 2
  const pts: (readonly [number, number])[] = []
  for (let x = 0; x <= HORIZON_W; x += 12) pts.push([x, line(x)])
  poly(c, P.hillFar, [0, VIEW_H], ...pts, [HORIZON_W, VIEW_H])
  c.strokeStyle = P.hillFarLit
  c.lineWidth = 1
  c.beginPath()
  pts.forEach(([x, py], i) => (i === 0 ? c.moveTo(x, py) : c.lineTo(x, py)))
  c.stroke()
}

/** The snow hills: rounded ridges with a lit snow crest. */
function paintHills(c: Ctx): void {
  const ridgeOf = (x: number): number => 142 + Math.sin((x / HILLS_W) * Math.PI * 2 * 2 + 0.6) * 9 + Math.sin((x / HILLS_W) * Math.PI * 2 * 5 + 2.1) * 4
  const pts: (readonly [number, number])[] = []
  for (let x = 0; x <= HILLS_W; x += 10) pts.push([x, ridgeOf(x)])
  poly(c, P.hillMid, [0, VIEW_H], ...pts, [HILLS_W, VIEW_H])
  c.strokeStyle = P.hillMidLit
  c.lineWidth = 1.6
  c.beginPath()
  pts.forEach(([x, py], i) => (i === 0 ? c.moveTo(x, py) : c.lineTo(x, py)))
  c.stroke()
  c.fillStyle = shade(c, 0, 150, 0, VIEW_H, `${P.hillMidShade}00`, P.hillMidShade)
  c.fillRect(0, 150, HILLS_W, VIEW_H - 150)
}

/** A sleeping house in silhouette: a snow roof, a lit window or two, the bell tower behind. */
function townHouse(c: Ctx, x: number, foot: number, w: number, h: number, seed: number): void {
  const r = rng(seed)
  rect(c, P.town, x, foot - h, w, h)
  poly(c, P.townLit, [x - 3, foot - h], [x + w / 2, foot - h - w * 0.45], [x + w + 3, foot - h])
  poly(c, P.roofSnow, [x - 2, foot - h - 1], [x + w / 2, foot - h - w * 0.45 - 1], [x + w + 2, foot - h - 1], [x + w / 2, foot - h - w * 0.45 + 2])
  const lit = r() > 0.45
  if (lit) {
    blob(c, P.windowLit, x + w * 0.3, foot - h * 0.52, 1.6, 2.1)
    rect(c, P.window, x + w * 0.3 - 1.4, foot - h * 0.52, 2.8, 3.4)
  }
  const chimney = x + w * 0.72
  rect(c, P.townLit, chimney, foot - h - w * 0.32, 3, 6)
  rect(c, P.roofSnow, chimney - 1, foot - h - w * 0.32 - 2, 5, 2)
}

function paintTown(c: Ctx): void {
  const foot = 166
  // The hill the town sits on.
  const ridgeOf = (x: number): number => foot - 10 + Math.sin((x / TOWN_W) * Math.PI * 2 * 2 + 0.2) * 6
  const pts: (readonly [number, number])[] = []
  for (let x = 0; x <= TOWN_W; x += 10) pts.push([x, ridgeOf(x)])
  poly(c, P.town, [0, VIEW_H], ...pts, [TOWN_W, VIEW_H])
  // The bell tower, the tallest thing in the town.
  const tx = 470
  rect(c, P.townLit, tx, foot - 62, 15, 62)
  rect(c, P.town, tx + 9, foot - 62, 6, 62)
  poly(c, P.roofSnow, [tx - 4, foot - 61], [tx + 7.5, foot - 88], [tx + 19, foot - 61])
  poly(c, P.roofSnowShade, [tx + 7.5, foot - 88], [tx + 19, foot - 61], [tx + 9, foot - 61])
  rect(c, P.townLit, tx + 6.6, foot - 90, 1.6, 5)
  blob(c, P.windowLit, tx + 7.4, foot - 49, 2.2, 2.2)
  // The houses in rows.
  const houses: readonly (readonly [number, number, number, number])[] = [
    [40, 22, 20, 1], [120, 26, 24, 2], [190, 18, 17, 3], [250, 28, 23, 4], [320, 20, 19, 5], [385, 24, 21, 6],
    [520, 26, 22, 7], [590, 18, 18, 8], [650, 28, 24, 9], [720, 20, 18, 10], [790, 26, 22, 11], [860, 18, 17, 12],
    [930, 28, 24, 13], [1000, 20, 19, 14], [1060, 24, 21, 15], [1130, 26, 22, 16], [1200, 18, 17, 17], [1260, 24, 20, 18],
  ]
  for (const [x, w, h, seed] of houses) townHouse(c, x, foot - 2, w, h, seed)
  // A few pines between the houses.
  const r = rng(31)
  for (let i = 0; i < 22; i++) {
    const x = r() * TOWN_W
    const h = 12 + r() * 10
    poly(c, P.pine, [x - 3, foot], [x, foot - h], [x + 3, foot])
    poly(c, P.roofSnowShade, [x - 1.6, foot - h * 0.62], [x, foot - h], [x + 1.6, foot - h * 0.62])
  }
}

function paintNear(c: Ctx): void {
  const ridgeOf = (x: number): number => 184 + Math.sin((x / NEAR_W) * Math.PI * 2 * 2 + 1.1) * 7 + Math.sin((x / NEAR_W) * Math.PI * 2 * 5) * 3
  const pts: (readonly [number, number])[] = []
  for (let x = 0; x <= NEAR_W; x += 10) pts.push([x, ridgeOf(x)])
  poly(c, P.nearSnow, [0, VIEW_H], ...pts, [NEAR_W, VIEW_H])
  c.strokeStyle = P.nearSnowLit
  c.lineWidth = 1.4
  c.beginPath()
  pts.forEach(([x, py], i) => (i === 0 ? c.moveTo(x, py) : c.lineTo(x, py)))
  c.stroke()
  // Near pines, dark against the snow.
  const r = rng(53)
  for (let i = 0; i < 16; i++) {
    const x = r() * NEAR_W
    const base = ridgeOf(x) + 2
    const h = 20 + r() * 16
    poly(c, P.pine, [x - 5, base], [x, base - h], [x + 5, base])
    poly(c, P.pineLit, [x - 5, base], [x, base - h], [x - 1, base])
    poly(c, P.roofSnowShade, [x - 2.6, base - h * 0.66], [x, base - h], [x + 2.6, base - h * 0.66])
  }
}

/** The cold glow along the horizon, laid over the hills. */
export function paintThirteenthLight(c: Ctx, viewW: number): void {
  const g = shade(c, 0, THIRTEENTH_HORIZON_Y - 10, 0, HAZE_TOP, `${P.light}22`, `${P.light}00`)
  c.fillStyle = g
  c.fillRect(0, THIRTEENTH_HORIZON_Y - 10, viewW, HAZE_TOP - THIRTEENTH_HORIZON_Y + 10)
}

/** The stars twinkle: a handful of points breathe at their own pace. Frame 0 is what reduced motion shows. */
/** The twinkling stars, placed once: the same points every frame, never rebuilt in the hot path. */
const TWINKLES: readonly { readonly x: number; readonly y: number; readonly phase: number; readonly pace: number; readonly warm: boolean }[] = (() => {
  const r = rng(71)
  return Array.from({ length: 22 }, () => ({
    x: r() * STARS_W,
    y: 4 + r() * 100,
    phase: r() * Math.PI * 2,
    pace: 24 + r() * 40,
    warm: r() > 0.8,
  }))
})()

export function drawThirteenthLive(c: Ctx, layer: string, frames: number): void {
  if (layer !== 'stars') return
  c.save()
  for (const star of TWINKLES) {
    c.globalAlpha = 0.25 + 0.55 * Math.abs(Math.sin(frames / star.pace + star.phase))
    blob(c, star.warm ? P.starWarm : P.star, star.x, star.y, 0.9)
  }
  c.restore()
}

/** The kit's strips, far to near. */
export const THIRTEENTH_LAYERS: readonly SceneLayer[] = [
  { name: 'stars', factor: 0.01, width: STARS_W, blur: 0.3, fixed: true, fadeFrom: HAZE_TOP - 22, fadeTo: HAZE_TOP, paint: paintStars },
  { name: 'horizon', factor: 0.05, width: HORIZON_W, blur: 0.5, ...DRY, paint: paintHorizon },
  { name: 'hills', factor: 0.14, width: HILLS_W, blur: 0.5, ...DRY, paint: paintHills },
  { name: 'town', factor: 0.27, width: TOWN_W, blur: 0.3, ...DRY, paint: paintTown },
  { name: 'near', factor: 0.42, width: NEAR_W, blur: 0.4, ...DRY, paint: paintNear },
]

// ---------------------------------------------------------------------------------------------------
// The level's own sky picture: the great clock face with its thirteenth mark, nearer every part
// ---------------------------------------------------------------------------------------------------

/** The clock face's paint scale: baked once at the largest reach, drawn smaller for the nearer parts. */
const CLOCK_SCALE = 3
/** The pale-gold mark of the twelve hours; the thirteenth is amber and longer. */
const CLOCK_MARK = '#E9D8A6'
const CLOCK_FACE = '#16244A'
const CLOCK_FACE_LIT = '#1E2F58'
const CLOCK_RIM = '#C6D8EE'
const CLOCK_HAND = '#FFE9A8'

/**
 * The great clock face's radius at a camera: linear from `startR` at the start column to `endR` at the
 * end column, so the face stands nearer with every part of the level. Clamped outside.
 */
export function thirteenthClockRadius(face: { readonly fromCol: number; readonly toCol: number; readonly startR: number; readonly endR: number }, cameraX: number, viewW: number): number {
  const x = cameraX + viewW / 2
  const span = (face.toCol - face.fromCol) * 16
  const t = span <= 0 ? 1 : Math.max(0, Math.min(1, (x - face.fromCol * 16) / span))
  return face.startR + (face.endR - face.startR) * t
}

/**
 * The great clock face's centre on the screen at a camera: the anchors' `x` (a fraction of the view
 * width) and `y` (px from the top), interpolated linearly by the camera's centre column, clamped at
 * both ends. Continuous in the camera, so the face glides rather than jumps as the camera runs. Pass
 * `out` to reuse one object frame after frame (the renderer's per-frame call); without it a fresh
 * object is returned.
 */
export function thirteenthClockCentre(
  face: { readonly anchors: readonly { readonly col: number; readonly x: number; readonly y: number }[] },
  cameraX: number,
  viewW: number,
  out: { x: number; y: number } = { x: 0, y: 0 },
): { readonly x: number; readonly y: number } {
  const anchors = face.anchors
  const set = (x: number, y: number): { readonly x: number; readonly y: number } => {
    out.x = x
    out.y = y
    return out
  }
  if (anchors.length === 0) return set(viewW * 0.5, 72)
  const col = (cameraX + viewW / 2) / 16
  if (col <= anchors[0]!.col) return set(anchors[0]!.x * viewW, anchors[0]!.y)
  const last = anchors[anchors.length - 1]!
  if (col >= last.col) return set(last.x * viewW, last.y)
  let i = 0
  while (anchors[i + 1]!.col < col) i++
  const a = anchors[i]!
  const b = anchors[i + 1]!
  const u = (col - a.col) / (b.col - a.col)
  return set((a.x + (b.x - a.x) * u) * viewW, a.y + (b.y - a.y) * u)
}

/**
 * The great clock face, baked once at its largest reach: thirteen marks round the dial, the thirteenth
 * at the top longer, thicker and amber (a shape, not a colour alone), the hand stopped on it. No moon.
 */
export function paintThirteenthClock(maxR: number): HTMLCanvasElement {
  const size = Math.ceil(2 * maxR + 4)
  const side = Math.round(size * CLOCK_SCALE)
  // Through the art store, so the face is painted again after a lost graphics context.
  return artCanvas(side, side, (c) => paintClockFace(c, size, maxR))
}

/** The face's recipe: the whole picture from a blank canvas, at CLOCK_SCALE pixels per logical pixel. */
function paintClockFace(c: CanvasRenderingContext2D, size: number, maxR: number): void {
  c.setTransform(CLOCK_SCALE, 0, 0, CLOCK_SCALE, 0, 0)
  const cx = size / 2
  const cy = size / 2
  const r = maxR
  // The dial: a dark disc, a pale rim and a slightly lighter inner field.
  c.fillStyle = CLOCK_FACE
  c.beginPath()
  c.arc(cx, cy, r, 0, Math.PI * 2)
  c.fill()
  c.strokeStyle = CLOCK_RIM
  c.lineWidth = Math.max(1.6, r * 0.055)
  c.beginPath()
  c.arc(cx, cy, r - c.lineWidth / 2, 0, Math.PI * 2)
  c.stroke()
  c.fillStyle = CLOCK_FACE_LIT
  c.beginPath()
  c.arc(cx, cy, r * 0.86, 0, Math.PI * 2)
  c.fill()
  // The thirteen marks, k = 0 at the top: the thirteenth longer, thicker and amber.
  const step = (Math.PI * 2) / 13
  for (let k = 0; k < 13; k++) {
    const a = k * step
    const thirteenth = k === 0
    const inner = thirteenth ? r * 0.38 : r * 0.56
    const outer = thirteenth ? r * 0.88 : r * 0.8
    const width = thirteenth ? Math.max(2.4, r * 0.085) : Math.max(1.2, r * 0.038)
    c.strokeStyle = thirteenth ? P.window : CLOCK_MARK
    c.lineWidth = width
    c.lineCap = thirteenth ? 'square' : 'round'
    c.beginPath()
    c.moveTo(cx + Math.sin(a) * inner, cy - Math.cos(a) * inner)
    c.lineTo(cx + Math.sin(a) * outer, cy - Math.cos(a) * outer)
    c.stroke()
  }
  // The hand stands on the thirteenth mark, straight up, with a short tail and an amber hub.
  c.strokeStyle = CLOCK_HAND
  c.lineWidth = Math.max(1.8, r * 0.06)
  c.lineCap = 'round'
  c.beginPath()
  c.moveTo(cx, cy + r * 0.16)
  c.lineTo(cx, cy - r * 0.72)
  c.stroke()
  c.fillStyle = P.window
  c.beginPath()
  c.arc(cx, cy, Math.max(2, r * 0.085), 0, Math.PI * 2)
  c.fill()
  c.fillStyle = P.windowLit
  c.beginPath()
  c.arc(cx, cy, Math.max(1, r * 0.035), 0, Math.PI * 2)
  c.fill()
}

// ---------------------------------------------------------------------------------------------------
// The Clockmaker's Yard: the level's own sky picture, the snowy yard behind the great clock (B-3)
// ---------------------------------------------------------------------------------------------------

/** The yard picture's paint scale: baked once at 3 px per logical px, drawn at its logical size. */
const YARD_SCALE = 3

/**
 * The yard's colours: the sleeping town's own darks, its snow in shade, the clock's rim and hand, and
 * one lit workshop window. Calmer and darker than anything the player plays with (the snow lip and
 * the Echo's rim are brighter than every ink here).
 */
const YARD = {
  snow: P.nearSnow,
  snowLit: P.nearSnowLit,
  wall: P.town,
  wallLit: P.townLit,
  wood: P.townLit,
  woodLit: P.hillFarLit,
  face: CLOCK_FACE,
  faceLit: CLOCK_FACE_LIT,
  rim: CLOCK_RIM,
  mark: CLOCK_MARK,
  hand: CLOCK_HAND,
  window: P.window,
  windowLit: P.windowLit,
  wheel: P.hillMid,
  wheelLit: P.roofSnowShade,
  wheelSpoke: P.town,
  snowCap: P.roofSnowShade,
  snowCapLit: P.roofSnow,
} as const

/** A big wheel at rest: a dark cog with its teeth, a pale rim, a cross of spokes, a hub and snow on its crown. */
function yardWheel(c: Ctx, x: number, y: number, r: number): void {
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4 + Math.PI / 8
    rect(c, YARD.wheel, Math.round(x + Math.cos(a) * (r + 1) - 1.5), Math.round(y + Math.sin(a) * (r + 1) - 1.5), 3, 3)
  }
  blob(c, YARD.wheel, x, y, r)
  c.strokeStyle = YARD.wheelLit
  c.lineWidth = 1.2
  c.beginPath()
  c.arc(x, y, Math.max(1, r - 0.6), 0, Math.PI * 2)
  c.stroke()
  c.strokeStyle = YARD.wheelSpoke
  c.lineWidth = 1.4
  for (const a of [0, Math.PI / 2]) {
    c.beginPath()
    c.moveTo(x - Math.cos(a) * Math.max(1, r - 1.6), y - Math.sin(a) * Math.max(1, r - 1.6))
    c.lineTo(x + Math.cos(a) * Math.max(1, r - 1.6), y + Math.sin(a) * Math.max(1, r - 1.6))
    c.stroke()
  }
  blob(c, YARD.wheelLit, x, y, Math.max(1.2, r * 0.24))
  blob(c, YARD.snowCap, x, y - r + 1, Math.max(1.6, r * 0.55), 1.4)
}

/** The great clock's dial: thirteen marks, the thirteenth longer, thicker and amber, the hand stopped on it. */
function yardDial(c: Ctx, cx: number, cy: number, r: number): void {
  blob(c, YARD.face, cx, cy, r)
  blob(c, YARD.faceLit, cx, cy, r * 0.86)
  c.strokeStyle = YARD.rim
  c.lineWidth = Math.max(1.4, r * 0.06)
  c.beginPath()
  c.arc(cx, cy, r - c.lineWidth / 2, 0, Math.PI * 2)
  c.stroke()
  const step = (Math.PI * 2) / 13
  for (let k = 0; k < 13; k++) {
    const a = k * step
    const thirteenth = k === 0
    const inner = thirteenth ? r * 0.38 : r * 0.56
    const outer = thirteenth ? r * 0.88 : r * 0.8
    const width = thirteenth ? Math.max(2, r * 0.085) : Math.max(1.1, r * 0.04)
    c.strokeStyle = thirteenth ? YARD.window : YARD.mark
    c.lineWidth = width
    c.lineCap = thirteenth ? 'square' : 'round'
    c.beginPath()
    c.moveTo(cx + Math.sin(a) * inner, cy - Math.cos(a) * inner)
    c.lineTo(cx + Math.sin(a) * outer, cy - Math.cos(a) * outer)
    c.stroke()
  }
  c.strokeStyle = YARD.hand
  c.lineWidth = Math.max(1.6, r * 0.07)
  c.lineCap = 'round'
  c.beginPath()
  c.moveTo(cx, cy + r * 0.16)
  c.lineTo(cx, cy - r * 0.72)
  c.stroke()
  blob(c, YARD.window, cx, cy, Math.max(1.6, r * 0.09))
  blob(c, YARD.windowLit, cx, cy, Math.max(0.8, r * 0.04))
}

/**
 * The Clockmaker's Yard (B-3), the level's own sky picture (120 x 64): the great clock on its stone
 * pier, a timber crane with a wheel on its rope, a row of big wheels at rest and the workshop's one lit
 * window, on the yard's snow. Painted once through the art store at YARD_SCALE, drawn at its logical size.
 */
export function paintThirteenthYard(w: number, h: number): HTMLCanvasElement {
  return artCanvas(Math.round(w * YARD_SCALE), Math.round(h * YARD_SCALE), (c) => paintYard(c, w, h))
}

/** The yard's recipe: the whole picture from a blank canvas, in logical px. */
function paintYard(c: Ctx, w: number, h: number): void {
  c.setTransform(YARD_SCALE, 0, 0, YARD_SCALE, 0, 0)
  const ground = h - 10
  // The yard's snow: a low drift across the bottom, darker than the snow the player runs on.
  const drift: readonly (readonly [number, number])[] = [[0, ground + 2], [10, ground], [26, ground + 1], [42, ground - 1], [60, ground + 1], [76, ground], [92, ground + 1], [108, ground], [w, ground + 2]]
  poly(c, YARD.snow, ...drift, [w, h], [0, h])
  c.strokeStyle = YARD.snowLit
  c.lineWidth = 1
  c.beginPath()
  drift.forEach(([x, y], i) => (i === 0 ? c.moveTo(x, y) : c.lineTo(x, y)))
  c.stroke()
  // The workshop: a timber wall under a snow-laden roof, a chimney, and its one lit window.
  rect(c, YARD.wall, 108, 18, 5, 12)
  rect(c, YARD.snowCap, 107, 16, 7, 3)
  rect(c, YARD.wall, 88, 34, 30, h - 34)
  rect(c, YARD.wallLit, 88, 34, 3, h - 34)
  poly(c, YARD.snowCap, [84, 36], [102, 24], [122, 36])
  c.strokeStyle = YARD.snowCapLit
  c.lineWidth = 1.2
  c.beginPath()
  c.moveTo(102, 24)
  c.lineTo(86, 36)
  c.stroke()
  c.globalAlpha = 0.16
  blob(c, YARD.window, 101, 47, 10, 8)
  c.globalAlpha = 1
  rect(c, YARD.window, 97, 43, 8, 8)
  rect(c, YARD.windowLit, 99, 45, 4, 4)
  rect(c, YARD.wall, 100, 43, 2, 8)
  rect(c, YARD.wall, 97, 46, 8, 2)
  // The crane: a timber mast and jib, a rope and the wheel hanging from it.
  rect(c, YARD.wood, 42, 6, 3, h - 6)
  rect(c, YARD.woodLit, 42, 6, 1, h - 6)
  c.strokeStyle = YARD.wood
  c.lineWidth = 2.4
  c.beginPath()
  c.moveTo(43.5, 7.5)
  c.lineTo(70, 14.5)
  c.stroke()
  c.strokeStyle = YARD.snowCap
  c.lineWidth = 1
  c.beginPath()
  c.moveTo(43.5, 6.2)
  c.lineTo(70, 13.2)
  c.stroke()
  rect(c, YARD.snowCap, 69, 15, 1, 12)
  yardWheel(c, 70, 30, 4)
  // The row of big wheels at rest, standing on the yard's snow in front of the workshop.
  yardWheel(c, 54, 46, 8)
  yardWheel(c, 68, 47, 7)
  yardWheel(c, 82, 45, 9)
  // The great clock: its stone pier, a snow cap and the dial.
  rect(c, YARD.wall, 10, 35, 20, h - 35)
  rect(c, YARD.wallLit, 10, 35, 3, h - 35)
  rect(c, YARD.snowCap, 8, 33, 24, 3)
  rect(c, YARD.snowCapLit, 8, 33, 24, 1)
  yardDial(c, 20, 20, 15)
}
