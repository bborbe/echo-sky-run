// The great red mill of Windmill Meadows, inside and out: its brick, its machinery, its bell tower.
//
// The kit's one rule holds here too (`meadow.ts`): what Pip can stand on carries a dark edge and a
// terrain colour, everything else is pale and has neither. The brick is terrain; the rest is decoration.

import type { Decor } from '../../levels/art-kit.ts'
import { TILE } from '../../physics/constants.ts'
import type { MeadowInk } from './meadow.ts'
import type { TownPen } from './town.ts'

/** A deterministic hash of two integers in [0, 1). */
function hash(x: number, y: number): number {
  let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}

const BRICK_W = 12
const BRICK_H = 6

/** One pixel of the mill's red brickwork. Two close tones and thin joints: a big wall has to stay quiet. */
export function brickInk(x: number, y: number): MeadowInk {
  const course = Math.floor(y / BRICK_H)
  const down = y - course * BRICK_H
  const shifted = x + (course & 1) * (BRICK_W / 2)
  const brick = Math.floor(shifted / BRICK_W)
  if (down === BRICK_H - 1 || shifted - brick * BRICK_W === BRICK_W - 1) return 'millJoint'
  const tone = hash(brick, course)
  if (tone > 0.9) return 'millLit'
  if (tone < 0.12) return 'millShade'
  return down === 0 && tone > 0.5 ? 'millLit' : 'mill'
}

/** The pit a lift works in: a shaded shaft with a rail down either side. */
function drawPit(pen: TownPen, x: number, floor: number, w: number, h: number): void {
  pen.rect(x, floor - h, w, h, 'cellarDeep')
  pen.rect(x, floor - h, w, 4, 'cellarShade')
  for (const rail of [x + 2, x + w - 5]) {
    pen.rect(rail, floor - h, 3, h, 'cellarShade')
    for (let y = 6; y < h; y += 8) pen.rect(rail, floor - h + y, 3, 1, 'cellar')
  }
}

/** The guides of a press: two uprights banded in red, behind the head that runs between them. */
function drawPressGuides(pen: TownPen, x: number, floor: number, w: number, h: number): void {
  const top = floor - h
  // The stretch of wall the head sweeps is worn bright, so its reach shows while it is down.
  pen.rect(x, top, w, h, 'cellarLit')
  for (let y = top + 6; y < floor - 4; y += 12) pen.rect(x + 4, y, w - 8, 1, 'cellar')
  for (const px of [x - 6, x + w]) {
    for (let j = 0; j < h; j++) {
      const band = Math.floor((j + (px < x ? 0 : 6)) / 6) & 1
      pen.rect(px, top + j, 6, 1, band ? 'chalk' : 'sail')
      pen.dot(px + 5, top + j, band ? 'chalkShade' : 'sailShade')
    }
  }
}

/** The mill's upright shaft: an oak axle, hooped, with a collar where it passes a floor. */
function drawAxle(pen: TownPen, x: number, floor: number, h: number): void {
  const top = floor - h
  pen.rect(x - 5, top, 10, h, 'timber')
  pen.rect(x - 5, top, 2, h, 'timberLit')
  pen.rect(x + 3, top, 2, h, 'brickShade')
  for (let y = top + 10; y < floor - 6; y += 26) {
    pen.rect(x - 6, y, 12, 3, 'chalkDeep')
    pen.rect(x - 6, y, 12, 1, 'chalkShade')
  }
  for (const y of [top, floor - 5]) pen.rect(x - 9, y, 18, 5, 'timberLit')
}

/** A pair of millstones on their bed, with the hopper over them and flour at the lip. */
function drawMillstones(pen: TownPen, x: number, floor: number): void {
  for (let j = 0; j < 14; j++) {
    const half = 17 - Math.floor(j * 0.8)
    pen.rect(x + 24 - half, floor - 27 - j, half * 2, 1, j > 11 ? 'timber' : j % 4 === 3 ? 'timber' : 'timberLit')
  }
  pen.rect(x + 20, floor - 27, 8, 4, 'timber')
  for (const [y, ink, lit] of [[floor - 23, 'chalkShade', 'chalk'], [floor - 14, 'chalkDeep', 'chalkShade']] as const) {
    pen.rect(x + 3, y, 42, 8, ink)
    pen.rect(x + 3, y, 42, 2, lit)
    for (let i = 8; i < 42; i += 9) pen.rect(x + i, y + 3, 1, 4, lit)
  }
  pen.rect(x, floor - 6, 48, 6, 'timber')
  pen.rect(x, floor - 6, 48, 1, 'timberLit')
  pen.rect(x + 40, floor - 14, 10, 3, 'petalWhite')
  pen.rect(x + 46, floor - 11, 5, 9, 'petalWhite')
}

/** The sack hoist: a rope over a pulley with a full sack on its hook, `h` px over the floor it is measured from. */
function drawHoist(pen: TownPen, x: number, floor: number, h: number): void {
  const top = floor - h
  pen.rect(x - 14, top, 28, 4, 'timber')
  pen.rect(x - 14, top, 28, 1, 'timberLit')
  for (let dy = -5; dy <= 5; dy++) {
    for (let dx = -5; dx <= 5; dx++) if (Math.hypot(dx, dy) < 5.4) pen.dot(x + dx, top + 8 + dy, Math.hypot(dx, dy) < 2 ? 'butter' : 'timberLit')
  }
  const drop = Math.round(h * 0.42)
  pen.rect(x + 4, top + 8, 1, drop, 'fenceShade')
  const y = top + 8 + drop
  for (let j = 0; j < 16; j++) {
    const half = j < 2 ? 2 : j < 4 ? 4 : 7
    for (let i = -half; i <= half; i++) pen.dot(x + 4 + i, y + j, i > half - 2 || j === 3 ? 'fenceShade' : 'fence')
  }
  pen.rect(x + 2, y + 8, 5, 2, 'sail')
}

/** The balcony's balustrade: turned posts under a rail, cream, with the sky between them. */
function drawRailing(pen: TownPen, x: number, floor: number, w: number): void {
  for (let i = 0; i < w; i++) {
    const at = i % 32
    // A swag between the posts: a level rail would read as a ledge.
    const dip = at < 4 ? 0 : Math.round(Math.sin(((at - 4) / 28) * Math.PI) * 3)
    pen.rect(x + i, floor - 17 + dip, 1, 2, 'chalk')
    pen.dot(x + i, floor - 15 + dip, 'chalkDeep')
    if (at >= 4 && (at - 4) % 7 === 3) pen.rect(x + i, floor - 14 + dip, 2, 14 - dip, 'ruin')
  }
  pen.rect(x, floor - 3, w, 2, 'chalkShade')
  for (let i = 0; i + 4 <= w; i += 32) {
    pen.rect(x + i, floor - 20, 4, 20, 'chalk')
    pen.rect(x + i + 3, floor - 20, 1, 20, 'chalkDeep')
    pen.rect(x + i + 1, floor - 22, 2, 2, 'sailLit')
  }
}

/** The Echo's own ring on a chalk plaque: here one belongs. The bell's cot and the second lift carry one each. */
function drawRing(pen: TownPen, cx: number, cy: number): void {
  for (let dy = -13; dy <= 13; dy++) {
    for (let dx = -13; dx <= 13; dx++) {
      const r = Math.hypot(dx, dy)
      if (r > 13.4) continue
      pen.dot(cx + dx, cy + dy, r > 12 ? 'waterShade' : (r > 7 && r < 10) || (Math.abs(dx) < 2.5 && Math.abs(dy) < 2.5) ? 'waterShade' : 'pane')
    }
  }
}

/**
 * The bell's own cot, standing open on the balcony: two slender legs, a beam, a red roof. `h` is the
 * height of its beam over the floor. The bell is not here: it is the goal, and it moves.
 */
function drawBelfry(pen: TownPen, x: number, floor: number, w: number, h: number): void {
  const beam = floor - h
  const mid = x + Math.round(w / 2)
  for (const px of [x, x + w - 6]) {
    pen.rect(px, beam, 6, h, 'timber')
    pen.rect(px, beam, 2, h, 'timberLit')
    pen.rect(px - 2, floor - 6, 10, 6, 'chalkShade')
    pen.rect(px - 2, floor - 6, 10, 1, 'chalk')
  }
  // Braces under the beam, and none lower: the way in is open.
  for (let k = 0; k < 14; k++) {
    pen.rect(x + 6 + k, beam + 17 - k, 2, 3, 'timberLit')
    pen.rect(x + w - 8 - k, beam + 17 - k, 2, 3, 'timberLit')
  }
  pen.rect(x - 5, beam, w + 10, 5, 'timber')
  pen.rect(x - 5, beam, w + 10, 1, 'timberLit')
  // The roof: steep courses, wide eaves, a brass ball.
  const rise = Math.round(w * 0.42)
  for (let j = 0; j < rise; j++) {
    const half = Math.round((w / 2 + 9) * (1 - j / rise) ** 1.25) + 1
    for (let i = -half; i <= half; i++) {
      const course = j % 5 === 0 || (i + 200 + (Math.floor(j / 5) & 1) * 4) % 8 === 0
      pen.dot(mid + i, beam - 1 - j, course ? 'sailShade' : i < -half * 0.2 ? 'sailLit' : 'sail')
    }
  }
  pen.rect(mid - 1, beam - rise - 7, 2, 7, 'timber')
  pen.rect(mid - 2, beam - rise - 10, 4, 4, 'butter')
}

/** The mill's front door from outside: a chalk arch round the opening, and a lantern. */
function drawPorch(pen: TownPen, x: number, floor: number): void {
  pen.rect(x - 9, floor - 52, 9, 52, 'chalk')
  pen.rect(x - 2, floor - 52, 2, 52, 'chalkShade')
  for (let y = 8; y < 52; y += 11) pen.rect(x - 9, floor - y, 9, 1, 'chalkShade')
  // A canopy of red tiles over the step.
  for (let j = 0; j < 15; j++) {
    const reach = 30 - j * 2
    for (let i = 0; i < reach; i++) {
      const course = j % 5 === 0 || (i + (Math.floor(j / 5) & 1) * 4) % 8 === 0
      pen.dot(x - 1 - i, floor - 53 - j, course ? 'sailShade' : i > reach * 0.5 ? 'sailLit' : 'sail')
    }
  }
  pen.rect(x - 31, floor - 53, 31, 2, 'timberLit')
  pen.rect(x - 20, floor - 51, 1, 5, 'timber')
  pen.rect(x - 23, floor - 46, 7, 9, 'timber')
  pen.rect(x - 22, floor - 45, 5, 7, 'butter')
}

export type MillDecor = Extract<
  Decor,
  { kind: 'pit' | 'press' | 'axle' | 'millstones' | 'hoist' | 'railing' | 'belfry' | 'porch' | 'echoring' }
>

export function drawMillDecor(pen: TownPen, d: MillDecor): void {
  const x = Math.round(d.col * TILE)
  const floor = d.floorRow * TILE
  switch (d.kind) {
    case 'pit':
      return drawPit(pen, x, floor, Math.round(d.tiles * TILE), d.height)
    case 'press':
      return drawPressGuides(pen, x, floor, Math.round(d.tiles * TILE), d.height)
    case 'axle':
      return drawAxle(pen, x, floor, d.height)
    case 'millstones':
      return drawMillstones(pen, x, floor)
    case 'hoist':
      return drawHoist(pen, x, floor, d.height)
    case 'railing':
      return drawRailing(pen, x, floor, Math.round(d.tiles * TILE))
    case 'belfry':
      return drawBelfry(pen, x, floor, Math.round(d.tiles * TILE), d.height)
    case 'echoring':
      return drawRing(pen, x, floor - d.height)
    case 'porch':
      return drawPorch(pen, x, floor)
  }
}

export function isMillDecor(d: Decor): d is MillDecor {
  return ['pit', 'press', 'axle', 'millstones', 'hoist', 'railing', 'belfry', 'porch', 'echoring'].includes(d.kind)
}

// ---------------------------------------------------------------------------------------------------
// The bell
// ---------------------------------------------------------------------------------------------------

export const BELL_W = 30
export const BELL_H = 28

export type BellInk = 'edge' | 'brass' | 'lit' | 'dark'

/** One pixel of the bell's body, or null outside it: a crown, a waist, a flared lip. */
export function bellInk(x: number, y: number): BellInk | null {
  const half = (row: number): number =>
    row < 0 || row >= BELL_H ? -1 : row < 3 ? 3 : row < 6 ? 5 + (row - 3) * 1.6 : row < 21 ? 9.5 + ((row - 6) / 15) ** 2 * 2.6 : Math.min(14.5, 12 + (row - 20) * 0.8)
  const dx = x + 0.5 - BELL_W / 2
  if (Math.abs(dx) > half(y)) return null
  const rim = Math.abs(dx) > half(y) - 1.2 || Math.abs(dx) > half(y - 1) || y === BELL_H - 1
  if (rim) return 'edge'
  if (y === 8 || y === 20) return 'dark'
  if (dx < -2 && dx > -half(y) + 3 && dx < -half(y) + 7) return 'lit'
  return dx > half(y) * 0.45 ? 'dark' : 'brass'
}
