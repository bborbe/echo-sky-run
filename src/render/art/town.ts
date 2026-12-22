// The rooftop town of Windmill Meadows: tiled roofs, glasshouses, awnings and the house fronts under them.
//
// It follows the kit's one rule (`meadow.ts`): what Pip can stand on carries a dark edge and a terrain
// colour, everything else is pale and has neither. So a roof, a pane and an awning's cloth are terrain
// here, and the fronts, the washing and an awning's fringe are decoration.

import type { Awning, Clock, Decor, HouseFront, Laundry } from '../../levels/art-kit.ts'
import { TILE } from '../../physics/constants.ts'
import type { MeadowInk } from './meadow.ts'

/** The part of the kit's pen this file draws with. */
export interface TownPen {
  dot(x: number, y: number, ink: MeadowInk): void
  rect(x: number, y: number, w: number, h: number, ink: MeadowInk): void
}

type Conservatory = Extract<Decor, { kind: 'conservatory' }>

/** A deterministic hash of two integers in [0, 1). */
function hash(x: number, y: number): number {
  let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}

const ROOF_INKS = {
  red: { lit: 'roofLit', tile: 'roofTile', shade: 'roofShade' },
  slate: { lit: 'slateLit', tile: 'slateTile', shade: 'slateShade' },
} as const satisfies Record<string, Record<string, MeadowInk>>

/** A roof tile's width and the height of a course. */
const TILE_W = 8
const COURSE_H = 5

/** One pixel of a tiled roof, `ly` px under its top: a row of ridge caps, then scalloped courses. */
export function roofInk(x: number, ly: number, colour: 'red' | 'slate'): MeadowInk {
  const ink = ROOF_INKS[colour]
  if (ly <= 3) {
    const cap = ((x % 12) + 12) % 12
    return cap === 0 ? 'outline' : ly === 1 || cap === 1 ? ink.lit : ly === 3 ? ink.shade : ink.tile
  }
  const course = Math.floor((ly - 4) / COURSE_H)
  const down = (ly - 4) % COURSE_H
  const across = (((x + (course & 1) * (TILE_W / 2)) % TILE_W) + TILE_W) % TILE_W
  // The lower edge of a tile is round: its corners show the course below it, in shadow.
  if (across === 0 || (down === COURSE_H - 1 && (across < 3 || across > TILE_W - 3)) || (down === 0 && across > 2 && across < 6)) return ink.shade
  if (across < 3 && down < 3) return ink.lit
  return hash(Math.floor((x + (course & 1) * 4) / TILE_W), course + 7) > 0.8 ? ink.lit : ink.tile
}

/** One pixel of a glasshouse pane: a leaded frame every half tile, and glints that run down across it. */
export function glassInk(x: number, y: number): MeadowInk {
  if (x % TILE_W === 0 || y % TILE === 0) return 'glassFrame'
  const slant = (((x + y) % 24) + 24) % 24
  return slant < 3 || slant === 5 ? 'glassGlint' : 'glassPane'
}

const STRIPE_W = 8
const CLOTH = { red: ['clothRed', 'sail'], blue: ['clothBlue', 'slate'] } as const

/** An awning: a taut striped cloth to stand on, and its fringe, which is pale and hangs free. */
export function drawAwning(pen: TownPen, a: Awning): void {
  const x0 = a.fromCol * TILE
  const w = (a.toCol - a.fromCol + 1) * TILE
  const y = a.row * TILE
  const [cloth, fringe] = CLOTH[a.colour]
  pen.rect(x0, y, w, 6, 'outline')
  for (let i = 1; i < w - 1; i++) {
    const band = Math.floor(i / STRIPE_W) & 1
    pen.rect(x0 + i, y + 1, 1, 4, band ? 'clothCream' : cloth)
    const u = ((i % STRIPE_W) + 0.5) / STRIPE_W - 0.5
    const drop = 5 + Math.round(Math.sqrt(Math.max(0, 0.25 - u * u)) * 7)
    pen.rect(x0 + i, y + 6, 1, drop, band ? 'chalk' : fringe)
  }
}

const WALLS = {
  cream: ['plaster', 'plasterShade'],
  rose: ['rose', 'roseShade'],
  mint: ['mint', 'mintShade'],
  sky: ['wash', 'washShade'],
} as const satisfies Record<string, readonly [MeadowInk, MeadowInk]>

const STOREY_H = 44

/** A sash window with shutters and, on some, a box of flowers. */
function drawWindow(pen: TownPen, mid: number, top: number, shutter: MeadowInk, flowers: boolean): void {
  pen.rect(mid - 6, top - 1, 12, 19, 'chalk')
  pen.rect(mid - 5, top, 10, 17, 'window')
  pen.rect(mid - 5, top, 4, 6, 'petalBlue')
  pen.rect(mid, top, 1, 17, 'chalk')
  pen.rect(mid - 5, top + 7, 10, 1, 'chalk')
  for (const x of [mid - 11, mid + 6]) {
    pen.rect(x, top - 1, 5, 19, shutter)
    for (let k = 1; k < 18; k += 3) pen.rect(x + 1, top + k, 3, 1, 'chalk')
  }
  pen.rect(mid - 8, top + 18, 16, 2, 'timber')
  if (!flowers) return
  for (let k = 0; k < 8; k++) pen.rect(mid - 8 + k * 2, top + 15 + (k & 1), 2, 3 - (k & 1), k % 3 === 0 ? 'poppy' : k % 3 === 1 ? 'stem' : 'butter')
}

/** A house front under its roof: washed plaster in a timber frame, storey under storey. */
export function drawFront(pen: TownPen, d: HouseFront): void {
  const x0 = Math.round(d.col * TILE)
  const w = Math.round(d.tiles * TILE)
  const top = d.row * TILE
  const h = Math.round(d.height)
  const [wall, shade] = WALLS[d.wall]
  const shutter: MeadowInk = d.wall === 'cream' ? 'slate' : d.wall === 'sky' ? 'sail' : d.wall === 'rose' ? 'hedgeLit' : 'sail'
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const x = x0 + i
      const y = top + j
      // The eaves throw a shadow; the far edge turns away from the sun.
      const dim = j < 5 || i > w - 5 || hash(x >> 2, y >> 1) > 0.975
      pen.dot(x, y, dim ? shade : wall)
    }
  }
  const bays = Math.max(1, Math.round(w / 40))
  for (let s = 0; s * STOREY_H < h; s++) {
    const y = top + s * STOREY_H
    if (s > 0) {
      pen.rect(x0, y - 2, w, 3, 'timber')
      pen.rect(x0, y - 2, w, 1, 'timberLit')
    }
    for (let b = 0; b < bays; b++) {
      const mid = x0 + Math.round(((b + 0.5) * w) / bays)
      if (y + 32 <= top + h) drawWindow(pen, mid, y + 11, shutter, hash(b + d.row, s * 3 + Math.floor(d.col)) > 0.45)
    }
  }
  for (let b = 0; b <= bays; b++) {
    const x = x0 + Math.round((b * (w - 3)) / bays)
    pen.rect(x, top, 3, h, 'timber')
    pen.rect(x, top, 1, h, 'timberLit')
  }
}

/** The inside of a glasshouse: bright panes at the back, a shelf of seedlings, hanging baskets. */
export function drawConservatory(pen: TownPen, d: Conservatory): void {
  const x0 = Math.round(d.col * TILE)
  const w = Math.round(d.tiles * TILE)
  const floor = d.floorRow * TILE
  const top = floor - d.height
  for (let j = 0; j < d.height; j++) {
    for (let i = 0; i < w; i++) {
      const bar = i % 16 === 0 || j === 14
      pen.dot(x0 + i, top + j, bar ? 'chalkDeep' : (i + j) % 32 < 5 ? 'petalWhite' : 'pane')
    }
  }
  for (let i = 10; i < w - 8; i += 24) {
    pen.rect(x0 + i, top, 1, 6, 'fenceShade')
    pen.rect(x0 + i - 3, top + 6, 7, 3, 'timberLit')
    pen.rect(x0 + i - 4, top + 4, 9, 3, 'stem')
    pen.rect(x0 + i - 3 + (i % 5), top + 4, 2, 2, i % 48 < 24 ? 'poppy' : 'butter')
  }
}

/** A clock face painted on masonry: chalk, a timber rim, twelve strokes, ten past ten. */
export function drawClock(pen: TownPen, d: Clock): void {
  const cx = Math.round(d.col * TILE)
  const cy = Math.round(d.row * TILE)
  const r = d.reach
  for (let y = -r; y <= r; y++) {
    for (let x = -r; x <= r; x++) {
      const at = Math.hypot(x, y)
      if (at > r + 0.3) continue
      const mark = Math.atan2(y, x) / (Math.PI / 6)
      const near = Math.abs(mark - Math.round(mark)) * (Math.PI / 6) * at
      const stroke = at > r * 0.68 && at < r * 0.82 && near < (Math.round(mark) % 3 === 0 ? 1.6 : 0.8)
      pen.dot(cx + x, cy + y, at > r - 1 ? 'outline' : at > r - 3.4 ? 'butterShade' : stroke ? 'slate' : x + y > r * 0.7 ? 'ruin' : 'chalk')
    }
  }
  const hand = (angle: number, length: number, thick: number): void => {
    for (let k = 0; k < length * 2; k++) {
      const u = k / 2
      pen.rect(cx + Math.round(Math.cos(angle) * u - thick / 2), cy + Math.round(Math.sin(angle) * u - thick / 2), thick, thick, 'outline')
    }
  }
  hand((-5 * Math.PI) / 6, r * 0.45, 3)
  hand(-Math.PI / 6, r * 0.66, 2)
  pen.rect(cx - 1, cy - 1, 3, 3, 'butter')
}

/** Washing on a line that sags between two houses. */
export function drawLaundry(pen: TownPen, d: Laundry): void {
  const x0 = Math.round(d.col * TILE)
  const w = Math.round(d.tiles * TILE)
  const y0 = Math.round(d.row * TILE)
  const sag = (i: number): number => y0 + Math.round(4 * 6 * (i / w) * (1 - i / w))
  for (let i = 0; i < w; i++) pen.dot(x0 + i, sag(i), 'fenceShade')
  const inks = ['chalk', 'sailLit', 'butter', 'petalBlue', 'rose'] as const
  let n = 0
  for (let i = 5; i + 12 < w; i += 14 + Math.floor(hash(i, d.row) * 5)) {
    const ink = inks[Math.floor(hash(n++, Math.floor(d.col)) * inks.length)]
    const long = 9 + Math.floor(hash(i, 5) * 7)
    const wide = 8 + Math.floor(hash(i, 8) * 3)
    for (let k = 0; k < wide; k++) pen.rect(x0 + i + k, sag(i + k) + 1, 1, long + (k % 4 === 0 ? 1 : 0), k === wide - 1 ? 'fenceShade' : ink)
  }
}

/** A chimney seen behind the roofs: brick under a pale cap. Too pale and too plain to be a step. */
export function drawChimney(pen: TownPen, x: number, floor: number, h: number): void {
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < 12; i++) {
      const joint = j % 4 === 3 || (i + (Math.floor(j / 4) & 1) * 3) % 6 === 5
      pen.dot(x + i, floor - 1 - j, joint ? 'plasterShade' : i > 8 ? 'brickShade' : 'brick')
    }
  }
  pen.rect(x + 2, floor - h - 5, 3, 5, 'brickShade')
  pen.rect(x + 7, floor - h - 4, 3, 4, 'brickShade')
  pen.rect(x - 1, floor - h - 1, 14, 2, 'chalkShade')
}

/** The bay on a cellar wall where an Echo belongs: a pale blue niche in a blue frame, the Echo's ring in its middle. */
export function drawEchoBay(pen: TownPen, x0: number, floor: number, w: number, h: number): void {
  const top = floor - h
  pen.rect(x0, top, w, h, 'pane')
  for (const x of [x0, x0 + w - 3]) pen.rect(x, top, 3, h, 'water')
  pen.rect(x0, top, w, 2, 'water')
  // A band along the foot, so its width is read where he stands.
  pen.rect(x0, floor - 5, w, 5, 'water')
  pen.rect(x0, floor - 5, w, 1, 'waterLit')
  const cx = x0 + Math.round(w / 2)
  const cy = floor - Math.round(h / 2) + 2
  for (let dy = -13; dy <= 13; dy++) {
    for (let dx = -13; dx <= 13; dx++) {
      const r = Math.hypot(dx, dy)
      if ((r > 9 && r < 13) || (Math.abs(dx) < 4 && Math.abs(dy) < 4)) pen.dot(cx + dx, cy + dy, 'waterShade')
    }
  }
}

/** Blue dots along a wall, and an arrow head where they end. */
export function drawTrail(pen: TownPen, x0: number, floor: number, w: number): void {
  const y = floor - 22
  for (let i = 0; i + 14 < w; i += 11) pen.rect(x0 + i, y - 2, 5, 5, 'waterShade')
  for (let k = 0; k < 8; k++) pen.rect(x0 + w - 9 + k, y - 7 + k, 2, 15 - 2 * k, 'waterShade')
}

/** A dormer in the roof behind: a small gabled front with a lit window. */
export function drawDormer(pen: TownPen, x0: number, floor: number, red: boolean): void {
  const w = 30
  const h = 20
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) pen.dot(x0 + i, floor - 1 - j, i > w - 5 ? 'plasterShade' : 'plaster')
  pen.rect(x0 + 8, floor - 18, 14, 15, 'chalk')
  pen.rect(x0 + 9, floor - 17, 12, 13, 'window')
  pen.rect(x0 + 9, floor - 17, 5, 5, 'petalBlue')
  pen.rect(x0 + 14, floor - 17, 1, 13, 'chalk')
  pen.rect(x0 + 9, floor - 11, 12, 1, 'chalk')
  // The gable: steep courses down to a pale eave.
  for (let j = 0; j < 15; j++) {
    for (let i = -4 + j; i < w + 4 - j; i++) {
      const course = j % 4 === 0 || (i + (Math.floor(j / 4) & 1) * 4 + 8) % 8 === 0
      pen.dot(x0 + i, floor - h - j, red ? (course ? 'sailShade' : i < w / 2 ? 'sailLit' : 'sail') : course ? 'chalkDeep' : 'slate')
    }
  }
  pen.rect(x0 - 4, floor - h, w + 8, 2, 'timberLit')
}

/** Washing out on a roof: a line between two poles. */
export function drawDryingLine(pen: TownPen, x0: number, floor: number, w: number): void {
  drawLaundry(pen, { col: (x0 + 1) / TILE, row: (floor - 36) / TILE, tiles: (w - 2) / TILE })
  for (const x of [x0, x0 + w - 2]) {
    pen.rect(x, floor - 38, 2, 38, 'timberLit')
    pen.rect(x - 3, floor - 37, 8, 1, 'timber')
  }
}

/** A long box of flowers. */
export function drawPlanter(pen: TownPen, x0: number, floor: number, w: number): void {
  pen.rect(x0, floor - 7, w, 7, 'timberLit')
  pen.rect(x0, floor - 2, w, 2, 'timber')
  for (let i = 1; i < w - 2; i += 3) {
    const h = 2 + Math.floor(hash(x0 + i, floor) * 5)
    pen.rect(x0 + i, floor - 7 - h, 1, h, 'stem')
    pen.rect(x0 + i - 1, floor - 9 - h, 3, 3, (['poppy', 'butter', 'petalWhite', 'sailLit'] as const)[Math.floor(hash(i, x0) * 4)])
  }
}
