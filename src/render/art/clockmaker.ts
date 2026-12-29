// The Clockmaker as masks: the court hare in his velvet coat, a loupe on one eye and a small crown between his ears.
//
// His box is 28 to 32 x 44 px (`clockmakerBodyBox`), and touching him never hurts, so ears, hands and tools may stand
// over it. Under room 2's passage there is no room over the box: `folded` ears and the crown stay inside its 44 px.
// The chest dial is a mask of its own, because its lights change with every beat; `HARE_DIAL` says where it sits.

import { CLEAR, type Mask } from './mask.ts'
import { Sketch } from './sketch.ts'

/** The letters he and his things are drawn in: the Crown's own gold, ivory and velvet. */
export const HARE_INKS: Readonly<Record<string, string>> = {
  o: '#1A1330',
  // fur
  I: '#FFF7E2', i: '#E2C9A4', j: '#B99C86', r: '#D98C94',
  // velvet
  V: '#BE4456', v: '#9C2540', w: '#741A34',
  // gold
  G: '#FFD873', g: '#D79B35', d: '#93602A', D: '#5E3B2A',
  // glass and light
  L: '#D9F3FF', l: '#7FB6E0', W: '#FFFFFF',
  // timber, tin and the Echo's face on the box
  T: '#EFC38C', t: '#D08E58', u: '#96603A', S: '#C9C0DC', s: '#8A80A6', q: '#5A5278',
  // the shut key: cool dark steel with a bright upper edge, so it stands off the rosy clouds
  '1': '#FFFFFF', '2': '#5E6A9C', '3': '#2F3566',
  E: '#9FE8FF', e: '#E9FBFF', N: '#24386E',
  // the dial: attack, show, key out, rest, each dark and lit
  a: '#8A3B34', A: '#FF8A5A', b: '#8A6A1A', c: '#2C5C99', C: '#A8DCFF', k: '#6A5F86', K: '#F0EAF6', n: '#4B4168',
}

export const HARE_W = 72
export const HARE_H = 72
/** His middle and the floor's edge in the picture. */
export const HARE_X = 36
export const HARE_FOOT = 68

type Point = readonly [number, number]

/** Every pixel whose middle lies inside the corners. */
function poly(s: Sketch, pts: readonly Point[], ch: string): void {
  const ys = pts.map((p) => p[1])
  const xs = pts.map((p) => p[0])
  s.area(Math.floor(Math.min(...xs)), Math.floor(Math.min(...ys)), Math.ceil(Math.max(...xs)), Math.ceil(Math.max(...ys)), (x, y) => {
    let inside = false
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [ax, ay] = pts[i]!
      const [bx, by] = pts[j]!
      if (ay > y + 0.5 !== by > y + 0.5 && x + 0.5 < ((bx - ax) * (y + 0.5 - ay)) / (by - ay) + ax) inside = !inside
    }
    return inside ? ch : null
  })
}

/** A stroke `wide` px thick. */
function line(s: Sketch, a: Point, b: Point, ch: string, wide = 1): void {
  const n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), 1)
  const off = Math.floor((wide - 1) / 2)
  for (let i = 0; i <= n; i++) s.rect(a[0] + ((b[0] - a[0]) * i) / n - off, a[1] + ((b[1] - a[1]) * i) / n - off, wide, wide, ch)
}

function disc(s: Sketch, cx: number, cy: number, rx: number, ry: number, ink: string | ((x: number, y: number) => string | null)): void {
  s.area(Math.floor(cx - rx), Math.floor(cy - ry), Math.ceil(cx + rx), Math.ceil(cy + ry), (x, y) => {
    const [dx, dy] = [x - cx, y - cy]
    if ((dx / rx) ** 2 + (dy / ry) ** 2 > 1) return null
    return typeof ink === 'string' ? ink : ink(dx, dy)
  })
}

export interface HarePose {
  /** Up as he walks about, folded back inside his box, or blown up straight by a hit. */
  readonly ears: 'up' | 'folded' | 'shock'
  readonly eye: 'open' | 'shut' | 'hurt'
  /** Hands from his middle and the floor, px: left (Pip's side) and right. */
  readonly left: Point
  readonly right: Point
  /** How far the head sits from its place: he nods, laughs, slumps. */
  readonly head: Point
  /** Where the crown sits from its place, or null when it is off. */
  readonly crown: Point | null
  /** Px the coat gives way when he sinks down. */
  readonly sink: number
  readonly mouth: 'none' | 'laugh' | 'ouch'
}

export const HARE_STAND: HarePose = { ears: 'up', eye: 'open', left: [-16, -11], right: [15, -11], head: [0, 0], crown: [0, 0], sink: 0, mouth: 'none' }

function hareEars(s: Sketch, ears: HarePose['ears'], x: number, y: number): void {
  if (ears === 'folded') {
    // Both ears lie back over his neck, away from Pip.
    poly(s, [[x + 1, y - 7], [x + 8, y - 8], [x + 17, y - 4], [x + 19, y], [x + 15, y + 1], [x + 7, y - 2]], 'i')
    poly(s, [[x + 9, y - 6], [x + 15, y - 3], [x + 17, y - 1], [x + 14, y - 1], [x + 8, y - 4]], 'r')
    return
  }
  const lean = ears === 'shock' ? 3 : 0
  poly(s, [[x - 7, y - 4], [x - 9 - lean, y - 15], [x - 6 - lean, y - 18], [x - 2 - lean, y - 14], [x - 2, y - 4]], 'I')
  poly(s, [[x - 6, y - 6], [x - 7 - lean, y - 14], [x - 5 - lean, y - 15], [x - 4, y - 6]], 'r')
  if (ears === 'shock') {
    poly(s, [[x + 2, y - 4], [x + 5, y - 14], [x + 9, y - 18], [x + 12, y - 15], [x + 7, y - 4]], 'i')
    poly(s, [[x + 4, y - 6], [x + 7, y - 13], [x + 9, y - 15], [x + 10, y - 14], [x + 6, y - 6]], 'r')
    return
  }
  poly(s, [[x + 2, y - 4], [x + 3, y - 13], [x + 6, y - 17], [x + 12, y - 14], [x + 14, y - 9], [x + 11, y - 9], [x + 8, y - 12], [x + 7, y - 4]], 'i')
  poly(s, [[x + 7, y - 14], [x + 11, y - 12], [x + 12, y - 10], [x + 8, y - 12]], 'r')
}

function hareCrown(s: Sketch, x: number, y: number): void {
  s.put(['G...G...G', 'G..GGG..G', 'GG.GGG.GG', 'GGGGVGGgg', 'gggggggdd'], x - 4, y)
}

/** Him, without his dial and his tools. */
export function hareMask(p: HarePose): Mask {
  const s = new Sketch(HARE_W, HARE_H)
  const x = HARE_X
  const top = HARE_FOOT - 23 + p.sink
  const foot = HARE_FOOT
  const [hx, hy] = [x + p.head[0] - 1, HARE_FOOT - 30 + p.sink + p.head[1]]
  hareEars(s, p.ears, hx, hy)
  // Feet, then the coat with its tails and gold hem.
  for (const at of [-10, 2]) s.rect(x + at, foot - 3, 8, 2, 'I').rect(x + at, foot - 1, 8, 1, 'j')
  poly(s, [[x - 10, top], [x + 10, top], [x + 13, foot - 5], [x + 15, foot - 3], [x - 15, foot - 3], [x - 13, foot - 5]], 'v')
  poly(s, [[x - 10, top], [x - 6, top], [x - 10, foot - 3], [x - 15, foot - 3], [x - 13, foot - 5]], 'V')
  poly(s, [[x + 7, top], [x + 10, top], [x + 13, foot - 5], [x + 15, foot - 3], [x + 11, foot - 3]], 'w')
  s.rect(x - 14, foot - 4, 29, 1, 'g').rect(x - 14, foot - 4, 9, 1, 'G')
  // Head: fur, muzzle, nose, the eye on Pip's side and the loupe on the other.
  disc(s, hx, hy, 9, 6.6, (dx, dy) => (dx + dy < 4 ? 'I' : 'i'))
  disc(s, hx - 6, hy + 3, 4, 3, 'I')
  s.rect(hx - 10, hy + 1, 2, 2, 'r')
  if (p.eye === 'open') s.rect(hx - 5, hy - 2, 2, 3, 'o').dot(hx - 5, hy - 2, 'W')
  else if (p.eye === 'shut') s.rect(hx - 6, hy, 4, 1, 'o')
  else for (const [dx, dy] of [[-6, -2], [-5, -1], [-4, 0], [-4, -2], [-6, 0]] as const) s.dot(hx + dx, hy + dy, 'o')
  disc(s, hx + 4, hy - 1, 4.2, 4.2, (dx, dy) => (Math.hypot(dx, dy) > 2.9 ? 'G' : dx + dy < 0 ? 'L' : 'l'))
  if (p.eye === 'open') s.rect(hx + 4, hy - 2, 1, 2, 'o')
  else s.rect(hx + 3, hy - 1, 3, 1, 'o')
  s.rect(hx + 8, hy - 2, 2, 1, 'd')
  if (p.mouth === 'laugh') s.rect(hx - 6, hy + 4, 5, 1, 'o').rect(hx - 5, hy + 5, 3, 1, 'V')
  if (p.mouth === 'ouch') s.rect(hx - 5, hy + 4, 2, 2, 'o')
  // The ruff over the collar, and whiskers.
  s.rect(x - 8, top - 1, 15, 2, 'I').rect(x - 8, top + 1, 15, 1, 'i')
  line(s, [hx - 8, hy + 4], [hx - 13, hy + 5], 'I')
  // Arms from the shoulders to the hands.
  for (const [hand, side, sleeve, fur] of [[p.right, 9, 'w', 'i'], [p.left, -9, 'V', 'I']] as const) {
    const end: Point = [x + hand[0], foot + hand[1]]
    line(s, [x + side, top + 3], end, sleeve, 4)
    line(s, end, [end[0], end[1]], 'g', 4)
    disc(s, end[0] + Math.sign(hand[0]) * 2, end[1] + 1, 2.4, 2.4, fur)
  }
  if (p.crown !== null) hareCrown(s, hx + p.crown[0], hy - 11 + p.crown[1])
  return s.outline().rows
}

/** The dial's side in px and where its middle sits: from his middle, up from the floor. */
export const HARE_DIAL = { size: 19, x: -1, up: 12 } as const

/**
 * The chest dial: 8 beats as wedges, and the big clock's four lamps round it, of which `out` have gone out.
 * `beat` 0 lights none (he only winds himself up, or he is beaten).
 */
export function hareDial(beat: number, out: number): Mask {
  const s = new Sketch(HARE_DIAL.size, HARE_DIAL.size)
  const m = (HARE_DIAL.size - 1) / 2
  disc(s, m, m, 9.2, 9.2, (dx, dy) => {
    const r = Math.hypot(dx, dy)
    const turn = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360
    if (r > 8.7) return 'o'
    if (r > 6.8) {
      const at = turn % 90
      if (at < 9 || at > 81) return 'o'
      return Math.floor(turn / 90) < out ? 'n' : 'G'
    }
    if (r > 6.1) return 'o'
    if (r < 1.3) return 'G'
    const wedge = Math.floor(turn / 45) + 1
    if ((turn / 45) % 1 < 0.12) return 'o'
    const lit = wedge === beat
    if (wedge <= 3) return lit ? 'A' : 'a'
    if (wedge === 4) return lit ? 'G' : 'b'
    if (wedge <= 7) return lit ? 'C' : 'c'
    return lit ? 'K' : 'k'
  })
  return s.rows
}

/** His hammer, head up; `down` is the same hammer struck onto the floor. 24 px wide. */
export function hareHammer(down: boolean): Mask {
  const s = new Sketch(26, 42)
  const [head, from, to] = down ? [27, 2, 27] : [2, 14, 38]
  s.rect(12, from, 2, to - from, 't').rect(12, from, 1, to - from, 'T')
  s.rect(2, head, 22, 11, 'g').rect(2, head, 22, 2, 'G').rect(2, head + 9, 22, 2, 'd').rect(4, head, 2, 11, 'D').rect(20, head, 2, 11, 'D')
  s.rect(11, head + 3, 4, 4, 'V')
  return s.outline().rows
}

/** The gear he throws. */
export const HARE_GEAR: Mask = (() => {
  const s = new Sketch(14, 14)
  for (const [x, y] of [[6, 1], [6, 11], [1, 6], [11, 6], [2, 2], [10, 2], [2, 10], [10, 10]] as const) s.rect(x, y, 2, 2, 'g')
  disc(s, 6.5, 6.5, 4.6, 4.6, (dx, dy) => (Math.hypot(dx, dy) < 1.6 ? 'V' : dx + dy < 0 ? 'G' : 'g'))
  return s.outline().rows
})()

/** Room 3's box on its hook: 14 x 14 with the Echo's face, the hook reaches 8 px over it. */
export const HARE_PARCEL: Mask = (() => {
  const s = new Sketch(18, 24)
  s.rect(2, 9, 14, 13, 't').rect(2, 9, 14, 2, 'T').rect(2, 20, 14, 2, 'u')
  line(s, [9, 8], [9, 3], 'G')
  line(s, [9, 2], [12, 2], 'G')
  line(s, [12, 2], [12, 4], 'G')
  s.outline()
  s.rect(5, 12, 8, 7, 'N').put(['EE..EE', 'EeeeeE', 'ENeeNE', 'EeeeeE', '.EEEE.'], 6, 13)
  return s.rows
})()

/** The tin bird of room 4, 16 x 12, wings up or down. */
export function hareBird(wing: 'up' | 'down'): Mask {
  const s = new Sketch(20, 18)
  disc(s, 9, 9, 5.5, 3, (_, dy) => (dy < 0 ? 'S' : 's'))
  disc(s, 4.5, 7.5, 2.6, 2.6, 'S')
  s.rect(1, 8, 2, 1, 'G').dot(4, 7, 'o').rect(14, 8, 3, 2, 'q')
  if (wing === 'up') poly(s, [[7, 8], [13, 8], [12, 2]], 'q')
  else poly(s, [[7, 9], [13, 9], [12, 15]], 'q')
  s.rect(9, 5, 1, 2, 'G').rect(8, 4, 3, 1, 'G')
  return s.outline().rows
}

/**
 * The winding key, `w` px long: a large open ring, a thin shaft whose top is where Pip's feet land, the teeth at the
 * far end. The picture stands `KEY_PAD` px over the box on every side but the top, where the ring needs 6.
 */
export const KEY_PAD = { x: 4, top: 6, bottom: 4 } as const
export function hareKey(w: number, open: boolean): Mask {
  const s = new Sketch(w + 2 * KEY_PAD.x, 12 + KEY_PAD.top + KEY_PAD.bottom)
  const [x, y] = [KEY_PAD.x, KEY_PAD.top]
  const [lit, mid, dark] = open ? ['I', 'G', 'g'] : ['1', '2', '3']
  disc(s, x + 5.5, y + 1.5, 6.4, 6.4, (dx, dy) => (Math.hypot(dx, dy) < 4.1 ? null : dx + dy < -4 ? lit : dx + dy < 4 ? mid : dark))
  s.rect(x + 11, y, w - 11, 1, lit).rect(x + 11, y + 1, w - 11, 1, mid).rect(x + 11, y + 2, w - 11, 1, dark).rect(x + 12, y - 1, 2, 5, mid)
  s.rect(x + w - 3, y + 3, 3, 6, mid).rect(x + w - 3, y + 3, 1, 6, lit).rect(x + w - 7, y + 3, 2, 4, mid).rect(x + w - 7, y + 3, 1, 4, lit)
  return s.outline().rows
}

/** The crank on his side: he turns it himself while he waits; `turn` 0 to 7. */
export function crankEnd(turn: number): Point {
  const a = (turn / 8) * Math.PI * 2
  return [19 + Math.round(Math.cos(a) * 4), -17 + Math.round(Math.sin(a) * 5)]
}

export const HARE_POSES = {
  stand: HARE_STAND,
  blink: { ...HARE_STAND, eye: 'shut' },
  wind: { ...HARE_STAND, right: [17, -17], head: [1, 1] },
  laugh: { ...HARE_STAND, eye: 'shut', mouth: 'laugh', left: [-13, -16], right: [13, -16], head: [1, -1] },
  hammerUp: { ...HARE_STAND, left: [-17, -30], right: [6, -26], head: [2, 0] },
  hammerDown: { ...HARE_STAND, left: [-17, -31], right: [12, -10], head: [-2, 2], sink: 2 },
  ride: { ...HARE_STAND, ears: 'folded', left: [-15, -13], right: [15, -13], head: [0, 0] },
  duck: { ...HARE_STAND, ears: 'folded', left: [-14, -8], right: [14, -8], head: [0, 2], sink: 5 },
  duckLaugh: { ...HARE_STAND, ears: 'folded', eye: 'shut', mouth: 'laugh', left: [-12, -11], right: [12, -11], head: [1, 1], sink: 5 },
  duckPoint: { ...HARE_STAND, ears: 'folded', left: [-18, -13], right: [14, -8], head: [0, 2], sink: 5 },
  pull: { ...HARE_STAND, ears: 'folded', left: [-16, -15], right: [16, -15], head: [0, 2], sink: 5 },
  rideBack: { ...HARE_STAND, ears: 'folded', left: [-15, -26], right: [15, -13], head: [2, 0] },
  rideOut: { ...HARE_STAND, ears: 'folded', left: [-20, -18], right: [14, -10], head: [-2, 1] },
  rideBackFar: { ...HARE_STAND, ears: 'folded', left: [-15, -13], right: [15, -26], head: [-1, 0] },
  rideOutFar: { ...HARE_STAND, ears: 'folded', left: [-14, -10], right: [20, -18], head: [2, 1] },
  leap: { ...HARE_STAND, ears: 'folded', eye: 'hurt', left: [-15, -20], right: [16, -22], head: [2, 0] },
  slip: { ...HARE_STAND, eye: 'shut', left: [-14, -8], right: [14, -8], head: [-1, 2], crown: [-7, 3], sink: 2 },
  hit: { ...HARE_STAND, ears: 'shock', eye: 'hurt', mouth: 'ouch', left: [-19, -25], right: [18, -25], head: [1, -1], crown: [2, -7] },
  beaten: { ...HARE_STAND, ears: 'folded', eye: 'shut', left: [-14, -4], right: [14, -4], head: [-2, 4], crown: null, sink: 4 },
} as const satisfies Record<string, HarePose>

export type HarePoseName = keyof typeof HARE_POSES

/** True where a mask has a pixel, so a test can hold him to his box. */
export function inked(mask: Mask, x: number, y: number): boolean {
  return (mask[y]?.[x] ?? CLEAR) !== CLEAR
}
