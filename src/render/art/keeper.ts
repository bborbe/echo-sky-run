// The Prism Keeper's things, as masks: the dome on his back and its shutter, the crystal wall he pushes, the walls
// of his cage, the ring, the hammer, the shards, the lamps, and what the end needs. He himself is made of a pose
// (`keeper-rig.ts`). Every mask is exactly as large as the box it stands for: what looks solid is solid.
//
// The picture language is World 3's own: cut crystal in iron is a wall (3-2, 3-4), brass belongs to a clock, rose
// on the floor is about to hurt, and gold on his back is the place to hit.

import { KEEPER_CAGE_RISE_F, keeperCageHeight } from '../../boss/keeper.ts'
import { slabInk } from './closing.ts'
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
  L: 'grassLip',
  G: 'grassLit',
  g: 'earthPale',
  m: 'steelMid',
  n: 'grass',
  N: 'earthLight',
  q: 'roseDark',
  u: 'violetDark',
  h: 'cloudShade',
  x: 'refuse',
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

/** The slab's stone in inks: 3-2's wall is painted in the rock's own colours, which a mask cannot name. */
const SLAB: Readonly<Record<string, string>> = {
  outline: 'o', lip: 'L', slabLit: 'G', crust: 'V', slab: 'g', crustDark: 'n', steelPale: 'p', steelLight: 'l', steelMid: 'm', steel: 's',
}

/**
 * The upper `h` px of a wall 128 high: the cut crystal in iron that sweeps through 3-2 and 3-4, here in his hands.
 * One that comes up out of the floor shows its head first, and shows a bright edge there.
 */
function crystalBar(h: number): Mask {
  return Array.from({ length: h }, (_, y) =>
    Array.from({ length: 16 }, (_, x) => (h < 128 && y < 3 ? (y === 0 || x === 0 || x === 15 ? 'o' : 'L') : SLAB[slabInk(x, 127 - y)] ?? 'g')).join(''),
  )
}

/** The wall: 16 x 128, exactly its box. */
export const KEEPER_WALL: Mask = crystalBar(128)

/** The cage wall at each of the 12 rising steps: 16 wide, exactly the height of its box. */
export const KEEPER_CAGE_WALLS: readonly Mask[] = Array.from({ length: KEEPER_CAGE_RISE_F }, (_, i) =>
  crystalBar(keeperCageHeight(i + 1)),
)

/**
 * What is left of the cage once the hammer has gone through it: splinters round two broken roots, 80 x 14 on the
 * floor. Dull, crooked, open to the sides and lower than Small Pip, with no bright edge on top: nothing here is a
 * wall or a step.
 */
export const KEEPER_CAGE_BROKEN_W = 80
export const KEEPER_CAGE_BROKEN_H = 14
export const KEEPER_CAGE_BROKEN: Mask = (() => {
  const g = blank(KEEPER_CAGE_BROKEN_W, KEEPER_CAGE_BROKEN_H)
  const floor = KEEPER_CAGE_BROKEN_H - 1
  // Each splinter: its foot's middle, how high, how wide, and how far its tip leans over.
  const bits: readonly (readonly [number, number, number, number])[] = [
    [3, 6, 4, -3], [12, 7, 5, 5], [7, 12, 6, 1], [19, 3, 5, 3], [27, 2, 4, -1], [36, 3, 5, 2], [45, 2, 5, -2], [54, 3, 4, -1], [61, 4, 5, -3], [68, 8, 5, -5], [73, 11, 6, 0], [77, 5, 4, 2],
  ]
  for (const [x, h, w, lean] of bits) {
    for (let up = 0; up < h; up++) {
      const t = up / h
      const mid = x + lean * t
      const half = (w / 2) * (1 - t)
      for (let i = Math.round(mid - half); i <= Math.round(mid + half); i++) if (i >= 0 && i < 80) g[floor - up][i] = i < mid - 0.5 ? 'm' : i < mid + 1 ? 'g' : 'n'
    }
  }
  return outlined(mask(g))
})()

/** One animation per rising step, each a single frame: the catalogue keeps one size per animation. */
export const KEEPER_CAGE_WALL_NAMES: readonly string[] = Array.from(
  { length: KEEPER_CAGE_RISE_F },
  (_, i) => `keeper-cage-wall-${i + 1}`,
)

/** The ring on the floor, 80 x 8: the cage's outer width. Where the two walls will stand, crystal is already budding. */
export const KEEPER_RING: Mask = (() => {
  const g = blank(80, 8)
  for (let x = 0; x < 80; x++) {
    const post = x < 16 || x >= 64
    if (post) {
      const bud = Math.abs(((x % 16) % 5.4) - 2.2)
      for (let y = 0; y < 8; y++) if (y >= bud * 1.6) g[y][x] = y < bud * 1.6 + 1.2 ? 'w' : (x % 16) % 5.4 < 2.2 ? 'r' : 'R'
      g[7][x] = 'R'
    } else {
      // Between them a band of light with a mark every eight px, all pointing to the middle.
      const d = x < 40 ? x - 16 : 63 - x
      g[7][x] = 'R'
      g[6][x] = 'r'
      g[5][x] = 'R'
      if (d % 8 < 4) g[4][x] = 'r'
      if (d % 8 < 3) g[3][x] = 'R'
      if (d % 8 > 0 && d % 8 < 2) g[2][x] = 'r'
    }
  }
  return mask(g)
})()

/** The hammer's head: 48 x 24, as wide as the gap between the cage walls. A block of basalt bound in iron. */
export const KEEPER_HAMMER: Mask = (() => {
  const g = blank(48, 24)
  rect(g, 0, 0, 47, 23, 'g')
  // The stone, in facets.
  for (let y = 3; y < 19; y++) for (let x = 7; x < 41; x++) g[y][x] = x + y < 22 ? 'G' : x - y > 26 ? 'n' : y > 13 ? 'n' : 'g'
  for (let i = 0; i < 9; i++) g[6 + i][22 + ((i * 3) % 5 > 2 ? 1 : 0)] = 'o'
  // Two iron hoops and a crown of teeth below.
  for (const x of [2, 38]) {
    rect(g, x, 1, x + 7, 20, 'm')
    rect(g, x, 1, x + 1, 20, 'p')
    rect(g, x + 6, 1, x + 7, 20, 's')
    rect(g, x - 1, 1, x - 1, 20, 'o')
    rect(g, x + 8, 1, x + 8, 20, 'o')
    for (const y of [4, 15]) rect(g, x + 3, y, x + 4, y + 1, 'o')
  }
  rect(g, 1, 1, 46, 1, 'p')
  rect(g, 1, 2, 46, 2, 'm')
  rect(g, 0, 18, 47, 18, 'o')
  for (let x = 1; x < 47; x++) {
    const t = (x - 1) % 6
    for (let y = 19; y < 23; y++) g[y][x] = y - 19 <= Math.min(t, 5 - t) + 1 ? (t < 3 ? 'p' : 's') : 'o'
  }
  // His mark on the stone: a claw.
  for (const x of [27, 31, 35]) {
    rect(g, x, 5, x, 9, 'r')
    rect(g, x - 1, 9, x - 1, 11, 'R')
  }
  return mask(g)
})()

/** The glowcap he cages between the rounds: 16 x 16, lit and untouched. */
export const KEEPER_MUSHROOM: Mask = [
  '.....rrrrrr.....',
  '...rrrrrrRRRR...',
  '..rrrwwrRRRRRR..',
  '.rrrrwwRRRrrRRq.',
  '.rrrrrRRRRrrRRq.',
  'rrwwrRRRRRRRRRqq',
  'rrwwRRRwwRRRRqqq',
  'RRRRRRRwwRRRqqqq',
  '.qcccccccccchhq.',
  '...qhhcchhhhq...',
  '......cchh......',
  '......cchh......',
  '......cchh......',
  '.....ccchhh.....',
  '.....ccchhh.....',
  '....cccchhhh....',
]

/** The glowcap under the hammer: 16 x 8, and out. */
export const KEEPER_MUSHROOM_FLAT: Mask = [
  '................',
  '..R..........q..',
  '.....rRRRRq.....',
  '..rrrRRRRRRRqq..',
  'rrwwrRRRqRRRRqqq',
  'RRRRRRqqRRwwRqqq',
  '.qcchqcchhcchqq.',
  '..hh..chh...hh..',
]

/** A lamp for the hits, 10 x 10: a drop of light in an iron claw, or an empty one. */
function hitLamp(lit: boolean): Mask {
  const [edge, glass, heart, shine] = lit ? ['b', 'a', 'y', 'w'] : ['s', 'd', 'k', 'l']
  return Array.from({ length: 10 }, (_, y) =>
    Array.from({ length: 10 }, (_, x) => {
      const dx = x - 4.5
      const dy = y - 5
      if (y < 2) return Math.abs(dx) < 3 ? (y === 0 ? 'o' : lit ? 'p' : 'l') : '.'
      const r = Math.hypot(dx, dy * (dy > 0 ? 0.95 : 1.05))
      if (r > 5) return '.'
      if (r > 4) return 'o'
      if (dx < -0.8 && dx > -2.8 && dy < -0.2 && dy > -2.4) return shine
      return r > 3.2 ? edge : r > 2 ? glass : heart
    }).join(''),
  )
}
export const KEEPER_LAMP_LIT: Mask = hitLamp(true)
export const KEEPER_LAMP_DARK: Mask = hitLamp(false)

/** The shards: 48 x 16 in round 1's corner, 96 x 16 in round 3's, crystal beside crystal over the whole box that hurts. */
function shardsMask(w: number): Mask {
  const g = blank(w, 16)
  // The low ones behind first, then the row whose tips reach the top of the box.
  for (const [step, from, high, half, tones] of [[8, 0, 10, 4, 'RqR'], [8, 4, 16, 3.6, 'rRq']] as const) {
    for (let x = from; x <= w; x += step) {
      const lean = ((x * 7) % 5) - 2
      for (let up = 0; up < high; up++) {
        const t = up / high
        const mid = x + lean * 0.5 * t
        const wide = up < high * 0.55 ? half : (half * (high - up)) / (high * 0.45)
        for (let i = Math.ceil(mid - wide); i < mid + wide; i++) {
          if (i < 0 || i >= w) continue
          g[15 - up][i] = up === high - 1 ? 'w' : i < mid - wide * 0.3 ? tones[0] : i < mid + wide * 0.4 ? tones[1] : tones[2]
        }
      }
      if (high === 16) for (let up = 4; up < 12; up++) if (x - 2 >= 0 && x - 2 < w) g[15 - up][x - 2] = 'w'
    }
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

/** The brass shutter over the dome: 36 x 16, slats like 3-2's door, rolled over the glass and shaped like it. */
export const KEEPER_SHUTTER: Mask = outlined(
  KEEPER_DOME_DARK.map((row, y) =>
    row
      .split('')
      .map((ch, x) => (ch === '.' ? ch : x === 17 || x === 18 ? 'B' : y % 4 === 1 ? 'y' : y % 4 === 0 ? 'B' : x > 24 ? 'B' : 'b'))
      .join(''),
  ),
)

/** One lamp under the shutter, 4 x 3: lit for each second it stays open, as on 3-2's lintel, and its dark socket. */
export const KEEPER_SHUTTER_LAMP_LIT: Mask = ['oEEo', 'EwwE', 'oEEo']
export const KEEPER_SHUTTER_LAMP_DARK: Mask = ['oooo', 'oddo', 'oooo']

/** The dome cracked by the last hit: the dark dome with a dark crack running through it. */
export const KEEPER_DOME_CRACKED: Mask = (() => {
  const g = blank(36, 16)
  const base = KEEPER_DOME_DARK
  for (let y = 0; y < 16; y++) for (let x = 0; x < 36; x++) g[y][x] = base[y][x]
  // Cracked, and the light gone out of it.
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
