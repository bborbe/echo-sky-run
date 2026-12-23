// FISTS, round 1: the room's own pictures around him — the plate on the brick floor, the board on
// the wall, the speech bubbles after a wrong landing, the entrance ribbon and the skip mark, and the
// dashed Echo's ghost. Masks only, painted on the same pixel grid and palette as the boss.

import { ghostMask } from './fx.ts'
import { FONT, GLYPH_GAP, GLYPH_W } from './font.ts'
import type { Keys, Mask } from './mask.ts'
import { PIP_SMALL } from './pip.ts'
import { FISTS_KEYS } from './fists.ts'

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
 * The plate on the brick floor: 124 × 17. A steel panel with the hat icon at the left, the yellow
 * frame around round 1's pair of lamps, and three pairs of lamp slots in all. The four slots of
 * rounds 2 and 3 are always dark — they are never lit, so the plate cannot read as a fight still
 * to win once both of round 1's lamps are dark.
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
  // The yellow frame around round 1's two lamps.
  for (let x = 26; x <= 58; x++) {
    put(g, x, 1, x, 1, 'y')
    put(g, x, 15, x, 15, 'y')
  }
  for (let y = 1; y <= 15; y++) {
    put(g, 26, y, 26, y, 'y')
    put(g, 58, y, 58, y, 'y')
  }
  put(g, 27, 0, 57, 0, 'y')
  put(g, 27, 16, 57, 16, 'y')
  // Six dark lamp slots: round 1's pair inside the frame, rounds 2 and 3's pairs beyond it.
  for (const sx of [31, 46, 65, 79, 98, 112]) {
    disc(g, sx + 4.5, 7.5, 4.5, 's')
    disc(g, sx + 4.5, 7.5, 3.4, 'p')
    put(g, sx + 1, 5, sx + 2, 6, 'k')
  }
  return mask(g)
})()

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

/** The board on the wall right of him: 115 × 82, two pictures and no words. */
export const FISTS_BOARD: Mask = (() => {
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

  const miniBaron = (cx: number): void => {
    // Shoulders, waistcoat and the clock face with two eyes and a moustache.
    put(g, cx - 11, 57, cx + 10, 66, 'v')
    put(g, cx - 4, 57, cx + 3, 66, 'C')
    put(g, cx - 6, 51, cx + 5, 57, 'c')
    put(g, cx - 4, 53, cx - 3, 54, 'o')
    put(g, cx + 2, 53, cx + 3, 54, 'o')
    put(g, cx - 5, 55, cx - 1, 55, 'o')
    put(g, cx + 1, 55, cx + 5, 55, 'o')
    // Hat: brim, crown, red band, brass band.
    put(g, cx - 11, 47, cx + 10, 48, 'v')
    put(g, cx - 7, 40, cx + 6, 47, 'v')
    put(g, cx - 7, 44, cx + 6, 45, 'C')
    put(g, cx - 5, 41, cx + 4, 41, 'y')
    // The lamp on top, lit, with three sparks above it.
    put(g, cx - 2, 36, cx + 1, 39, 'y')
    put(g, cx - 2, 37, cx - 1, 38, 'w')
    put(g, cx - 4, 33, cx - 4, 33, 'a')
    put(g, cx, 31, cx, 32, 'a')
    put(g, cx + 4, 33, cx + 4, 33, 'a')
  }

  // Left picture: Pip on the platform beside the hat, a red dashed line under him, and the Baron.
  const platform = (x0: number, x1: number): void => {
    put(g, x0, 46, x1, 46, 'r')
    put(g, x0, 47, x1, 47, 'e')
    put(g, x0, 48, x1, 48, 'E')
  }
  platform(4, 56)
  // Pip standing on the platform, 14 × 16.
  const pip = (x0: number, y0: number): void => {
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
  pip(10, 30)
  for (const y of [51, 55, 59, 63]) put(g, 15, y, 16, y + 1, 'R')
  miniBaron(44)

  // Right picture: the Echo on the platform and Pip in the air above the hat.
  platform(60, 112)
  const ghost: string[] = [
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
  for (let y = 0; y < ghost.length; y++) {
    for (let x = 0; x < ghost[y].length; x++) if (ghost[y][x] !== '.') put(g, 63 + x, 34 + y, 63 + x, 34 + y, ghost[y][x])
  }
  pip(86, 16)
  miniBaron(100)

  // The arrow between the two pictures.
  put(g, 50, 38, 62, 40, 'R')
  for (let i = 0; i < 5; i++) put(g, 58 + i, 35 + i, 58 + i, 44 - i, 'R')
  return mask(g)
})()

/** A speech bubble 44 × 36: white with a dark outline and a tail at the bottom left. */
function bubble(content: (g: string[][]) => void): Mask {
  const g = blank(44, 36)
  roundRect(g, 0, 0, 43, 27, 3, 'o')
  roundRect(g, 1, 1, 42, 26, 2, 'w')
  // The tail, pointing down and left toward the hat.
  for (let i = 0; i < 9; i++) put(g, 7 - Math.floor(i / 3), 27 + i, 15 - Math.floor(i / 2), 27 + i, 'o')
  for (let i = 0; i < 7; i++) put(g, 8 - Math.floor(i / 3), 27 + i, 14 - Math.floor(i / 2), 27 + i, 'w')
  content(g)
  return mask(g)
}

/** The bubble after a CLONK: an Echo on its platform with two up arrows — leave an Echo and jump from it. */
export const FISTS_BUBBLE_CLONK: Mask = bubble((g) => {
  // The Echo ghost on a cyan platform.
  const ghost = [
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
  for (let y = 0; y < ghost.length; y++) {
    for (let x = 0; x < ghost[y].length; x++) if (ghost[y][x] !== '.') put(g, 4 + x, 9 + y, 4 + x, 9 + y, ghost[y][x])
  }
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

/** The bubble after a CLANG on a lamp that was only dark: a clock — wait. */
export const FISTS_BUBBLE_CLANG: Mask = bubble((g) => {
  const cx = 22
  const cy = 13
  disc(g, cx, cy, 11.5, 'o')
  disc(g, cx, cy, 10.2, 'S')
  disc(g, cx, cy, 8.2, 'k')
  disc(g, cx, cy, 7.0, 'c')
  // Ticks on the rim and the two hands: one dark hand up, one steel hand right.
  put(g, cx - 1, cy - 11, cx, cy - 9, 'S')
  put(g, cx - 1, cy + 9, cx, cy + 10, 'S')
  put(g, cx - 11, cy - 1, cx - 9, cy, 'S')
  put(g, cx + 9, cy - 1, cx + 10, cy, 'S')
  put(g, cx - 1, cy - 5, cx, cy, 'o')
  put(g, cx + 1, cy - 1, cx + 5, cy, 'S')
})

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

/**
 * The dashed Echo's ghost: the Echo's own ghost of Pip's idle pose, thinned to a dashed outline —
 * one pixel in two along the silhouette, so it reads as the hint rather than a live Echo.
 */
export const FISTS_HINT_ECHO: Mask = (() => {
  const ghost = ghostMask(PIP_SMALL.idle[0])
  const h = ghost.length
  const w = ghost[0].length
  const at = (x: number, y: number): boolean => y >= 0 && y < h && x >= 0 && x < w && ghost[y][x] !== '.'
  const edge = (x: number, y: number): boolean =>
    at(x, y) && (!at(x - 1, y) || !at(x + 1, y) || !at(x, y - 1) || !at(x, y + 1))
  return ghost.map((row, y) =>
    row
      .split('')
      .map((ch, x) => {
        if (!edge(x, y)) return '.'
        // Keep the silhouette in dashes: a checker of the outline pixels.
        return (x + y) % 2 === 0 ? ch : '.'
      })
      .join(''),
  )
})()
