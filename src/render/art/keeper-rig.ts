// The Prism Keeper himself: a huge hunched mole in basalt armour, drawn from a handful of numbers. A pose is
// those numbers (`KeeperPose`), so he moves between any two of them instead of switching. Pure: a pose goes in,
// inks come out. `keeper-poses.ts` says which pose belongs to which moment of the fight, `keeper-draw.ts` puts
// him on the canvas.
//
// Everything here faces RIGHT. (0, 0) is the top left corner of his 56 x 88 box, y 88 is the floor, and the
// dome's box is x -4..32, y 35..51, on his back: nothing a pose changes may move it, because it is where Pip
// lands. The crystals of his crown and a raised claw reach over the box; behind and below he keeps to it, but
// for the collar that holds the dome.

import type { InkName } from './palette.ts'
import type { Mask } from './mask.ts'
import { KEEPER_DOME_CRACKED, KEEPER_DOME_DARK, KEEPER_DOME_LIT, KEEPER_DOME_PRESSED, KEEPER_DOME_SUNKEN, KEEPER_KEYS, KEEPER_SHUTTER, KEEPER_SHUTTER_LAMP_DARK, KEEPER_SHUTTER_LAMP_LIT } from './keeper.ts'

/** The picture's size, and where his box's corner lies in it. */
export const KEEPER_RIG_W = 116
export const KEEPER_RIG_H = 124
export const KEEPER_RIG_X = 28
export const KEEPER_RIG_Y = 34
/** His floor, in picture rows: nothing is drawn below it. */
const FLOOR = 88

/** The inks he is made of; a picture's pixel is an index into this list plus one, 0 where there is none. */
export const KEEPER_RIG_INKS = [
  'outline', 'grassLip', 'grassLit', 'earthPale', 'grass', 'earthLight', 'earth', 'violet', 'violetDark', 'violetLight',
  'rose', 'roseLight', 'roseDark', 'brass', 'brassLight', 'brassDark', 'cream', 'white', 'amber', 'panel',
  'steel', 'steelLight', 'steelPale', 'steelDeep', 'echoRim', 'glowRose', 'cloudShade', 'timber', 'timberDark', 'timberLight',
] as const satisfies readonly InkName[]
type RigInk = (typeof KEEPER_RIG_INKS)[number]
const INDEX = Object.fromEntries(KEEPER_RIG_INKS.map((n, i) => [n, i + 1])) as Record<RigInk, number>

/** What covers the dome. `pressed` and `sunken` are a landing: trodden flat, then empty. */
export type KeeperDomeLook = 'lit' | 'dark' | 'shut' | 'pressed' | 'sunken' | 'cracked' | 'gone'
const DOME_MASKS = { lit: KEEPER_DOME_LIT, dark: KEEPER_DOME_DARK, shut: KEEPER_SHUTTER, sunken: KEEPER_DOME_SUNKEN, cracked: KEEPER_DOME_CRACKED } as const

/** A pose. Lengths are px, angles degrees clockwise from "to the right". */
export interface KeeperPose {
  /** The upper body moved forward and down. The dome's seat stays. */
  lean: number
  duck: number
  /** The head on top of that, and its roll. */
  hx: number
  hy: number
  tilt: number
  /** Which way the face looks: 1 forward, 0 out of the picture, -1 back over the shoulder. */
  turn: number
  /** Brows: -1 worried, 1 stern. Lids: 0 open, 1 shut. */
  brow: number
  lid: number
  /** The mouth: how far open, and from -1 sad to 1 smiling. */
  mouth: number
  smile: number
  /** The glasses: how far they have slipped down, and how bright they flash. */
  slip: number
  flash: number
  /** Where the pupils look, -1..1 each way. */
  px: number
  py: number
  /** The near paw's palm and the way its claws point; the far paw's. */
  ax: number
  ay: number
  aa: number
  bx: number
  by: number
  ba: number
  /** The feet: how far each is forward of its place, and how far off the floor. */
  f1: number
  u1: number
  f2: number
  u2: number
  /** How far the nose is pressed flat. */
  squash: number
}

export const KEEPER_STAND: KeeperPose = {
  lean: 0, duck: 0, hx: 0, hy: 0, tilt: 0, turn: 0.8, brow: 0, lid: 0.12, mouth: 0, smile: 0.4, slip: 0, flash: 0, px: 0.5, py: 0.2,
  ax: 47, ay: 70, aa: 78, bx: 57, by: 66, ba: 70, f1: 0, u1: 0, f2: 0, u2: 0, squash: 0,
}
export const KEEPER_POSE_KEYS = Object.keys(KEEPER_STAND) as (keyof KeeperPose)[]

const W = KEEPER_RIG_W
const H = KEEPER_RIG_H
const RAD = Math.PI / 180

/** A sheet of inks and the part being drawn on it: a part is laid down with a dark line all round. */
class Sheet {
  readonly px = new Uint8Array(W * H)
  private readonly part = new Uint8Array(W * H)
  private x0 = W
  private y0 = H
  private x1 = 0
  private y1 = 0
  /** Turned by `cos`/`sin` round (ox, oy): the head's roll, a paw's angle. */
  private cos = 1
  private sin = 0
  private ox = 0
  private oy = 0
  /** True to paint only where the part already is: its light and its shade. */
  on = false

  clear(): void {
    this.px.fill(0)
  }

  /** From here on, points are turned by `deg` round (x, y), and (0, 0) is that point if `local`. */
  turnTo(deg: number, x: number, y: number): void {
    this.cos = Math.cos(deg * RAD)
    this.sin = Math.sin(deg * RAD)
    this.ox = x
    this.oy = y
  }
  straight(): void {
    this.cos = 1
    this.sin = 0
    this.ox = 0
    this.oy = 0
  }

  private set(x: number, y: number, ink: number): void {
    if (x < 0 || y < 0 || x >= W || y >= H) return
    const at = y * W + x
    if (this.on && this.part[at] === 0) return
    this.part[at] = ink
    if (x < this.x0) this.x0 = x
    if (x > this.x1) this.x1 = x
    if (y < this.y0) this.y0 = y
    if (y > this.y1) this.y1 = y
  }

  /** An ellipse round a point; it does not itself turn. */
  disc(cx: number, cy: number, rx: number, ry: number, ink: RigInk): void {
    const i = INDEX[ink]
    const x = this.ox + cx * this.cos - cy * this.sin + KEEPER_RIG_X
    const y = this.oy + cx * this.sin + cy * this.cos + KEEPER_RIG_Y
    for (let py = Math.floor(y - ry); py <= Math.ceil(y + ry); py++) {
      const dy = (py + 0.5 - y) / ry
      if (dy < -1 || dy > 1) continue
      const half = rx * Math.sqrt(1 - dy * dy)
      for (let px = Math.ceil(x - half - 0.5); px <= Math.floor(x + half - 0.5); px++) this.set(px, py, i)
    }
  }

  /** A polygon through (x, y) pairs. */
  poly(ink: RigInk, ...pts: number[]): void {
    const i = INDEX[ink]
    const n = pts.length / 2
    let top = Infinity
    let low = -Infinity
    for (let k = 0; k < n; k++) {
      const a = pts[2 * k]
      const b = pts[2 * k + 1]
      pts[2 * k] = this.ox + a * this.cos - b * this.sin + KEEPER_RIG_X
      pts[2 * k + 1] = this.oy + a * this.sin + b * this.cos + KEEPER_RIG_Y
      top = Math.min(top, pts[2 * k + 1])
      low = Math.max(low, pts[2 * k + 1])
    }
    for (let py = Math.max(0, Math.floor(top)); py <= Math.min(H - 1, Math.ceil(low)); py++) {
      const y = py + 0.5
      const cuts: number[] = []
      for (let k = 0; k < n; k++) {
        const j = (k + 1) % n
        const ya = pts[2 * k + 1]
        const yb = pts[2 * j + 1]
        if (ya <= y !== yb <= y) cuts.push(pts[2 * k] + ((y - ya) / (yb - ya)) * (pts[2 * j] - pts[2 * k]))
      }
      cuts.sort((a, b) => a - b)
      for (let c = 0; c + 1 < cuts.length; c += 2) {
        for (let px = Math.ceil(cuts[c] - 0.5); px <= Math.floor(cuts[c + 1] - 0.5); px++) this.set(px, py, i)
      }
    }
  }

  /** A limb: thick at both ends as said, straight between them. */
  limb(x0: number, y0: number, r0: number, x1: number, y1: number, r1: number, ink: RigInk): void {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)))
    for (let i = 0; i <= n; i++) {
      const t = i / n
      const r = r0 + (r1 - r0) * t
      this.disc(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, r, r, ink)
    }
  }

  /** Every pixel of a box asked for its ink; null leaves it. */
  each(x0: number, y0: number, x1: number, y1: number, ink: (x: number, y: number) => RigInk | null): void {
    for (let y = Math.floor(y0); y <= y1; y++) {
      for (let x = Math.floor(x0); x <= x1; x++) {
        const i = ink(x + 0.5, y + 0.5)
        if (i !== null) this.set(x + KEEPER_RIG_X, y + KEEPER_RIG_Y, INDEX[i])
      }
    }
  }

  /** A mask with its corner at (x, y), over whatever the part holds. */
  stamp(mask: Mask, x: number, y: number): void {
    for (let j = 0; j < mask.length; j++) {
      for (let i = 0; i < mask[j].length; i++) {
        const ch = mask[j][i]
        if (ch !== '.') this.set(x + i + KEEPER_RIG_X, y + j + KEEPER_RIG_Y, INDEX[KEEPER_KEYS[ch] as RigInk] ?? INDEX.outline)
      }
    }
  }

  /** One px of light along every upper edge of the part, or of shade along every lower one. */
  rim(ink: RigInk, way: -1 | 1): void {
    const i = INDEX[ink]
    for (let x = this.x0; x <= this.x1; x++) {
      for (let y = this.y0; y <= this.y1; y++) {
        const at = y * W + x
        if (this.part[at] === 0) continue
        const next = (y + way) * W + x
        if (next < 0 || next >= W * H || this.part[next] === 0) this.part[at] = 100 + i
      }
    }
    for (let y = this.y0; y <= this.y1; y++) for (let x = this.x0; x <= this.x1; x++) if (this.part[y * W + x] > 100) this.part[y * W + x] -= 100
  }

  /** Lay the part down, with its dark line unless told otherwise, and begin the next one. */
  done(line = true): void {
    const dark = INDEX.outline
    if (line) {
      for (let y = Math.max(0, this.y0 - 1); y <= Math.min(H - 1, this.y1 + 1); y++) {
        for (let x = Math.max(0, this.x0 - 1); x <= Math.min(W - 1, this.x1 + 1); x++) {
          const at = y * W + x
          if (this.part[at] !== 0) continue
          if ((x > 0 && this.part[at - 1] > 0) || (x < W - 1 && this.part[at + 1] > 0) || (y > 0 && this.part[at - W] > 0) || (y < H - 1 && this.part[at + W] > 0)) this.px[at] = dark
        }
      }
    }
    for (let y = this.y0; y <= this.y1; y++) {
      for (let x = this.x0; x <= this.x1; x++) {
        const at = y * W + x
        if (this.part[at] !== 0) this.px[at] = this.part[at]
        this.part[at] = 0
      }
    }
    this.x0 = W
    this.y0 = H
    this.x1 = this.y1 = 0
    this.on = false
  }

  /** Nothing of him shows below the floor, and his line closes along it. */
  floor(sink: number): void {
    const last = FLOOR + KEEPER_RIG_Y - 1
    if (sink > 0) {
      for (let y = H - 1; y >= 0; y--) {
        for (let x = 0; x < W; x++) this.px[y * W + x] = y - sink >= 0 ? this.px[(y - sink) * W + x] : 0
      }
    }
    for (let y = last + 1; y < H; y++) this.px.fill(0, y * W, (y + 1) * W)
    for (let x = 0; x < W; x++) if (this.px[last * W + x] !== 0) this.px[last * W + x] = INDEX.outline
    // Where a part without a line of its own ends at the air, the line round him closes over it.
    for (let y = 1; y < last; y++) {
      for (let x = 1; x < W - 1; x++) {
        const at = y * W + x
        if (this.px[at] !== 0 && (this.px[at - 1] === 0 || this.px[at + 1] === 0 || this.px[at - W] === 0 || this.px[at + W] === 0)) this.px[at] = INDEX.outline
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------------
// The parts, back to front
// ---------------------------------------------------------------------------------------------------

/** A digging paw: a broad pink shovel of a palm with three great claws. */
function paw(s: Sheet, x: number, y: number, deg: number, near: boolean): void {
  const r = near ? 7 : 6
  s.turnTo(deg, x, y)
  for (const i of [-1, 1, 0]) {
    const at = i * r * 0.68
    const long = r + (i === 0 ? 8 : 6)
    s.poly(near ? 'cream' : 'cloudShade', r * 0.2, at - 2.6, long - 3, at * 1.12 - 1.7, long, at * 1.12 + 0.4, long - 3, at * 1.12 + 1.9, r * 0.2, at + 2.6)
    s.on = true
    s.poly(near ? 'cloudShade' : 'steelLight', r * 0.2, at + 0.9, long, at * 1.12 + 0.5, long - 3, at * 1.12 + 2.4, r * 0.2, at + 3)
    s.done()
  }
  s.disc(-1, 0, r - 0.4, r + 0.8, near ? 'rose' : 'roseDark')
  s.disc(3, -r * 0.6, 3, 2.7, near ? 'rose' : 'roseDark')
  s.disc(3.6, 0, 3, 2.7, near ? 'rose' : 'roseDark')
  s.disc(3, r * 0.6, 3, 2.7, near ? 'rose' : 'roseDark')
  s.on = true
  s.straight()
  s.disc(x - 1.8, y - 2.4, r * 0.62, r * 0.5, near ? 'roseLight' : 'rose')
  s.rim(near ? 'roseDark' : 'violetDark', 1)
  s.done()
}

function arm(s: Sheet, sx: number, sy: number, x: number, y: number, near: boolean): void {
  // The elbow hangs a little below the straight line.
  const mx = (sx + x) / 2 - 2
  const my = (sy + y) / 2 + 4
  s.limb(sx, sy, near ? 6 : 5, mx, my, 5, near ? 'violet' : 'violetDark')
  s.limb(mx, my, 5, x, y, 4.5, near ? 'violet' : 'violetDark')
  s.rim(near ? 'violetLight' : 'violet', -1)
  s.done()
  // The bracer, two thirds of the way down.
  const bx = mx + (x - mx) * 0.55
  const by = my + (y - my) * 0.55
  s.disc(bx, by, 6, 6, near ? 'earthPale' : 'grass')
  s.on = true
  s.disc(bx - 1.5, by - 2, 3.4, 3, near ? 'grassLit' : 'earthPale')
  s.rim(near ? 'grassLip' : 'earthPale', -1)
  s.rim('earthLight', 1)
  s.done()
}

function foot(s: Sheet, x: number, up: number, near: boolean): void {
  const y = FLOOR - up
  // A thick short leg in its greave.
  s.poly(near ? 'earthPale' : 'grass', x - 9, y - 18, x + 8, y - 18, x + 9, y - 6, x - 8, y - 6)
  s.on = true
  s.poly(near ? 'grass' : 'earthLight', x + 2, y - 19, x + 10, y - 19, x + 10, y - 4, x + 3, y - 4)
  s.rim(near ? 'grassLit' : 'earthPale', -1)
  s.done()
  for (const i of [0, 1, 2]) {
    const at = x + 4 + i * 4
    s.poly(near ? 'cream' : 'cloudShade', at, y - 5, at + 3, y - 5, at + 7, y - 1, at + 5, y - 0.4, at, y - 0.4)
    s.done()
  }
  s.poly(near ? 'rose' : 'roseDark', x - 9, y, x - 9, y - 5, x - 5, y - 8, x + 6, y - 8, x + 11, y - 4, x + 9, y)
  s.on = true
  s.poly(near ? 'roseLight' : 'rose', x - 6, y - 8, x + 6, y - 8, x + 9, y - 5, x - 7, y - 5)
  s.done()
}

/** One crystal of the crown, from its root up along `deg` (0 is straight up). */
function spike(s: Sheet, x: number, y: number, long: number, wide: number, lit: RigInk, mid: RigInk, deep: RigInk, lean: number): void {
  const c = Math.cos(lean * RAD)
  const d = Math.sin(lean * RAD)
  const at = (u: number, v: number): readonly [number, number] => [x + u * c + v * d, y + u * d - v * c]
  const [a, b, tip, e, f] = [at(-wide / 2, -2), at(-wide / 2, long * 0.66), at(wide * 0.08, long), at(wide / 2, long * 0.58), at(wide / 2, -2)]
  s.poly(mid, ...a, ...b, ...tip, ...e, ...f)
  s.on = true
  const g = at(-wide * 0.08, long * 0.7)
  const h = at(-wide * 0.08, -2)
  s.poly(lit, ...a, ...b, ...tip, ...g, ...h)
  const i = at(wide * 0.24, long * 0.62)
  const j = at(wide * 0.24, -2)
  s.poly(deep, ...i, ...tip, ...e, ...f, ...j)
  s.done()
}

/** One lens: brass rim, glass, eye. Short-sighted as he is, his eyes are huge behind it. */
function lens(s: Sheet, x: number, y: number, r: number, p: KeeperPose, far: boolean): void {
  s.disc(x, y, r, r, 'brass')
  s.on = true
  s.disc(x - 1, y - 1, r - 0.4, r - 0.4, 'brassLight')
  s.disc(x + 0.6, y + 0.6, r - 0.8, r - 0.8, 'brass')
  s.disc(x, y, r - 1.7, r - 1.7, 'outline')
  const g = r - 2.4
  s.disc(x, y, g, g, p.flash > 0.5 ? 'white' : 'echoRim')
  if (p.flash > 0.5) {
    s.disc(x + 1, y + 1.4, g - 1.6, g - 1.6, 'brassLight')
    s.disc(x - 0.6, y - 0.6, g - 2, g - 2, 'white')
    s.done()
    return
  }
  if (p.slip > 2.5) {
    // Nobody behind them.
    s.poly('white', x - 3, y - 3, x - 1, y - 3, x - 3, y - 1)
    s.done()
    return
  }
  if (p.lid >= 0.95) {
    // Shut tight.
    s.disc(x, y, g, g, 'violetLight')
    s.poly('outline', x - g, y - 0.6, x, y + 1.2, x + g, y - 0.6, x + g, y + 0.8, x, y + 2.8, x - g, y + 0.8)
    s.done()
    return
  }
  const ex = Math.round(x + p.px * (g - 2.4)) + 0.5
  const ey = Math.round(y + p.py * (g - 2.4)) + 0.5
  s.disc(ex, ey, 3, 3.4, 'outline')
  s.poly('white', ex - 2.5, ey - 2.5, ex - 0.5, ey - 2.5, ex - 0.5, ey - 0.5, ex - 2.5, ey - 0.5)
  // The lid, and how the brow presses on it: stern to the nose, worried away from it.
  const cut = y - g + p.lid * 2 * g
  const slope = p.brow * 2.2 * (far ? -1 : 1)
  if (p.lid > 0.02) s.poly('violetLight', x - g - 1, y - g - 2, x + g + 1, y - g - 2, x + g + 1, cut + slope, x - g - 1, cut - slope)
  s.done()
}

function head(s: Sheet, p: KeeperPose, crowned: boolean, helmed: boolean): void {
  const cx = 42 + p.lean + p.hx
  const cy = 23 + p.duck + p.hy
  const t = p.turn
  s.turnTo(p.tilt, cx, cy)
  // His skull, dark fur, with full cheeks.
  s.disc(0, 0, 15, 14, 'violet')
  s.disc(t * 2, 6, 14, 10.5, 'violet')
  s.on = true
  s.disc(-t * 9, 11, 10, 8, 'violetDark')
  s.done()
  if (helmed) {
    // The helm: basalt over brow and neck, with a cheek plate on the side away from his face.
    s.poly('earthPale', -16, 3, -15, -8, -8, -15.5, 8, -15.5, 15, -8, 15.5, -3, 10, -9, -5, -9, -10, -3, -10, 11, -15, 11)
    s.on = true
    s.poly('grassLit', -15, -8, -8, -15.5, 2, -15.5, 0, -9, -5, -8, -11, -3)
    s.poly('grass', 6, -16, 15, -8, 16, -2, 8, -7)
    s.poly('grass', -16, 4, -9, 1, -8, 12, -16, 12)
    s.rim('grassLip', -1)
    s.done()
  }
  if (crowned) {
    spike(s, -10, -12, 10, 6, 'violetLight', 'violet', 'violetDark', -26)
    spike(s, 10, -12, 10, 6, 'roseLight', 'rose', 'roseDark', 24)
    spike(s, -4, -14, 15, 7, 'roseLight', 'rose', 'roseDark', -8)
    spike(s, 4, -14, 13, 6, 'violetLight', 'violet', 'violetDark', 9)
    // The iron band they are set in.
    s.poly('steel', -13, -14, -8, -17, 8, -17, 13, -14, 12, -11, 7, -13, -7, -13, -12, -11)
    s.on = true
    s.rim('steelPale', -1)
    s.done()
  }
  // The muzzle: long, pale and a little drooping, and the nose at its end.
  const way = Math.sign(t || 1)
  const nose = t * (21 - p.squash * 6)
  const mx = t * 10
  s.disc(mx * 0.7, 8, 8.5, 6.5, 'grassLit')
  s.poly('grassLit', mx * 0.4, 1.5, nose, 3, nose + way, 10, mx, 14, mx * 0.4 - way * 4, 13)
  s.on = true
  s.poly('grassLip', mx * 0.4 - way * 6, 0, nose, 2, nose, 5.5, mx * 0.4 - way * 6, 5)
  s.disc(mx * 0.7, 15, 11, 3.5, 'violetLight')
  s.done()
  // Mouth and the two teeth he is proud of.
  const jaw = 11
  const wide = 4 + p.mouth * 2.4
  const mmx = mx * 0.8 + t * 2
  if (p.mouth > 0.12) {
    s.disc(mmx, jaw + 1.5 + p.mouth * 1.4, wide, 1.2 + p.mouth * 3.4, 'panel')
    s.on = true
    if (p.mouth > 0.4) s.disc(mmx, jaw + 4 + p.mouth * 3, wide - 1, 2.2, 'rose')
    s.poly('white', mmx - 2, jaw - 3, mmx + 2, jaw - 3, mmx + 2, jaw + 2.2, mmx - 2, jaw + 2.2)
    s.done()
  } else {
    const up = p.smile * 2.2
    s.poly('outline', mmx - 5.5, jaw - up, mmx, jaw + 0.6, mmx + 5.5, jaw - up, mmx + 5.5, jaw - up + 1.3, mmx, jaw + 2, mmx - 5.5, jaw - up + 1.3)
    s.done(false)
    if (p.smile > 0) {
      s.poly('white', mmx - 1.8, jaw + 1, mmx + 1.8, jaw + 1, mmx + 1.6, jaw + 3.8, mmx - 1.6, jaw + 3.8)
      s.done()
    }
  }
  s.disc(nose, 6, 4.4 - p.squash * 1.4, 4 + p.squash * 1.6, 'rose')
  s.on = true
  s.disc(nose - 1, 4.6, 2, 1.6, 'roseLight')
  s.rim('roseDark', 1)
  s.done()
  // The glasses. They ride on the muzzle, and slip down it when he is hit.
  const gy = -1.5 + p.slip
  const gx = t * 4 + p.slip * 0.4 * Math.sign(t)
  const r = 7.9
  if (p.slip > 2.5) {
    // Without them his eyes are two tight little creases.
    for (const e of [-1, 1]) {
      const at = t * 5.5 + e * 5.5
      s.poly('outline', at - 2.6 * e, -5.4, at + 2.4 * e, -3.2, at - 2.6 * e, -1, at - 2.6 * e, -2.4, at, -3.2, at - 2.6 * e, -4)
      s.done(false)
    }
  }
  const back = t >= 0 ? -1 : 1
  lens(s, gx + back * -7.4, gy, r - 1, p, back > 0)
  lens(s, gx + back * 6.8, gy, r, p, back < 0)
  s.poly('brassLight', gx - 1.6, gy - 1, gx + 1.8, gy - 1, gx + 1.8, gy + 1, gx - 1.6, gy + 1)
  s.done()
  // Brows: tufts that say what he feels.
  if (p.slip <= 2.5) {
    for (const e of [-1, 1]) {
      const at = gx + e * 6.8
      const inner = gy - r - 0.6 + p.brow * 2.4
      const outer = gy - r - 0.6 - p.brow * 1.6
      s.poly('violetDark', at - e * 4.4, inner - 1.2, at + e * 4.4, outer - 0.8, at + e * 5.4, outer + 1.2, at - e * 4.4, inner + 1.6)
      s.done(false)
    }
  }
  s.straight()
}

/** The dome in the collar of his back plate, and the four basalt claws that hold it there. */
function dome(s: Sheet, look: KeeperDomeLook, collar: boolean, lamps: number): void {
  if (look !== 'gone' && look !== 'pressed') {
    s.stamp(DOME_MASKS[look], -4, 35)
    s.done(false)
  }
  if (!collar) return
  // The rim of his armour closes round its foot. Two great claws of basalt clamp a shut dome; an open one swells out
  // over them, round to its foot.
  const low = look === 'dark' || look === 'shut' ? 0 : 6
  s.poly('earthPale', -7, 48, -3, 50, 14, 51.5, 31, 50, 36, 47, 37, 53, 30, 57, 14, 59, -1, 57, -8, 53)
  s.on = true
  s.poly('grass', -8, 54, 14, 56, 37, 52, 37, 60, -8, 60)
  s.rim('grassLip', -1)
  s.done()
  for (const [x, d] of [[-4, 1], [32, -1]] as const) {
    s.poly('earthPale', x - 4 * d, 54, x - 4 * d, 47 + low * 0.7, x - 1 * d, 43 + low, x + 2.4 * d, 41 + low, x + 3 * d, 47 + low * 0.7, x + 5 * d, 54)
    s.on = true
    s.poly('grass', x + 1.4 * d, 41 + low, x + 4 * d, 40 + low, x + 5 * d, 55, x + 1 * d, 55)
    s.rim('grassLip', -1)
    s.done()
  }
  if (look === 'pressed') {
    // Squeezed out over the claws that hold it.
    s.stamp(KEEPER_DOME_PRESSED, -8, 35)
    s.done(false)
  }
  // Rivets in it, or the four lamps of the shutter's clock.
  for (let i = 0; i < 4 && lamps >= 0; i++) {
    s.stamp(i < lamps ? KEEPER_SHUTTER_LAMP_LIT : KEEPER_SHUTTER_LAMP_DARK, i * 8, 52)
    s.done()
  }
  for (const x of lamps >= 0 ? [] : [6, 14, 22]) {
    s.poly('steelPale', x - 1, 53, x + 1, 53, x + 1, 55, x - 1, 55)
    s.done(false)
  }
}

/** The shell on his back: its middle and its reach. The dome sits in the top of it, where all its plates meet. */
const SHELL = { x: 18, y: 63, rx: 28, ry: 23 } as const
const PLATES = 5
/** Which plates are gone once `shed` pieces are off, from the rump forward. */
const plateGone = (i: number, shed: number): boolean => (shed >= 3 && i === 0) || (shed >= 6 && (i === 1 || i === 3)) || (shed >= 8)

/** One pixel of the shell: basalt plates like petals round the dome, lit on the side the light comes from. */
function shellInk(x: number, y: number, shed: number): RigInk | null {
  const u = (x - SHELL.x) / SHELL.rx
  const v = (y - SHELL.y) / SHELL.ry
  if (u * u + v * v > 1) return null
  const round = Math.asin(Math.max(-1, Math.min(1, u / Math.sqrt(Math.max(0.0001, 1 - v * v))))) / Math.PI + 0.5
  const at = round * PLATES
  const i = Math.min(PLATES - 1, Math.floor(at))
  if (plateGone(i, shed)) return null
  // A second row of plates comes out from under the first.
  const low = v > 0.36 + 0.13 * Math.abs(((at % 1) - 0.5) * 2) ** 2
  const width = (Math.cos((round - 0.5) * Math.PI) * SHELL.rx * Math.PI) / PLATES + 0.8
  const f = (at % 1) * width
  if (f < 1 && i > 0) return 'outline'
  if (!low && v > 0.36 - 1.2 / SHELL.ry + 0.13 * Math.abs(((at % 1) - 0.5) * 2) ** 2) return 'outline'
  const tone = (low ? 1 : 0) + (i > 2 ? 1 : 0) + (f > width * 0.6 ? 1 : 0) + (v > 0.12 && f > width * 0.4 ? 1 : 0)
  if (f < 2 && !low) return i > 2 ? 'earthPale' : 'grassLit'
  // Chipped, as old stone is.
  if (!low && Math.abs(f - width * 0.45) < 1 && Math.abs(v - 0.02 * i) < 0.05) return 'grassLit'
  return tone === 0 ? 'earthPale' : tone <= 2 ? 'grass' : 'earthLight'
}

function torso(s: Sheet, p: KeeperPose, shed: number): void {
  const l = p.lean
  const d = p.duck
  if (shed >= 3) {
    // Where the shell is off there is no mole that size: only a frame of timber with a seat on it.
    for (const [x0, y0, x1, y1] of [[10, 84, 40, 58], [40, 84, 10, 58], [10, 52, 10, 86], [40, 34, 40, 86], [4, 57, 48, 57], [4, 78, 48, 78], [30, 34, 50, 34], [16, 57, 38, 36]] as const) {
      s.limb(x0, y0, 1.8, x1, y1, 1.8, 'timber')
      s.on = true
      s.rim('timberLight', -1)
      s.rim('timberDark', 1)
      s.done()
    }
  } else {
    // Fur under it all: a belly, a chest and a bull's neck up to the head.
    s.disc(30, 66, 22, 19, 'violet')
    s.poly('violet', 22, 56, 26 + l * 0.6, 34 + d, 40 + l, 24 + d, 53 + l, 34 + d, 56 + l * 0.6, 50 + d * 0.6, 53, 70, 30, 80)
    s.on = true
    s.disc(38, 80, 26, 14, 'violetDark')
    s.done()
  }
  if (shed < 7) {
    // The breastplate, with a crystal set in it.
    s.poly('earthPale', 36 + l * 0.8, 40 + d, 52 + l * 0.9, 40 + d, 57 + l * 0.6, 50 + d * 0.6, 55 + l * 0.2, 64, 47, 74, 34, 74)
    s.on = true
    s.poly('grassLit', 46 + l * 0.9, 40 + d, 52 + l * 0.9, 40 + d, 57 + l * 0.6, 50 + d * 0.6, 50, 60)
    s.poly('grass', 32, 62, 50, 62, 56, 60, 47, 76, 32, 76)
    s.rim('grassLip', -1)
    s.done()
  }
  if (shed < 8) {
    s.each(SHELL.x - SHELL.rx, SHELL.y - SHELL.ry, SHELL.x + SHELL.rx, SHELL.y + SHELL.ry, (x, y) => shellInk(x, y, shed))
    s.done()
  }
}

function shoulder(s: Sheet, x: number, y: number): void {
  s.poly('earthPale', x - 9, y + 5, x - 9, y - 4, x - 3, y - 9, x + 5, y - 9, x + 10, y - 3, x + 10, y + 5, x, y + 8)
  s.on = true
  s.poly('grassLit', x - 9, y - 4, x - 3, y - 9, x + 5, y - 9, x + 2, y - 3, x - 5, y)
  s.poly('grass', x + 10, y - 3, x + 10, y + 6, x, y + 9, x - 10, y + 5, x - 3, y + 4, x + 4, y + 2)
  s.rim('grassLip', -1)
  s.done()
  s.poly('steel', x - 9, y + 3, x, y + 6, x + 10, y + 3, x + 10, y + 6, x, y + 9, x - 9, y + 6)
  s.on = true
  s.rim('steelPale', -1)
  s.done()
}

const sheet = new Sheet()

/**
 * Him in pose `p`, as ink indices on a `KEEPER_RIG_W` x `KEEPER_RIG_H` sheet that is written over by the next call.
 * `sink` is how far he is in the floor; `shed` how many pieces of the armour are off; `lamps` how many of the shutter's
 * four are lit, -1 without a shutter.
 */
export function drawKeeperRig(p: KeeperPose, domeLook: KeeperDomeLook, sink = 0, shed = 0, lamps = -1): Uint8Array {
  const s = sheet
  s.clear()
  s.straight()
  const l = p.lean
  const d = p.duck
  if (shed < 6) arm(s, 47 + l * 0.8, 47 + d * 0.8, p.bx, p.by, false)
  // Held up high, it is what one should look at.
  if (shed < 6) paw(s, p.bx, p.by, p.ba, p.by < 8)
  foot(s, 40 + p.f2, p.u2, false)
  torso(s, p, shed)
  foot(s, 12 + p.f1, p.u1, true)
  dome(s, domeLook, shed < 5, lamps)
  if (shed < 4) head(s, p, shed < 2, true)
  if (shed < 7) arm(s, 38 + l * 0.8, 50 + d * 0.8, p.ax, p.ay, true)
  if (shed < 1) shoulder(s, 38 + l * 0.8, 49 + d * 0.8)
  if (shed < 7) paw(s, p.ax, p.ay, p.aa, true)
  s.floor(Math.round(sink))
  return s.px
}
