// FISTS, round 1 of the Clockwork Baron: the gentleman in the top hat with a clock for a face and
// two yellow fists on chain arms.
//
// Sizes match `src/boss/fists.ts` exactly: the body sprite is the 56 × 95 rule box (torso 56 × 68
// under the head and hat, 40 wide), the hat is a separate 40-wide sprite so it can squash on a hit
// without moving the lamp, the lamp is the 12 × 8 rule box on the hat's top (top 103 px over the
// floor), and a fist is 32 × 28. The chain arms are not masks: they run from shoulder to fist at any
// angle, so `world.ts` paints them from the two ends (`fists-chain-left` / `fists-chain-right`).

import type { Keys, Mask } from './mask.ts'

export const FISTS_KEYS: Keys = {
  o: 'outline',
  v: 'violet',
  V: 'violetDark',
  l: 'violetLight',
  y: 'brassLight',
  b: 'brass',
  d: 'brassDark',
  c: 'cream',
  s: 'steel',
  S: 'steelLight',
  k: 'steelDeep',
  p: 'panel',
  a: 'amber',
  w: 'white',
  e: 'echo',
  E: 'echoEdge',
  r: 'echoRim',
  D: 'echoDeep',
  R: 'refuse',
  C: 'capRed',
  n: 'copper',
  N: 'copperDark',
  m: 'copperLight',
  f: 'fur',
  F: 'furLight',
  g: 'lens',
  h: 'cloudShade',
  q: 'earthPale',
}

/**
 * His faces. Round 1 has the first three; `shock` is the opening of round 2 (wide eyes, open mouth),
 * `dazed` round 3's and every miss (spirals), `left` and `right` look down at his empty sleeves, and
 * `asleep` is how he winds down.
 */
export type FistsFace = 'normal' | 'attack' | 'hit' | 'shock' | 'dazed' | 'left' | 'right' | 'asleep'

export function blank(w: number, h: number): string[][] {
  return Array.from({ length: h }, () => new Array<string>(w).fill('.'))
}

export function put(g: string[][], x0: number, y0: number, x1: number, y1: number, ch: string): void {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (g[y]?.[x] !== undefined) g[y][x] = ch
}

export function ellipse(g: string[][], cx: number, cy: number, rx: number, ry: number, ch: string): void {
  for (let y = 0; y < g.length; y++) {
    for (let x = 0; x < g[0].length; x++) {
      const dx = (x + 0.5 - cx) / rx
      const dy = (y + 0.5 - cy) / ry
      if (dx * dx + dy * dy <= 1) g[y][x] = ch
    }
  }
}

export function ring(g: string[][], cx: number, cy: number, outer: number, inner: number, ch: string): void {
  for (let y = 0; y < g.length; y++) {
    for (let x = 0; x < g[0].length; x++) {
      const dx = x + 0.5 - cx
      const dy = y + 0.5 - cy
      const d = dx * dx + dy * dy
      if (d <= outer * outer && d > inner * inner) g[y][x] = ch
    }
  }
}

export function mask(g: string[][]): Mask {
  return g.map((row) => row.join(''))
}

/** Put a mask's painted pixels into `g` with its top left corner at `x0`, `y0`. */
export function stamp(g: string[][], part: Mask, x0: number, y0: number): void {
  for (let y = 0; y < part.length; y++) {
    for (let x = 0; x < part[y].length; x++) if (part[y][x] !== '.') put(g, x0 + x, y0 + y, x0 + x, y0 + y, part[y][x])
  }
}

/** The dial alone on the standing body's canvas, for the poses that carry the head elsewhere. */
export function fistsHead(face: FistsFace): Mask {
  const g = blank(56, 95)
  drawFace(g, face)
  return mask(g)
}

/** The half-width of the coat at row y (0..27), a bell that widens at the shoulders and tapers in. */
function coatHalf(y: number): number {
  if (y < 43 || y > 82) return -1
  if (y < 55) return Math.round(21 + ((y - 43) * 7) / 12)
  if (y <= 68) return 28
  return Math.round(28 - ((y - 68) * 8) / 14)
}

/** A spiral, for the eyes of a dazed head: 7 × 7. */
const SPIRAL = ['.ooooo.', 'o.....o', 'o.ooo.o', 'o.o.o.o', 'o.o...o', 'o..ooo.', '.o.....']

/** The dial with its face, where it is on the standing body. */
function drawFace(g: string[][], face: FistsFace): void {
  // Clock face: a wide brass-rimmed oval dial, 31 wide and 19 high (rows 24..42), lit top-left and
  // shaded bottom-right. The hat's brim sits on its top row.
  ellipse(g, 28, 33.2, 15.4, 9.9, 'b')
  for (let y = 20; y < 46; y++) {
    for (let x = 10; x < 46; x++) {
      if (g[y][x] !== 'b') continue
      const dx = (x + 0.5 - 28) / 15.4
      const dy = (y + 0.5 - 33.2) / 9.9
      if (dx + dy < -0.85) g[y][x] = 'y'
      else if (dx + dy > 1.0) g[y][x] = 'd'
    }
  }
  ellipse(g, 28, 33.2, 12.9, 7.8, 'c')
  // Hour ticks at 3, 6 and 9 on the dial's rim (12 is under the hat).
  put(g, 38, 32, 40, 33, 'd')
  put(g, 27, 38, 28, 40, 'd')
  put(g, 15, 32, 17, 33, 'd')

  // Eyes: white ovals with a dark pupil, or crosses when hit.
  if (face === 'hit') {
    for (const ex of [20, 32]) {
      for (let i = 0; i <= 4; i++) {
        put(g, ex + i, 27 + i, ex + i, 27 + i, 'o')
        put(g, ex + i, 31 - i, ex + i, 31 - i, 'o')
      }
    }
  } else if (face === 'dazed') {
    for (const ex of [18, 32]) {
      put(g, ex + 1, 26, ex + 5, 32, 'w')
      put(g, ex, 27, ex + 6, 31, 'w')
      stamp(g, SPIRAL, ex, 26)
    }
  } else if (face === 'shock') {
    // Wide open: white to the rim, a pin of a pupil.
    for (const cx of [21.5, 34.5]) {
      ellipse(g, cx, 29, 4.6, 5.6, 'o')
      ellipse(g, cx, 29, 3.6, 4.6, 'w')
      put(g, cx - 0.5, 28, cx + 0.5, 30, 'o')
    }
  } else if (face === 'asleep') {
    for (const ex of [19, 32]) {
      put(g, ex, 30, ex + 5, 30, 'o')
      put(g, ex + 1, 31, ex + 4, 31, 'o')
    }
  } else if (face === 'left' || face === 'right') {
    // Down at a sleeve, the brows up in the middle.
    const look = face === 'left' ? 0 : 3
    for (const ex of [19, 32]) {
      put(g, ex + 1, 26, ex + 4, 26, 'w')
      put(g, ex, 27, ex + 5, 32, 'w')
      put(g, ex + 1, 33, ex + 4, 33, 'w')
      put(g, ex + look, 30, ex + look + 2, 32, 'o')
    }
    for (let i = 0; i < 6; i++) {
      const y = 26 - Math.round((i * 2) / 5)
      put(g, 19 + i, y, 19 + i, y, 'o')
      put(g, 37 - i, y, 37 - i, y, 'o')
    }
  } else {
    for (const ex of [19, 32]) {
      put(g, ex + 1, 26, ex + 4, 26, 'w')
      put(g, ex, 27, ex + 5, 32, 'w')
      put(g, ex + 1, 33, ex + 4, 33, 'w')
      put(g, ex + 2, 28, ex + 3, 31, 'o')
    }
  }
  // Brows: calm arcs on the normal face, pressed down toward the middle when he attacks.
  if (face === 'attack') {
    for (let i = 0; i < 6; i++) {
      const y = 25 + Math.round((i * 2) / 5)
      put(g, 19 + i, y, 19 + i, y + 1, 'o')
      put(g, 37 - i, y, 37 - i, y + 1, 'o')
    }
  } else if (face === 'normal') {
    put(g, 19, 25, 24, 25, 'o')
    put(g, 32, 25, 37, 25, 'o')
  }
  // Nose and moustache: a brass knob over two thick dark curls.
  put(g, 27, 32, 29, 34, 'b')
  put(g, 27, 32, 28, 32, 'y')
  const moustache = [
    '...ooo............ooo...',
    '..oooo............oooo..',
    '.oooooooo......oooooooo.',
    '..ooooooooo..ooooooooo..',
    '....oooooooooooooooo....',
  ]
  for (let y = 0; y < moustache.length; y++) {
    for (let x = 0; x < moustache[y].length; x++) {
      if (moustache[y][x] === 'o') put(g, 15 + x, 36 + y, 15 + x, 36 + y, 'o')
    }
  }
  if (face === 'shock') {
    put(g, 25, 39, 30, 43, 'o')
    put(g, 26, 40, 29, 42, 'C')
  } else if (face === 'dazed') put(g, 26, 40, 30, 41, 'C')
  else if (face === 'left' || face === 'right') put(g, 27, 41, 28, 41, 'o')
  if (face === 'hit') put(g, 25, 40, 30, 42, 'C')
  else if (face === 'attack') put(g, 26, 41, 29, 41, 'o')
}

/**
 * The body: 56 wide, 95 high, level y 97..192. The top rows sit behind the hat; the clock face is a
 * full circle centred on (28, 30) so a squashed hat shows its forehead. Faces: normal, attacking
 * (brows down) and hit (crosses for eyes, a small open mouth).
 */
export function fistsBody(face: FistsFace): Mask {
  const g = blank(56, 95)
  drawFace(g, face)
  // Coat: violet, darker at both sides, a lighter shoulder on the left.
  for (let y = 43; y <= 82; y++) {
    const half = coatHalf(y)
    for (let x = 28 - half; x < 28 + half; x++) g[y][x] = 'v'
    put(g, 28 - half, y, 28 - half + 2, y, 'V')
    put(g, 28 + half - 3, y, 28 + half - 1, y, 'V')
  }
  put(g, 5, 45, 7, 50, 'l')
  put(g, 3, 51, 4, 54, 'l')
  // Waistcoat: a red front narrowing to the hem, with two brass buttons.
  for (let y = 50; y <= 82; y++) {
    const half = Math.max(2, Math.round(10 - ((y - 50) * 7) / 32))
    put(g, 28 - half, y, 28 + half - 1, y, 'C')
    put(g, 28 + half - 2, y, 28 + half - 1, y, 'N')
  }
  put(g, 27, 65, 28, 66, 'y')
  put(g, 27, 72, 28, 73, 'y')
  // Legs and shoes.
  put(g, 16, 83, 25, 88, 's')
  put(g, 30, 83, 39, 88, 's')
  put(g, 17, 83, 19, 88, 'S')
  put(g, 31, 83, 33, 88, 'S')
  put(g, 11, 89, 25, 94, 'n')
  put(g, 30, 89, 44, 94, 'n')
  put(g, 11, 89, 14, 90, 'm')
  put(g, 30, 89, 33, 90, 'm')
  put(g, 11, 93, 25, 94, 'N')
  put(g, 30, 93, 44, 94, 'N')
  return mask(g)
}

/** The standing hat: 40 wide, 24 high, level y 98..121. The brim is clamped to the 40 px rule box. */
export const FISTS_HAT: Mask = (() => {
  const g = blank(40, 24)
  // Top plate and crown (28 wide), a brass band near the top, the red band below.
  put(g, 6, 0, 33, 1, 'v')
  put(g, 6, 0, 12, 0, 'l')
  put(g, 8, 2, 31, 2, 'y')
  put(g, 6, 3, 33, 13, 'v')
  put(g, 7, 3, 9, 13, 'l')
  put(g, 30, 3, 33, 13, 'V')
  put(g, 8, 14, 31, 16, 'C')
  put(g, 8, 16, 31, 16, 'N')
  // Brim: a flat ellipse, the full 40 wide.
  put(g, 6, 17, 33, 17, 'v')
  put(g, 2, 18, 37, 18, 'v')
  put(g, 0, 19, 39, 20, 'v')
  put(g, 2, 21, 37, 21, 'v')
  put(g, 6, 22, 33, 22, 'v')
  put(g, 16, 23, 23, 23, 'V')
  put(g, 4, 18, 35, 18, 'l')
  put(g, 2, 21, 37, 21, 'V')
  return mask(g)
})()
/** The hat squashed by a hit: the crown is crushed flat, the brim rides up and the face shows above. */
export const FISTS_HAT_SQUASHED: Mask = (() => {
  const g = blank(40, 24)
  put(g, 6, 0, 33, 1, 'v')
  put(g, 6, 0, 12, 0, 'l')
  put(g, 8, 2, 31, 2, 'y')
  put(g, 6, 3, 33, 6, 'v')
  put(g, 7, 3, 9, 6, 'l')
  put(g, 30, 3, 33, 6, 'V')
  put(g, 8, 7, 31, 8, 'C')
  put(g, 8, 8, 31, 8, 'N')
  put(g, 6, 9, 33, 9, 'v')
  put(g, 2, 10, 37, 10, 'v')
  put(g, 0, 11, 39, 12, 'v')
  put(g, 2, 13, 37, 13, 'v')
  put(g, 6, 14, 33, 14, 'v')
  put(g, 16, 15, 23, 15, 'V')
  put(g, 4, 10, 35, 10, 'l')
  put(g, 2, 13, 37, 13, 'V')
  return mask(g)
})()

/** The lamp, lit: 12 × 8, a brass dome with a white glint and amber base. */
export const FISTS_LAMP_LIT: Mask = (() => {
  const g = blank(12, 8)
  put(g, 3, 0, 8, 0, 'y')
  put(g, 1, 1, 10, 1, 'y')
  put(g, 0, 2, 11, 6, 'y')
  put(g, 2, 2, 9, 5, 'a')
  put(g, 3, 2, 5, 3, 'w')
  put(g, 0, 6, 11, 7, 'b')
  put(g, 1, 7, 10, 7, 'd')
  return mask(g)
})()

/** The lamp low, going out: the same dome in amber, without the glint. */
export const FISTS_LAMP_LOW: Mask = FISTS_LAMP_LIT.map((row) => row.replace(/[wa]/g, 'n').replace(/y/g, 'd').replace(/b/g, 'N'))

/** The lamp, dark: 12 × 8, a cold steel dome. */
export const FISTS_LAMP_DARK: Mask = (() => {
  const g = blank(12, 8)
  put(g, 3, 0, 8, 0, 'S')
  put(g, 1, 1, 10, 1, 'S')
  put(g, 0, 2, 11, 6, 's')
  put(g, 2, 2, 4, 3, 'S')
  put(g, 6, 4, 9, 5, 'k')
  put(g, 0, 6, 11, 7, 'k')
  put(g, 1, 7, 10, 7, 'p')
  return mask(g)
})()

/** The small red arrow above a lit lamp: 7 × 5, pointing down at the only place to hit him. */
export const FISTS_ARROW: Mask = [
  'R.....R',
  'RR...RR',
  '.RR.RR.',
  '..RRR..',
  '...R...',
]

/** A fist: 32 × 28, a yellow knuckle block with a thumb on its inner (right) side. The right fist is mirrored. */
export const FISTS_FIST: Mask = (() => {
  const g = blank(32, 28)
  // Knuckle block, rounded at the corners.
  put(g, 2, 0, 25, 0, 'y')
  put(g, 1, 1, 26, 1, 'y')
  put(g, 0, 2, 27, 25, 'y')
  put(g, 1, 26, 26, 26, 'y')
  put(g, 2, 27, 25, 27, 'y')
  // Body tones: a bright top band, brass body, darker underside.
  put(g, 0, 2, 27, 5, 'y')
  put(g, 0, 6, 27, 20, 'b')
  put(g, 2, 21, 25, 25, 'd')
  put(g, 1, 26, 26, 27, 'd')
  // Finger grooves.
  for (const x of [6, 12, 18, 24]) put(g, x, 13, x, 24, 'd')
  put(g, 0, 0, 0, 0, '.')
  // Thumb on the inner side (right of the left fist), a rounded bump.
  put(g, 26, 9, 29, 9, 'y')
  put(g, 25, 10, 31, 10, 'y')
  put(g, 25, 11, 31, 15, 'b')
  put(g, 26, 16, 30, 16, 'd')
  put(g, 27, 17, 29, 17, 'd')
  return mask(g)
})()

/** The ring on the floor: 32 × 8, a red ellipse outline (effects carry no sepia outline). */
export const FISTS_RING: Mask = [
  '....RRRRRRRRRRRRRRRRRRRRRRRR....',
  '..RRRRRRRRRRRRRRRRRRRRRRRRRRRR..',
  '.RRRR....................RRRRRR.',
  'RRRR........................RRRR',
  'RRRR........................RRRR',
  '.RRRR....................RRRRRR.',
  '..RRRRRRRRRRRRRRRRRRRRRRRRRRRR..',
  '....RRRRRRRRRRRRRRRRRRRRRRRR....',
]

/**
 * The floor marked for the clap, in three 32 px pieces: the middle and, mirrored on the other side, an
 * end. Filled from end to end with slanted bars, because the closing fists hurt over all of it. The bars
 * repeat every 8 px, so that an end pushed over the middle by a wall still meets it.
 */
function barred(x: number, y: number): string {
  return (x + y) % 8 < 4 ? 'R' : 'w'
}
export const FISTS_ZONE_MIDDLE: Mask = Array.from({ length: 8 }, (_, y) =>
  Array.from({ length: 32 }, (_, x) => (y < 1 || y > 6 ? 'R' : barred(x, y))).join(''),
)
export const FISTS_ZONE_END: Mask = Array.from({ length: 8 }, (_, y) => {
  const cut = [6, 3, 1, 0, 0, 1, 3, 6][y]
  return Array.from({ length: 32 }, (_, x) => (x < cut ? '.' : x < cut + 3 || y < 1 || y > 6 ? 'R' : barred(x, y))).join('')
})
/** The floor marked for the charge: arrow heads one after the other, the way he will run (left). */
export const FISTS_STRIPE: Mask = Array.from({ length: 8 }, (_, y) => {
  const lead = y < 4 ? 3 - y : y - 4
  return Array.from({ length: 32 }, (_, x) => ((x - lead * 2 + 16) % 16 < 9 ? 'R' : '.')).join('')
})

/** The dashed Echo's platform: 32 × 4, cyan dashes with a dark edge (the rule box of the hint). */
export const FISTS_HINT: Mask = [
  'EEEEEE..EEEEEE....EEEEEE..EEEEEE',
  'EeeeeE..EeeeeE....EeeeeE..EeeeeE',
  'EeeeeE..EeeeeE....EeeeeE..EeeeeE',
  'EEEEEE..EEEEEE....EEEEEE..EEEEEE',
]

/** The wind-up key, 32 × 32 with its pivot at the centre, as four quarter turns. Frame 0 points right. */
export const FISTS_KEY: readonly Mask[] = (() => {
  const g = blank(32, 32)
  // Stem out of the body's side.
  put(g, 14, 14, 24, 18, 'b')
  put(g, 14, 15, 24, 15, 'y')
  put(g, 14, 17, 24, 17, 'd')
  // The bow: two round loops above and below the stem's end.
  ring(g, 26, 8, 6.4, 2.0, 'b')
  ring(g, 26, 24, 6.4, 2.0, 'b')
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      if (g[y][x] !== 'b') continue
      const d = x + 0.5 - 26 + (y + 0.5 - (y < 16 ? 8 : 24))
      if (d > 2.6) g[y][x] = 'd'
      else if (d < -2.6) g[y][x] = 'y'
    }
  }
  const base = mask(g)
  const rotate = (m: Mask): Mask => {
    const h = m.length
    const w = m[0].length
    const out: string[] = []
    for (let y = 0; y < w; y++) {
      let row = ''
      for (let x = 0; x < h; x++) row += m[h - 1 - x][y]
      out.push(row)
    }
    return out
  }
  const f1 = rotate(base)
  const f2 = rotate(f1)
  const f3 = rotate(f2)
  return [base, f1, f2, f3]
})()

/**
 * The stars around the hat on a hit: 64 × 26 (effect, no sepia outline). Five stars in brass with a
 * white glint, dark-rimmed, spread around the top of the hat.
 */
export const FISTS_STARS: Mask = (() => {
  const g = blank(64, 26)
  const star = ['...o...', '..oyo..', 'ooywyoo', 'oyybyyo', '.oybyo.', '..oyo..', '...o...']
  for (const [sx, sy] of [
    [2, 12],
    [13, 2],
    [28, 0],
    [43, 2],
    [54, 12],
  ] as const) {
    for (let y = 0; y < star.length; y++) {
      for (let x = 0; x < star[y].length; x++) {
        if (star[y][x] !== '.') put(g, sx + x, sy + y, sx + x, sy + y, star[y][x])
      }
    }
  }
  return mask(g)
})()
