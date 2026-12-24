// The Prism Keeper's things, as masks: the dome on his back and its shutter, the crystal wall he pushes, the walls
// of his cage, the ring, the hammer, the shards, the lamps, and what the end needs. He himself is made of a pose
// (`keeper-rig.ts`). Every mask is exactly as large as the box it stands for: what looks solid is solid.
//
// The picture language is World 3's own: cut crystal in iron is a wall (3-2, 3-4), brass belongs to a clock, rose
// on the floor is about to hurt, and gold on his back is the place to hit.

import { KEEPER_CAGE_RISE_F, keeperCageHeight } from '../../boss/keeper.ts'
import { slabInk } from './closing.ts'
import { ghostMask } from './fx.ts'
import { FONT, GLYPH_GAP, GLYPH_H, GLYPH_W } from './font.ts'
import { outlined, type Keys, type Mask } from './mask.ts'
import { PIP_SMALL } from './pip.ts'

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

/** Fill a disc of radius `r` round (cx, cy). */
function disc(g: string[][], cx: number, cy: number, r: number, ch: string): void {
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      if (g[y]?.[x] === undefined) continue
      if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r) g[y][x] = ch
    }
  }
}

/** Half the dome's width in row `y` of its 36 x 16 box: flat on top, where he is landed on, round at the shoulders. */
function domeHalf(y: number): number {
  const t = Math.max(0, (9 - y) / 9)
  return 18 * (1 - t ** 2.6) ** 0.5 + (y === 0 ? 7 : 0)
}

/**
 * The open dome, 36 x 16 and as wide as a landing on it counts: one fat, glossy cushion of light with nothing hard in
 * it, brightest on top. The red mark on it (`KEEPER_DOME_MARK`) is a sprite of its own.
 */
export const KEEPER_DOME_LIT: Mask = (() => {
  const g = blank(36, 16)
  for (let y = 0; y < 16; y++) {
    const half = domeHalf(y)
    for (let x = 0; x < 36; x++) {
      const dx = x + 0.5 - 18
      if (Math.abs(dx) > half) continue
      // Lit from the upper left, so that it is seen to be round.
      const r = Math.hypot((dx + 3) / 19, (y - 4) / 10)
      g[y][x] = r < 0.5 ? 'c' : r < 0.86 ? 'y' : y >= 13 ? 'b' : 'a'
    }
  }
  // The gloss on its shoulder.
  rect(g, 6, 3, 9, 4, 'w')
  rect(g, 4, 5, 6, 7, 'w')
  return outlined(mask(g))
})()

/** The dome shut, 36 x 16: an iron lid in two halves, bolted across. Nothing on it is soft, and nothing shines gold. */
export const KEEPER_DOME_DARK: Mask = (() => {
  const g = blank(36, 16)
  for (let y = 0; y < 16; y++) {
    const half = domeHalf(y)
    for (let x = 0; x < 36; x++) {
      const dx = x + 0.5 - 18
      if (Math.abs(dx) > half) continue
      // Flat facets with hard edges between them.
      const facet = dx < -10 ? 'l' : dx < 9 ? 's' : 'd'
      g[y][x] = y <= 2 ? 'l' : x === 8 || x === 27 ? 'o' : facet
    }
  }
  // The seam, and the bar that locks it.
  rect(g, 17, 1, 18, 15, 'o')
  rect(g, 3, 7, 32, 11, 'o')
  rect(g, 4, 8, 31, 8, 'l')
  rect(g, 4, 9, 31, 10, 'd')
  for (const x of [6, 12, 22, 28]) rect(g, x, 9, x + 1, 9, 'p')
  rect(g, 15, 6, 20, 12, 'o')
  rect(g, 16, 7, 19, 11, 's')
  rect(g, 16, 7, 19, 7, 'p')
  rect(g, 17, 9, 18, 10, 'o')
  return outlined(mask(g))
})()

/**
 * The dome under a landing, 44 x 16 (four px wider than the dome on each side): trodden flat in the middle and
 * squeezed out over its collar. It is up for a few frames only.
 */
export const KEEPER_DOME_PRESSED: Mask = (() => {
  const g = blank(44, 16)
  for (let x = 0; x < 44; x++) {
    const dx = Math.abs(x + 0.5 - 22)
    // Deep under his feet, two fat rolls beside them.
    const top = dx < 9 ? 11 : dx < 16 ? 11 - 5 * Math.sin(((dx - 9) / 7) * Math.PI * 0.5) : 6 + ((dx - 16) / 6) ** 2 * 6
    // The hollow he makes is dark: nothing of the shell behind it shows.
    for (let y = 6; y < Math.round(top) && dx < 16; y++) g[y][x] = 'k'
    for (let y = Math.round(top); y < 16; y++) {
      if (y > 13 && dx > 20) continue
      const deep = y - top
      g[y][x] = deep < 2.4 ? 'w' : deep < 4.4 ? 'c' : deep < 7 ? 'y' : 'a'
    }
  }
  return outlined(mask(g))
})()

/** The dome after it, 36 x 16: the light is out, and the empty skin sags in folds between its shoulders. */
export const KEEPER_DOME_SUNKEN: Mask = (() => {
  const g = blank(36, 16)
  for (let x = 0; x < 36; x++) {
    const dx = Math.abs(x + 0.5 - 18)
    const top = dx > 14 ? 5 + (dx - 14) : 12 - 7 * (dx / 14) ** 2
    // Dark and hollow over the skin, up to the edge it hangs from.
    for (let y = 5; y < Math.round(top) && dx < 15; y++) g[y][x] = 'k'
    for (let y = Math.round(top); y < 16; y++) g[y][x] = y - top < 1.6 ? 'N' : 'B'
  }
  for (const [x0, y0, step] of [[6, 9, 1], [10, 12, 1], [29, 9, -1], [25, 12, -1]] as const) {
    for (let i = 0; i < 5; i++) rect(g, x0 + i * step, y0 + (i >> 1), x0 + i * step, y0 + (i >> 1), 'o')
  }
  return outlined(mask(g))
})()

/** Red chevrons pointing down, `heads` of them, each with a dark edge of its own: the Baron's sign over an open lamp. */
function chevrons(w: number, heads: number, thick: number, pitch: number): Mask {
  const reach = w / 2 - 1
  const drop = Math.floor((reach - 0.5) * 0.75)
  const h = drop + thick + pitch * (heads - 1) + 2
  const red = (x: number, y: number): boolean => {
    const dx = Math.abs(x + 0.5 - w / 2)
    if (dx > reach) return false
    const top = 1 + drop - Math.floor(dx * 0.75)
    for (let i = 0; i < heads; i++) if (y >= top + i * pitch && y < top + i * pitch + thick) return true
    return false
  }
  return Array.from({ length: h }, (_, y) =>
    Array.from({ length: w }, (_, x) => {
      if (red(x, y)) return 'x'
      return red(x - 1, y) || red(x + 1, y) || red(x, y - 1) || red(x, y + 1) ? 'o' : '.'
    }).join(''),
  )
}

/**
 * The sign over the open dome, 18 x 17: two red chevrons pointing down at it, as over the Baron's lit lamp, larger
 * and with a dark edge, because his own crown is rose and the cave behind him is dark.
 */
export const KEEPER_ARROW: Mask = chevrons(18, 2, 4, 6)
/** The same chevron painted on the cushion itself, 18 x 11: the last of the three, and the place they all point to. */
export const KEEPER_DOME_MARK: Mask = chevrons(18, 1, 4, 0)

/**
 * The target on the lit dome: 40 x 20, a bright ring two px outside the dome's glass, from its flat top down its
 * shoulders to the collar. It sets the cushion off from everything else that is gold in the room.
 */
export const KEEPER_DOME_TARGET: Mask = (() => {
  const W = 40
  const H = 20
  const g = blank(W, H)
  // The dome's own glass silhouette, in its 36 x 16 box.
  const glass = (x: number, y: number): boolean => {
    if (y < 0 || y > 15) return false
    return Math.abs(x + 0.5 - 18) <= domeHalf(y)
  }
  // Within `r` px of any glass pixel: the dome grown outwards.
  const near = (x: number, y: number, r: number): boolean => {
    for (let j = Math.floor(y - r); j <= Math.ceil(y + r); j++) {
      for (let i = Math.floor(x - r); i <= Math.ceil(x + r); i++) {
        if ((i - x) ** 2 + (j - y) ** 2 <= r * r + 0.5 && glass(i, j)) return true
      }
    }
    return false
  }
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = x - 2
      const dy = y - 2
      if (dy > 13 || glass(dx, dy)) continue
      if (near(dx, dy, 2.6)) g[y][x] = near(dx, dy, 1.5) ? 'w' : 'a'
    }
  }
  return mask(g)
})()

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

/**
 * His name on the entrance ribbon: 270 × 26, the Baron's own banner with its tails, in the violet of his
 * cave and in the game's own pixel font. The ribbon is drawn in view space at the top of the picture.
 */
export const KEEPER_RIBBON: Mask = (() => {
  const g = blank(270, 26)
  // Tails: darker violet, a swallowtail notch cut at each outer end.
  for (let y = 3; y <= 22; y++) {
    const cut = Math.round(5 * (1 - Math.abs(y - 12.5) / 9.5))
    rect(g, Math.max(0, cut), y, 14, y, 'u')
    rect(g, 255, y, 269 - Math.max(0, cut), y, 'u')
  }
  // Banner face.
  rect(g, 12, 1, 257, 23, 'v')
  rect(g, 13, 22, 256, 23, 'u')
  rect(g, 13, 1, 256, 1, 'V')
  // The name, two pixels per font pixel, in cream-white.
  const text = 'THE PRISM KEEPER'
  const scale = 2
  const advance = (GLYPH_W + GLYPH_GAP) * scale
  const width = text.length * advance - GLYPH_GAP * scale
  const x0 = Math.round((270 - width) / 2)
  const y0 = 5
  let gx = x0
  for (const ch of text) {
    const glyph = FONT[ch] ?? FONT[' ']
    for (let y = 0; y < glyph.length; y++) {
      for (let x = 0; x < glyph[y].length; x++) {
        if (glyph[y][x] === '#') rect(g, gx + x * scale, y0 + y * scale, gx + x * scale + scale - 1, y0 + y * scale + scale - 1, 'w')
      }
    }
    gx += advance
  }
  return mask(g)
})()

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

/**
 * The hits' plate, 128 x 24: a basalt bar hung from the roof with his crown at the left and a steel socket for each
 * lamp. The lamps hang in the sockets and count down; the plate is what makes them his.
 */
export const KEEPER_LAMP_PLATE: Mask = (() => {
  const W = 128
  const H = 24
  const g = blank(W, H)
  // The bar: cut corners, basalt with a lit top and a shaded underside, as his armour is.
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = Math.min(x, W - 1 - x)
      const dy = Math.min(y, H - 1 - y)
      if (dx + dy < 2) continue
      g[y][x] = dy === 0 ? 'L' : dy === H - 2 ? 'n' : 'g'
    }
  }
  // The dark panel inside the bar, and its iron rim.
  rect(g, 2, 3, W - 3, H - 4, 'k')
  rect(g, 2, 3, W - 3, 3, 'd')
  rect(g, 2, H - 4, W - 3, H - 4, 'd')
  // A steel socket for every lamp: the dark well shows at the lamp's corners, the rim round it.
  for (const cx of [27, 41, 65, 79, 103, 117]) {
    disc(g, cx, 11, 6.8, 's')
    disc(g, cx, 11, 5.6, 'd')
  }
  // His crown at the left: four crystal points in an iron band, rose and violet as on his head.
  const crown = (cx: number, base: number, top: number, half: number, lit: string, mid: string): void => {
    for (let y = top; y <= base; y++) {
      const w = Math.round((half * (y - top)) / Math.max(1, base - top))
      for (let x = cx - w; x <= cx + w; x++) g[y][x] = x <= cx ? lit : mid
    }
  }
  crown(6, 15, 9, 2, 'V', 'v')
  crown(9, 15, 6, 2, 'r', 'R')
  crown(13, 15, 7, 2, 'V', 'v')
  crown(16, 15, 10, 2, 'r', 'R')
  rect(g, 4, 15, 18, 17, 's')
  rect(g, 4, 15, 18, 15, 'l')
  rect(g, 4, 17, 18, 17, 'p')
  for (const x of [7, 11, 15]) rect(g, x, 16, x, 16, 'o')
  return mask(g)
})()

/**
 * The word that lands with a hit: 23 x 11, HIT in dark letters on a bright brass tag with a dark edge and a white
 * top row. It is the game's own overlay font, as JUMP THEN C is, and it comes up under the lamp the hit put out.
 */
export const KEEPER_HIT_TAG: Mask = (() => {
  const text = 'HIT'
  const padX = 3
  const padY = 2
  const W = text.length * (GLYPH_W + GLYPH_GAP) - GLYPH_GAP + padX * 2
  const H = GLYPH_H + padY * 2
  const g = blank(W, H)
  rect(g, 0, 0, W - 1, H - 1, 'y')
  rect(g, 1, 1, W - 2, 1, 'w')
  rect(g, 0, 0, W - 1, 0, 'o')
  rect(g, 0, H - 1, W - 1, H - 1, 'o')
  rect(g, 0, 0, 0, H - 1, 'o')
  rect(g, W - 1, 0, W - 1, H - 1, 'o')
  for (let i = 0; i < text.length; i++) {
    const glyph = FONT[text[i]]
    for (let y = 0; y < glyph.length; y++) {
      for (let x = 0; x < glyph[y].length; x++) {
        if (glyph[y][x] === '#') g[padY + y][padX + i * (GLYPH_W + GLYPH_GAP) + x] = 'k'
      }
    }
  }
  return mask(g)
})()

/** The frame round the pair of the round he is in, 30 x 16: a bright brass line with white corners. */
export const KEEPER_LAMP_FRAME: Mask = (() => {
  const W = 30
  const H = 16
  const g = blank(W, H)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = Math.min(x, W - 1 - x)
      const dy = Math.min(y, H - 1 - y)
      if (dx === 0 && dy === 0) continue
      if (dx === 0 || dy === 0) g[y][x] = dx + dy <= 1 ? 'w' : 'y'
    }
  }
  return mask(g)
})()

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

/**
 * The shutter over the dome: 36 x 16, dull iron slats rolled over the glass and shaped like it, riveted down the
 * middle. Nothing on it is gold or bright: gold on his back means "hit here".
 */
export const KEEPER_SHUTTER: Mask = outlined(
  KEEPER_DOME_DARK.map((row, y) =>
    row
      .split('')
      .map((ch, x) => {
        if (ch === '.') return ch
        if (x > 15 && x < 20) return x === 16 || x === 19 ? 'o' : y % 4 === 2 ? 's' : 'k'
        if (y % 4 === 0) return 'o'
        if (y % 4 === 1) return x > 26 ? 'N' : 'n'
        return (x === 6 || x === 29) && y % 4 === 2 ? 's' : 'N'
      })
      .join(''),
  ),
)

/** One lamp under the shutter, 4 x 3: lit for each second it stays open, as on 3-2's lintel, and its dark socket. */
export const KEEPER_SHUTTER_LAMP_LIT: Mask = ['oEEo', 'EwwE', 'oEEo']
export const KEEPER_SHUTTER_LAMP_DARK: Mask = ['oooo', 'oddo', 'oooo']

/** The dome burst by the last hit: the empty skin, torn, its rags standing up round the hole the light goes out of. */
export const KEEPER_DOME_CRACKED: Mask = (() => {
  const g = KEEPER_DOME_SUNKEN.map((row) => row.split(''))
  for (const [x, top, half] of [[4, 2, 3], [10, 5, 3], [25, 4, 3], [31, 1, 3]] as const) {
    for (let y = top; y < 11; y++) {
      const w = Math.min(half, (y - top) * 0.6)
      for (let i = Math.ceil(x - w); i <= x + w; i++) g[y][i] = i < x - w + 1 || i > x + w - 1 ? 'o' : i < x ? 'N' : 'B'
    }
  }
  return outlined(mask(g))
})()

/** The light that runs from left to right: where it is, as the fight counts it. It is painted soft (`keeper-draw.ts`). */
export const KEEPER_LIGHT: Mask = Array.from({ length: 128 }, () => 'RRaayyEEvvVV')

/** A plate of his armour, 18 x 14, from the points of its outline: light above, shade below. */
function plate(points: readonly (readonly [number, number])[], extra: (g: string[][]) => void = () => {}): Mask {
  const g = blank(18, 14)
  for (let y = 0; y < 14; y++) {
    for (let x = 0; x < 18; x++) {
      let inside = false
      for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const [ax, ay] = points[i]
        const [bx, by] = points[j]
        if (ay > y + 0.5 !== by > y + 0.5 && x + 0.5 < ((bx - ax) * (y + 0.5 - ay)) / (by - ay) + ax) inside = !inside
      }
      if (inside) g[y][x] = x + 2 * y < 16 ? 'G' : x + 2 * y < 30 ? 'g' : 'n'
    }
  }
  extra(g)
  return mask(g)
}
const SHELL: readonly (readonly [number, number])[] = [[1, 4], [5, 0], [13, 0], [17, 5], [15, 13], [4, 14], [0, 10]]
const SHARD: readonly (readonly [number, number])[] = [[0, 6], [8, 1], [18, 3], [16, 11], [7, 14], [1, 12]]

/** The pieces that fall off him at the end, in the order they fall: shoulder, crown, shell, face, collar, shell, breast, shell. */
export const KEEPER_ARMOR: readonly Mask[] = [
  plate([[1, 6], [4, 1], [13, 0], [17, 5], [16, 12], [9, 14], [2, 12]], (g) => rect(g, 2, 10, 15, 11, 'p')),
  plate([[0, 9], [18, 9], [16, 14], [2, 14]], (g) => {
    for (const [x, h, a, b] of [[2, 5, 'V', 'v'], [6, 9, 'r', 'R'], [10, 8, 'V', 'v'], [14, 6, 'r', 'R']] as const) {
      for (let up = 0; up < h; up++) rect(g, x + Math.floor(up / 4), 10 - up, x + 2 - Math.floor(up / 6), 10 - up, up < 2 ? b : a)
    }
    rect(g, 1, 11, 16, 12, 'l')
    rect(g, 1, 11, 16, 11, 'p')
  }),
  plate(SHELL, (g) => rect(g, 8, 3, 9, 12, 'o')),
  plate([[1, 3], [6, 0], [14, 0], [18, 6], [15, 13], [3, 14], [0, 9]], (g) => {
    // The great face was a mask, and the great glasses were windows.
    for (const x of [2, 10]) {
      rect(g, x, 3, x + 5, 8, 'b')
      rect(g, x, 3, x + 5, 3, 'y')
      rect(g, x + 1, 4, x + 4, 7, 'E')
      rect(g, x + 1, 4, x + 2, 4, 'w')
    }
    rect(g, 7, 9, 11, 12, 'R')
    rect(g, 8, 9, 9, 10, 'r')
  }),
  plate([[0, 3], [18, 3], [17, 10], [9, 12], [1, 10]], (g) => {
    for (const x of [3, 9, 14]) rect(g, x, 6, x, 6, 'p')
  }),
  plate(SHARD, (g) => rect(g, 5, 5, 6, 12, 'o')),
  plate([[2, 1], [15, 0], [17, 6], [11, 14], [6, 14], [1, 7]], (g) => rect(g, 9, 2, 9, 12, 'L')),
  plate(SHARD),
]

/**
 * The small mole, 16 x 16, no bigger than Pip, looking right: with his glasses on; taking them off; seeing colours for
 * the first time; and glad of them.
 */
export const KEEPER_MOLE: readonly Mask[] = [
  [
    '....ooooo.......', '...oVLLVVoo.....', '..oVLVVVVVVo....', '..oVVVVVVVVVo...', '.oVyyyyyyyyyo...', '.oVywwyywwyyoo..', '.oVywoyywoyyrro.', '.oVyyyyGyyyLrRo.',
    '.oVVVGGLLLLLoo..', '.oLVVVGooowGo...', '.oLVVVVGwwGo....', '.oVVRroVVVRro...', '.oVVRRoVVVRRo...', '.ovVVVVVVVVvo...', '.oorrRoorrRoo...', '..oooo.oooo.....',
  ],
  [
    '....ooooo.......', '...oVLLVVoo.....', '..oVLVVVVVVo....', '..oVVVVVVVVVo...', '.oVVVVVVVVVVo...', '.oVVoooVoooVoo..', '.oVVVVVVVVVVrro.', '.oVyyyyyyyyyrRo.',
    '.oVywwyywwyRro..', '.oLyyyyyyyyRRo..', '.oLVVVVGGGGoo...', '.oVVRroVVVVo....', '.oVVRRoVVVVo....', '.ovVVVVVVVVvo...', '.oorrRoorrRoo...', '..oooo.oooo.....',
  ],
  [
    '....ooooo.......', '...oVLLVVoo.....', '..oVLVVVVVVo....', '..oVwwwVwwwo....', '.oVVwwoVwwoo....', '.oVVwooVwooo....', '.oVVwwwVwwwrro..', '.oVVVVGGLLLrRo..',
    '.oVVVGLLLLLoo...', '.oLVVGokkkoo....', '.oLVVVokRko.....', '.oVVVVVoooo.ooo.', '.oRrVVVVVRrobbbo', '.oRRVVVVVRRoywyo', '.ovVrRoVrRvobbbo', '..oooooooooo.oo.',
  ],
  [
    '....ooooo.......', '...oVLLVVoo.....', '..oVLVVVVVVo....', '..oVVVVVVVVVo...', '.oVVoooVoooVo...', '.oVoVVVoVVVoVo..', '.oVVVVVVVVVrro..', '.oVVrVGGLLLrRo..',
    '.oVVVGoLLLoLo...', '.oLVVGLoooLo....', '.oLVVVGGwGo.....', '.oVVVVVVVVo.ooo.', '.oRrVVVVVVoobbbo', '.oRRVVVVVVooywyo', '.ovVrRoVrRvobbbo', '..oooooooooo.oo.',
  ],
]

/** The small mole bowing, as deep as he can. */
export const KEEPER_MOLE_BOW: Mask = [
  '................', '................', '................', '................', '................', '...oooooo.......', '..oVLLVVVoo.....', '.oVLVVVVVVVoo...',
  '.oVVVVVVVVVVVo..', '.oVVVVVVVVooooo.', '.ovVVVVVVVVVVVo.', '.ovVVVVoVVGGLLo.', '.ovVVVoRroGLLrro', '.ovVVVoRRooooRRo', '.oorrRoorrRo.oo.', '..oooo.oooo.....',
]

/** One px of the exit's brass arch, 16 x 45: its frame, or null inside. */
function archInk(x: number, y: number): string | null {
  const dx = x - 7.5
  const r = Math.hypot(dx, Math.max(0, 7.5 - y))
  if (r > 8.2) return '.'
  if (r > 7.2 || y === 44) return 'o'
  if (r > 5.4) return dx < 0 ? 'y' : 'b'
  return r > 4.6 ? 'o' : null
}

/** The exit while he has the light: a round-topped brass door, shut, with a clock's seal on it. */
export const KEEPER_EXIT_SEAL: Mask = Array.from({ length: 45 }, (_, y) =>
  Array.from({ length: 16 }, (_, x) => {
    const arch = archInk(x, y)
    if (arch !== null) return arch
    const r = Math.hypot(x - 7.5, y - 22.5)
    if (r < 1.2) return 'y'
    if (r < 3.4) return 'k'
    if (r < 4.8) return 'o'
    return y % 5 === 1 ? 'y' : y % 5 === 0 ? 'B' : 'b'
  }).join(''),
)

/** The exit open: the same arch, and daylight in it. */
export const KEEPER_EXIT_OPEN: Mask = Array.from({ length: 45 }, (_, y) =>
  Array.from({ length: 16 }, (_, x) => archInk(x, y) ?? (Math.hypot(x - 7.5, Math.max(0, 11 - y)) < 2.6 ? 'w' : y < 34 ? 'c' : 'y')).join(''),
)

/**
 * The lesson's picture, 64 x 46, a white bubble with a dark edge beside the cage: Pip inside the two
 * crystal walls of the cage, and his ghost outside it, on its platform. No words.
 */
export const KEEPER_CAGE_HINT_W = 64
export const KEEPER_CAGE_HINT_H = 46
/** The picture's inks: the Keeper's own, and those Pip and his ghost need besides. */
export const KEEPER_CAGE_HINT_KEYS: Keys = {
  ...KEEPER_KEYS, 1: 'fur', 2: 'furShade', 3: 'furLight', 4: 'lens', 5: 'copper', 6: 'copperDark', 7: 'echoEdge',
}
/** Pip's own letters, and his ghost's, in the picture's inks. */
const HINT_PIP: Readonly<Record<string, string>> = {
  o: 'o', x: 'o', b: '1', s: '2', h: '3', w: 'c', a: 'b', d: 'B', l: '4', g: 'w', f: 's', F: 'l', r: '5', k: '6',
}
const HINT_GHOST: Readonly<Record<string, string>> = { e: '7', r: 'E', c: 'e', k: 'D', w: 'w' }
export const KEEPER_CAGE_HINT: Mask = (() => {
  const g = blank(KEEPER_CAGE_HINT_W, KEEPER_CAGE_HINT_H)
  // The bubble: rounded, white, dark edge, rows 0..39, cols 1..62.
  for (let y = 0; y < 40; y++) {
    for (let x = 1; x < 63; x++) {
      const corner = (y === 0 || y === 39) && (x === 1 || x === 2 || x === 61 || x === 62)
      if (corner) continue
      const edge = y === 0 || y === 39 || x === 1 || x === 62
      g[y][x] = edge ? 'o' : 'w'
    }
  }
  // The tail, down from the bubble's middle towards the cage: 8 wide, then 4, then its point.
  rect(g, 28, 39, 35, 40, 'w')
  rect(g, 28, 40, 28, 40, 'o')
  rect(g, 35, 40, 35, 40, 'o')
  rect(g, 29, 41, 34, 42, 'w')
  rect(g, 29, 41, 29, 42, 'o')
  rect(g, 34, 41, 34, 42, 'o')
  rect(g, 30, 43, 33, 44, 'w')
  rect(g, 30, 43, 30, 44, 'o')
  rect(g, 33, 43, 33, 44, 'o')
  rect(g, 31, 45, 32, 45, 'o')
  // The cage: two violet crystal walls, floor to ceiling of the picture.
  for (const wx of [5, 29]) {
    for (let y = 4; y <= 35; y++) {
      const band = y % 16 === 3
      for (let i = 0; i < 5; i++) g[y][wx + i] = i === 0 || i === 4 ? 'o' : band ? 'h' : i + (y % 8 < 4 ? 0 : 1) < 3 ? 'V' : 'v'
    }
  }
  // Pip himself inside it and his own ghost outside, on its platform: the pictures the game draws them with.
  const stamp = (rows: Mask, inks: Readonly<Record<string, string>>, x0: number, y0: number): void => {
    for (let y = 0; y < rows.length; y++) for (let x = 0; x < rows[y].length; x++) if (rows[y][x] !== '.') g[y0 + y][x0 + x] = inks[rows[y][x]]
  }
  stamp(PIP_SMALL.idle[0], HINT_PIP, 11, 20)
  stamp(ghostMask(PIP_SMALL.idle[0]), HINT_GHOST, 39, 11)
  rect(g, 37, 28, 58, 29, 'e')
  rect(g, 37, 30, 58, 30, 'D')
  return mask(g)
})()

/** The bubble that shows the dial: 28 x 24, white with a dark edge, the dial inside. */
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
