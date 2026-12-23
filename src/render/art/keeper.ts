// The Prism Keeper, rounds 1 and 2, in plain shapes: honest blocks the size of the hit boxes, so the
// drawing and the fight cannot disagree. The body is 56 x 88 and faces RIGHT in the mask (mirrored
// when he pushes left); the dome is 36 x 16 and sits on his low back; the wall is 16 x 128, exactly
// its box; the shards are 48 x 16, exactly the floor they hurt over. Round 2's ring is 80 x 8 on the
// floor (the cage's outer width, brighter where the two walls will stand); each cage wall is 16 wide
// and exactly as high as its box at every step of the 12-frame rise; the hammer head is 48 x 24, as
// wide as the gap between the walls; the glowing mushroom is 16 x 16 and 16 x 8 when flattened. No
// artwork beyond that. His crystal crown sits on his head in every pose.

import { KEEPER_CAGE_RISE_F, keeperCageHeight } from '../../boss/keeper.ts'
import { outlined, type Keys, type Mask } from './mask.ts'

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

/**
 * The dome on his back, 36 x 16: all the light of the Hollow under glass, or cold and dark after a hit. The glass is
 * as wide as a landing on it counts; the crystal inside is what glows.
 */
function dome(lit: boolean): Mask {
  const g = blank(36, 16)
  const [edge, glass, warm, heart, shine] = lit ? ['a', 'y', 'c', 'w', 'w'] : ['d', 's', 'd', 'k', 'l']
  for (let y = 0; y < 16; y++) {
    // Flat on top, where he is landed on, and round at the shoulders.
    const t = Math.max(0, (9 - y) / 9)
    const half = 18 * (1 - t ** 2.6) ** 0.5 + (y === 0 ? 7 : 0)
    for (let x = 0; x < 36; x++) {
      const dx = x + 0.5 - 18
      if (Math.abs(dx) > half) continue
      const r = Math.hypot(dx / 15, (y - 9) / 8.5)
      g[y][x] = r < 0.42 ? warm : r < 0.8 ? glass : edge
      if (y >= 13) g[y][x] = y === 13 ? (lit ? 'y' : 'l') : lit ? 'b' : 's'
    }
  }
  // The crystal under the glass: three points, the middle one the tallest.
  for (const [x, top, w] of [[11, 7, 2], [18, 3, 3], [25, 6, 2]] as const) {
    for (let y = top; y < 13; y++) {
      const half = Math.min(w, (y - top) * 0.9)
      for (let i = Math.ceil(x - half); i <= x + half; i++) g[y][i] = i <= x ? heart : lit ? 'a' : 'o'
    }
  }
  // The shine on the glass.
  rect(g, 6, 4, 9, 5, shine)
  rect(g, 4, 6, 6, 7, shine)
  return outlined(mask(g))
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

/** The shards on the corner floor: 48 x 16 in round 1, 96 x 16 in round 3's wider corner, the exact box that hurts. */
function shardsMask(w: number): Mask {
  const g = blank(w, 16)
  for (let i = 0; i < Math.floor(w / 8); i++) {
    const x = 2 + i * 8
    rect(g, x + 2, 0, x + 5, 3, 'r')
    rect(g, x + 1, 4, x + 6, 9, 'R')
    rect(g, x, 10, x + 7, 15, 'R')
    rect(g, x + 2, 5, x + 3, 10, 'r')
    rect(g, x + 2, 1, x + 3, 2, 'w')
  }
  return mask(g)
}
export const KEEPER_SHARDS: Mask = shardsMask(48)
export const KEEPER_SHARDS_WIDE: Mask = shardsMask(96)

/** The rose glow on the corner floor while the claw is raised: 48 x 4 in round 1, 96 x 4 in round 3. */
function glowMask(w: number): Mask {
  const g = blank(w, 4)
  for (let x = 0; x < w; x++) {
    g[0][x] = x % 4 < 2 ? 'r' : 'R'
    g[1][x] = x % 4 < 2 ? 'R' : 'r'
    g[2][x] = 'R'
    g[3][x] = 'R'
  }
  return mask(g)
}
export const KEEPER_CORNER_GLOW: Mask = glowMask(48)
export const KEEPER_CORNER_GLOW_WIDE: Mask = glowMask(96)

// --- round 3 and the end, in plain shapes only (no painted art, no new sounds).
/** The brass shutter over the dome: 36 x 16, the dome's own box, slat over slat like 3-2's door. */
export const KEEPER_SHUTTER: Mask = (() => {
  const g = blank(36, 16)
  rect(g, 0, 0, 35, 15, 'b')
  for (let y = 1; y < 15; y++) {
    for (let x = 1; x < 35; x++) g[y][x] = y % 4 === 0 ? 'y' : y % 4 === 3 ? 'B' : 'b'
  }
  rect(g, 0, 0, 35, 0, 'B')
  rect(g, 0, 15, 35, 15, 'B')
  rect(g, 0, 0, 0, 15, 'B')
  rect(g, 35, 0, 35, 15, 'B')
  rect(g, 16, 0, 19, 15, 'B')
  rect(g, 17, 1, 18, 14, 'y')
  return mask(g)
})()

/** One lamp on the shutter, 4 x 3: a lit one for each second the shutter stays open, and its dark socket. */
export const KEEPER_SHUTTER_LAMP_LIT: Mask = ['oabb', 'ayyw', 'oBbo'] as const
export const KEEPER_SHUTTER_LAMP_DARK: Mask = ['oBbo', 'oBbo', 'oooo'] as const

/** The dome cracked by the last hit: the dark dome with a dark crack running through it. */
export const KEEPER_DOME_CRACKED: Mask = (() => {
  const g = blank(36, 16)
  const base = KEEPER_DOME_DARK
  for (let y = 0; y < 16; y++) for (let x = 0; x < 36; x++) g[y][x] = base[y][x]
  const crack: readonly [number, number][] = [
    [17, 0], [18, 1], [16, 2], [17, 3], [15, 4], [16, 5], [18, 6], [19, 7], [17, 8], [16, 9], [14, 10], [15, 11], [13, 12], [14, 13], [12, 14], [13, 15],
    [19, 4], [20, 5], [21, 6], [22, 7],
    [15, 7], [14, 8], [13, 9],
  ]
  for (const [x, y] of crack) g[y][x] = 'o'
  return mask(g)
})()

/** The light that runs from left to right: a band as tall as the cave, 12 px wide, in every colour of the rainbow. */
export const KEEPER_LIGHT: Mask = (() => {
  const g = blank(12, 128)
  const inks = ['R', 'R', 'a', 'a', 'y', 'w', 'w', 'E', 'E', 'v', 'v', 'V']
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 12; x++) g[y][x] = inks[x]
  }
  return mask(g)
})()

/** One piece of his armour falling off: 12 x 10 of steel. */
export const KEEPER_ARMOR: Mask = (() => {
  const g = blank(12, 10)
  rect(g, 0, 0, 11, 9, 's')
  rect(g, 1, 1, 10, 1, 'l')
  rect(g, 1, 2, 2, 8, 'l')
  rect(g, 0, 9, 11, 9, 'd')
  rect(g, 0, 0, 11, 0, 'o')
  rect(g, 0, 0, 0, 9, 'o')
  rect(g, 11, 0, 11, 9, 'o')
  rect(g, 5, 3, 6, 7, 'd')
  return mask(g)
})()

/** The small mole, 12 x 14, no bigger than Pip: a dark hunched body, a pink snout, his brass glasses. */
export const KEEPER_MOLE: Mask = (() => {
  const g = blank(12, 14)
  rect(g, 1, 5, 10, 13, 's')
  rect(g, 2, 6, 9, 12, 'l')
  rect(g, 2, 11, 10, 13, 'd')
  rect(g, 0, 9, 2, 13, 'd')
  rect(g, 7, 8, 11, 12, 'R')
  rect(g, 9, 9, 11, 11, 'r')
  rect(g, 3, 3, 8, 7, 's')
  rect(g, 4, 4, 5, 5, 'y')
  rect(g, 6, 4, 7, 5, 'y')
  rect(g, 4, 4, 4, 4, 'w')
  rect(g, 6, 4, 6, 4, 'w')
  rect(g, 2, 2, 9, 2, 'd')
  return mask(g)
})()

/** The small mole bowing: 12 x 14, bent forward, his head low and his back up. */
export const KEEPER_MOLE_BOW: Mask = (() => {
  const g = blank(12, 14)
  rect(g, 1, 7, 10, 13, 's')
  rect(g, 2, 8, 8, 12, 'l')
  rect(g, 2, 11, 10, 13, 'd')
  rect(g, 0, 10, 2, 13, 'd')
  rect(g, 6, 10, 11, 13, 'R')
  rect(g, 8, 11, 11, 12, 'r')
  rect(g, 7, 7, 11, 11, 's')
  rect(g, 8, 8, 9, 9, 'y')
  rect(g, 10, 8, 11, 9, 'y')
  return mask(g)
})()

/** The exit sealed until the end: a brass bar 16 x 45 over the goal flag's cell, slats like the shutter. */
export const KEEPER_EXIT_SEAL: Mask = (() => {
  const g = blank(16, 45)
  for (let y = 0; y < 45; y++) {
    for (let x = 0; x < 16; x++) {
      const edge = x === 0 || x === 15 || y === 0 || y === 44
      g[y][x] = edge ? 'o' : y % 6 === 1 ? 'y' : y % 6 === 5 ? 'B' : 'b'
    }
  }
  rect(g, 3, 18, 12, 26, 'o')
  rect(g, 4, 19, 11, 25, 'B')
  rect(g, 7, 21, 8, 23, 'y')
  return mask(g)
})()

/** The exit open: the same 16 x 45 doorway, lit from inside. */
export const KEEPER_EXIT_OPEN: Mask = (() => {
  const g = blank(16, 45)
  for (let y = 0; y < 45; y++) {
    for (let x = 0; x < 16; x++) {
      const edge = x === 0 || x === 15 || y === 0 || y === 44
      const inner = x === 1 || x === 14 || y === 1 || y === 43
      g[y][x] = edge ? 'o' : inner ? 'y' : x >= 4 && x <= 11 && y >= 10 && y <= 34 ? 'w' : x >= 2 && x <= 13 && y >= 4 && y <= 40 ? 'e' : 'E'
    }
  }
  return mask(g)
})()

/** The bubble that shows the dial after a clang on the shut dome: 28 x 24, white with a dark edge, the dial inside. */
export const KEEPER_BUBBLE_DIAL: Mask = (() => {
  const g = blank(28, 24)
  for (let y = 0; y < 18; y++) {
    for (let x = 2; x < 26; x++) {
      const corner = (y === 0 || y === 17) && (x === 2 || x === 3 || x === 24 || x === 25)
      const edge = y === 0 || y === 17 || x === 2 || x === 25
      if (corner) continue
      g[y][x] = edge ? 'o' : 'w'
    }
  }
  // The tail, down to the left towards his head.
  rect(g, 5, 18, 8, 19, 'w')
  rect(g, 5, 18, 5, 19, 'o')
  rect(g, 8, 18, 8, 19, 'o')
  rect(g, 4, 20, 7, 21, 'w')
  rect(g, 4, 20, 4, 21, 'o')
  rect(g, 7, 20, 7, 21, 'o')
  rect(g, 4, 22, 5, 22, 'o')
  // The dial: a brass-rimmed face with beads and a hand, as on the switch.
  const cx = 14
  const cy = 9
  for (let y = 0; y < 18; y++) {
    for (let x = 2; x < 26; x++) {
      const dx = x - cx
      const dy = y - cy
      const r = Math.hypot(dx, dy)
      if (r > 6.6) continue
      if (r > 5.2) g[y][x] = 'b'
      else if (r > 4.4) g[y][x] = 'o'
      else if (Math.abs(dx) < 1 && dy <= 0.5 && dy > -3.6) g[y][x] = 'o'
      else if (Math.abs(dy) < 1 && dx >= 0 && dx < 3) g[y][x] = 'o'
      else g[y][x] = r < 3.2 ? 'E' : 'c'
    }
  }
  return mask(g)
})()
