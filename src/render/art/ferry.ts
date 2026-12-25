// The Ferrier, World 2's boss: a proud, grumpy steam ferry with a face. His wheelhouse is his head, with a
// captain's cap for a roof and a white beard that hangs over the bow; the boiler in front of it is his
// weak spot.
//
// Sizes match `src/boss/ferry.ts` exactly. The hull is the ship's own box, 240 × 32, with the deck on its top
// row. The face's box is 48 × 72 and the boiler's 48 × 40; both masks carry a margin for what sticks out
// (ears, beard, flying plates), named below, so that box and picture always line up. The cap's flat crown and
// the boiler's top plate are as wide as a landing on them counts.

import { FERRY_BARREL_SIZE, FERRY_BOILER_H, FERRY_BOILER_W, FERRY_COLS, FERRY_CRATE_H, FERRY_CRATE_W, FERRY_HOUSE_H, FERRY_HOUSE_W } from '../../boss/ferry.ts'
import { TILE } from '../../physics/constants.ts'
import { blank, ellipse, mask, put } from './fists.ts'
import { FONT, GLYPH_GAP, GLYPH_W } from './font.ts'
import type { Keys, Mask } from './mask.ts'

export const FERRY_KEYS: Keys = {
  o: 'outline',
  n: 'navy',
  N: 'navyDark',
  l: 'navyLight',
  t: 'timber',
  T: 'timberDark',
  h: 'timberLight',
  c: 'cream',
  w: 'white',
  g: 'cloudShade',
  G: 'steelMid',
  y: 'brassLight',
  b: 'brass',
  d: 'brassDark',
  a: 'amber',
  r: 'capRed',
  R: 'refuse',
  u: 'furLight',
  C: 'copper',
  D: 'copperDark',
  L: 'copperLight',
  s: 'steel',
  S: 'steelLight',
  k: 'steelDeep',
  p: 'panel',
  e: 'earthPale',
}

type Grid = string[][]

/** A slanted bar, `thick` px high, from one end to the other. */
function bar(g: Grid, x0: number, y0: number, x1: number, y1: number, thick: number, ch: string): void {
  const steps = Math.max(1, Math.abs(x1 - x0))
  for (let i = 0; i <= steps; i++) {
    const x = Math.round(x0 + ((x1 - x0) * i) / steps)
    const y = Math.round(y0 + ((y1 - y0) * i) / steps)
    put(g, x, y, x, y + thick - 1, ch)
  }
}

/** A dark rim around every pixel of the inks `of` that touches another ink: an edge inside a picture. */
function rim(g: Grid, of: string, spare = ''): void {
  const hit: [number, number][] = []
  for (let y = 0; y < g.length; y++) {
    for (let x = 0; x < g[0].length; x++) {
      if (of.includes(g[y][x]) || g[y][x] === '.' || spare.includes(g[y][x])) continue
      const near = [g[y - 1]?.[x], g[y + 1]?.[x], g[y][x - 1], g[y][x + 1]]
      if (near.some((ch) => ch !== undefined && ch !== '.' && of.includes(ch))) hit.push([x, y])
    }
  }
  for (const [x, y] of hit) g[y][x] = 'o'
}

// ---------------------------------------------------------------------------------------------------
// The hull
// ---------------------------------------------------------------------------------------------------

export const FERRY_HULL_W = FERRY_COLS * TILE
export const FERRY_HULL_H = 2 * TILE
/** The plate with the three lamps, on her side under the boiler: its box from her stern and her deck. */
export const FERRY_PLATE = { x: 146, y: 9, w: 44, h: 12 } as const
/** The water comes up to here, in px under her deck. */
export const FERRY_WATERLINE = 25

/** Her hull: the deck's boards, a brass rail, navy plates with her name, a cream stripe and a red belly. */
export const FERRY_HULL: Mask = (() => {
  const w = FERRY_HULL_W
  const g = blank(w, FERRY_HULL_H)
  for (let y = 0; y < FERRY_HULL_H; y++) {
    const down = Math.max(0, y - 8)
    const from = Math.round((down * down) / 90)
    const to = w - 1 - Math.round((down * down) / 26)
    for (let x = from; x <= to; x++) {
      let ch: string
      if (y < 7) ch = y === 1 ? 'h' : y === 6 ? 'T' : x % 12 === 0 ? 'T' : (Math.floor(x / 12) * 7) % 5 === 1 ? 'h' : 'e'
      else if (y < 9) ch = y === 7 ? 'y' : 'b'
      else if (y < 19) ch = y === 9 ? 'l' : x % 40 === 20 ? 'N' : y === 18 ? 'N' : 'n'
      else if (y < 21) ch = y === 19 ? 'c' : 'g'
      else if (y < FERRY_WATERLINE + 1) ch = 'r'
      else ch = 'D'
      g[y][x] = ch
    }
  }
  // A rail stud every tile, and her name at the stern, where he arrives.
  for (let x = 8; x < w; x += TILE) put(g, x, 7, x + 1, 8, 'd')
  ;[...'FERRIER'].forEach((letter, i) => {
    FONT[letter].forEach((row, y) => [...row].forEach((ch, x) => ch === '#' && put(g, 14 + i * (GLYPH_W + GLYPH_GAP) + x, 11 + y, 14 + i * (GLYPH_W + GLYPH_GAP) + x, 11 + y, 'c')))
  })
  // Two old tyres for fenders.
  for (const x of [80, 122]) {
    ellipse(g, x, 16, 7, 7, 'o')
    ellipse(g, x, 16, 6, 6, 's')
    ellipse(g, x - 0.6, 15.4, 4.4, 4.4, 'k')
    ellipse(g, x, 16, 2.6, 2.6, 'o')
    put(g, x - 1, 7, x, 10, 'o')
  }
  put(g, FERRY_PLATE.x, FERRY_PLATE.y, FERRY_PLATE.x + FERRY_PLATE.w - 1, FERRY_PLATE.y + FERRY_PLATE.h - 1, 'o')
  put(g, FERRY_PLATE.x + 1, FERRY_PLATE.y + 1, FERRY_PLATE.x + FERRY_PLATE.w - 2, FERRY_PLATE.y + FERRY_PLATE.h - 2, 'b')
  put(g, FERRY_PLATE.x + 1, FERRY_PLATE.y + 1, FERRY_PLATE.x + FERRY_PLATE.w - 2, FERRY_PLATE.y + 1, 'y')
  return mask(g)
})()

/** One of the three lamps on the plate: still lit, and gone out with a crack in its glass. */
export const FERRY_LAMP_ON: Mask = ['..oooo..', '.oyyyyo.', 'oywwyyao', 'oywyyyao', 'oyyyyaao', 'oyyyaaao', '.oaaaao.', '..oooo..']
export const FERRY_LAMP_OUT: Mask = ['..oooo..', '.okkSko.', 'okkSkkko', 'okkkSkko', 'okkSkkpo', 'okSkkppo', '.okkppo.', '..oooo..']

/** Foam along her side at the waterline, in two waves; it hides where red turns dark. */
export const FERRY_FOAM: readonly Mask[] = [0, 1].map((step) => {
  const g = blank(FERRY_HULL_W - 6, 4)
  for (let x = 0; x < g[0].length; x++) {
    const up = Math.sin((x + step * 11) / 3.6) + Math.sin((x - step * 7) / 8.3)
    const y = up > 0.7 ? 0 : up > -0.8 ? 1 : 2
    put(g, x, y, x, y + (up > 0.1 ? 1 : 0), up > -0.8 ? 'w' : 'g')
  }
  return mask(g)
})

/** The ferry line's flag on her stern, in three waves: navy with a brass wheel. Scenery: no dark edge. */
export const FERRY_FLAG: readonly Mask[] = [0, 1, 2].map((step) => {
  const g = blank(24, 34)
  put(g, 0, 2, 1, 33, 'G')
  put(g, 0, 0, 2, 1, 'b')
  for (let x = 2; x < 22; x++) {
    const y = 4 + Math.round(1.6 * Math.sin((x + step * 7) / 3.4) * Math.min(1, x / 8))
    put(g, x, y, x, y + 11, 'l')
    put(g, x, y, x, y + 1, 'c')
    put(g, x, y + 10, x, y + 11, 'c')
    // A white anchor that waves with the cloth.
    if (x === 11 || x === 12) put(g, x, y + 3, x, y + 8, 'w')
    else if (x >= 8 && x <= 15) put(g, x, y + (x === 8 || x === 15 ? 6 : 8), x, y + (x === 8 || x === 15 ? 7 : 8), 'w')
    if (x >= 10 && x <= 13) put(g, x, y + 4, x, y + 4, 'w')
  }
  return mask(g)
})

// ---------------------------------------------------------------------------------------------------
// The face
// ---------------------------------------------------------------------------------------------------

export type FerryMood = 'calm' | 'strain' | 'hit' | 'beaten'
export const FERRY_MOODS: readonly FerryMood[] = ['calm', 'strain', 'hit', 'beaten']

/** The face mask's margin left and right of the wheelhouse's box, and how far the beard hangs under the deck. */
export const FERRY_FACE_PAD = 8
export const FERRY_BEARD_PX = 15
/** The middles of his eyes, from the wheelhouse's box. */
export const FERRY_EYES = { left: 12, right: 35, y: 32 } as const
/** Where the steam comes out of his ears: from the box's left edge, and from its right one. */
export const FERRY_EAR = { out: 7, y: 27 } as const

function face(mood: FerryMood): Mask {
  const P = FERRY_FACE_PAD
  const g = blank(FERRY_HOUSE_W + 2 * P, FERRY_HOUSE_H + FERRY_BEARD_PX)
  const at = (x0: number, y0: number, x1: number, y1: number, ch: string): void => put(g, x0 + P, y0, x1 + P, y1, ch)
  const oval = (cx: number, cy: number, rx: number, ry: number, ch: string): void => ellipse(g, cx + P, cy, rx, ry, ch)
  const line = (x0: number, y0: number, x1: number, y1: number, thick: number, ch: string): void => bar(g, x0 + P, y0, x1 + P, y1, thick, ch)
  const red = mood === 'strain'
  const skin = red ? 'u' : 't'

  // His ears: two brass steam pipes that open outwards.
  for (const side of [-1, 1]) {
    const x = (d: number): number => (side < 0 ? -d : 47 + d)
    for (let d = 1; d <= 7; d++) at(x(d), d > 4 ? 22 : 24, x(d), d > 4 ? 32 : 30, 'b')
    for (let d = 1; d <= 7; d++) at(x(d), d > 4 ? 23 : 25, x(d), d > 4 ? 24 : 25, 'y')
    at(x(4), 23, x(4), 31, 'd')
  }

  // The head: boards, lit on the left, bald and round under the cap.
  for (let y = 7; y < 72; y++) {
    const cut = y < 13 ? [9, 5, 3, 2, 1, 1][y - 7] : 0
    at(cut, y, 47 - cut, y, skin)
    at(cut, y, cut + 2, y, red ? 't' : 'h')
    at(45 - cut, y, 47 - cut, y, red ? 'C' : 'T')
  }
  for (const x of [11, 23, 35]) at(x, 12, x, 60, red ? 'L' : 'T')
  at(8, 9, 14, 10, red ? 'h' : 'c')
  // Three hairs, for the moment the cap flies off.
  if (mood === 'hit') for (const [x, lean] of [[19, -3], [24, 0], [29, 3]] as const) line(x, 6, x + lean, 1, 2, 'g')

  // The beard: from the ears down round the mouth, and in three curls over the bow.
  const beard = (x: number): number => {
    const curl = 3.2 * Math.abs(Math.sin(((x - 0.5) * Math.PI) / 15.7))
    const mid = 1 - Math.abs(x - 23.5) / 24
    return 62 + Math.round(13 * Math.sqrt(Math.max(0, mid * 1.7 > 1 ? 1 : mid * 1.7)) + 5 * mid + curl) + (mood === 'beaten' ? 0 : -1)
  }
  for (let x = 0; x < 48; x++) {
    const side = Math.min(x, 47 - x)
    const from = side < 5 ? 38 + side : side < 9 ? 45 + (side - 5) * 1.6 : 51
    at(x, Math.round(from), x, Math.min(FERRY_HOUSE_H + FERRY_BEARD_PX - 1, beard(x)), 'c')
  }
  for (const [x, y, len] of [[4, 50, 9], [9, 60, 9], [15, 66, 11], [24, 69, 12], [32, 66, 11], [38, 60, 9], [43, 50, 9]] as const) {
    for (let i = 0; i < len; i++) at(x + (i > len / 2 ? (x < 24 ? 1 : -1) : 0), y + i, x + (i > len / 2 ? (x < 24 ? 1 : -1) : 0), y + i, 'g')
  }
  for (let y = 40; y < 74; y++) at(45, y, 47, y, 'g')

  // The mouth, under where the moustache will hang.
  if (mood === 'calm') {
    line(16, 61, 23, 58, 2, 'o')
    line(31, 61, 24, 58, 2, 'o')
  } else if (mood === 'strain') {
    at(13, 55, 34, 65, 'o')
    at(14, 57, 33, 64, 'w')
    for (const x of [18, 23, 28]) at(x, 56, x, 64, 'o')
    at(14, 60, 33, 60, 'o')
  } else if (mood === 'hit') {
    oval(24, 62, 9, 8.5, 'o')
    oval(24, 62, 7.6, 7.2, 'p')
    oval(24, 67, 5, 3, 'r')
  } else {
    for (let x = 14; x <= 33; x++) at(x, 60 + Math.round(1.4 * Math.sin(x / 1.6)), x, 61 + Math.round(1.4 * Math.sin(x / 1.6)), 'o')
  }

  // The moustache: two thick lobes with a dark edge under them; it bristles when he strains.
  const lift = mood === 'strain' ? -5 : mood === 'hit' ? -3 : mood === 'beaten' ? 4 : 1
  for (let d = 0; d <= 20; d++) {
    const mid = 50 + Math.round((lift * d * d) / 400) + (mood === 'hit' ? -1 : 0)
    const half = d < 2 ? 2 : 4.2 * Math.sqrt(Math.max(0.05, 1 - ((d - 7) / 14.5) ** 2))
    for (const x of [23 - d, 24 + d]) {
      at(x, Math.round(mid - half) - 1, x, Math.round(mid + half) + 1, 'o')
      at(x, Math.round(mid - half), x, Math.round(mid + half), 'w')
      if (d > 3 && d % 5 === 0) at(x, mid, x, Math.round(mid + half), 'g')
    }
  }

  // The eyes, as big as portholes.
  const wide = mood === 'hit' ? 1.6 : 0
  for (const cx of [FERRY_EYES.left + 0.5, FERRY_EYES.right + 0.5]) {
    oval(cx, FERRY_EYES.y + 0.5, 8.6 + wide * 0.4, 8 + wide, 'o')
    oval(cx, FERRY_EYES.y + 0.5, 7.4 + wide * 0.4, 6.8 + wide, 'w')
  }
  if (mood === 'calm') {
    // Half shut: nobody impresses him.
    for (const cx of [FERRY_EYES.left, FERRY_EYES.right]) {
      for (let x = cx - 7; x <= cx + 7; x++) {
        for (let y = 24; y <= 29; y++) if ('w'.includes(g[y][x + P])) g[y][x + P] = y === 29 ? 'o' : 'h'
      }
    }
  }
  if (mood === 'beaten') {
    for (const cx of [FERRY_EYES.left, FERRY_EYES.right]) {
      for (let i = -3; i <= 3; i++) {
        at(cx + i, 33 + i, cx + i + 1, 33 + i, 'o')
        at(cx + i, 33 - i, cx + i + 1, 33 - i, 'o')
      }
    }
  }
  // The brows: calm and heavy, pressed down hard, or flung up.
  const brow = (outer: number, inner: number, thick: number): void => {
    for (const s of [0, 1]) {
      const a = s === 0 ? 2 : 45
      const b = s === 0 ? 20 : 27
      at(Math.min(a, b) - 1, s === 0 ? outer : inner, Math.min(a, b) - 1, (s === 0 ? outer : inner) + thick - 1, 'o')
      at(Math.max(a, b) + 1, s === 0 ? inner : outer, Math.max(a, b) + 1, (s === 0 ? inner : outer) + thick - 1, 'o')
      line(a, outer - 1, b, inner - 1, thick + 2, 'o')
      line(a, outer, b, inner, thick, 'c')
    }
  }
  if (mood === 'calm') brow(23, 26, 3)
  else if (mood === 'strain') brow(21, 29, 4)
  else if (mood === 'hit') brow(20, 15, 3)

  // The nose: a round red one, for he has seen weather.
  oval(23.5 + 0.5, 42, 7, 6.2, 'o')
  oval(23.5 + 0.5, 42, 5.8, 5, red ? 'r' : 'C')
  oval(22.5, 40.6, 3, 2.2, 'u')
  at(21, 39, 22, 40, 'h')

  if (mood === 'hit' || mood === 'beaten') {
    for (const [x, y, r] of [[5, 46, 2.6], [41, 43, 2.2], [38, 14, 3], [8, 15, 2], [30, 73, 2.4], [14, 71, 2]] as const) oval(x, y, r, r * 0.8, 'k')
  }
  return mask(g)
}

/** The wheelhouse as his head, one frame per mood, in the order of `FERRY_MOODS`. */
export const FERRY_FACE: readonly Mask[] = FERRY_MOODS.map(face)

/** His pupil, and the small one of a fright. */
export const FERRY_PUPIL: readonly Mask[] = [
  ['.ooo.', 'owwoo', 'owooo', 'ooooo', 'ooooo', '.ooo.'],
  ['.....', '.oo..', '.oo..', '.oo..', '.....', '.....'],
]

/** Both eyes shut, for a blink: its box starts at (0, 23) of the wheelhouse's. */
export const FERRY_LIDS: Mask = (() => {
  const g = blank(FERRY_HOUSE_W, 18)
  for (const cx of [FERRY_EYES.left + 0.5, FERRY_EYES.right + 0.5]) ellipse(g, cx, FERRY_EYES.y + 0.5 - 23, 7.4, 6.8, 't')
  for (const cx of [FERRY_EYES.left, FERRY_EYES.right]) {
    for (let x = cx - 7; x <= cx + 7; x++) {
      for (let y = 0; y <= 6; y++) if (g[y][x] === 't') g[y][x] = 'h'
      const y = 11 + (Math.abs(x - cx) > 4 ? -1 : 0)
      if (g[y][x] !== '.') put(g, x, y, x, y + 1, 'o')
    }
  }
  // The brows stay over the lids.
  for (let y = 0; y < 6; y++) for (let x = 0; x < FERRY_HOUSE_W; x++) g[y][x] = '.'
  return mask(g)
})()

export const FERRY_CAP_H = 25
/** The captain's cap: a white crown, flat and as wide as the roof he may be bumped on, gold braid, a black peak. */
export const FERRY_CAP: Mask = (() => {
  const g = blank(FERRY_HOUSE_W, FERRY_CAP_H)
  for (let y = 0; y < 12; y++) {
    const cut = y === 0 ? 1 : y < 6 ? 0 : [1, 1, 2, 3, 3, 4][y - 6]
    put(g, cut, y, 47 - cut, y, 'c')
    put(g, 41 - cut, y, 47 - cut, y, 'g')
    put(g, cut, y, cut + 3, y, 'w')
  }
  put(g, 1, 1, 46, 2, 'w')
  put(g, 4, 11, 43, 11, 'g')
  put(g, 3, 12, 44, 18, 'n')
  put(g, 3, 12, 6, 18, 'l')
  put(g, 41, 12, 44, 18, 'N')
  put(g, 3, 12, 44, 12, 'y')
  put(g, 3, 16, 44, 17, 'b')
  for (let x = 4; x < 44; x += 4) put(g, x, 16, x + 1, 16, 'y')
  // The peak curves down over his brows.
  for (let y = 18; y < FERRY_CAP_H; y++) {
    const cut = [1, 0, 0, 2, 5, 10, 15][y - 18]
    put(g, cut, y, 47 - cut, y, y < 20 ? 'k' : 'p')
  }
  put(g, 7, 19, 17, 19, 'S')
  put(g, 5, 20, 9, 20, 'S')
  // The badge: an anchor on a brass shield.
  ellipse(g, 24, 9, 8.2, 8.2, 'o')
  ellipse(g, 24, 9, 7, 7, 'b')
  ellipse(g, 23, 8, 5.4, 5.4, 'y')
  put(g, 23, 4, 24, 13, 'N')
  put(g, 21, 6, 26, 7, 'N')
  put(g, 19, 10, 20, 11, 'N')
  put(g, 27, 10, 28, 11, 'N')
  put(g, 20, 12, 27, 12, 'N')
  return mask(g)
})()

// ---------------------------------------------------------------------------------------------------
// The boiler
// ---------------------------------------------------------------------------------------------------

export type FerryBoilerLook = 'shut' | 'open' | 'bursting' | 'burst'
export const FERRY_BOILER_LOOKS: readonly FerryBoilerLook[] = ['shut', 'open', 'bursting', 'burst']
/** The boiler mask's margin left and right of its box, and over it. */
export const FERRY_BOILER_PAD_X = 14
export const FERRY_BOILER_PAD_TOP = 26

function boiler(look: FerryBoilerLook): Mask {
  const P = FERRY_BOILER_PAD_X
  const Q = FERRY_BOILER_PAD_TOP
  const g = blank(FERRY_BOILER_W + 2 * P, FERRY_BOILER_H + Q)
  const at = (x0: number, y0: number, x1: number, y1: number, ch: string): void => put(g, x0 + P, y0 + Q, x1 + P, y1 + Q, ch)
  const oval = (cx: number, cy: number, rx: number, ry: number, ch: string): void => ellipse(g, cx + P, cy + Q, rx, ry, ch)
  const cold = look === 'shut'
  const [main, light, dark, deep] = cold ? ['s', 'S', 'k', 'p'] : ['C', 'L', 'D', 'D']
  const [band, bandLit] = cold ? ['S', 'G'] : ['b', 'y']
  const torn = look === 'bursting' || look === 'burst'
  // The tank: a copper drum as wide as its box, so its side is the wall it is.
  for (let y = torn ? 14 : 5; y < FERRY_BOILER_H; y++) {
    at(0, y, 47, y, main)
    at(3, y, 9, y, light)
    at(5, y, 6, y, cold ? 'G' : 'h')
    at(36, y, 47, y, dark)
    at(44, y, 47, y, deep)
  }
  for (const y of [torn ? 14 : 7, 30]) {
    at(0, y, 47, y + 2, band)
    at(0, y, 47, y, bandLit)
    for (let x = 3; x < 48; x += 7) at(x, y + 1, x + 1, y + 1, cold ? 'k' : 'd')
  }
  at(0, 36, 47, 39, cold ? 'k' : 's')
  at(0, 36, 47, 36, cold ? 's' : 'S')
  if (!torn) {
    // The top plate, flat from edge to edge: that is where he lands.
    at(0, 0, 47, 4, cold ? 'S' : 'b')
    at(0, 1, 47, 2, cold ? 'G' : 'y')
    at(0, 5, 47, 5, 'o')
  }
  // The fire door.
  const fy = torn ? 25 : 20
  oval(24, fy, 10, torn ? 8 : 9.4, 'o')
  oval(24, fy, 8.8, torn ? 6.8 : 8.2, cold ? 'S' : 'b')
  oval(24, fy, 6.8, torn ? 5 : 6.4, cold || look === 'burst' ? 'p' : 'a')
  if (!cold && look !== 'burst') {
    oval(24, fy + 1.5, 4.6, 4, 'y')
    oval(24, fy + 2.5, 2.4, 2, 'w')
  }
  for (const x of [20, 24, 27]) at(x, fy - (torn ? 4 : 6), x, fy + (torn ? 4 : 5), 'o')
  if (!torn) {
    // The pressure gauge: its hand stands in the red while the boiler is hot.
    oval(40, 15, 5, 5, 'o')
    oval(40, 15, 3.9, 3.9, 'c')
    if (cold) at(37, 16, 39, 16, 'o')
    else {
      at(41, 12, 42, 14, 'r')
      at(40, 14, 41, 14, 'o')
      at(41, 13, 41, 13, 'o')
    }
    return mask(g)
  }
  // Torn open: the copper stands up in jags and bends outwards.
  const jags = look === 'bursting' ? [8, 3, 9, 5, 10, 4, 9] : [5, 1, 6, 2, 5, 1, 7]
  for (let i = 0; i < 7; i++) {
    const cx = 3 + i * 7
    // Towards his face they stand straight: he is not to be spiked by his own boiler.
    const lean = Math.min(0, i - 3) * (look === 'bursting' ? 0.32 : 0.5)
    for (let v = 0; v <= jags[i] + 4; v++) {
      const half = 3.6 * (1 - v / (jags[i] + 5))
      const x = cx + lean * v * 0.8
      at(Math.round(x - half), 13 - v, Math.round(x + half), 13 - v, v < 2 ? main : i < 3 ? light : dark)
    }
  }
  if (look === 'bursting') {
    // White steam bursts out between them and throws the top plate up.
    for (const [cx, cy, r] of [[24, -4, 11], [12, 2, 8], [36, 2, 8], [24, 7, 10]] as const) oval(cx, cy, r, r * 0.9, 'g')
    for (const [cx, cy, r] of [[23, -5, 9.4], [12, 1, 6.6], [36, 1, 6.4], [24, 6, 8.4]] as const) oval(cx, cy, r, r * 0.9, 'w')
    for (let x = 0; x < 44; x++) at(x, -22 + Math.round(x * 0.22), x, -18 + Math.round(x * 0.22), x % 11 === 4 ? 'd' : 'b')
    for (let x = 0; x < 44; x++) at(x, -21 + Math.round(x * 0.22), x, -20 + Math.round(x * 0.22), 'y')
  } else {
    // The hole, black with soot, and a patch of it down the front.
    at(3, 14, 44, 16, 'p')
    for (const [x, y, r] of [[9, 21, 4], [36, 19, 5], [15, 33, 3]] as const) oval(x, y, r, r * 0.7, 'k')
  }
  return mask(g)
}

/** The boiler, one frame per look, in the order of `FERRY_BOILER_LOOKS`. */
export const FERRY_BOILER: readonly Mask[] = FERRY_BOILER_LOOKS.map(boiler)

// ---------------------------------------------------------------------------------------------------
// What he throws
// ---------------------------------------------------------------------------------------------------

/** The falling crate: red and white danger stripes round heavy boards, and a sign that needs no reading. */
export const FERRY_CRATE: Mask = (() => {
  const w = FERRY_CRATE_W
  const h = FERRY_CRATE_H
  const g = blank(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const edge = Math.min(x, w - 1 - x, y, h - 1 - y)
      if (edge < 6) g[y][x] = edge === 5 ? 'o' : (x + y + 400) % 12 < 7 ? 'R' : 'c'
      else g[y][x] = (y - 6) % 7 === 6 ? 'T' : y % 7 === 0 ? 'h' : 't'
    }
  }
  // Iron corners.
  for (const [x, y] of [[0, 0], [w - 6, 0], [0, h - 6], [w - 6, h - 6]] as const) {
    put(g, x, y, x + 5, y + 5, 'o')
    put(g, x + 1, y + 1, x + 4, y + 4, 's')
    put(g, x + 1, y + 1, x + 2, y + 2, 'S')
  }
  // The sign: a red mark on a cream plate.
  for (let v = 0; v < 18; v++) {
    const half = Math.round(v * 0.62) + 1
    put(g, 24 - half, 7 + v, 23 + half, 7 + v, 'o')
    if (v > 1 && v < 17 && half > 2) put(g, 26 - half, 7 + v, 21 + half, 7 + v, 'y')
  }
  put(g, 23, 13, 24, 18, 'o')
  put(g, 23, 20, 24, 22, 'o')
  return mask(g)
})()

/** What is left of it: broken boards, and none of the red. It harms nobody. */
export const FERRY_WRECK: Mask = (() => {
  const g = blank(FERRY_CRATE_W, 12)
  const plank = (x0: number, y0: number, x1: number, y1: number): void => {
    bar(g, x0, y0, x1, y1, 4, 't')
    bar(g, x0, y0, x1, y1, 1, 'h')
    bar(g, x0, y0 + 3, x1, y1 + 3, 1, 'T')
  }
  plank(1, 8, 17, 8)
  plank(26, 8, 45, 8)
  plank(8, 6, 26, 2)
  plank(22, 5, 38, 7)
  put(g, 12, 7, 15, 11, 's')
  put(g, 12, 7, 13, 8, 'S')
  put(g, 39, 5, 42, 8, 's')
  put(g, 39, 5, 40, 6, 'S')
  rim(g, 'thT', 'thTsS')
  return mask(g)
})()

/** The hook on his rope, over the crate's sling. */
export const FERRY_HOOK: Mask = [
  '..oooo..',
  '.obbbbo.',
  '.oyybbo.',
  '.obbbdo.',
  '..osSo..',
  '..osSo..',
  '.....oso',
  'oo...oso',
  'oso..oso',
  'osooosso',
  '.osssso.',
  '..oooo..',
]

/** Its shadow on the deck, small, half and full: a dark patch between two red corners. */
export const FERRY_SHADOW: readonly Mask[] = [0.55, 0.78, 1].map((size) => {
  const g = blank(FERRY_CRATE_W, 6)
  ellipse(g, FERRY_CRATE_W / 2, 3, (FERRY_CRATE_W / 2 - 3) * size, 2.7, 'o')
  for (const y of [0, 1, 2, 3, 4, 5]) {
    put(g, 0, y, y === 0 || y === 5 ? 8 : 2, y, 'R')
    put(g, y === 0 || y === 5 ? 39 : 45, y, 47, y, 'R')
  }
  return mask(g)
})

/** The barrel, end on, in four steps of its roll: red, with a dark hoop round the warning mark that turns with it. */
export const FERRY_BARREL: readonly Mask[] = [0, 1, 2, 3].map((turn) => {
  const s = FERRY_BARREL_SIZE
  const g = blank(s, s)
  const c = s / 2
  ellipse(g, c, c, 8, 8, 'R')
  ellipse(g, c, c, 5.6, 5.6, 'o')
  ellipse(g, c, c, 4.7, 4.7, 'y')
  const a = (turn * Math.PI) / 2
  for (let y = 1; y < s - 1; y++) {
    for (let x = 1; x < s - 1; x++) {
      if (g[y][x] === '.') continue
      const [u, v] = [x + 0.5 - c, y + 0.5 - c]
      const along = u * Math.cos(a) + v * Math.sin(a)
      const across = Math.abs(v * Math.cos(a) - u * Math.sin(a))
      if (across < 1.1 && along > -3.8 && along < 3.9 && !(along > 1.1 && along < 2)) g[y][x] = 'o'
      else if (Math.hypot(u, v) > 5.7 && across < 1.1) g[y][x] = 'c'
      else if (g[y][x] === 'R' && u + v > 7) g[y][x] = 'r'
    }
  }
  return mask(g)
})

/** A hatch in the deck, 24 × 8 with the deck on row 5: shut, its lid rattling to one side and the other, and open. */
export const FERRY_HATCH: readonly Mask[] = ['shut', 'left', 'right', 'open'].map((look) => {
  const g = blank(24, 8)
  put(g, 1, 4, 22, 7, 'R')
  if (look === 'open') {
    put(g, 4, 5, 19, 5, 'p')
    put(g, 4, 6, 19, 6, 'k')
    return mask(g)
  }
  for (let x = 4; x <= 19; x++) {
    const up = look === 'left' ? Math.round((19 - x) / 5) : look === 'right' ? Math.round((x - 4) / 5) : 0
    put(g, x, 5, x, 6, up > 0 ? 'p' : 'k')
    put(g, x, 4 - up, x, 6 - up, 's')
    put(g, x, 5 - up, x, 5 - up, x > 9 && x < 14 ? 'b' : 'S')
  }
  return mask(g)
})

// ---------------------------------------------------------------------------------------------------
// Steam
// ---------------------------------------------------------------------------------------------------

export const FERRY_PUFF_SIZE = 24
function puffOf(r: number, i: number, lit: string, shade: string): Mask {
  const g = blank(FERRY_PUFF_SIZE, FERRY_PUFF_SIZE)
  const c = FERRY_PUFF_SIZE / 2
  const lobes = Array.from({ length: 6 }, (_, k) => {
    const a = (k / 6) * Math.PI * 2 + i
    return [c + Math.cos(a) * r * 0.5, c + Math.sin(a) * r * 0.45, r * 0.5] as const
  })
  for (const [x, y, q] of lobes) ellipse(g, x, y, q, q, shade)
  ellipse(g, c, c, r * 0.6, r * 0.6, lit)
  for (const [x, y, q] of lobes) ellipse(g, x - r * 0.12, y - r * 0.16, q * 0.84, q * 0.84, lit)
  return mask(g)
}

const PUFF_R = [3, 5, 7, 9, 11] as const
/** A puff of steam as it grows: white, shaded on the side away from the light, with no dark edge. */
export const FERRY_PUFF: readonly Mask[] = PUFF_R.map((r, i) => puffOf(r, i, 'w', 'g'))
/** The same out of an engine that coughs. */
export const FERRY_SOOT: readonly Mask[] = PUFF_R.map((r, i) => puffOf(r, i, 'S', 's'))

// ---------------------------------------------------------------------------------------------------
// The entrance and the ending
// ---------------------------------------------------------------------------------------------------

/** Letters of the overlay font, `scale` px to a pixel, from (x, y) on. Returns where the next one would start. */
function letters(g: Grid, text: string, x: number, y: number, scale: number, ch: string): number {
  for (const letter of text) {
    ;(FONT[letter] ?? []).forEach((row, v) =>
      [...row].forEach((bit, u) => bit === '#' && put(g, x + u * scale, y + v * scale, x + u * scale + scale - 1, y + v * scale + scale - 1, ch)),
    )
    x += (GLYPH_W + GLYPH_GAP) * scale
  }
  return x
}

/** His name on a ribbon: a navy pennant with gold braid, where the Baron's is red. */
export const FERRY_RIBBON: Mask = ribbon('THE FERRIER', 'n', 'N')
/** The Stormwright's hangs in the orange of his hat. */
export const OX_RIBBON: Mask = ribbon('THE STORMWRIGHT', 'D', 'T')

/** A name on a pennant in two inks: the cloth and its shade. */
function ribbon(text: string, cloth: string, shade: string): Mask {
  const inner = text.length * (GLYPH_W + GLYPH_GAP) * 2 + 18
  const w = inner + 28
  const g = blank(w, 26)
  for (let y = 4; y <= 23; y++) {
    const cut = Math.round(7 * (1 - Math.abs(y - 13.5) / 10))
    put(g, Math.max(0, cut), y, 16, y, shade)
    put(g, w - 17, y, w - 1 - Math.max(0, cut), y, shade)
  }
  put(g, 14, 0, w - 15, 23, cloth)
  put(g, 14, 2, w - 15, 2, 'y')
  put(g, 14, 21, w - 15, 21, 'b')
  put(g, 14, 22, w - 15, 23, shade)
  letters(g, text, 24, 5, 2, 'w')
  return mask(g)
}

/** The brass whistle behind his cap. */
export const FERRY_WHISTLE: Mask = (() => {
  const g = blank(14, 30)
  ellipse(g, 7, 3.5, 3, 3.5, 'b')
  put(g, 2, 5, 11, 15, 'b')
  put(g, 3, 5, 4, 15, 'y')
  put(g, 10, 5, 11, 15, 'd')
  put(g, 1, 16, 12, 18, 'p')
  put(g, 2, 19, 11, 22, 'b')
  put(g, 3, 19, 4, 22, 'y')
  put(g, 4, 23, 9, 29, 'd')
  put(g, 5, 23, 6, 29, 'b')
  return mask(g)
})()

/** What it says: TOOT! in a jagged bubble with its tail to the whistle on the right. */
export const FERRY_TOOT: Mask = (() => {
  const g = blank(76, 34)
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2
    ellipse(g, 36 + Math.cos(a) * 27, 15 + Math.sin(a) * 9.5, i % 2 === 0 ? 7 : 5, i % 2 === 0 ? 5.5 : 4, 'w')
  }
  ellipse(g, 36, 15, 30, 11, 'w')
  bar(g, 58, 18, 74, 25, 4, 'w')
  const x = letters(g, 'TOOT', 9, 8, 2, 'n')
  put(g, x + 1, 8, x + 3, 16, 'r')
  put(g, x + 1, 19, x + 3, 21, 'r')
  // Its edge is part of the picture: a bubble lies over everything.
  const edged = g.map((row) => [...row])
  for (let y = 0; y < g.length; y++) {
    for (let u = 0; u < g[0].length; u++) {
      if (g[y][u] !== 'w') continue
      const near = [g[y - 1]?.[u], g[y + 1]?.[u], g[y][u - 1], g[y][u + 1]]
      if (near.some((ch) => ch === undefined || ch === '.')) edged[y][u] = 'o'
    }
  }
  return mask(edged)
})()

/** The white flag, in three waves: his last shirt, with its buttons. */
export const FERRY_SURRENDER: readonly Mask[] = [0, 1, 2].map((step) => {
  const g = blank(26, 36)
  put(g, 0, 0, 2, 35, 'T')
  put(g, 1, 0, 1, 35, 't')
  for (let x = 3; x < 25; x++) {
    const y = 3 + Math.round(1.7 * Math.sin((x + step * 6) / 3.2) * Math.min(1, x / 7))
    put(g, x, y, x, y + 14, 'w')
    put(g, x, y + 11, x, y + 13, 'g')
    if (x % 7 === 4) put(g, x, y + 4, x, y + 10, 'c')
  }
  return mask(g)
})

/** The sandbank he strands on: wet sand with a lit back, foam along it. Scenery, so it has no dark edge. */
export const FERRY_BANK: Mask = (() => {
  const w = 190
  const h = 22
  const g = blank(w, h)
  for (let x = 0; x < w; x++) {
    const t = x / (w - 1)
    const top = h - 3 - Math.round(15 * Math.sin(Math.PI * t) ** 0.7 + 1.2 * Math.sin(x / 9))
    for (let y = Math.max(0, top); y < h; y++) {
      const d = y - top
      g[y][x] = d < 2 ? 'h' : d < 5 ? 'e' : (x * 3 + y * 7) % 23 === 0 ? 't' : d < 9 ? 'e' : 'L'
    }
    if (x % 9 < 6) g[h - 2][x] = 'w'
    if (x % 13 < 7) g[h - 1][x] = 'w'
  }
  // A starfish has been waiting for just this.
  for (const [u, v] of [[0, -3], [0, -2], [0, -1], [-3, -1], [-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [3, -1], [-1, 1], [1, 1], [-2, 2], [2, 2]] as const) {
    g[13 + v][158 + u] = 'r'
  }
  return mask(g)
})()
