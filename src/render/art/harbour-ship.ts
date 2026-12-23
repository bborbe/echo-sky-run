// The airship of Brasswater Harbour from close by: the gas bag that carries her, her keel, her spars, ropes and
// sails, the gulls' nests, and what the nets on the dock hang from.
//
// All of it is scenery, so it keeps scenery's rules (`harbour.ts`): pale inks alone, never a dark edge. A sail has
// no straight line for a top or a side, and it moves, so nobody takes it for a floor or a wall.

import type { Aloft, HarbourDecor, Sail, TilePoint } from '../../levels/art-kit.ts'
import { TILE } from '../../physics/constants.ts'
import type { DecorInk } from './harbour.ts'
import { hash } from './kit-grid.ts'

/** What this file asks of the harbour's pen: scenery inks only. */
interface Pen {
  dot(x: number, y: number, ink: DecorInk): void
  rect(x: number, y: number, w: number, h: number, ink: DecorInk): void
}

type Px = readonly [x: number, y: number]
const px = ([col, row]: TilePoint): Px => [Math.round(col * TILE), Math.round(row * TILE)]

/** Every px of a line from `a` to `b`, hanging `sag` px through in its middle. */
function along(a: Px, b: Px, sag: number, at: (x: number, y: number, i: number) => void): void {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]) + sag * 2)))
  for (let i = 0; i <= n; i++) {
    const u = i / n
    at(Math.round(a[0] + (b[0] - a[0]) * u), Math.round(a[1] + (b[1] - a[1]) * u + 4 * sag * u * (1 - u)), i)
  }
}

function rope(pen: Pen, a: Px, b: Px, sag = 0): void {
  along(a, b, sag, (x, y, i) => pen.dot(x, y, i % 4 === 0 ? 'hemp' : 'hempShade'))
}

function beam(pen: Pen, a: Px, b: Px, lit: DecorInk, dark: DecorInk): void {
  along(a, b, 0, (x, y) => {
    pen.rect(x, y, 2, 2, dark)
    pen.dot(x, y, lit)
  })
}

// ---------------------------------------------------------------------------------------------------
// The ship
// ---------------------------------------------------------------------------------------------------

/** The gas bag: cream cloth over ribs, a brass band, a navy belly and a brass nose, as on the ships of the horizon. */
function drawEnvelope(pen: Pen, a: Extract<Aloft, { kind: 'envelope' }>): void {
  const [nose, midY] = px(a.nose)
  const middle = Math.round(a.middleCol * TILE)
  const keel = Math.round(a.keelRow * TILE)
  const deep = keel - midY
  const long = middle - nose
  for (let x = nose; x < middle + long; x++) {
    const u = (x - middle) / long
    // Blunt at the nose, like the painted ones.
    const half = Math.round(deep * Math.pow(Math.max(0, 1 - Math.abs(u) ** 2.4), 0.55))
    for (let y = Math.max(0, midY - half); y <= midY + half; y++) {
      const v = (y - midY) / Math.max(1, half)
      const fromEdge = midY + half - y
      // The ribs bow with the bag: nearly upright amidships, leaning in at the nose.
      const rib = (((x - middle + Math.round(v * v * 14 * Math.sign(u))) % 46) + 46) % 46
      let ink: DecorInk
      if (x - nose < 26 - Math.abs(v) * 8) ink = v < -0.1 ? 'giltLit' : v < 0.45 ? 'gilt' : 'giltShade'
      else if (v < 0.62) ink = rib === 0 ? 'canvasShade' : v > 0.52 ? 'canvasShade' : 'canvas'
      else if (v < 0.7) ink = v < 0.64 ? 'giltLit' : rib < 3 ? 'giltShade' : 'gilt'
      else ink = fromEdge === 0 ? 'navyHaze' : rib === 0 ? 'navyHaze' : v < 0.8 ? 'navyLit' : 'navy'
      pen.dot(x, y, ink)
    }
  }
}

/** Her bottom, drawn in as a boat's is, with a brass band and an engine on its bracket. */
function drawKeel(pen: Pen, a: Extract<Aloft, { kind: 'keel' }>): void {
  const x0 = Math.round(a.fromCol * TILE)
  const y0 = Math.round(a.row * TILE)
  for (let v = 0; v < a.height; v++) {
    const t = v / a.height
    const from = x0 + Math.round(6 + 70 * t * t)
    for (let x = from; x < x0 + 40 * TILE; x++) {
      const plate = (x + (Math.floor(v / 11) % 2) * 20) % 40 === 0
      const ink: DecorInk =
        v < 3 ? (v === 0 ? 'giltLit' : 'gilt') : v === a.height - 1 || x < from + 2 ? 'navyLit' : v % 11 === 0 || plate ? 'navyLit' : t < 0.55 ? 'navyHaze' : 'navy'
      pen.dot(x, y0 + v, ink)
    }
  }
  const ex = Math.round(a.engineCol * TILE)
  const ey = y0 + a.height + 16
  beam(pen, [ex + 10, y0 + a.height - 2], [ex + 14, ey - 4], 'ironLit', 'iron')
  beam(pen, [ex + 30, y0 + a.height - 2], [ex + 24, ey - 4], 'ironLit', 'iron')
  for (let v = -7; v <= 7; v++) {
    const w = Math.round(Math.sqrt(1 - (v / 8) ** 2) * 22)
    pen.rect(ex + 20 - w + 3, ey + v, w * 2 - 3, 1, v < -3 ? 'giltLit' : v > 3 ? 'giltShade' : 'gilt')
  }
  pen.rect(ex + 12, ey - 6, 2, 13, 'giltShade')
  pen.rect(ex + 26, ey - 6, 2, 13, 'giltShade')
  pen.rect(ex - 6, ey - 2, 6, 4, 'iron')
  // The propeller, edge on.
  for (let v = -20; v <= 20; v++) {
    const w = Math.abs(v) < 3 ? 2 : Math.abs(v) > 16 ? 2 : 4
    pen.rect(ex - 8, ey + v, w, 1, v < 0 ? 'woodLit' : 'wood')
  }
  pen.rect(ex - 9, ey - 2, 4, 5, 'giltLit')
}

/** A round pole of pine, brass at both ends and roped to what it carries here and there. */
function drawSpar(pen: Pen, a: Px, b: Px): void {
  along(a, b, 0, (x, y, i) => {
    pen.dot(x, y - 1, 'pileLit')
    pen.dot(x, y, i % 28 < 3 ? 'hemp' : 'pile')
    pen.dot(x, y + 1, i % 28 < 3 ? 'hempShade' : 'pileShade')
  })
  for (const [x, y] of [a, b]) {
    pen.rect(x - 1, y - 2, 4, 5, 'gilt')
    pen.rect(x - 1, y - 2, 4, 1, 'giltLit')
  }
}

/** Half the nest's width, how deep it is, and where its three eggs lie. */
export const NEST = { reach: 17, deep: 11, eggs: [-11, -1, 9] } as const

/** A bowl of twigs with loose ends, and three eggs over its rim. */
function drawNest(pen: Pen, a: Extract<Aloft, { kind: 'nest' }>): void {
  const [cx, rim] = px(a.at)
  if (a.under !== undefined) {
    const top = (a.under + 1) * TILE
    for (const side of [-1, 1]) {
      rope(pen, [cx + side * (NEST.reach - 5), top], [cx + side * (NEST.reach - 1), rim + 2])
      pen.rect(cx + side * (NEST.reach - 5) - 2, top, 5, 2, 'iron')
    }
  }
  for (const [i, dx] of NEST.eggs.entries()) {
    for (let v = 0; v < 8; v++) {
      const w = [2, 3, 4, 4, 4, 4, 4, 4][v]
      for (let u = -w; u < w; u++) pen.dot(cx + dx + u, rim - 6 + v, u >= w - 2 || u === -w ? 'canvasShade' : (u + 9 + v * 3 + i) % 7 === 0 ? 'wood' : 'flagWhite')
    }
  }
  for (let v = 0; v < NEST.deep; v++) {
    const w = Math.round(NEST.reach * Math.sqrt(1 - (v / NEST.deep) ** 2))
    for (let u = -w; u <= w; u++) {
      const twig = (u + v * 2 + 200) % 7
      const tone = hash((u + v * 2) >> 1, v)
      pen.dot(cx + u, rim + v, v === 0 ? 'hemp' : twig === 0 ? 'pileShade' : twig < 3 && tone > 0.4 ? 'hemp' : tone < 0.35 ? 'woodShade' : 'wood')
    }
  }
  // Twigs that stick out.
  for (const [u, v, dx, dy] of [[-16, 1, -1, -1], [-15, 4, -1, 0], [16, 1, 1, -1], [15, 5, 1, 0], [-8, 9, -1, 1], [9, 9, 1, 1]] as const) {
    for (let k = 0; k < 5; k++) pen.dot(cx + u + dx * k, rim + v + dy * (k >> 1), k < 3 ? 'woodShade' : 'pileShade')
  }
}

export function drawAloft(pen: Pen, a: Aloft): void {
  if (a.kind === 'envelope') drawEnvelope(pen, a)
  else if (a.kind === 'keel') drawKeel(pen, a)
  else if (a.kind === 'spar') drawSpar(pen, px(a.from), px(a.to))
  else if (a.kind === 'stay') rope(pen, px(a.from), px(a.to), a.sag)
  else drawNest(pen, a)
}

// ---------------------------------------------------------------------------------------------------
// The sails
// ---------------------------------------------------------------------------------------------------

/** The steps of one gust, from slack to full and back. */
export const SAIL_FRAMES = 12
/** Room round the corners for the belly and the flutter of the edges. */
const SAIL_MARGIN = 6
/** The width of one length of cloth. */
const CLOTH_W = 19

interface PaintedSail {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  readonly paint: (pen: Pen) => void
}

/**
 * One sail at one step of the wind. Its middle bellies out to the right and its foot is drawn up in a bow; folds
 * run across it from the wind's side to the other, and the free edge flutters.
 */
export function paintSail(sail: Sail, step: number): PaintedSail {
  const corners = [...sail.head, ...sail.foot].map(px)
  const xs = corners.map(([x]) => x)
  const ys = corners.map(([, y]) => y)
  const x0 = Math.min(...xs) - SAIL_MARGIN
  const y0 = Math.min(...ys) - SAIL_MARGIN
  const w = Math.max(...xs) + Math.ceil(sail.belly * 1.2) + SAIL_MARGIN - x0
  const h = Math.max(...ys) + SAIL_MARGIN - y0
  const [hl, hr, fl, fr] = corners
  const wind = (step / SAIL_FRAMES) * Math.PI * 2
  const wide = Math.max(hr[0] - hl[0], fr[0] - fl[0])
  const tall = Math.max(fl[1] - hl[1], fr[1] - hr[1])
  const blue = sail.cloth === 'blue'
  /** Where a point of the cloth is, `s` across it and `t` down it. */
  const place = (s: number, t: number): Px => {
    const left = hl[0] + (fl[0] - hl[0]) * t
    const right = hr[0] + (fr[0] - hr[0]) * t
    const top = hl[1] + (hr[1] - hl[1]) * s
    const low = fl[1] + (fr[1] - fl[1]) * s
    const full = Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.02)) * (0.85 + 0.2 * Math.sin(wind - t * 2.2))
    const flutter = s * t * 2.2 * Math.sin(wind * 2 - t * 9)
    return [
      left + (right - left) * s + sail.belly * full * (0.35 + 0.65 * s) + flutter - x0,
      // The foot is cut in a bow, so no sail ends in a level edge.
      top + (low - top) * t - 0.13 * wide * Math.sin(Math.PI * s) * t * t * (1 + 0.25 * Math.sin(wind)) - y0,
    ]
  }
  const paint = (pen: Pen): void => {
    const [ns, nt] = [Math.ceil(wide * 1.5), Math.ceil(tall * 1.4)]
    const lengths = Math.max(3, Math.round(wide / CLOTH_W))
    const tealAt = (length: number): boolean => length % 3 === 1
    for (let j = 0; j <= nt; j++) {
      const t = j / nt
      for (let i = 0; i <= ns; i++) {
        const s = i / ns
        // Long folds that run down with the cloth and wander across it with the wind.
        const fold = Math.sin(s * 15 + t * 2.4 - wind) * Math.sin(Math.PI * (0.08 + t * 0.84)) + 0.25 * Math.sin(t * 7 + wind)
        let ink: DecorInk
        if (blue) ink = fold > 0.72 ? 'navyHaze' : 'navy'
        else if (tealAt(Math.min(lengths - 1, Math.floor(s * lengths)))) ink = fold < -0.85 ? 'roof' : 'roofLit'
        else ink = fold < -0.85 ? 'canvasShade' : fold > 1.1 ? 'flagWhite' : 'canvas'
        const [x, y] = place(s, t)
        pen.dot(x, y, ink)
      }
    }
    // The seams between the lengths, and the rope sewn round the whole sail.
    for (let j = 0; j <= nt; j++) {
      const t = j / nt
      for (let k = 1; k < lengths; k++) {
        const [x, y] = place(k / lengths, t)
        pen.dot(x, y, blue ? 'navyHaze' : tealAt(k) || tealAt(k - 1) ? 'roof' : 'canvasShade')
      }
      for (const s of [0, 1]) {
        const [x, y] = place(s, t)
        pen.rect(x - s, y, 2, 1, blue ? 'navyHaze' : 'hempShade')
      }
    }
    for (let i = 0; i <= ns; i++) {
      const [x, y] = place(i / ns, 1)
      pen.rect(x, y - 1, 1, 2, blue ? 'navyHaze' : 'hempShade')
    }
  }
  return { x: x0, y: y0, w, h, paint }
}

// ---------------------------------------------------------------------------------------------------
// What the nets on the dock hang from
// ---------------------------------------------------------------------------------------------------

type Piece<K extends HarbourDecor['kind']> = Extract<HarbourDecor, { kind: K }>

/** The brass block a rope runs through, its top at `y`. */
function pulley(pen: Pen, x: number, y: number): void {
  pen.rect(x - 3, y, 7, 6, 'gilt')
  pen.rect(x - 2, y - 1, 5, 1, 'giltLit')
  pen.rect(x - 2, y + 6, 5, 1, 'giltShade')
  pen.rect(x - 1, y + 2, 3, 2, 'iron')
}

/** The sling that takes a net's spar at both ends, from a hook at `y` down to `net`. */
function sling(pen: Pen, x: number, y: number, net: number): void {
  for (const side of [-1, 1]) rope(pen, [x, y], [x + side * 7, net])
}

/** An iron post and arm with a raking strut, a block at the arm's end, and the net's sling. */
export function drawDavit(pen: Pen, d: Piece<'davit'>): void {
  const x = Math.round(d.col * TILE)
  const floor = d.floorRow * TILE
  const top = floor - d.height
  const end = x + d.reach
  pen.rect(x, top, 1, d.height, 'ironLit')
  pen.rect(x + 1, top, 3, d.height, 'iron')
  pen.rect(x - 2, floor - 4, 8, 4, 'iron')
  pen.rect(x - 2, floor - 4, 8, 1, 'ironLit')
  pen.rect(x - 1, top - 2, 6, 2, 'gilt')
  beam(pen, [x + 2, top + 14], [x + Math.round(d.reach * 0.7), top + 3], 'ironLit', 'iron')
  pen.rect(x, top, end - x + 2, 3, 'iron')
  pen.rect(x, top, end - x + 2, 1, 'ironLit')
  pulley(pen, end, top + 3)
  sling(pen, end, top + 10, d.netRow * TILE)
}

/** Two timbers lashed at their heads, one foot on either side of the hatch, and the net's rope from their block. */
export function drawSheerlegs(pen: Pen, d: Piece<'sheerlegs'>): void {
  const mid = Math.round((d.col + 0.5) * TILE)
  const floor = d.floorRow * TILE
  const top = floor - d.height
  for (const side of [-1, 1]) {
    const foot = mid + side * 17
    along([mid - side * 3, top], [foot, floor - 3], 0, (x, y) => {
      pen.dot(x - 1, y, 'pileLit')
      pen.dot(x, y, 'pile')
      pen.dot(x + 1, y, 'pileShade')
    })
    pen.rect(foot - 4, floor - 3, 8, 3, 'iron')
    pen.rect(foot - 4, floor - 3, 8, 1, 'ironLit')
  }
  pen.rect(mid - 4, top + 3, 9, 3, 'hemp')
  pen.rect(mid - 4, top + 5, 9, 1, 'hempShade')
  pulley(pen, mid, top + 8)
  sling(pen, mid, top + 15, floor)
}

/** Half the width of the crane's mast. */
const MAST = 11

/** A dock crane: a lattice mast on a shoe, a cab with a lit window, a stayed jib, and a cable to each net. */
export function drawCrane(pen: Pen, d: Piece<'crane'>): void {
  const mid = Math.round(d.col * TILE)
  const floor = d.floorRow * TILE
  const head = floor - d.height
  const tip = px(d.jib)
  const heel: Px = [mid + MAST, head + 8]
  // The mast: two posts and a zigzag between them.
  for (let y = head + 26, i = 0; y < floor - 6; y += 22, i++) {
    const to = Math.min(floor - 6, y + 22)
    beam(pen, [i % 2 ? mid + MAST - 1 : mid - MAST, y], [i % 2 ? mid - MAST : mid + MAST - 1, to], 'navyPale', 'navyLit')
  }
  for (const x of [mid - MAST, mid + MAST - 3]) {
    pen.rect(x, head + 20, 1, floor - head - 20, 'navyPale')
    pen.rect(x + 1, head + 20, 3, floor - head - 20, 'navyHaze')
  }
  pen.rect(mid - MAST - 6, floor - 7, MAST * 2 + 12, 7, 'navy')
  pen.rect(mid - MAST - 6, floor - 7, MAST * 2 + 12, 1, 'navyPale')
  // The jib: a lower and an upper boom that meet at its tip, laced together.
  const upper: Px = [heel[0], heel[1] - 15]
  const at = (from: Px, t: number): Px => [from[0] + (tip[0] - from[0]) * t, from[1] + (tip[1] - from[1]) * t]
  const bays = Math.max(4, Math.round((tip[0] - heel[0]) / 20))
  for (let i = 0; i < bays; i++) along(at(i % 2 ? upper : heel, i / bays), at(i % 2 ? heel : upper, (i + 1) / bays), 0, (x, y) => pen.dot(x, y, 'navyLit'))
  beam(pen, heel, tip, 'navyPale', 'navy')
  beam(pen, upper, tip, 'navyPale', 'navyHaze')
  // The A-frame behind the cab and its stay to the tip.
  const peak: Px = [mid - 8, head - 34]
  beam(pen, [mid - 14, head], peak, 'navyPale', 'navyHaze')
  beam(pen, [mid + 6, head], peak, 'navyPale', 'navyHaze')
  along(peak, tip, 0, (x, y) => pen.dot(x, y, 'navyLit'))
  // The cab.
  pen.rect(mid - 20, head, 40, 24, 'navy')
  pen.rect(mid - 20, head, 40, 2, 'navyPale')
  pen.rect(mid - 20, head + 22, 40, 2, 'navyLit')
  pen.rect(mid + 3, head + 6, 13, 10, 'giltShade')
  pen.rect(mid + 4, head + 7, 11, 8, 'pane')
  pen.rect(mid + 5, head + 8, 3, 4, 'flagWhite')
  for (let u = -17; u < 0; u += 4) pen.rect(mid + u, head + 7, 2, 9, 'navyLit')
  pulley(pen, tip[0], tip[1])
  for (const fall of d.falls) {
    const [col, row] = px(fall)
    const x = col + TILE / 2
    const jibY = Math.round(heel[1] + ((x - heel[0]) / (tip[0] - heel[0])) * (tip[1] - heel[1]))
    const hook = Math.max(jibY + 2, row - 22)
    pen.rect(x, jibY, 1, hook - jibY, 'iron')
    if (row - hook >= 14) pulley(pen, x, hook)
    sling(pen, x, Math.min(hook + 7, row - 6), row)
  }
}
