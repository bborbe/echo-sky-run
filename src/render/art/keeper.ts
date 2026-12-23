// The Prism Keeper, rounds 1 and 2, in plain shapes: honest blocks the size of the hit boxes, so the
// drawing and the fight cannot disagree. The body is 56 x 88 and faces RIGHT in the mask (mirrored
// when he pushes left); the dome is 36 x 16 and sits on his low back; the wall is 16 x 128, exactly
// its box; the shards are 48 x 16, exactly the floor they hurt over. Round 2's ring is 80 x 8 on the
// floor (the cage's outer width, brighter where the two walls will stand); each cage wall is 16 wide
// and exactly as high as its box at every step of the 12-frame rise; the hammer head is 48 x 24, as
// wide as the gap between the walls; the glowing mushroom is 16 x 16 and 16 x 8 when flattened. No
// artwork beyond that. His crystal crown sits on his head in every pose.

import { KEEPER_CAGE_RISE_F, keeperCageHeight } from '../../boss/keeper.ts'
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

type BodyPose =
  | 'announce'
  | 'push'
  | 'search'
  | 'claw'
  | 'hit'
  | 'turn'
  | 'look'
  | 'watch'
  | 'flash'
  | 'stuck'
  | 'scratch'
  | 'beckon-a'
  | 'beckon-b'

/** His crystal crown, on the head whose top-left is `(hx0, hy0)`: 18 wide, 16 tall, sitting on it. */
function crown(g: string[][], hx0: number, hy0: number): void {
  // The head block is x hx0..hx0+27, y hy0..hy0+32; the crown stands on its top edge, centred on it.
  const x = hx0 + 5
  const y = hy0 - 14
  rect(g, x + 1, y + 6, x + 4, y + 13, 'v')
  rect(g, x + 6, y + 2, x + 9, y + 13, 'V')
  rect(g, x + 11, y + 8, x + 14, y + 13, 'v')
  rect(g, x + 16, y + 10, x + 18, y + 13, 'V')
}

/** His body, 56 x 88, standing on the floor and facing right. */
function body(pose: BodyPose): Mask {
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

  // The face, on the right, looks where he pushes; `look` turns it back over his shoulder.
  const hx = pose === 'hit' ? -3 : pose === 'search' ? 2 : pose === 'turn' ? -6 : pose === 'look' ? -10 : pose === 'stuck' ? 0 : 0
  const hy = pose === 'search' ? 12 : pose === 'hit' ? -2 : pose === 'announce' ? 2 : pose === 'stuck' ? 36 : 0
  const hx0 = 28 + hx
  const hy0 = 14 + hy
  rect(g, hx0, hy0, hx0 + 27, hy0 + 32, 's')
  rect(g, hx0 + 2, hy0 + 2, hx0 + 25, hy0 + 8, 'l')
  // Crown of crystals: always on the head.
  crown(g, hx0, hy0)
  // Brass glasses: two lenses, bright when he flashes them.
  const gx = pose === 'turn' || pose === 'look' ? hx0 + 4 : hx0 + 12
  const lens = pose === 'hit' ? 'k' : pose === 'flash' ? 'y' : 'w'
  const rim = pose === 'flash' ? 'a' : 'b'
  rect(g, gx, hy0 + 10, gx + 5, hy0 + 17, rim)
  rect(g, gx + 2, hy0 + 12, gx + 3, hy0 + 15, lens)
  rect(g, gx + 8, hy0 + 10, gx + 13, hy0 + 17, rim)
  rect(g, gx + 10, hy0 + 12, gx + 11, hy0 + 15, lens)
  rect(g, gx + 6, hy0 + 13, gx + 7, hy0 + 14, 'y')
  // Snout, low and forward (or back, over the shoulder).
  if (pose === 'look') {
    rect(g, hx0 - 2, hy0 + 20, hx0 + 8, hy0 + 28, 'R')
    rect(g, hx0, hy0 + 22, hx0 + 5, hy0 + 26, 'r')
    rect(g, hx0 + 1, hy0 + 26, hx0 + 6, hy0 + 27, 'k')
  } else {
    rect(g, hx0 + 18, hy0 + 20, hx0 + 27, hy0 + 28, 'R')
    rect(g, hx0 + 22, hy0 + 22, hx0 + 26, hy0 + 26, 'r')
    rect(g, hx0 + 20, hy0 + 26, hx0 + 25, hy0 + 27, 'k')
  }

  // Claws: pink digging claws on the front, in the pose's place.
  if (pose === 'claw') {
    rect(g, 40, 2, 55, 10, 'R')
    rect(g, 36, 10, 55, 28, 'R')
    rect(g, 40, 14, 51, 24, 'r')
    rect(g, 44, 4, 51, 8, 'r')
    rect(g, 44, 18, 48, 22, 'w')
  } else if (pose === 'push') {
    rect(g, 48, 48, 55, 68, 'R')
    rect(g, 50, 52, 53, 64, 'r')
    rect(g, 44, 66, 55, 82, 'R')
    rect(g, 47, 70, 53, 78, 'r')
  } else if (pose === 'hit') {
    rect(g, 38, 30, 48, 42, 'R')
    rect(g, 40, 32, 46, 40, 'r')
    rect(g, 30, 58, 40, 72, 'R')
    rect(g, 32, 60, 38, 70, 'r')
  } else if (pose === 'search') {
    rect(g, 46, 66, 55, 84, 'R')
    rect(g, 48, 70, 53, 80, 'r')
  } else if (pose === 'turn') {
    rect(g, 34, 62, 46, 80, 'R')
    rect(g, 36, 66, 44, 76, 'r')
  } else if (pose === 'look') {
    // A claw resting on his knee, looking back over his shoulder.
    rect(g, 30, 68, 42, 84, 'R')
    rect(g, 32, 72, 40, 80, 'r')
  } else if (pose === 'stuck') {
    // Arms braced on the hammer in front, hanging over it.
    rect(g, 40, 62, 55, 76, 'R')
    rect(g, 43, 65, 52, 73, 'r')
    rect(g, 44, 76, 55, 86, 'R')
    rect(g, 47, 79, 53, 84, 'r')
  } else if (pose === 'scratch') {
    // One claw up at his head, scratching.
    rect(g, 48, 4, 55, 20, 'R')
    rect(g, 50, 7, 54, 17, 'r')
    rect(g, 44, 74, 55, 86, 'R')
    rect(g, 47, 77, 53, 83, 'r')
  } else if (pose === 'beckon-a' || pose === 'beckon-b') {
    // Waiting for a ghost: one claw raised in front of his face, lifted and dropped, calmly.
    const up = pose === 'beckon-a'
    rect(g, 44, up ? 24 : 36, 55, up ? 44 : 56, 'R')
    rect(g, 47, up ? 28 : 40, 53, up ? 40 : 52, 'r')
    rect(g, 36, 76, 43, 86, 'R')
    rect(g, 38, 79, 41, 84, 'r')
  } else {
    // announce, watch and flash: both feet planted, claws low in front.
    rect(g, 44, 70, 55, 86, 'R')
    rect(g, 47, 74, 53, 82, 'r')
    rect(g, 36, 76, 43, 86, 'R')
    rect(g, 38, 79, 41, 84, 'r')
  }
  return mask(g)
}

/** The hanging-over pose is drawn on its own: back up with the dome's seat on top, head hanging down. */
function stuckBody(): Mask {
  const g = blank(56, 88)
  // The back, humped up at the top-left: the dome (drawn by the field) rests on it at local y 35..51.
  rect(g, 0, 34, 33, 87, 'd')
  rect(g, 2, 30, 30, 40, 's')
  rect(g, 4, 44, 28, 68, 's')
  rect(g, 0, 80, 20, 87, 'd')
  // The head hangs down on the front side, with its crown on top.
  const hx0 = 28
  const hy0 = 50
  rect(g, hx0, hy0, hx0 + 26, hy0 + 28, 's')
  rect(g, hx0 + 2, hy0 + 2, hx0 + 24, hy0 + 8, 'l')
  crown(g, hx0, hy0)
  // Glasses sliding down his face.
  rect(g, hx0 + 10, hy0 + 12, hx0 + 15, hy0 + 19, 'b')
  rect(g, hx0 + 12, hy0 + 14, hx0 + 13, hy0 + 17, 'k')
  rect(g, hx0 + 18, hy0 + 12, hx0 + 23, hy0 + 19, 'b')
  rect(g, hx0 + 20, hy0 + 14, hx0 + 21, hy0 + 17, 'k')
  // Snout and claws gripping down.
  rect(g, hx0 + 14, hy0 + 22, hx0 + 25, hy0 + 30, 'R')
  rect(g, hx0 + 18, hy0 + 24, hx0 + 23, hy0 + 28, 'r')
  rect(g, 44, 74, 55, 86, 'R')
  rect(g, 47, 77, 53, 83, 'r')
  return mask(g)
}

export const KEEPER_BODY: readonly Mask[] = [
  body('announce'),
  body('push'),
  body('search'),
  body('claw'),
  body('hit'),
  body('turn'),
  body('look'),
  body('watch'),
  body('flash'),
  stuckBody(),
  body('scratch'),
  body('beckon-a'),
  body('beckon-b'),
]

/** The dome on his low back, 36 x 16: lit and glowing, or cold and dark after a hit. */
function dome(lit: boolean): Mask {
  const g = blank(36, 16)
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

/** A crystal bar 16 wide and `h` tall, the same crystal as the wall. */
function crystalBar(h: number): Mask {
  const g = blank(16, h)
  if (h > 0) {
    rect(g, 0, 0, 15, h - 1, 'D')
    rect(g, 1, 0, 14, h - 1, 'e')
    rect(g, 4, 0, 11, h - 1, 'E')
    rect(g, 7, 0, 8, h - 1, 'e')
    for (let y = 6; y + 3 < h; y += 16) {
      rect(g, 1, y, 5, y + 1, 'v')
      rect(g, 5, y + 2, 10, y + 3, 'V')
      rect(g, 10, y, 14, y + 1, 'v')
    }
  }
  return mask(g)
}

/** The wall: 16 x 128, exactly its box, a plain crystal bar from floor to ceiling. */
export const KEEPER_WALL: Mask = crystalBar(128)

/** The cage wall at each of the 12 rising steps: 16 wide, exactly the height of its box. */
export const KEEPER_CAGE_WALLS: readonly Mask[] = Array.from({ length: KEEPER_CAGE_RISE_F }, (_, i) =>
  crystalBar(keeperCageHeight(i + 1)),
)

/** One animation per rising step, each a single frame: the catalogue keeps one size per animation. */
export const KEEPER_CAGE_WALL_NAMES: readonly string[] = Array.from(
  { length: KEEPER_CAGE_RISE_F },
  (_, i) => `keeper-cage-wall-${i + 1}`,
)

/** The ring on the floor, 80 x 8: the cage's outer width, brighter where the two walls will stand. */
export const KEEPER_RING: Mask = (() => {
  const g = blank(80, 8)
  for (let x = 0; x < 80; x++) {
    const post = x < 16 || x >= 64
    if (post) {
      g[0][x] = 'r'
      g[1][x] = 'R'
      for (let y = 2; y < 8; y++) g[y][x] = y % 2 === 0 ? 'R' : 'r'
    } else {
      const on = Math.floor(x / 4) % 2 === 0
      g[0][x] = on ? 'R' : '.'
      g[1][x] = 'R'
      g[2][x] = on ? 'r' : 'R'
      g[3][x] = 'R'
      g[4][x] = on ? 'R' : 'r'
      g[5][x] = 'R'
      g[6][x] = 'r'
      g[7][x] = 'R'
    }
  }
  return mask(g)
})()

/** The hammer's head: 48 x 24, as wide as the gap between the cage walls. */
export const KEEPER_HAMMER: Mask = (() => {
  const g = blank(48, 24)
  rect(g, 0, 0, 47, 23, 'd')
  rect(g, 1, 1, 46, 3, 'b')
  rect(g, 2, 2, 44, 2, 'y')
  rect(g, 1, 4, 46, 21, 's')
  rect(g, 3, 6, 7, 19, 'l')
  rect(g, 1, 22, 46, 23, 'd')
  rect(g, 14, 8, 33, 10, 'p')
  rect(g, 14, 14, 33, 16, 'd')
  return mask(g)
})()

/** The glowing mushroom he cages between the rounds: 16 x 16, lit and untouched. */
export const KEEPER_MUSHROOM: Mask = (() => {
  const g = blank(16, 16)
  rect(g, 5, 0, 10, 1, 'r')
  rect(g, 3, 2, 12, 3, 'R')
  rect(g, 1, 4, 14, 8, 'R')
  rect(g, 2, 5, 5, 7, 'r')
  rect(g, 10, 5, 13, 7, 'V')
  rect(g, 7, 2, 8, 4, 'w')
  rect(g, 6, 9, 9, 15, 'c')
  rect(g, 7, 10, 8, 13, 'w')
  return mask(g)
})()

/** The flattened mushroom: 16 x 8, squashed under the hammer. */
export const KEEPER_MUSHROOM_FLAT: Mask = (() => {
  const g = blank(16, 8)
  rect(g, 0, 3, 15, 5, 'R')
  rect(g, 1, 3, 5, 4, 'r')
  rect(g, 10, 3, 14, 4, 'V')
  rect(g, 4, 6, 11, 7, 'c')
  rect(g, 2, 1, 6, 2, 'R')
  rect(g, 9, 1, 13, 2, 'R')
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
