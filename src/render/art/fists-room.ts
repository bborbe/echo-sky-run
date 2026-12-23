// FISTS, round 1: the room's own pictures around him — the plate on the brick floor, the board on
// the wall, the speech bubbles after a wrong landing, the entrance ribbon and the skip mark, and the
// dashed Echo's ghost. Masks only, painted on the same pixel grid and palette as the boss.

import { FISTS_PLATE_PAIR_X, FISTS_PLATE_SLOT_DX } from '../../boss/fists-pose.ts'
import { ghostMask } from './fx.ts'
import { FONT, GLYPH_GAP, GLYPH_W } from './font.ts'
import type { Keys, Mask } from './mask.ts'
import { PIP_SMALL } from './pip.ts'
import { FISTS_KEYS, FISTS_LAMP_DARK, FISTS_LAMP_LIT, stamp } from './fists.ts'

export const FISTS_ROOM_KEYS: Keys = FISTS_KEYS

function blank(w: number, h: number): string[][] {
  return Array.from({ length: h }, () => new Array<string>(w).fill('.'))
}

function put(g: string[][], x0: number, y0: number, x1: number, y1: number, ch: string): void {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (g[y]?.[x] !== undefined) g[y][x] = ch
}

function disc(g: string[][], cx: number, cy: number, r: number, ch: string): void {
  for (let y = 0; y < g.length; y++) {
    for (let x = 0; x < g[0].length; x++) {
      const dx = x + 0.5 - cx
      const dy = y + 0.5 - cy
      if (dx * dx + dy * dy <= r * r) g[y][x] = ch
    }
  }
}

function mask(g: string[][]): Mask {
  return g.map((row) => row.join(''))
}

/** A rounded rectangle with the corners cut by `cut` pixels, filled with `ch`. */
function roundRect(g: string[][], x0: number, y0: number, x1: number, y1: number, cut: number, ch: string): void {
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = Math.min(x - x0, x1 - x)
      const dy = Math.min(y - y0, y1 - y)
      if (dx + dy < cut) continue
      if (g[y]?.[x] === undefined) continue
      g[y][x] = ch
    }
  }
}

/**
 * The plate on the brick floor: 124 × 17. A steel panel with the hat icon at the left and three pairs of
 * empty lamp slots, one pair for each round. A lamp burns in every slot for a hit still to win, and the
 * yellow frame lies around the pair of the round he is in; both are sprites of their own.
 */
export const FISTS_PLATE: Mask = (() => {
  const g = blank(124, 17)
  put(g, 1, 0, 122, 16, 'k')
  put(g, 0, 1, 123, 15, 'k')
  put(g, 2, 1, 121, 1, 's')
  put(g, 1, 0, 122, 0, 's')
  // Hat icon: violet crown, red band, violet brim.
  put(g, 5, 2, 18, 8, 'v')
  put(g, 5, 2, 8, 3, 'l')
  put(g, 5, 8, 18, 9, 'C')
  put(g, 3, 10, 20, 11, 'v')
  put(g, 2, 12, 21, 12, 'V')
  for (const px of FISTS_PLATE_PAIR_X) {
    for (const dx of FISTS_PLATE_SLOT_DX) {
      disc(g, px + dx + 4.5, 7.5, 4.5, 's')
      disc(g, px + dx + 4.5, 7.5, 3.4, 'p')
      put(g, px + dx + 1, 5, px + dx + 2, 6, 'k')
    }
  }
  return mask(g)
})()

/** The yellow frame around the pair of the round he is in: 31 × 17. */
export const FISTS_PLATE_FRAME: Mask = Array.from({ length: 17 }, (_, y) =>
  Array.from({ length: 31 }, (_, x) => {
    const edge = x === 0 || x === 30 ? y > 0 && y < 16 : y === 0 || y === 16 ? x > 0 && x < 30 : false
    const inner = (y === 1 || y === 15) && (x === 1 || x === 29)
    return edge || inner ? 'y' : '.'
  }).join(''),
)

/** One lit lamp pip on the plate: 9 × 9, yellow with a white glint and a dark rim. */
export const FISTS_PIP_ON: Mask = (() => {
  const g = blank(9, 9)
  put(g, 2, 0, 6, 0, 'y')
  put(g, 1, 1, 7, 1, 'y')
  put(g, 0, 2, 8, 6, 'y')
  put(g, 1, 7, 7, 7, 'y')
  put(g, 2, 8, 6, 8, 'y')
  put(g, 4, 2, 8, 6, 'a')
  put(g, 5, 5, 7, 7, 'd')
  put(g, 1, 1, 3, 2, 'w')
  put(g, 2, 2, 3, 3, 'w')
  return mask(g)
})()

// --- The small pictures on the boards and in the bubbles ------------------------------------------

/** The board's wood, its two cream panels and the arrow from the first to the second. */
function boardOf(draw: (g: string[][]) => void): Mask {
  const g = blank(115, 82)
  // Frame and legs.
  put(g, 0, 0, 114, 70, 'm')
  put(g, 0, 0, 114, 1, 'm')
  put(g, 10, 71, 14, 81, 'm')
  put(g, 100, 71, 104, 81, 'm')
  put(g, 10, 78, 14, 81, 'N')
  put(g, 100, 78, 104, 81, 'N')
  // Two cream panels with a divider between them.
  put(g, 3, 3, 111, 67, 'c')
  put(g, 57, 3, 59, 67, 'm')
  draw(g)
  // The arrow between the two pictures.
  put(g, 50, 38, 62, 40, 'R')
  for (let i = 0; i < 5; i++) put(g, 58 + i, 35 + i, 58 + i, 44 - i, 'R')
  return mask(g)
}

/** A small lamp with its top at `cx`, `y`: lit with three sparks, or dark. */
function miniLamp(g: string[][], cx: number, y: number, lit: boolean): void {
  put(g, cx - 2, y, cx + 1, y + 3, lit ? 'y' : 's')
  put(g, cx - 2, y + 1, cx - 1, y + 2, lit ? 'w' : 'S')
  if (!lit) return
  put(g, cx - 4, y - 3, cx - 4, y - 3, 'a')
  put(g, cx, y - 5, cx, y - 4, 'a')
  put(g, cx + 4, y - 3, cx + 4, y - 3, 'a')
}

function miniHat(g: string[][], cx: number, y: number): void {
  put(g, cx - 11, y + 7, cx + 10, y + 8, 'v')
  put(g, cx - 7, y, cx + 6, y + 7, 'v')
  put(g, cx - 7, y + 4, cx + 6, y + 5, 'C')
  put(g, cx - 5, y + 1, cx + 4, y + 1, 'y')
}

function miniBaron(g: string[][], cx: number, lit = true): void {
  // Shoulders, waistcoat and the clock face with two eyes and a moustache.
  put(g, cx - 11, 57, cx + 10, 66, 'v')
  put(g, cx - 4, 57, cx + 3, 66, 'C')
  put(g, cx - 6, 51, cx + 5, 57, 'c')
  put(g, cx - 4, 53, cx - 3, 54, 'o')
  put(g, cx + 2, 53, cx + 3, 54, 'o')
  put(g, cx - 5, 55, cx - 1, 55, 'o')
  put(g, cx + 1, 55, cx + 5, 55, 'o')
  miniHat(g, cx, 40)
  miniLamp(g, cx, 36, lit)
}

function platform(g: string[][], x0: number, x1: number, y = 46): void {
  put(g, x0, y, x1, y, 'r')
  put(g, x0, y + 1, x1, y + 1, 'e')
  put(g, x0, y + 2, x1, y + 2, 'E')
}

/** Pip standing, 14 × 16. */
function miniPip(g: string[][], x0: number, y0: number): void {
  put(g, x0 + 1, y0, x0 + 3, y0, 'o')
  put(g, x0 + 10, y0, x0 + 12, y0, 'o')
  put(g, x0 + 1, y0 + 1, x0 + 3, y0 + 3, 'f')
  put(g, x0 + 10, y0 + 1, x0 + 12, y0 + 3, 'f')
  put(g, x0, y0 + 2, x0 + 13, y0 + 12, 'f')
  put(g, x0 + 1, y0 + 3, x0 + 12, y0 + 5, 'g')
  put(g, x0 + 2, y0 + 4, x0 + 3, y0 + 4, 'o')
  put(g, x0 + 9, y0 + 4, x0 + 10, y0 + 4, 'o')
  put(g, x0 + 2, y0 + 7, x0 + 11, y0 + 12, 'w')
  put(g, x0 + 2, y0 + 13, x0 + 5, y0 + 15, 'F')
  put(g, x0 + 8, y0 + 13, x0 + 11, y0 + 15, 'F')
  put(g, x0 + 5, y0 + 8, x0 + 8, y0 + 10, 'f')
}

/** The Echo he leaves: 11 × 12. */
const MINI_GHOST: Mask = [
  '..E.....E..',
  '..EE...EE..',
  '.EEeeeeeEE.',
  '.EeeerrEeE.',
  'EeeereereEE',
  'EeeeeeeeeEE',
  'EeeDDeDDeeE',
  '.EeeeeeeeE.',
  '.EeeeeeeeE.',
  '..EeeeeeE..',
  '..EEeeeEE..',
  '..E.Ee.Ee..',
]

/** One of his fists, 9 × 10. */
const MINI_FIST: Mask = [
  'ooooooooo',
  'oyyyyyyyo',
  'oyyyyyyyo',
  'obbbbbbbo',
  'obobobobo',
  'obobobobo',
  'obobobobo',
  'odododobo',
  'odddddddo',
  'ooooooooo',
]

/** The Echo caught between his two fists, 28 wide, its platform `y + 12` and the fists around it, as high as it is. */
function miniCatch(g: string[][], x: number, y: number): void {
  stamp(g, MINI_GHOST, x + 9, y)
  platform(g, x + 8, x + 20, y + 12)
  stamp(g, MINI_FIST, x, y + 7)
  stamp(g, MINI_FIST, x + 19, y + 7)
}

/** He runs to the right with his hat in front, 33 × 18. */
function miniRam(g: string[][], x: number, y: number): void {
  // The key on his back, the boots, the coat.
  disc(g, x + 4.5, y + 1.5, 2.6, 'b')
  disc(g, x + 9.5, y + 1.5, 2.6, 'b')
  put(g, x + 6, y + 3, x + 7, y + 5, 'b')
  put(g, x, y + 14, x + 4, y + 16, 'n')
  put(g, x + 9, y + 15, x + 14, y + 17, 'n')
  put(g, x + 2, y + 5, x + 15, y + 14, 'v')
  put(g, x + 1, y + 7, x + 1, y + 12, 'v')
  put(g, x + 3, y + 5, x + 13, y + 5, 'l')
  put(g, x + 2, y + 14, x + 14, y + 14, 'V')
  // The face, the brim, the band, the crown, the lamp.
  put(g, x + 14, y + 5, x + 20, y + 13, 'c')
  put(g, x + 14, y + 4, x + 20, y + 4, 'd')
  put(g, x + 14, y + 14, x + 20, y + 14, 'd')
  put(g, x + 15, y + 7, x + 16, y + 8, 'o')
  put(g, x + 18, y + 7, x + 19, y + 8, 'o')
  put(g, x + 14, y + 11, x + 20, y + 11, 'o')
  put(g, x + 21, y, x + 22, y + 17, 'v')
  put(g, x + 23, y + 3, x + 24, y + 14, 'C')
  put(g, x + 25, y + 3, x + 29, y + 14, 'v')
  put(g, x + 28, y + 4, x + 28, y + 13, 'y')
  put(g, x + 30, y + 7, x + 32, y + 10, 's')
}

/** The bang where he runs into something: short amber rays around `x`, `y`. */
function miniBang(g: string[][], x: number, y: number): void {
  for (const [dx, dy] of [[0, -4], [0, 4], [-3, -3], [3, -3], [-3, 3], [3, 3]] as const) {
    put(g, x + dx, y + dy, x + dx, y + dy, 'a')
    put(g, x + dx + Math.sign(dx), y + dy + Math.sign(dy), x + dx + Math.sign(dx), y + dy + Math.sign(dy), 'a')
  }
}

/** Dots of a jump. */
function dots(g: string[][], at: readonly (readonly [number, number])[]): void {
  for (const [x, y] of at) put(g, x, y, x + 1, y + 1, 'R')
}

/** Round 1's board on the wall right of him: 115 × 82, two pictures and no words. */
export const FISTS_BOARD: Mask = boardOf((g) => {
  // Left picture: Pip on an Echo beside the Baron, as high as one jump goes, the jump dotted red below him.
  // The Echo is as short as it is in the room and ends before the hat: nothing to walk over on.
  platform(g, 5, 28)
  miniPip(g, 10, 30)
  dots(g, [[15, 51], [15, 55], [15, 59], [15, 63]])
  miniBaron(g, 44)
  // Right picture: the Echo he left, his second jump from it dotted red, and Pip coming down on the lamp.
  platform(g, 61, 78)
  stamp(g, MINI_GHOST, 64, 34)
  dots(g, [[69, 28], [71, 22], [75, 16], [81, 12], [87, 10]])
  miniPip(g, 93, 12)
  miniBaron(g, 100)
})

/** The dots of the jump that takes an Echo up, from the floor of the picture to under it. */
function jumpDots(g: string[][], x: number, from: number, to: number): void {
  for (let y = from; y >= to; y -= 5) put(g, x, y, x + 1, y + 1, 'R')
}

/** Round 2's: the fists clap at an Echo as high as a jump and stick to it; from the near fist onto the lit lamp. */
export const FISTS_BOARD_2: Mask = boardOf((g) => {
  miniCatch(g, 4, 25)
  jumpDots(g, 18, 63, 43)
  // The fists came from both sides, and fast.
  for (const y of [26, 29]) {
    put(g, 5, y, 9, y, 'q')
    put(g, 25, y, 29, y, 'q')
  }
  miniBaron(g, 45, false)
  miniCatch(g, 61, 34)
  dots(g, [[84, 37], [84, 33], [85, 29]])
  miniPip(g, 80, 11)
  miniBaron(g, 101)
})

/** Round 3's: he runs into the Echo Pip has jumped up to and stands on; he lies flat, and Pip jumps on the lit lamp. */
export const FISTS_BOARD_3: Mask = boardOf((g) => {
  miniRam(g, 4, 48)
  platform(g, 31, 47, 38)
  miniPip(g, 32, 22)
  jumpDots(g, 41, 63, 43)
  miniBang(g, 38, 57)
  // Flat on the floor, coat and boots behind him.
  put(g, 61, 50, 63, 57, 'n')
  put(g, 65, 48, 67, 55, 'n')
  put(g, 61, 56, 77, 66, 'v')
  put(g, 62, 55, 75, 55, 'l')
  put(g, 74, 58, 85, 66, 'c')
  put(g, 73, 60, 73, 64, 'd')
  put(g, 86, 60, 86, 64, 'd')
  put(g, 76, 60, 77, 61, 'o')
  put(g, 82, 60, 83, 61, 'o')
  put(g, 75, 63, 84, 63, 'o')
  miniHat(g, 80, 49)
  miniLamp(g, 80, 45, true)
  dots(g, [[107, 62], [106, 55], [104, 48], [101, 42]])
  miniPip(g, 90, 22)
})

/**
 * A speech bubble 50 × 36: white with a dark outline, its tail at the lower left running down to his
 * face, so it is his. Everything in `content` is placed on the bubble's own 44 px, right of the tail.
 */
function bubble(content: (g: string[][]) => void): Mask {
  const g = blank(44, 36)
  roundRect(g, 0, 0, 43, 27, 3, 'o')
  roundRect(g, 1, 1, 42, 26, 2, 'w')
  content(g)
  const out = g.map((row) => [...'......', ...row])
  // The tail: a wedge from the bubble's lower left corner to the tip, outlined like the bubble.
  for (let i = 0; i < 9; i++) put(out, 8 - i, 27 + i, 18 - 2 * i, 27 + i, 'o')
  for (let i = 0; i < 7; i++) put(out, 10 - i, 26 + i, 17 - 2 * i, 26 + i, 'w')
  return mask(out)
}

/** The bubble after a CLONK: an Echo on its platform with two up arrows — leave an Echo and jump from it. */
export const FISTS_BUBBLE_CLONK: Mask = bubble((g) => {
  // The Echo ghost on a cyan platform.
  stamp(g, MINI_GHOST, 4, 9)
  put(g, 2, 21, 26, 21, 'r')
  put(g, 2, 22, 26, 22, 'e')
  put(g, 2, 23, 26, 23, 'E')
  put(g, 2, 24, 26, 24, 'E')
  // Two blue up arrows at the right.
  for (const top of [7, 14]) {
    for (let i = 0; i < 4; i++) {
      put(g, 31 - i, top + i, 31 - i, top + i + 1, 'D')
      put(g, 31 + i, top + i, 31 + i, top + i + 1, 'D')
    }
    put(g, 28, top + 4, 28, top + 7, 'D')
    put(g, 34, top + 4, 34, top + 7, 'D')
  }
})

/** Round 2's bubble: an Echo between his two fists. */
export const FISTS_BUBBLE_CLAP: Mask = bubble((g) => {
  miniCatch(g, 8, 2)
  jumpDots(g, 22, 24, 19)
})

/** Round 3's bubble: he runs into an Echo that hangs as high as a jump. */
export const FISTS_BUBBLE_CHARGE: Mask = bubble((g) => {
  miniRam(g, 2, 8)
  platform(g, 31, 41, 3)
  jumpDots(g, 39, 23, 8)
  miniBang(g, 35, 17)
})

/** The lamp on the top of his hat, as it is in the room, 14 × 17 from `x`, `y`: dark, or lit with its sparks. */
function hatLamp(g: string[][], x: number, y: number, lit: boolean): void {
  stamp(g, lit ? FISTS_LAMP_LIT : FISTS_LAMP_DARK, x + 1, y)
  put(g, x, y + 8, x + 13, y + 16, 'v')
  put(g, x + 1, y + 9, x + 12, y + 9, 'y')
  put(g, x, y + 13, x + 13, y + 15, 'C')
  if (!lit) return
  put(g, x + 6, y - 5, x + 7, y - 3, 'a')
  put(g, x, y - 3, x + 1, y - 2, 'a')
  put(g, x + 12, y - 3, x + 13, y - 2, 'a')
}

/**
 * The bubble after a CLANG on a lamp that was only dark: the dark lamp, a clock, the lit lamp — wait. The
 * second frame has them the other way round, for the bubble that is drawn mirrored: it too reads from the left.
 */
export const FISTS_BUBBLE_CLANG: readonly Mask[] = [1, -1].map((way) => bubble((g) => {
  hatLamp(g, 1, 9, way < 0)
  hatLamp(g, 29, 9, way > 0)
  const cx = 22
  const cy = 13
  disc(g, cx, cy, 6.6, 'o')
  disc(g, cx, cy, 5.6, 'S')
  disc(g, cx, cy, 4.6, 'c')
  put(g, cx - 1, cy - 4, cx - 1, cy, 'o')
  if (way > 0) put(g, cx, cy, cx + 2, cy, 'o')
  else put(g, cx - 4, cy, cx - 2, cy, 'o')
}))

/** The entrance ribbon: 270 × 26, a red banner with tails and the name in the game's own pixel font. */
export const FISTS_RIBBON: Mask = (() => {
  const g = blank(270, 26)
  // Tails: darker red, a swallowtail notch cut at each outer end.
  for (let y = 3; y <= 22; y++) {
    const cut = Math.round(5 * (1 - Math.abs(y - 12.5) / 9.5))
    put(g, Math.max(0, cut), y, 14, y, 'N')
    put(g, 255, y, 269 - Math.max(0, cut), y, 'N')
  }
  // Banner face.
  put(g, 12, 1, 257, 23, 'C')
  put(g, 13, 22, 256, 23, 'N')
  put(g, 13, 1, 256, 1, 'C')
  // The name, two pixels per font pixel, in cream-white.
  const text = 'THE CLOCKWORK BARON'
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
        if (glyph[y][x] === '#') put(g, gx + x * scale, y0 + y * scale, gx + x * scale + scale - 1, y0 + y * scale + scale - 1, 'w')
      }
    }
    gx += advance
  }
  return mask(g)
})()

/** The skip mark beside the ribbon: 13 × 9, two white chevrons pointing right. */
export const FISTS_SKIP: Mask = [
  'oo...oo......',
  'owo..owo.....',
  '.owo..owo....',
  '..owo..owo...',
  '...owo..owo..',
  '..owo..owo...',
  '.owo..owo....',
  'owo..owo.....',
  'oo...oo......',
].map((row) => row.padEnd(13, '.').slice(0, 13))

/** A pose as a cut-out: white inside, his lines and goggles in light violet, round it a dashed violet edge. */
function dashedFigure(pose: Mask): Mask {
  return ghostMask(pose).map((row, y) =>
    row
      .split('')
      .map((ch, x) => (ch === '.' ? '.' : ch === 'e' ? ((x + y) % 4 < 2 ? 'v' : '.') : ch === 'k' ? 'l' : 'w'))
      .join(''),
  )
}

/**
 * The figure that shows the move: Pip's own poses as a white cut-out with a dashed violet edge. Not
 * orange as he is, not the cyan of an Echo, and no enemy has an open outline. Frames: standing, jumping.
 */
export const FISTS_HINT_PIP: readonly Mask[] = [dashedFigure(PIP_SMALL.idle[0]), dashedFigure(PIP_SMALL.jump[0])]

/** One dot of the figure's path: 4 × 4, white on violet, so it shows on wall, window and coat. */
export const FISTS_HINT_DOT: Mask = ['.vv.', 'vwwv', 'vwwv', '.vv.']

/**
 * The mark on the floor's front edge, 40 × 9: a plain cyan plate with a bright top. Filled and cyan, where
 * the ring is red. `FISTS_HINT_HERE` hangs over it: small signs on the plate said nothing to a player.
 */
export const FISTS_HINT_MARK: Mask = (() => {
  const g = blank(40, 9)
  put(g, 0, 0, 39, 8, 'E')
  put(g, 1, 1, 38, 7, 'e')
  put(g, 2, 1, 37, 2, 'r')
  return mask(g)
})()

/** The arrow over the mark, 13 × 9, cyan with a dark edge: here. */
export const FISTS_HINT_HERE: Mask = [
  '....EEEEE....',
  '....EeeeE....',
  '....EeeeE....',
  'EEEEEeeeEEEEE',
  '.EeeeeeeeeeE.',
  '..EeeeeeeeE..',
  '...EeeeeeE...',
  '....EeeeE....',
  '.....EEE.....',
]

/** Wait here: a small clock, 13 × 13, over the figure on its Echo and over a Pip who does the same. */
export const FISTS_HINT_WAIT: Mask = (() => {
  const g = blank(13, 13)
  disc(g, 6.5, 6.5, 6.5, 'o')
  disc(g, 6.5, 6.5, 5.5, 'y')
  disc(g, 6.5, 6.5, 4.4, 'w')
  put(g, 6, 3, 6, 6, 'o')
  put(g, 7, 6, 9, 6, 'o')
  return mask(g)
})()

/**
 * The dashed Echo's ghost: the Echo's own ghost of Pip's idle pose with its edge in dashes and a paler
 * body, so it reads as the hint rather than a live Echo, which has a closed edge and a timer ring.
 */
export const FISTS_HINT_ECHO: Mask = ghostMask(PIP_SMALL.idle[0]).map((row, y) =>
  row
    .split('')
    .map((ch, x) => (ch === 'e' ? ((x + y) % 4 < 2 ? 'e' : '.') : ch === 'c' ? 'r' : ch))
    .join(''),
)
