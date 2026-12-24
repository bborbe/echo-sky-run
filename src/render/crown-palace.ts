// The palace of time, as it stands in the haze behind a Crown of Hours level: five fronts, no two alike, with open sky
// between them. A tower with the palace's clock, a long gallery, two spires with a bridge, an observatory, and the gate
// under the crown. Every clock stands at five minutes to twelve.
//
// Each front is painted from its middle `x` and the row `base` its foot stands on; the clouds in front hide the foot.

import { CROWN_PAINT as P } from './art/palette.ts'
import { blob, poly, rect, shade, type Ctx } from './scene-brush.ts'

/** A wall in evening light from the left: a bright edge, the face, and its shaded side. */
function wall(c: Ctx, x: number, top: number, w: number, base: number): void {
  c.fillStyle = shade(c, x - w / 2, 0, x + w / 2, 0, P.stoneLit, P.stone, P.stone, P.stoneShade)
  c.fillRect(x - w / 2, top, w, base - top)
}
/** A ledge that stands out on both sides. */
function ledge(c: Ctx, x: number, y: number, w: number, h = 2.4): void {
  rect(c, P.stoneShade, x - w / 2, y, w, h)
  rect(c, P.stoneLit, x - w / 2, y, w, h * 0.45)
}
/** Tall arched windows in a row, `n` of them over the width `w`; some are lit. */
function windows(c: Ctx, x: number, y: number, w: number, n: number, high: number, lit = 0): void {
  const step = w / n
  const half = Math.min(2.6, step * 0.27)
  for (let i = 0; i < n; i++) {
    const u = x - w / 2 + (i + 0.5) * step
    const ink = (i * 7 + Math.round(y)) % 5 < lit ? P.pane : P.stoneDeep
    blob(c, ink, u, y, half)
    rect(c, ink, u - half, y, half * 2, high)
  }
}
/** A gilded dome like an onion, with its ball and point. */
function dome(c: Ctx, x: number, foot: number, w: number, high = w * 0.92): void {
  const half = w / 2
  const curve = (side: 1 | -1, reach: number): void => {
    c.bezierCurveTo(x + side * reach * 1.16, foot - high * 0.34, x + side * reach * 0.66, foot - high * 0.72, x, foot - high)
  }
  const shell = (ink: string, left: number, right: number): void => {
    c.fillStyle = ink
    c.beginPath()
    c.moveTo(x - left, foot)
    curve(-1, left)
    c.lineTo(x, foot - high)
    c.bezierCurveTo(x + right * 0.66, foot - high * 0.72, x + right * 1.16, foot - high * 0.34, x + right, foot)
    c.closePath()
    c.fill()
  }
  shell(P.roofShade, half, half)
  shell(P.roof, half, half * 0.45)
  c.globalAlpha = 0.9
  shell(P.roofLit, half * 0.8, -half * 0.3)
  c.globalAlpha = 1
  rect(c, P.roofShade, x - 0.6, foot - high - w * 0.2 - 3, 1.2, w * 0.2 + 5)
  blob(c, P.roofLit, x, foot - high - w * 0.08, Math.max(1.2, w * 0.055))
}
/** A steep pointed roof. */
function spire(c: Ctx, x: number, foot: number, w: number, high: number): void {
  poly(c, P.roofShade, [x - w / 2, foot], [x, foot - high], [x + w / 2, foot])
  poly(c, P.roof, [x - w / 2, foot], [x, foot - high], [x + w * 0.12, foot])
  poly(c, P.roofLit, [x - w / 2, foot], [x, foot - high], [x - w * 0.22, foot])
  rect(c, P.roofShade, x - 0.5, foot - high - 5, 1, 7)
}
/** A long narrow flag at a roof's point. */
function pennant(c: Ctx, x: number, y: number): void {
  rect(c, P.roofShade, x - 0.4, y - 9, 0.9, 10)
  poly(c, P.velvet, [x + 0.5, y - 9], [x + 11, y - 6.6], [x + 0.5, y - 4])
  poly(c, P.velvetLit, [x + 0.5, y - 9], [x + 11, y - 6.6], [x + 0.5, y - 7])
}
/** A velvet banner with a gold hem and a cut foot. */
function banner(c: Ctx, x: number, y: number, w: number, h: number): void {
  poly(c, P.velvet, [x - w / 2, y], [x + w / 2, y], [x + w / 2, y + h], [x, y + h - w * 0.5], [x - w / 2, y + h])
  rect(c, P.velvetLit, x - w / 2 + w * 0.16, y, w * 0.2, h - w * 0.4)
  rect(c, P.roofLit, x - w / 2 - 0.8, y - 1.2, w + 1.6, 1.6)
  blob(c, P.roofLit, x, y + h * 0.4, w * 0.2)
}
/** The palace's clock: ivory in a gold ring, five minutes to twelve. */
function clock(c: Ctx, x: number, y: number, r: number): void {
  blob(c, P.stoneDeep, x, y, r * 1.2)
  blob(c, P.roof, x, y, r * 1.12)
  blob(c, P.face, x, y, r * 0.94)
  c.strokeStyle = P.numeral
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6
    c.lineWidth = i % 3 === 0 ? r * 0.1 : r * 0.055
    c.beginPath()
    c.moveTo(x + Math.cos(a) * r * 0.68, y + Math.sin(a) * r * 0.68)
    c.lineTo(x + Math.cos(a) * r * 0.84, y + Math.sin(a) * r * 0.84)
    c.stroke()
  }
  for (const [turn, long, wide] of [[-Math.PI / 6, 0.68, 0.075], [-0.04, 0.42, 0.12]] as const) {
    c.lineWidth = r * wide
    c.beginPath()
    c.moveTo(x - Math.sin(turn) * r * 0.12, y + Math.cos(turn) * r * 0.12)
    c.lineTo(x + Math.sin(turn) * r * long, y - Math.cos(turn) * r * long)
    c.stroke()
  }
  blob(c, P.numeral, x, y, r * 0.09)
}
/** A row of small posts under a rail. */
function balustrade(c: Ctx, x: number, y: number, w: number): void {
  for (let u = -w / 2 + 1; u < w / 2; u += 3.4) rect(c, P.stone, x + u, y - 4, 1.4, 4)
  rect(c, P.stoneLit, x - w / 2, y - 5.2, w, 1.5)
}
/** An open arch, the sky seen through it. */
function hollow(c: Ctx, x: number, top: number, w: number, base: number): void {
  c.save()
  c.globalCompositeOperation = 'destination-out'
  blob(c, '#000000', x, top + w / 2, w / 2)
  rect(c, '#000000', x - w / 2, top + w / 2, w, base - top - w / 2)
  c.restore()
}

/** 1: the great tower with the clock, and the lower towers that lean on it. */
function clockTower(c: Ctx, x: number, base: number): void {
  for (const [u, w, h] of [[-62, 15, 40], [64, 15, 46]] as const) {
    wall(c, x + u, base - h, w, base)
    windows(c, x + u, base - h + 11, w, 2, 8)
    ledge(c, x + u, base - h, w + 4)
    spire(c, x + u, base - h, w + 3, 27)
  }
  for (const [u, w, h] of [[-38, 31, 34], [39, 33, 38]] as const) {
    wall(c, x + u, base - h, w, base)
    windows(c, x + u, base - h + 13, w, 4, 10, 1)
    ledge(c, x + u, base - h, w + 4)
    dome(c, x + u, base - h, w)
  }
  wall(c, x, base - 104, 44, base)
  for (const u of [-19.5, 19.5]) rect(c, u < 0 ? P.stoneLit : P.stoneDeep, x + u - 1.6, base - 104, 3.2, 104)
  ledge(c, x, base - 104, 51, 3.4)
  ledge(c, x, base - 56, 48)
  clock(c, x, base - 80, 17.5)
  windows(c, x, base - 47, 18, 3, 20, 2)
  for (const u of [-15, 15]) banner(c, x + u, base - 52, 6.4, 34)
  dome(c, x, base - 104, 45, 38)
  pennant(c, x, base - 151)
}

/** 2: the long gallery: a row of open arches between two pavilions, statues along its roof. */
function gallery(c: Ctx, x: number, base: number): void {
  wall(c, x, base - 50, 150, base)
  for (let i = 0; i < 9; i++) {
    const u = x - 64 + i * 16
    hollow(c, u, base - 40, 9.4, base - 6)
    rect(c, P.stoneLit, u - 7.4, base - 42, 1.6, 42)
    rect(c, P.stoneDeep, u + 5, base - 34, 1, 28)
    if (i % 2 === 1) banner(c, u, base - 40, 5, 17)
  }
  ledge(c, x, base - 52, 156, 3)
  balustrade(c, x, base - 52, 150)
  for (let i = 0; i < 8; i++) {
    const u = x - 56 + i * 16
    rect(c, P.stone, u - 1.6, base - 60, 3.2, 3)
    poly(c, i % 3 === 1 ? P.roof : P.stoneLit, [u - 1.8, base - 60], [u - 1.2, base - 67], [u + 1.2, base - 67], [u + 1.8, base - 60])
    blob(c, i % 3 === 1 ? P.roofLit : P.stoneLit, u, base - 68.6, 1.5)
  }
  for (const u of [-86, 86]) {
    wall(c, x + u, base - 66, 30, base)
    windows(c, x + u, base - 50, 26, 3, 14, 2)
    windows(c, x + u, base - 24, 26, 3, 12)
    ledge(c, x + u, base - 34, 32)
    ledge(c, x + u, base - 66, 35, 3)
    poly(c, P.stone, [x + u - 17, base - 66], [x + u, base - 78], [x + u + 17, base - 66])
    poly(c, P.stoneLit, [x + u - 17, base - 66], [x + u, base - 78], [x + u, base - 75.6], [x + u - 13, base - 66])
    blob(c, P.roof, x + u, base - 70.4, 2.6)
    pennant(c, x + u, base - 77)
  }
}

/** 3: two slender spires, and the bridge high between them with the hour bell under it. */
function spires(c: Ctx, x: number, base: number): void {
  for (const [u, h] of [[-34, 92], [34, 80]] as const) {
    wall(c, x + u, base - h, 20, base)
    rect(c, P.stoneLit, x + u - 10, base - h, 2.4, h)
    for (const v of [h - 12, h - 34, 22]) windows(c, x + u, base - v, 14, 2, 9, 1)
    for (const v of [h - 26, h - 48]) ledge(c, x + u, base - v, 23, 1.8)
    ledge(c, x + u, base - h, 26, 3)
    spire(c, x + u, base - h, 25, 46)
    for (const s of [-1, 1]) spire(c, x + u + s * 11, base - h, 5, 14)
    pennant(c, x + u, base - h - 48)
  }
  // The bridge: a flat walk on one wide arch.
  c.fillStyle = P.stone
  c.beginPath()
  c.moveTo(x - 25, base - 62)
  c.lineTo(x + 25, base - 62)
  c.lineTo(x + 25, base - 40)
  c.quadraticCurveTo(x, base - 68, x - 25, base - 40)
  c.closePath()
  c.fill()
  rect(c, P.stoneShade, x - 25, base - 60, 50, 1.2)
  ledge(c, x, base - 63, 52, 2)
  balustrade(c, x, base - 63, 48)
  // The bell hangs still.
  rect(c, P.roofShade, x - 0.6, base - 55, 1.2, 8)
  poly(c, P.roof, [x - 3.4, base - 47], [x + 3.4, base - 47], [x + 5, base - 37], [x + 7, base - 34], [x - 7, base - 34], [x - 5, base - 37])
  poly(c, P.roofLit, [x - 3.4, base - 47], [x - 1, base - 47], [x - 2.4, base - 34], [x - 7, base - 34], [x - 5, base - 37])
  blob(c, P.roofShade, x, base - 32.6, 1.7)
  for (const [u, h, w] of [[-58, 26, 26], [57, 32, 24]] as const) {
    wall(c, x + u, base - h, w, base)
    windows(c, x + u, base - h + 10, w, 3, 9)
    ledge(c, x + u, base - h, w + 3)
    balustrade(c, x + u, base - h, w)
  }
}

/** 4: the observatory: a wide round hall under a dome with an open slit, and the rings of the sky on its roof. */
function observatory(c: Ctx, x: number, base: number): void {
  wall(c, x, base - 30, 118, base)
  windows(c, x, base - 19, 112, 11, 14, 1)
  ledge(c, x, base - 31, 123, 3)
  balustrade(c, x, base - 31, 118)
  wall(c, x, base - 60, 78, base - 34)
  for (let i = 0; i < 9; i++) rect(c, i < 4 ? P.stoneLit : P.stoneShade, x - 37 + i * 9, base - 59, 1.8, 25)
  windows(c, x, base - 52, 72, 8, 12, 3)
  ledge(c, x, base - 62, 84, 3)
  // The dome: ribs, and the slit with the telescope in it.
  c.save()
  c.beginPath()
  c.rect(x - 60, base - 110, 120, 48)
  c.clip()
  blob(c, P.roofShade, x, base - 62, 38, 39)
  blob(c, P.roof, x - 4, base - 62, 33, 37)
  blob(c, P.roofLit, x - 14, base - 66, 17, 27)
  blob(c, P.roof, x - 9, base - 62, 17, 31)
  c.strokeStyle = P.roofShade
  c.lineWidth = 0.9
  for (const w of [12, 25, 35]) {
    c.beginPath()
    c.ellipse(x, base - 62, w, 38.6, 0, Math.PI, Math.PI * 2)
    c.stroke()
  }
  poly(c, P.numeral, [x + 7, base - 62], [x + 5, base - 98], [x + 13, base - 95], [x + 17, base - 62])
  c.restore()
  const along = (t: number, side: number): readonly [number, number] => [x + 9 + t * 0.64 - side * 0.77, base - 70 - t * 0.77 - side * 0.64]
  for (const [from, to, half] of [[0, 20, 4.4], [18, 34, 3.4], [33, 37, 4.6]] as const) {
    poly(c, P.roofShade, along(from, half), along(to, half), along(to, -half), along(from, -half))
    poly(c, P.roofLit, along(from, half), along(to, half), along(to, half * 0.3), along(from, half * 0.3))
  }
  // The rings stand on the lower roof.
  const [rx, ry] = [x - 74, base - 54]
  wall(c, rx, base - 34, 25, base)
  windows(c, rx, base - 24, 22, 2, 12)
  ledge(c, rx, base - 35, 29)
  poly(c, P.roofShade, [rx - 5, base - 35], [rx - 1.2, base - 42], [rx + 1.2, base - 42], [rx + 5, base - 35])
  c.lineWidth = 1.7
  for (const [ink, wide, turn] of [[P.roof, 14, 0], [P.roofShade, 5, 0.5], [P.roofLit, 5, -0.8]] as const) {
    c.strokeStyle = ink
    c.beginPath()
    c.ellipse(rx, ry, wide, 14, turn, 0, Math.PI * 2)
    c.stroke()
  }
  blob(c, P.pane, rx, ry, 2.8)
  wall(c, x + 72, base - 48, 18, base)
  windows(c, x + 72, base - 34, 14, 2, 16, 1)
  ledge(c, x + 72, base - 48, 22)
  dome(c, x + 72, base - 48, 19)
}

/** 5: the gate under the crown: one arch as high as a tower, its two halves flanked by stairs of roofs. */
function crownGate(c: Ctx, x: number, base: number): void {
  for (const s of [-1, 1] as const) {
    for (const [u, h, w] of [[78, 26, 24], [58, 42, 24], [39, 60, 20]] as const) {
      wall(c, x + s * u, base - h, w, base)
      windows(c, x + s * u, base - h + 11, w - 2, 3, h > 40 ? 14 : 9, u === 58 ? 2 : 0)
      ledge(c, x + s * u, base - h, w + 3)
    }
    spire(c, x + s * 78, base - 26, 9, 24)
    dome(c, x + s * 58, base - 42, 17)
  }
  wall(c, x, base - 88, 66, base)
  hollow(c, x, base - 72, 34, base)
  c.strokeStyle = P.roof
  c.lineWidth = 2.4
  c.beginPath()
  c.arc(x, base - 55, 18.4, Math.PI, Math.PI * 2)
  c.stroke()
  for (const u of [-18.4, 18.4]) rect(c, u < 0 ? P.roofLit : P.roof, x + u - 1.2, base - 55, 2.4, 55)
  for (const u of [-26, 26]) banner(c, x + u, base - 74, 7.4, 46)
  ledge(c, x, base - 90, 74, 3.6)
  // The crown, as wide as the gate.
  const y = base - 90
  poly(c, P.roof, [x - 25, y], [x - 29, y - 24], [x - 16, y - 12], [x - 11, y - 30], [x, y - 14], [x + 11, y - 30], [x + 16, y - 12], [x + 29, y - 24], [x + 25, y])
  poly(c, P.roofLit, [x - 25, y], [x - 29, y - 24], [x - 16, y - 12], [x - 11, y - 30], [x - 6, y - 22], [x - 10, y])
  poly(c, P.roofShade, [x + 8, y], [x + 16, y - 12], [x + 29, y - 24], [x + 25, y])
  rect(c, P.roofShade, x - 25.4, y - 6, 50.8, 4)
  for (const [u, v] of [[-29, 25.6], [-11, 31.6], [11, 31.6], [29, 25.6]] as const) blob(c, P.roofLit, x + u, y - v, 2.5)
  for (const u of [-16, 0, 16]) blob(c, u === 0 ? P.velvetLit : P.velvet, x + u, y - 4, 1.9)
}

/** How wide the strip is, and where each front stands on it. */
export const PALACE_W = 1500
export const PALACE_FRONTS = [
  { name: 'clock tower', x: 336, reach: 72, paint: clockTower },
  { name: 'gallery', x: 566, reach: 104, paint: gallery },
  { name: 'spires', x: 790, reach: 72, paint: spires },
  { name: 'observatory', x: 1012, reach: 90, paint: observatory },
  { name: 'crown gate', x: 1246, reach: 92, paint: crownGate },
] as const
const FOOT = 166

export function paintPalace(c: Ctx): void {
  for (const front of PALACE_FRONTS) front.paint(c, front.x, FOOT)
}
