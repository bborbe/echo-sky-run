// The machines of the Crown of Hours as masks: gate, hatch, switch, ghost lamp and checkpoint. Gold and dark lacquer like
// the ground, and one thing on each that is not: light blue glass marks what belongs to the ghost, and nothing else has it.
// Every state differs from the next in shape, so it can be read without colour.

import { SLING_H } from './harbour.ts'
import { hash } from './kit-grid.ts'
import type { Mask } from './mask.ts'
import { CROWN_TERRAIN, INK } from './palette.ts'
import { Sketch } from './sketch.ts'

/** The letters every Crown machine is drawn in. */
export const CROWN_INKS: Readonly<Record<string, string>> = {
  o: '#1A1330',
  // gold
  G: '#FFD873', g: '#D79B35', d: '#93602A', D: '#5E3B2A',
  // ivory
  I: '#FFF7E2', i: '#E2C9A4', j: '#B99C86',
  // lacquer
  P: '#4A4580', p: '#2B2858', n: '#1E1A40', B: CROWN_TERRAIN.body, b: CROWN_TERRAIN.bodyDeep, K: CROWN_TERRAIN.bodyNight,
  // the ghost's glass
  R: INK.echoRim, e: INK.echo, k: INK.echoDeep, E: INK.echoEdge, N: '#24386E', w: '#FFFFFF',
  // the glass without him
  q: '#6A5F86', m: '#4B4168',
  // the mushroom on the super flag's pole top
  A: INK.capRed, H: INK.white, V: INK.cream, X: INK.copperDark,
}

export const GATE_W = 16
export const GATE_H = 48
/** How much of an open gate stays in its doorway on each side. */
export const GATE_JAMB = 3

/** The upright gate: the door of a tall clock, its little dial and four bars in the ghost's glass. */
export const GATE: Mask = (() => {
  const s = new Sketch(GATE_W, GATE_H)
  s.rect(0, 0, 16, 48, 'o').rect(1, 1, 14, 46, 'g').rect(1, 1, 2, 46, 'G').rect(13, 1, 2, 46, 'd').rect(1, 1, 14, 1, 'G').rect(1, 46, 14, 1, 'd')
  s.rect(3, 3, 10, 42, 'o').rect(4, 4, 8, 40, 'p').rect(4, 4, 1, 40, 'P')
  for (const y of [6, 13, 33, 40]) s.rect(4, y, 8, 1, 'R').rect(4, y + 1, 8, 1, 'e')
  s.area(1, 17, 14, 30, (x, y) => {
    const d = Math.hypot(x - 7.5, y - 23.5)
    return d < 3.4 ? 'n' : d < 4.9 ? (y < 23 ? 'R' : 'e') : d < 6 ? 'o' : null
  })
  return s.rect(7, 21, 1, 3, 'R').rect(8, 23, 2, 1, 'R').rows
})()

/** What stands of it while a ghost holds the switch: the two halves of its frame, each with a lit stud. */
export const GATE_OPEN: Mask = (() => {
  const s = new Sketch(GATE_W, GATE_H).put(GATE, 0, 0)
  s.rect(GATE_JAMB, 0, GATE_W - GATE_JAMB * 2, GATE_H, '.')
  return s.rect(1, 22, 1, 4, 'R').rect(14, 22, 1, 4, 'R').rows
})()

/** The hatch shut: the floor's ledge and its two leaves on top, and its whole thickness solid under them. */
function shutHatch(w: number): Mask {
  const s = new Sketch(w, GATE_H)
  const mid = w / 2
  s.rect(0, 0, w, 1, 'o').rect(0, 1, w, 2, 'I').rect(0, 3, w, 1, 'i').rect(0, 4, w, 1, 'o')
  s.rect(0, 5, w, 11, 'g').rect(0, 5, w, 1, 'G').rect(0, 14, w, 1, 'd').rect(0, 15, w, 1, 'o')
  for (const [from, to] of [[3, mid - 3], [mid + 2, w - 3]] as const) {
    s.rect(from, 7, to - from, 6, 'o').rect(from + 1, 8, to - from - 2, 4, 'p')
    s.rect(from + 1, 9, to - from - 2, 1, 'R').rect(from + 1, 10, to - from - 2, 1, 'e')
  }
  // The slit where the leaves meet shows that this floor opens.
  s.rect(mid - 1, 1, 2, 15, 'o')
  // Under the leaves it is the floor's own thickness: dark blue lacquer in blocks, rimmed in gold down both sides and
  // along its foot, so a room below sees a solid floor and not the sky.
  for (let y = 16; y < GATE_H; y++) {
    for (let x = 0; x < w; x++) {
      const side = Math.min(x, w - 1 - x)
      const under = GATE_H - 1 - y
      const edge = Math.min(side, under)
      const lit = side <= under && x < w / 2
      let ch: string
      if (edge === 0) ch = 'o'
      else if (edge === 1) ch = lit ? 'G' : 'g'
      else if (edge === 2) ch = lit ? 'g' : 'd'
      else if (edge === 3) ch = 'D'
      else {
        const block = Math.floor((y - 16) / 16)
        const v = (y - 16) % 16
        const sx = x + (block & 1) * 24
        const u = sx % 48
        const id = hash(Math.floor(sx / 48), block + 15)
        if (u === 0 || v === 0) ch = block === 0 ? 'b' : 'K'
        else if (v === 1) ch = block === 0 ? 'P' : 'B'
        else if (id > 0.55 && u + v * 1.4 > 34 && u + v * 1.4 < 38) ch = block === 0 ? 'P' : 'p'
        else ch = block === 0 ? 'B' : 'p'
      }
      s.dot(x, y, ch)
    }
  }
  for (const side of [0, w - 1]) s.rect(side, 0, 1, GATE_H, 'o')
  return s.rows
}

/** The hatch open: the leaves hang down along both sides of the shaft, their glass bars upright. */
function openHatch(w: number): Mask {
  const s = new Sketch(w, GATE_H)
  for (const [x, dir] of [[0, 1], [w - 1, -1]] as const) {
    const put = (u: number, y: number, h: number, ch: string): Sketch => s.rect(x + dir * u, y, 1, h, ch)
    put(0, 0, GATE_H, 'o')
    put(1, 0, GATE_H - 14, dir > 0 ? 'G' : 'g')
    put(2, 0, GATE_H - 14, 'd')
    put(3, 2, GATE_H - 18, 'e')
    put(4, 0, GATE_H - 14, 'o')
    for (const u of [1, 2, 3]) put(u, GATE_H - 14, 1, 'o')
  }
  return s.rows
}

/**
 * The same gate lying in a floor, `tiles` wide: two leaves that meet in the middle, and its whole 48 px thickness solid
 * under them. `open` is one state for the whole hatch, or each door's own state tile by tile.
 */
export function hatch(tiles: number, open: boolean | readonly boolean[]): Mask {
  const w = tiles * 16
  if (typeof open === 'boolean') return open ? openHatch(w) : shutHatch(w)
  const shut = shutHatch(w)
  const opens = openHatch(w)
  return shut.map((row, y) => [...row].map((ch, x) => (open[Math.floor(x / 16)] === true ? opens[y][x] : ch)).join(''))
}

/** How tall the column of light in an open clock gate's jambs is at most. */
export const CLOCK_LIGHT_H = GATE_H - 6

/**
 * The gate that runs on a clock (`K`): Pip starts it himself, so nothing on it is the ghost's blue. The same gold frame,
 * and in it one large ivory dial with its hands.
 */
export const CLOCK_GATE: Mask = (() => {
  const s = new Sketch(GATE_W, GATE_H).put(GATE, 0, 0)
  s.rect(3, 3, 10, 42, 'o').rect(4, 4, 8, 40, 'p').rect(4, 4, 1, 40, 'P')
  for (const y of [7, 11, 35, 39]) s.rect(4, y, 8, 1, 'G').rect(4, y + 1, 8, 1, 'd')
  s.area(0, 15, 15, 32, (x, y) => {
    const d = Math.hypot(x - 7.5, y - 23.5)
    return d < 5.4 ? (x + y < 32 ? 'I' : 'i') : d < 6.6 ? 'g' : d < 7.6 ? 'o' : null
  })
  return s.rect(7, 19, 1, 5, 'o').rect(8, 23, 3, 1, 'o').rows
})()

/** The clock gate open: both jambs, each with an empty slot that `CLOCK_LIGHT_H` px of light run down in. */
export const CLOCK_GATE_OPEN: Mask = (() => {
  const s = new Sketch(GATE_W, GATE_H)
  for (const [out, slot, side] of [[0, 1, 2], [15, 14, 13]] as const) {
    s.rect(out, 0, 1, GATE_H, 'o').rect(slot, 0, 1, GATE_H, 'n').rect(side, 0, 1, GATE_H, 'g')
    s.rect(slot, 0, 1, 2, 'g').rect(slot, GATE_H - 2, 1, 2, 'g')
  }
  return s.rows
})()

export const SWITCH_W = 20
export const SWITCH_H = 20
/**
 * The switch: a ghost's glass in a gold wheel. Free, a dark ring lies round a small dim glass. Pressed, the glass fills
 * the wheel, the wheel has turned by half a tooth, and light stands out of it on four sides. `bumped` is the free wheel
 * knocked a quarter of a tooth round: something hit it and did not press it, so its glass stays small and dim.
 */
export function switchMask(pressed: boolean, bumped = false): Mask {
  const s = new Sketch(SWITCH_W, SWITCH_H)
  const c = 9.5
  s.area(0, 0, 19, 19, (x, y) => {
    const d = Math.hypot(x - c, y - c)
    const turn = ((Math.atan2(y - c, x - c) / (Math.PI * 2)) * 8 + 8 + (pressed ? 0.5 : bumped ? 0.25 : 0) + 0.25) % 1
    if (d < (pressed ? 4.6 : 2.6)) return pressed ? (d < 2.6 ? 'w' : 'R') : x + y < 18 ? 'e' : 'k'
    if (d < 4.7) return 'n'
    if (d < 6.7) return x + y < 17 ? 'G' : x + y < 23 ? 'g' : 'd'
    return d < 8.4 && turn < 0.5 ? (x + y < 19 ? 'g' : 'd') : null
  })
  s.outline()
  if (pressed) for (const [x, y, w, h] of [[9, 0, 2, 1], [9, 19, 2, 1], [0, 9, 1, 2], [19, 9, 1, 2]] as const) s.rect(x, y, w, h, 'R')
  return s.rows
}

/**
 * The clock gate's switch: the same gold wheel, its centre an ivory dial with the hands, so the gear that starts a
 * clock gate (`K`) reads as a clock and not as the ghost's glass. Pressed, the wheel has turned by half a tooth and
 * light stands out on four sides; bumped, it is knocked a quarter of a tooth round and stays dim.
 */
export function clockSwitchMask(pressed: boolean, bumped = false): Mask {
  const s = new Sketch(SWITCH_W, SWITCH_H)
  const c = 9.5
  s.area(0, 0, 19, 19, (x, y) => {
    const d = Math.hypot(x - c, y - c)
    const turn = ((Math.atan2(y - c, x - c) / (Math.PI * 2)) * 8 + 8 + (pressed ? 0.5 : bumped ? 0.25 : 0) + 0.25) % 1
    if (d < 4.6) return d < 1.0 ? 'o' : x + y < 19 ? 'I' : 'i'
    if (d < 6.7) return x + y < 17 ? 'G' : x + y < 23 ? 'g' : 'd'
    return d < 8.4 && turn < 0.5 ? (x + y < 19 ? 'g' : 'd') : null
  })
  // The hands: one up from the hub, one to the right.
  s.rect(9, 5, 1, 5, 'o').rect(10, 9, 4, 1, 'o')
  s.outline()
  if (pressed) for (const [x, y, w, h] of [[9, 0, 2, 1], [9, 19, 2, 1], [0, 9, 1, 2], [19, 9, 1, 2]] as const) s.rect(x, y, w, h, 'R')
  return s.rows
}

/** The little ghost's face, as the signs and the corner of the screen show him. */
export const FACE: Mask = ['..EE...EE..', '.EReE.EReE.', '.EeeeeeeeE.', 'EeeeeeeeeeE', 'EReeeeeeeeE', 'EeEEeeeEEeE', 'EeEEeeeEEeE', 'EeeeeeeeeeE', '.EeeeeeeeE.', '..EEEEEEE..']
export const LAMP_W = 24
export const LAMP_H = 43
/** The middle of the lamp's glass in its picture; its foot is the last row, its middle the post's. */
export const LAMP_GLASS = { x: 11.5, y: 17.5, r: 9.6 } as const

/**
 * The ghost lamp: a dome clock without a clock, a crown on top. `lit`: he sits in it, bright before his own night.
 * `dark`: he is out, the glass is dull and shows only where he will sit. `flash`: the moment he goes or comes.
 */
export function lampMask(look: 'lit' | 'dark' | 'flash', bob = 0): Mask {
  const s = new Sketch(LAMP_W, LAMP_H)
  const { x: cx, y: cy, r } = LAMP_GLASS
  s.rect(3, 38, 18, 2, 'i').rect(3, 38, 6, 2, 'I').rect(3, 40, 18, 1, 'j').rect(6, 36, 12, 2, 'g').rect(6, 36, 5, 1, 'G')
  s.rect(10, 30, 4, 6, 'g').rect(10, 30, 1, 6, 'G').rect(13, 30, 1, 6, 'd').rect(9, 33, 6, 1, 'G')
  s.rect(6, 27, 12, 1, 'G').rect(7, 28, 10, 1, 'g').rect(9, 29, 6, 1, 'd')
  s.area(1, 7, 22, 27, (x, y) => {
    const d = Math.hypot(x - cx, y - cy)
    if (d > r) return null
    if (d > r - 1.2) return look === 'dark' ? 'q' : 'R'
    return look === 'lit' ? 'N' : look === 'dark' ? 'm' : d < r - 3 ? 'w' : 'e'
  })
  s.rect(5, 26, 14, 1, 'G')
  s.put(['g..gg..g', 'GgGggGgd', 'gggggggd', 'ggddddgd'], 8, 4)
  s.outline()
  if (look === 'lit') s.put(FACE.map((row) => row.replace(/E/g, 'k')), 6, 13 + bob)
  if (look === 'lit') s.put(['..EE...EE..', '..EE...EE..'], 6, 18 + bob)
  if (look === 'dark') s.put(FACE.map((row) => row.replace(/[eR]/g, '.').replace(/E/g, 'q')), 6, 13)
  // One glint on the glass.
  if (look !== 'flash') s.rect(5, 13, 1, 3, 'w').dot(6, 12, 'w')
  return s.rows
}

/** His outline in his own light, laid into a dark lamp's glass while he is out and can be called back by a touch. */
export const RECALL: Mask = FACE.map((row) => row.replace(/[eR]/g, '.').replace(/E/g, 'e'))

export const CROWN_FLAG_W = 34
export const CROWN_FLAG_H = 50
export const CROWN_FLAG_STEPS = 4
/** The pole's middle in the picture, where the shared flag has its own. */
const POLE = 8
const CREST: Mask = ['G..GG..G', 'GG.GG.GG', 'GGGGGGGG', '........', 'GGGGGGGG']
/**
 * The checkpoint: dark blue velvet on a gilded pole. Unclaimed it is rolled up and tied to the pole; claimed it flies,
 * with the crown on it, and the ball on the pole is lit.
 */
export function flagMask(claimed: boolean, step = 0): Mask {
  const s = new Sketch(CROWN_FLAG_W, CROWN_FLAG_H)
  s.rect(POLE, 7, 1, 40, 'G').rect(POLE + 1, 7, 1, 40, 'd')
  s.rect(POLE - 4, 46, 10, 1, 'I').rect(POLE - 4, 47, 10, 2, 'i').rect(POLE - 2, 44, 6, 2, 'g')
  s.area(POLE - 4, 0, POLE + 5, 7, (x, y) => {
    const d = Math.hypot(x - POLE - 0.5, y - 3.5)
    return d > 3.2 ? null : claimed ? (d < 1.8 ? 'w' : 'G') : x < POLE ? 'g' : 'd'
  })
  if (!claimed) {
    s.area(POLE + 2, 9, POLE + 6, 30, (x, y) => (x - POLE - 2 > [1, 2, 3, 3, 2][Math.floor((y - 9) / 4.6)] ? null : (x + (y >> 1)) % 3 === 0 ? 'P' : 'p'))
    for (const y of [14, 23]) s.rect(POLE - 1, y, 7, 2, 'g')
    return s.outline().rows
  }
  const lift = (u: number): number => Math.round(Math.sin(u * 0.42 - (step / CROWN_FLAG_STEPS) * Math.PI * 2) * Math.min(1.8, u * 0.16))
  s.area(POLE + 2, 6, CROWN_FLAG_W - 2, 28, (x, y) => {
    const u = x - POLE - 2
    const v = y - 9 - lift(u)
    if (v < 0 || v > 15 || (u > 17 && Math.abs(v - 7.5) < (u - 17) * 1.5)) return null
    return v === 0 || v === 15 ? 'g' : (u + 2) % 8 < 2 ? 'P' : 'p'
  })
  CREST.forEach((row, j) => [...row].forEach((ch, i) => ch !== '.' && s.dot(POLE + 6 + i, 14 + j + lift(4 + i), ch)))
  return s.outline().rows
}

export const GOAL_W = 34
export const GOAL_H = 62
/** The goal: an ivory standard on a crossbar, the palace's clock on it and a crown on its pole. Higher and paler than any checkpoint. */
export function goalMask(step: number): Mask {
  const s = new Sketch(GOAL_W, GOAL_H)
  const mid = 16
  s.rect(mid - 1, 8, 1, 50, 'G').rect(mid, 8, 1, 50, 'g').rect(mid + 1, 8, 1, 50, 'd')
  s.rect(mid - 7, 57, 15, 2, 'I').rect(mid - 7, 59, 15, 2, 'i').rect(mid - 3, 54, 7, 3, 'g')
  s.rect(3, 12, 28, 1, 'G').rect(3, 13, 28, 1, 'd').rect(2, 11, 2, 4, 'g').rect(30, 11, 2, 4, 'g')
  s.put(['G...G...G', 'GG.GGG.GG', 'GGGGGGGGG', 'gggggggdd', 'gdgdgdgdd'], mid - 4, 3)
  const sway = (y: number): number => Math.round(Math.sin(y * 0.16 - (step / CROWN_FLAG_STEPS) * Math.PI * 2) * Math.min(1.2, (y - 13) * 0.05))
  for (let y = 14; y < 46; y++) {
    for (let u = -11; u <= 11; u++) {
      const cut = 45 - (11 - Math.abs(u)) * 0.7
      if (y > cut) continue
      const edge = y > cut - 2 || Math.abs(u) === 11
      s.dot(mid + u + sway(y), y, edge ? 'g' : (u + 13) % 7 === 0 ? 'j' : u > 6 ? 'i' : 'I')
    }
  }
  for (let v = -7; v <= 7; v++) {
    for (let u = -7; u <= 7; u++) {
      const d = Math.hypot(u, v)
      const hand = (u === 0 && v <= 0 && v > -4) || (v <= 0 && v > -6 && u === Math.round(v / 2))
      if (d < 7.4) s.dot(mid + u + sway(26 + v), 26 + v, d > 6.2 ? 'd' : d > 5 ? 'G' : hand ? 'o' : 'I')
    }
  }
  return s.outline().rows
}

/** A hanging plate (`SimRules.plates`): how far its pad hangs, free and pushed, in px. */
export const PLATE_HANG_PX = 8
export const PLATE_PUSHED_PX = 4

/**
 * A hanging plate `w` px wide and `tiles` wide on its rods: a gold-framed lacquer pad that sinks when held. Pressed by
 * a ghost, its glass is the ghost's own light blue; free, it is dark lacquer with a gold lip.
 */
export function plateMask(lit: boolean, w: number): Mask {
  const h = lit ? PLATE_PUSHED_PX : PLATE_HANG_PX
  const s = new Sketch(w, h + 2)
  s.rect(0, 0, w, h + 2, 'o')
  s.rect(1, 1, w - 2, h, lit ? 'e' : 'p')
  s.rect(1, 1, w - 2, 1, lit ? 'R' : 'P')
  s.rect(1, h, w - 2, 1, lit ? 'R' : 'G')
  for (let x = 5; x < w - 5; x += 12) s.rect(x, 1 + Math.floor(h / 2), 2, 1, lit ? 'w' : 'g')
  return s.rows
}

/**
 * A container of the Crown: a lacquered chest under a gold sling hook and two straps, `cols` tiles wide and `rows`
 * tall. `timber` is the gold-trimmed indigo lacquer and `teal` the silver-trimmed one, so the two crossing containers
 * are told apart. Nothing on it is the ghost's blue: the chest is the palace's, not his.
 */
export function containerMask(cols: number, rows: number, finish: 'timber' | 'teal'): Mask {
  const w = cols * 16
  const h = rows * 16
  const s = new Sketch(w, SLING_H + h)
  const mid = Math.round(w / 2)
  // The sling: a gold hook at the top, and two straps fanning to the chest's corners.
  s.rect(mid - 4, 0, 8, 7, 'G').rect(mid - 4, 0, 8, 1, 'I').rect(mid - 1, 2, 2, 2, 'd').rect(mid - 2, 7, 4, 3, 'd')
  for (let j = 0; j <= 24; j++) {
    const reach = Math.round((w / 2 - 4) * (j / 24))
    for (const side of [-1, 1] as const) {
      const lx = mid + side * reach
      s.rect(side < 0 ? lx - 1 : lx, 9 + j, 2, 1, j % 3 === 0 ? 'g' : 'G')
    }
  }
  const face = finish === 'timber' ? 'B' : 'p'
  const dark = finish === 'timber' ? 'b' : 'n'
  const trim = finish === 'timber' ? 'G' : 'I'
  const trimShade = finish === 'timber' ? 'g' : 'i'
  for (let v = 0; v < h; v++) {
    for (let u = 0; u < w; u++) {
      const side = Math.min(u, w - 1 - u)
      const end = Math.min(v, h - 1 - v)
      const rim = Math.min(side, end)
      let ch: string
      if (rim === 0) ch = 'o'
      else if (side <= 2 && end <= 2) ch = side + end <= 1 ? 'I' : trim
      else if (rim <= 2) ch = v <= 1 || (side <= 2 && v < h / 2) ? trim : rim === 1 ? trimShade : 'd'
      else if (side <= 6 && end <= 6) ch = side + end === 6 ? 'I' : trim
      else {
        const across = Math.abs((u - 5) / (w - 11) - (h - 6 - v) / (h - 11)) * (w - 11)
        // The timber chest carries a cross brace; the teal one two straight bands, so the two differ in shape too.
        if (finish === 'timber' && across < 1.2) ch = trim
        else if (finish === 'timber' && across < 2.4) ch = trimShade
        else if (finish === 'teal' && (v === 7 || v === h - 8)) ch = trim
        else if (finish === 'teal' && (v === 8 || v === h - 9)) ch = trimShade
        else if ((u - 6) % 16 === 15) ch = dark
        else if (Math.abs(u - (w - 1) / 2) <= 4 && Math.abs(v - (h - 1) / 2) <= 4) ch = v === Math.floor(h / 2) || u === Math.floor(w / 2) ? trimShade : 'd'
        else ch = (u + v) % 11 === 0 ? trimShade : face
      }
      s.dot(u, SLING_H + v, ch)
    }
  }
  return s.rows
}
