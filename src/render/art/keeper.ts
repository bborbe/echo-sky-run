// The Prism Keeper, round 1, in plain shapes: honest blocks the size of the hit boxes, so the drawing
// and the fight cannot disagree. The body is 56 x 88 and faces RIGHT in the mask (mirrored when he
// pushes left); the dome is 36 x 16 and sits on his low back; the wall is 16 x 128, exactly its box;
// the shards are 48 x 16, exactly the floor they hurt over. No artwork beyond that.

import type { Keys, Mask } from './mask.ts'

export const KEEPER_KEYS: Keys = {
  o: 'outline',
  s: 'steel',
  d: 'steelDeep',
  l: 'steelLight',
  p: 'steelPale',
  R: 'rose',
  r: 'roseLight',
  b: 'brass',
  y: 'brassLight',
  B: 'brassDark',
  c: 'cream',
  w: 'white',
  k: 'panel',
  v: 'violet',
  V: 'violetLight',
  a: 'amber',
  e: 'echo',
  E: 'echoRim',
  D: 'echoDeep',
}

function blank(w: number, h: number): string[][] {
  return Array.from({ length: h }, () => Array.from({ length: w }, () => '.'))
}

/** Fill an inclusive rectangle of the grid. */
function rect(g: string[][], x0: number, y0: number, x1: number, y1: number, ch: string): void {
  for (let y = y0; y <= y1; y++) {
    if (y < 0 || y >= g.length) continue
    for (let x = x0; x <= x1; x++) {
      if (x < 0 || x >= g[y].length) continue
      g[y][x] = ch
    }
  }
}

function mask(g: string[][]): Mask {
  return g.map((row) => row.join(''))
}

/** His body, 56 x 88, standing on the floor and facing right. */
function body(pose: 'announce' | 'push' | 'search' | 'claw' | 'hit' | 'turn'): Mask {
  const g = blank(56, 88)
  // The hunched mound of basalt armour, feet on the last row.
  rect(g, 4, 40, 53, 87, 's')
  rect(g, 6, 46, 51, 86, 'l')
  rect(g, 6, 78, 51, 87, 'd')
  // His back hump, low on the left, where the dome sits.
  rect(g, 2, 36, 26, 87, 'd')
  rect(g, 4, 32, 22, 42, 's')
  rect(g, 8, 56, 20, 76, 's')
  // Feet.
  rect(g, 6, 82, 24, 87, 'd')
  rect(g, 32, 82, 50, 87, 'd')
  // Crown of crystals on top.
  rect(g, 14, 6, 17, 18, 'v')
  rect(g, 19, 2, 22, 18, 'V')
  rect(g, 24, 8, 27, 18, 'v')
  rect(g, 29, 10, 31, 18, 'V')

  // The face, on the right, looks where he pushes. Head block, brass glasses, cream eyes.
  const hx = pose === 'hit' ? -3 : pose === 'search' ? 2 : pose === 'turn' ? -6 : 0
  const hy = pose === 'search' ? 12 : pose === 'hit' ? -2 : pose === 'announce' ? 2 : 0
  rect(g, 28 + hx, 14 + hy, 55 + hx, 46 + hy, 's')
  rect(g, 30 + hx, 16 + hy, 53 + hx, 22 + hy, 'l')
  // Brass glasses: two lenses on the front half.
  const gx = pose === 'turn' ? 34 : 40
  rect(g, gx + hx, 24 + hy, gx + 5 + hx, 31 + hy, 'b')
  rect(g, gx + 2 + hx, 26 + hy, gx + 3 + hx, 29 + hy, pose === 'hit' ? 'k' : 'w')
  rect(g, gx + 8 + hx, 24 + hy, gx + 13 + hx, 31 + hy, 'b')
  rect(g, gx + 10 + hx, 26 + hy, gx + 11 + hx, 29 + hy, pose === 'hit' ? 'k' : 'w')
  rect(g, gx + 6 + hx, 27 + hy, gx + 7 + hx, 28 + hy, 'y')
  // Snout, low and forward.
  rect(g, 46 + hx, 34 + hy, 55 + hx, 42 + hy, 'R')
  rect(g, 50 + hx, 36 + hy, 54 + hx, 40 + hy, 'r')
  rect(g, 48 + hx, 40 + hy, 53 + hx, 41 + hy, 'k')

  // Claws: pink digging claws on the front, in the pose's place.
  if (pose === 'claw') {
    // The big claw raised high, over the head.
    rect(g, 40, 2, 55, 10, 'R')
    rect(g, 36, 10, 55, 28, 'R')
    rect(g, 40, 14, 51, 24, 'r')
    rect(g, 44, 4, 51, 8, 'r')
    rect(g, 44, 18, 48, 22, 'w')
  } else if (pose === 'push') {
    // Both claws pressed flat against the wall.
    rect(g, 48, 48, 55, 68, 'R')
    rect(g, 50, 52, 53, 64, 'r')
    rect(g, 44, 66, 55, 82, 'R')
    rect(g, 47, 70, 53, 78, 'r')
  } else if (pose === 'hit') {
    // Claws thrown up and back.
    rect(g, 38, 30, 48, 42, 'R')
    rect(g, 40, 32, 46, 40, 'r')
    rect(g, 30, 58, 40, 72, 'R')
    rect(g, 32, 60, 38, 70, 'r')
  } else if (pose === 'search') {
    // The near claw resting on the wall's foot, the nose over it.
    rect(g, 46, 66, 55, 84, 'R')
    rect(g, 48, 70, 53, 80, 'r')
  } else if (pose === 'turn') {
    // Mid-turn: claws drawn in, the face nearly front.
    rect(g, 34, 62, 46, 80, 'R')
    rect(g, 36, 66, 44, 76, 'r')
  } else {
    // Announce: both feet planted, claws low in front, leaning in.
    rect(g, 44, 70, 55, 86, 'R')
    rect(g, 47, 74, 53, 82, 'r')
    rect(g, 36, 76, 43, 86, 'R')
    rect(g, 38, 79, 41, 84, 'r')
  }
  return mask(g)
}

export const KEEPER_BODY: readonly Mask[] = [
  body('announce'),
  body('push'),
  body('search'),
  body('claw'),
  body('hit'),
  body('turn'),
]

/** The dome on his low back, 36 x 16: lit and glowing, or cold and dark after a hit. */
function dome(lit: boolean): Mask {
  const g = blank(36, 16)
  // A rounded dome: narrower at the top, full width at its foot.
  const rim = lit ? 'y' : 'l'
  const shell = lit ? 'b' : 's'
  const core = lit ? 'a' : 'd'
  const glint = lit ? 'w' : 'k'
  rect(g, 10, 0, 25, 0, shell)
  rect(g, 6, 1, 29, 1, shell)
  rect(g, 3, 2, 32, 3, shell)
  rect(g, 1, 4, 34, 6, shell)
  rect(g, 0, 7, 35, 15, rim)
  rect(g, 4, 3, 31, 14, core)
  rect(g, 8, 5, 27, 13, lit ? 'y' : 's')
  rect(g, 12, 6, 23, 12, core)
  rect(g, 14, 3, 18, 6, glint)
  rect(g, 20, 4, 21, 5, glint)
  return mask(g)
}

export const KEEPER_DOME_LIT: Mask = dome(true)
export const KEEPER_DOME_DARK: Mask = dome(false)

/** The wall: 16 x 128, exactly its box, a plain crystal bar from floor to ceiling. */
export const KEEPER_WALL: Mask = (() => {
  const g = blank(16, 128)
  rect(g, 0, 0, 15, 127, 'D')
  rect(g, 1, 0, 14, 127, 'e')
  rect(g, 4, 0, 11, 127, 'E')
  rect(g, 7, 0, 8, 127, 'e')
  for (let y = 6; y + 3 < 128; y += 16) {
    rect(g, 1, y, 5, y + 1, 'v')
    rect(g, 5, y + 2, 10, y + 3, 'V')
    rect(g, 10, y, 14, y + 1, 'v')
  }
  return mask(g)
})()

/** A lamp for the hits, 10 x 10: amber and lit, or cold and dark. */
export const KEEPER_LAMP_LIT: Mask = (() => {
  const g = blank(10, 10)
  rect(g, 3, 0, 6, 0, 'y')
  rect(g, 1, 1, 8, 2, 'y')
  rect(g, 0, 3, 9, 6, 'b')
  rect(g, 1, 7, 8, 8, 'b')
  rect(g, 3, 9, 6, 9, 'B')
  rect(g, 2, 2, 7, 6, 'a')
  rect(g, 3, 2, 4, 3, 'w')
  return mask(g)
})()

export const KEEPER_LAMP_DARK: Mask = (() => {
  const g = blank(10, 10)
  rect(g, 3, 0, 6, 0, 'l')
  rect(g, 1, 1, 8, 2, 'l')
  rect(g, 0, 3, 9, 6, 's')
  rect(g, 1, 7, 8, 8, 's')
  rect(g, 3, 9, 6, 9, 'd')
  rect(g, 2, 2, 7, 6, 'd')
  rect(g, 3, 3, 4, 4, 'p')
  return mask(g)
})()

/** The shards on the corner floor: 48 x 16, the exact box that hurts. */
export const KEEPER_SHARDS: Mask = (() => {
  const g = blank(48, 16)
  for (let i = 0; i < 6; i++) {
    const x = 2 + i * 8
    rect(g, x + 2, 0, x + 5, 3, 'r')
    rect(g, x + 1, 4, x + 6, 9, 'R')
    rect(g, x, 10, x + 7, 15, 'R')
    rect(g, x + 2, 5, x + 3, 10, 'r')
    rect(g, x + 2, 1, x + 3, 2, 'w')
  }
  return mask(g)
})()

/** The rose glow on the corner floor while the claw is raised: 48 x 4. */
export const KEEPER_CORNER_GLOW: Mask = (() => {
  const g = blank(48, 4)
  for (let x = 0; x < 48; x++) {
    g[0][x] = x % 4 < 2 ? 'r' : 'R'
    g[1][x] = x % 4 < 2 ? 'R' : 'r'
    g[2][x] = 'R'
    g[3][x] = 'R'
  }
  return mask(g)
})()
