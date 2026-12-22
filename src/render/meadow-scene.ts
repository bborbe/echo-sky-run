// Windmill Meadows' painted horizon: the kit's answer to the base sky's three soft layers.
//
// Four strips, far to near — clouds, distant ranges, the landmark hills, and the meadow crest just
// behind the play layer. Each is painted once and scrolled; the one thing that moves on its own is the
// windmill's sails, a single cached sprite drawn rotated. Nothing is drawn below HAZE_TOP, so a gap in
// the ground still shows only sky (parallax.ts).
//
// The strips are blurred by distance and their colours stay light: depth here is pale and soft, the
// play layer is dark-edged and crisp, and that is what keeps the two apart.

import { MEADOW_PAINT as P } from './art/palette.ts'
import { VIEW_H } from './camera.ts'
import { HAZE_TOP } from './parallax.ts'
import { blob, cumulus, poly, rect, ridge, rng, shade, type Ctx, type Ridge, type SceneLayer } from './scene-brush.ts'

/** The great mill's place in the landmark strip: its foot, and the hub its sails turn on. */
export const MILL = { x: 306, base: 168, hubY: 66, sailR: 60 } as const
/** Frames per full turn of the sails: a slow, working mill. */
export const SAIL_TURN_F = 900
/** The sun, as a share of the view's width and a screen row. Morning: low and to the left. */
export const SUN = { x: 0.3, y: 62 } as const

function hillPath(c: Ctx, width: number, top: Ridge): void {
  c.beginPath()
  c.moveTo(0, VIEW_H)
  for (let x = 0; x <= width; x += 2) c.lineTo(x, top(x))
  c.lineTo(width, VIEW_H)
  c.closePath()
}

/** A hill: lit along its crest, cooler below, with brush dabs following the slope. */
function hill(c: Ctx, width: number, top: Ridge, lit: string, body: string, low: string, dabs: number, seed: number): void {
  hillPath(c, width, top)
  c.fillStyle = shade(c, 0, 110, 0, 180, lit, body, low)
  c.fill()
  c.save()
  hillPath(c, width, top)
  c.clip()
  const r = rng(seed)
  for (let i = 0; i < dabs; i++) {
    const x = r() * width
    const y = top(x) + 2 + r() * r() * 46
    c.globalAlpha = 0.3 + 0.3 * r()
    c.fillStyle = r() > 0.5 ? lit : low
    c.beginPath()
    c.ellipse(x, y, 4 + r() * 9, 0.7 + r() * 1.1, (top(x + 4) - top(x - 4)) / 8, 0, Math.PI * 2)
    c.fill()
  }
  c.globalAlpha = 1
  // The crest catches the morning.
  c.strokeStyle = lit
  c.lineWidth = 2.4
  c.beginPath()
  for (let x = 0; x <= width; x += 2) c.lineTo(x, top(x) + 0.8)
  c.stroke()
  c.restore()
}

/** A round tree, lit from the left. */
function tree(c: Ctx, x: number, y: number, s: number): void {
  rect(c, P.timber, x - 0.8 * s, y - 5 * s, 1.6 * s, 6 * s)
  blob(c, P.meadowShade, x + 1.6 * s, y - 8 * s, 6.5 * s, 6 * s)
  blob(c, P.tree, x, y - 9.5 * s, 6.4 * s)
  blob(c, P.hedgeLit, x - 1.6 * s, y - 11 * s, 4.6 * s)
  blob(c, P.treeLit, x - 2.6 * s, y - 12.4 * s, 2.6 * s)
}

function poplar(c: Ctx, x: number, y: number, s: number): void {
  blob(c, P.meadowShade, x + 0.8 * s, y - 10 * s, 3.2 * s, 11 * s)
  blob(c, P.tree, x, y - 10.5 * s, 2.9 * s, 11 * s)
  blob(c, P.treeLit, x - 1 * s, y - 12 * s, 1.3 * s, 8 * s)
}

/** A ploughed field lying on a slope: a skewed quad with furrows running to the horizon. */
function field(c: Ctx, x: number, y: number, w: number, h: number, skew: number, base: string, furrow: string): void {
  poly(c, base, [x, y], [x + w, y - 2], [x + w + skew, y + h - 1], [x + skew - w * 0.12, y + h + 1])
  c.strokeStyle = furrow
  c.lineWidth = 0.8
  for (let i = 1; i < 8; i++) {
    const t = i / 8
    c.beginPath()
    c.moveTo(x + w * t, y - 2 * t)
    c.lineTo(x + skew - w * 0.12 + w * 1.12 * t, y + h + 1 - 2 * t)
    c.stroke()
  }
}

/** The great windmill, all but its sails: a plastered tower on brick, a gallery, a red cap. */
function mill(c: Ctx, x: number, base: number, hubY: number, shadow = true): void {
  const top = hubY + 8
  const wide = (y: number): number => 14 + ((y - top) / (base - top)) * 13
  const at = (y: number, side: number): readonly [number, number] => [x + side * wide(y), y]
  // Its long morning shadow falls away to the right.
  if (shadow) {
    c.globalAlpha = 0.45
    poly(c, P.meadowShade, [x + 10, base - 3], [x + 104, base - 1], [x + 118, base + 6], [x - 14, base + 5])
    c.globalAlpha = 1
  }

  poly(c, shade(c, x - 27, 0, x + 27, 0, P.chalk, P.plaster, P.plasterShade), at(top, -1), at(top, 1), at(base, 1), at(base, -1))
  // Bricks showing through the plaster.
  const r = rng(5)
  for (let i = 0; i < 44; i++) {
    const y = top + 8 + r() * (base - top - 34)
    const u = r() * 1.7 - 0.85
    c.globalAlpha = 0.5
    rect(c, r() > 0.5 ? P.brick : P.plasterShade, x + u * wide(y) - 2, y, 4, 1.6)
  }
  c.globalAlpha = 1
  const skirt = base - 22
  poly(c, shade(c, x - 27, 0, x + 27, 0, P.brick, P.brick, P.brickShade), at(skirt, -1), at(skirt, 1), at(base, 1), at(base, -1))
  for (let y = skirt + 3; y < base; y += 4) {
    c.globalAlpha = 0.55
    rect(c, P.plasterShade, x - wide(y), y, wide(y) * 2, 0.7)
    c.globalAlpha = 1
  }
  // The door and its arch.
  rect(c, P.chalk, x - 7, base - 16, 14, 16)
  blob(c, P.chalk, x, base - 16, 7)
  rect(c, P.timber, x - 5, base - 15, 10, 15)
  blob(c, P.timber, x, base - 15, 5)
  rect(c, P.timberLit, x - 4, base - 15, 1.2, 15)
  // Windows, each with a lit sill.
  for (const [wx, wy, s] of [
    [-5, base - 62, 1],
    [7, base - 74, 0.85],
  ] as const) {
    rect(c, P.chalk, x + wx - 4.4 * s, wy - 6 * s, 8.8 * s, 13 * s)
    rect(c, P.window, x + wx - 3 * s, wy - 4.6 * s, 6 * s, 10 * s)
    rect(c, P.chalk, x + wx - 0.5, wy - 4.6 * s, 1, 10 * s)
    rect(c, P.chalk, x + wx - 3 * s, wy, 6 * s, 1)
    rect(c, P.brick, x + wx - 5 * s, wy + 7 * s, 10 * s, 1.8)
  }
  // The gallery, on brackets.
  const g = base - 40
  const gw = wide(g) + 9
  for (const side of [-1, 1]) {
    poly(c, P.timber, [x + side * (gw - 2), g + 2], [x + side * wide(g), g + 2], [x + side * wide(g + 9), g + 10])
  }
  rect(c, P.timber, x - gw, g, gw * 2, 3)
  rect(c, P.timberLit, x - gw, g, gw * 2, 1.2)
  rect(c, P.timberLit, x - gw, g - 8, gw * 2, 1.1)
  for (let i = 0; i <= 10; i++) rect(c, i % 2 ? P.timberLit : P.timber, x - gw + (i * (gw * 2 - 1.2)) / 10, g - 8, 1.2, 8)
  // The cap: a red dome with a pale brim and a brass ball.
  c.save()
  c.beginPath()
  c.rect(x - 30, hubY - 40, 60, top - hubY + 40)
  c.clip()
  blob(c, P.sailShade, x, top, 19, 25)
  blob(c, P.sail, x - 2, top, 16.5, 24)
  blob(c, P.sailLit, x - 6, top - 1, 7, 18)
  c.restore()
  rect(c, P.plasterShade, x - 19.5, top - 1.5, 39, 3.6)
  rect(c, P.chalk, x - 19.5, top - 1.5, 34, 1.6)
  blob(c, P.butterShade, x, top - 26.5, 2.4)
  blob(c, P.butter, x - 0.6, top - 27, 1.5)
}

/** A small mill on a far ridge: the shape alone, its sails at rest. */
function farMill(c: Ctx, x: number, y: number, s: number, colour: string): void {
  poly(c, colour, [x - 2.4 * s, y - 14 * s], [x + 2.4 * s, y - 14 * s], [x + 4 * s, y + 2], [x - 4 * s, y + 2])
  blob(c, colour, x, y - 14 * s, 3 * s, 3.6 * s)
  c.save()
  c.translate(x, y - 14 * s)
  c.rotate(0.5)
  for (let i = 0; i < 4; i++) {
    c.rotate(Math.PI / 2)
    rect(c, colour, 1.5 * s, -0.4 * s, 10.5 * s, 2.3 * s)
  }
  c.restore()
}

/** Chalk arches: a white sea-cliff left standing inland, turf on top and daylight through it. */
function chalkArches(c: Ctx, x: number, base: number, s: number): void {
  const X = (u: number): number => x + u * s
  const Y = (v: number): number => base - v * s
  // The crown, left to right: a craggy headland that steps down towards the smaller arch.
  const crown: readonly (readonly [number, number])[] = [
    [-60, -12], [-58, 14], [-54, 27], [-55, 38], [-48, 47], [-36, 50], [-26, 48], [-14, 51], [-2, 49],
    [6, 43], [14, 41], [24, 38], [34, 37], [42, 31], [45, 20], [51, 10], [56, -12],
  ]
  const body = (dx: number): void => {
    crown.forEach(([u, v], i) => (i === 0 ? c.moveTo(X(u) + dx, Y(v)) : c.lineTo(X(u) + dx, Y(v))))
    c.closePath()
  }
  const outline = (dx: number): void => {
    c.beginPath()
    body(dx)
    // Two openings, wound as holes.
    c.moveTo(X(-40) + dx, Y(-12))
    c.bezierCurveTo(X(-42) + dx, Y(22), X(-34) + dx, Y(34), X(-24) + dx, Y(33))
    c.bezierCurveTo(X(-10) + dx, Y(32), X(-7) + dx, Y(16), X(-8) + dx, Y(-12))
    c.closePath()
    c.moveTo(X(9) + dx, Y(-12))
    c.bezierCurveTo(X(8) + dx, Y(14), X(14) + dx, Y(25), X(21) + dx, Y(24))
    c.bezierCurveTo(X(31) + dx, Y(23), X(34) + dx, Y(8), X(35) + dx, Y(-12))
    c.closePath()
  }
  c.save()
  // The far wall of each opening, in shadow, then the lit face over it.
  c.save()
  c.beginPath()
  body(0)
  c.clip()
  outline(4 * s)
  c.fillStyle = P.chalkDeep
  c.fill('evenodd')
  c.restore()
  outline(0)
  c.fillStyle = shade(c, X(-60), 0, X(56), 0, P.chalk, P.chalk, P.chalkShade)
  c.fill('evenodd')
  outline(0)
  c.clip('evenodd')
  // Bedding lines in the chalk.
  const r = rng(19)
  c.strokeStyle = P.chalkShade
  c.lineCap = 'round'
  for (let i = 0; i < 34; i++) {
    const u = -60 + r() * 112
    const v = 2 + Math.floor(r() * 8) * 5.4
    c.lineWidth = (0.6 + r() * 0.8) * s
    c.beginPath()
    c.moveTo(X(u), Y(v))
    c.lineTo(X(u + 5 + r() * 13), Y(v - 0.6 + r()))
    c.stroke()
  }
  // Turf along the crown, trimmed to the cliff's own outline so it never overhangs the air.
  for (let i = 0; i <= 34; i++) {
    const u = -53 + (i / 34) * 96
    const next = Math.max(1, crown.findIndex(([cu]) => cu > u && cu > -48))
    const [u0, v0] = crown[next - 1]
    const [u1, v1] = crown[next]
    const v = v0 + ((v1 - v0) * (u - u0)) / (u1 - u0)
    blob(c, P.meadowShade, X(u), Y(v - 2.4 - 1.6 * r()), 3.8 * s, (2 + 2.4 * r()) * s)
    blob(c, P.meadowLit, X(u - 0.6), Y(v - 0.4), 3.4 * s, 2.2 * s)
  }
  c.restore()
}

/** The hilltop water tower: a striped tank on braced timber legs under a slate cone. */
function waterTower(c: Ctx, x: number, base: number, s: number): void {
  const line = (x0: number, y0: number, x1: number, y1: number, w: number, colour: string): void => {
    c.strokeStyle = colour
    c.lineWidth = w * s
    c.beginPath()
    c.moveTo(x + x0 * s, base - y0 * s)
    c.lineTo(x + x1 * s, base - y1 * s)
    c.stroke()
  }
  for (const [a, b] of [
    [0, 14],
    [14, 27],
  ] as const) {
    const wa = 14 - a * 0.16
    const wb = 14 - b * 0.16
    line(-wa, a, wb, b, 0.9, P.timber)
    line(wa, a, -wb, b, 0.9, P.timber)
    line(-wb, b, wb, b, 1.3, P.timber)
  }
  line(4, 0, 3, 30, 1.8, P.timber)
  line(-14, -2, -9.6, 30, 2.2, P.timberLit)
  line(14, -2, 9.6, 30, 2.2, P.timber)
  const tank = shade(c, x - 15 * s, 0, x + 15 * s, 0, P.chalk, P.plaster, P.plasterShade)
  c.fillStyle = tank
  c.fillRect(x - 15 * s, base - 54 * s, 30 * s, 25 * s)
  rect(c, P.sail, x - 15 * s, base - 47 * s, 30 * s, 9 * s)
  rect(c, P.sailLit, x - 15 * s, base - 47 * s, 8 * s, 9 * s)
  rect(c, P.sailShade, x + 8 * s, base - 47 * s, 7 * s, 9 * s)
  rect(c, P.timber, x - 17 * s, base - 30 * s, 34 * s, 2.4 * s)
  for (const v of [50, 36]) rect(c, P.plasterShade, x - 15 * s, base - v * s, 30 * s, 0.9 * s)
  poly(c, P.slate, [x - 18 * s, base - 53 * s], [x, base - 68 * s], [x + 18 * s, base - 53 * s])
  poly(c, P.chalkDeep, [x - 18 * s, base - 53 * s], [x, base - 68 * s], [x - 5 * s, base - 53 * s])
  blob(c, P.butter, x, base - 69 * s, 1.8 * s)
}

/**
 * The bell in its roofed cot on a balcony at the mill's gallery, drawn from the mill's foot in the mill's
 * own units: what the way up is for, seen from the fields.
 */
export function paintGalleryBell(c: Ctx, swing: number): void {
  // A long balcony on raking struts: the cot stands at its end, clear of the sails.
  const deck = -62
  const mid = 71
  for (const [x, y] of [[40, -40], [62, -44]] as const) poly(c, P.timber, [x, deck + 2], [x + 5, deck + 2], [20, y], [20, y - 5])
  rect(c, P.timber, 16, deck, 72, 4)
  rect(c, P.timberLit, 16, deck, 72, 1.5)
  for (let x = 24; x < 56; x += 7) rect(c, P.timberLit, x, deck - 7, 1.2, 7)
  rect(c, P.timberLit, 18, deck - 7.6, 38, 1.2)
  for (const x of [mid - 13, mid + 10.4]) rect(c, P.timber, x, deck - 32, 2.6, 32)
  // The gable, dark inside, so the bell stands out.
  poly(c, P.window, [mid - 12, deck - 12], [mid + 12, deck - 12], [mid + 12, deck - 32], [mid, deck - 41], [mid - 12, deck - 32])
  poly(c, P.sail, [mid, deck - 48], [mid + 18, deck - 33], [mid + 16, deck - 28], [mid, deck - 41], [mid - 16, deck - 28], [mid - 18, deck - 33])
  poly(c, P.sailLit, [mid, deck - 48], [mid, deck - 44], [mid - 17, deck - 30], [mid - 18, deck - 33])
  c.save()
  c.translate(mid, deck - 38)
  c.rotate(swing)
  poly(c, P.butterShade, [-2.6, 0], [2.6, 0], [5.4, 4], [6.4, 15], [9.4, 20], [-9.4, 20], [-6.4, 15], [-5.4, 4])
  poly(c, P.butter, [-2.6, 0], [0.8, 0], [1.6, 4], [1.8, 15], [2.6, 20], [-9.4, 20], [-6.4, 15], [-5.4, 4])
  blob(c, P.butterShade, 0, 21.4, 2.1)
  c.restore()
}

/** Tower height from its foot to the hub, as `mill` is drawn at its own size. */
const MILL_H = MILL.base - MILL.hubY

/**
 * The mill a level's own windmill prop turns on: the horizon's great mill, near. Drawn at one world
 * pixel per camera pixel, in full colour, and without the dark edge every solid carries.
 */
export const NEAR_MILL = {
  /** The sails' reach: past the treads' circle, so a tread rides on its spar rather than at its tip. */
  sailR: 114,
  /** The tower sprite's half width and its headroom over the hub, for a tower `hubH` px tall. */
  halfW: (hubH: number): number => Math.ceil(40 * (hubH / MILL_H)),
  head: (hubH: number): number => Math.ceil(24 * (hubH / MILL_H)),
} as const

/** The near mill's tower, its foot on the canvas's bottom edge and its hub `hubH` px above it. */
export function paintNearTower(c: Ctx, hubH: number): void {
  const s = hubH / MILL_H
  c.save()
  c.scale(s, s)
  mill(c, NEAR_MILL.halfW(hubH) / s, NEAR_MILL.head(hubH) / s + MILL_H, NEAR_MILL.head(hubH) / s, false)
  c.restore()
}

const CLOUD_W = 900
const RANGE_W = 860
const LAND_W = 1100
const CREST_W = 780

function paintClouds(c: Ctx): void {
  const cloud = (x: number, y: number, s: number, seed: number): void => cumulus(c, x, y, s, seed, P.cloudShade, P.cloudWarm)
  cloud(120, 46, 0.85, 3)
  cloud(196, 60, 0.5, 9)
  cloud(400, 92, 0.7, 4)
  cloud(470, 42, 1, 12)
  cloud(640, 70, 0.6, 21)
  cloud(770, 38, 0.9, 33)
}

function paintRanges(c: Ctx): void {
  const back = ridge(RANGE_W, 122, [2, 9, 0.4], [5, 4, 2.1], [9, 1.6, 0.9])
  hill(c, RANGE_W, back, P.chalkShade, P.rangeFar, P.rangeFar, 40, 1)
  const front = ridge(RANGE_W, 138, [3, 7, 2.6], [7, 2.4, 0.3])
  hill(c, RANGE_W, front, P.chalkShade, P.rangeNear, P.rangeNear, 60, 2)
  farMill(c, 226, front(226), 1.1, P.chalkShade)
  farMill(c, 252, front(252), 0.8, P.chalkShade)
  farMill(c, 610, front(610), 1, P.chalkShade)
}

function paintLand(c: Ctx): void {
  const r = rng(77)
  const roll = ridge(LAND_W, 146, [2, 7, 5.2], [5, 5, 1.1])
  // Two of the back hills rise to a knoll, and each knoll carries a water tower.
  const knoll = (x: number, at: number): number => 17 * Math.exp(-(((x - at) / 34) ** 2))
  const back: Ridge = (x) => roll(x) - knoll(x, 394) - knoll(x, 960)
  // The arches stand on the back hill, so its turf buries their feet.
  chalkArches(c, 104, 158, 1.12)
  chalkArches(c, 652, 160, 1.35)
  hill(c, LAND_W, back, P.meadowLit, P.meadow, P.meadowShade, 120, 3)
  field(c, 168, back(168) + 5, 46, 16, 16, P.field, P.fieldShade)
  field(c, 440, back(440) + 4, 52, 15, -14, P.field, P.fieldShade)
  field(c, 536, back(536) + 5, 44, 14, 10, P.field, P.fieldShade)
  field(c, 780, back(780) + 5, 60, 16, -12, P.field, P.fieldShade)
  waterTower(c, 394, back(394) + 3, 0.95)
  waterTower(c, 960, back(960) + 3, 0.95)
  for (const x of [30, 40, 216, 228, 446, 458, 520, 742, 880, 894, 1040]) poplar(c, x, back(x) + 3, 0.7 + 0.3 * r())

  const front = ridge(LAND_W, 159, [3, 4, 4.4], [8, 1.6, 0.2])
  hill(c, LAND_W, front, P.meadowLit, P.meadow, P.meadowShade, 160, 4)
  // Poppy drifts on the near slope: the red that ties the horizon to the flowers at Pip's feet.
  for (const [from, to] of [[196, 256], [336, 410], [590, 690], [900, 980]] as const) {
    for (let i = 0; i < 90; i++) {
      const x = from + ((r() + r()) / 2) * (to - from)
      blob(c, r() > 0.35 ? P.poppy : P.poppyLit, x, front(x) + 2 + r() * 7, 0.9 + r() * 0.5, 0.75)
    }
  }
  for (const x of [252, 262, 350, 362, 374, 560, 572, 700, 838, 850, 1010]) tree(c, x, front(x) + 3, 0.8 + 0.4 * r())
}

function paintCrest(c: Ctx): void {
  const r = rng(41)
  const top = ridge(CREST_W, 170, [2, 5, 1.2], [5, 3, 0.4])
  for (let x = 6; x < CREST_W; x += 9 + r() * 24) {
    const s = 4 + r() * 6
    blob(c, P.meadowShade, x + 1.4, top(x) + 1, s, s * 0.8)
    blob(c, P.hedge, x, top(x), s * 0.94, s * 0.78)
    blob(c, P.hedgeLit, x - s * 0.25, top(x) - s * 0.24, s * 0.6, s * 0.44)
  }
  hill(c, CREST_W, top, P.meadowLit, P.meadow, P.hedge, 120, 6)
  // Poppies, far enough away to be dabs of red.
  for (let i = 0; i < 110; i++) {
    const patch = Math.floor(r() * 5) * 156 + 50
    const x = patch + (r() + r() - 1) * 46
    blob(c, r() > 0.3 ? P.poppy : P.poppyLit, x, top(x) + 1 + r() * 9, 1.1 + r() * 0.6, 0.9)
  }
}

/**
 * The morning itself: gold gathered low under the sun, laid over the ranges and behind the near hills.
 * Painted for the view, not scrolled — light does not move when the camera does.
 */
export function paintMorning(c: Ctx, viewW: number): void {
  const x = viewW * SUN.x
  c.save()
  // Wider than tall: a band of light along the horizon rather than a spot.
  c.translate(x, 132)
  c.scale(1.9, 0.55)
  const g = c.createRadialGradient(0, 0, 6, 0, 0, 112)
  g.addColorStop(0, 'rgba(255,224,130,0.85)')
  g.addColorStop(0.5, 'rgba(255,232,160,0.45)')
  g.addColorStop(1, 'rgba(255,240,196,0)')
  c.fillStyle = g
  c.fillRect(-120, -120, 240, 240)
  c.restore()
}

/**
 * The valley under a level that stands over a chasm: a strip of its own, from the hills' feet to the bottom
 * of the view. It is the one meadow scenery that shows in a gap, so it has to be plainly far down: under the
 * near slopes, one wooded ridge after another stands out of its own bank of mist, each with smaller trees and
 * a paler tone than the one above it. A ridge is loose clumps of round tree tops, well under the level's floor:
 * no line to stand on, and nothing pointed.
 */
export const VALLEY = { top: 128, height: 152, width: 900, factor: 0.24 } as const

/** The wooded ridges that show below the level's floor: how big their tree tops are, how strong their tone is. */
const WOODS = [
  { base: 87, tree: 4.6, tone: 0.6, waves: [[5, 6, 0.4], [12, 3, 2]] },
  { base: 101, tree: 2.9, tone: 0.46, waves: [[7, 6, 3.1], [15, 2, 1]] },
  { base: 113, tree: 1.8, tone: 0.34, waves: [[8, 5, 5.2], [17, 2, 0.4]] },
] as const

/** Painted with its top row at 0, on a canvas `VALLEY.width` by `VALLEY.height`. */
export function paintValley(c: Ctx): void {
  const { width: W, height: H } = VALLEY
  // Out of nothing behind the hills' own feet, down into pale mist.
  const air = c.createLinearGradient(0, 0, 0, H)
  for (const [at, colour] of [[0, `${P.meadowShade}00`], [0.2, P.meadowShade], [0.36, P.hedgeLit], [0.5, P.mint], [0.7, P.wash], [1, P.wash]] as const) air.addColorStop(at, colour)
  c.fillStyle = air
  c.fillRect(0, 0, W, H)
  const r = rng(63)
  /** A slope from its crest down to where the mist takes it. */
  const slope = (top: Ridge, base: number, deep: number, colour: string): void => {
    const fall = c.createLinearGradient(0, base - 8, 0, base + deep)
    fall.addColorStop(0, colour)
    fall.addColorStop(1, `${colour}00`)
    c.beginPath()
    c.moveTo(0, H)
    for (let x = 0; x <= W; x += 2) c.lineTo(x, top(x))
    c.lineTo(W, H)
    c.closePath()
    c.fillStyle = fall
    c.fill()
  }
  // The near slopes, still green: fields and round trees, as on the hills over them.
  for (const { base, colour, size, waves } of [
    { base: 44, colour: P.meadowShade, size: 2.6, waves: [[5, 7, 2.2], [11, 3, 0.6]] },
    { base: 60, colour: P.meadow, size: 1.9, waves: [[4, 7, 4], [9, 4, 1.2]] },
  ] as const) {
    const top = ridge(W, base, ...waves)
    slope(top, base, 24, colour)
    for (let i = 0; i < 9; i++) {
      const x = 20 + r() * (W - 70)
      const w = size * (7 + r() * 6)
      c.globalAlpha = 0.6
      poly(c, P.field, [x, top(x) + 3], [x + w, top(x + w) + 3], [x + w * 1.2, top(x + w) + 3 + size * 2], [x + w * 0.1, top(x) + 3 + size * 2])
    }
    for (let i = 0; i < 150; i++) {
      const x = size * 2 + r() * (W - size * 4)
      if (Math.sin(x / 31 + base) < -0.1) continue
      c.globalAlpha = 0.5
      blob(c, P.hedge, x, top(x) + r() * r() * 14, size * (0.8 + r() * 0.7), size * (0.7 + r() * 0.4))
    }
    c.globalAlpha = 1
  }
  for (const { base, tree: size, tone, waves } of WOODS) {
    // The bank of mist this ridge stands out of the far side of.
    const bank = c.createLinearGradient(0, base - size - 20, 0, base)
    bank.addColorStop(0, `${P.wash}00`)
    bank.addColorStop(1, `${P.wash}E6`)
    c.fillStyle = bank
    c.fillRect(0, base - size - 20, W, H)
    const top = ridge(W, base, ...waves)
    c.globalAlpha = tone * 0.6
    slope(top, base, 12, P.hedgeLit)
    // Its woods: round tops in clumps, two deep, with clearings where only the mist is.
    c.globalAlpha = tone
    for (let x = size * 2; x < W - size * 2; x += size * (0.5 + r() * 0.7)) {
      if (Math.sin(x / 23 + base) + Math.sin(x / 9.7) * 0.5 < -0.35) continue
      const y = top(x) + (r() - 0.35) * size * 2.2
      const wide = size * (0.75 + r() * 0.5)
      blob(c, P.meadowShade, x, y, wide, wide * 0.86)
      blob(c, P.hedgeLit, x - wide * 0.25, y - wide * 0.3, wide * 0.55, wide * 0.42)
    }
    c.globalAlpha = 1
  }
}

/** The kit's strips, far to near. The sails turn between `land` and `crest`. */
export const MEADOW_LAYERS: readonly SceneLayer[] = [
  { name: 'clouds', factor: 0.03, width: CLOUD_W, blur: 0.5, fadeFrom: 120, fadeTo: HAZE_TOP, drift: 0.02, paint: paintClouds },
  { name: 'ranges', factor: 0.08, width: RANGE_W, blur: 0.8, fadeFrom: 146, fadeTo: HAZE_TOP, paint: paintRanges },
  { name: 'land', factor: 0.2, width: LAND_W, blur: 0.35, fadeFrom: 164, fadeTo: HAZE_TOP, paint: paintLand },
  { name: 'crest', factor: 0.42, width: CREST_W, blur: 0.3, fadeFrom: 170, fadeTo: HAZE_TOP, paint: paintCrest },
]

/** The great mill, on a strip of its own so a level can bring it forward. By default it scrolls with `land`. */
export const MILL_LAYER: SceneLayer = {
  name: 'mill', factor: 0.2, width: LAND_W, blur: 0.35, fadeFrom: 164, fadeTo: HAZE_TOP,
  paint: (c) => {
    // A cream path climbs to its door.
    poly(c, P.path, [MILL.x - 4, MILL.base - 1], [MILL.x + 4, MILL.base - 1], [MILL.x - 34, 182], [MILL.x - 56, 182])
    mill(c, MILL.x, MILL.base, MILL.hubY)
  },
}

/** The four sails, centred on a square of side `2 × MILL.sailR + 4`, painted once and turned as one sprite. */
export function paintSails(c: Ctx): void {
  const mid = MILL.sailR + 2
  c.save()
  c.translate(mid, mid)
  for (let i = 0; i < 4; i++) {
    c.rotate(Math.PI / 2)
    // The cloth, set to one side of its spar and laced to it.
    poly(c, i % 2 ? P.sail : P.sailLit, [15, 1], [MILL.sailR, 1], [MILL.sailR, 15], [15, 12])
    poly(c, P.sailShade, [15, 9.4], [MILL.sailR, 12], [MILL.sailR, 15], [15, 12])
    c.fillStyle = P.chalk
    for (let k = 0; k < 6; k++) c.fillRect(15 + k * 8.8, 1, 0.9, 12 + k * 0.5)
    c.fillRect(15, 5.6, MILL.sailR - 15, 0.8)
    rect(c, P.chalk, MILL.sailR - 4, 1, 4, 14)
    rect(c, P.timber, 0, -1.6, MILL.sailR, 3)
    rect(c, P.timberLit, 0, -1.6, MILL.sailR, 1.2)
  }
  blob(c, P.timber, 0, 0, 5.4)
  blob(c, P.butterShade, 0, 0, 3.8)
  blob(c, P.butter, -0.8, -0.8, 2.3)
  c.restore()
}
