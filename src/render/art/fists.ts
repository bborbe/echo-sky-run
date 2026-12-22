// FISTS, round 1 of the new Clockwork Baron: placeholder flat masks only. The real artwork comes
// later; these shapes exist so the fight can be seen and the sprite boxes measured.
//
// Sizes match `src/boss/fists.ts`: body 56x95 (torso 56x68 under head and hat 40x27), lamp 12x8 on
// the hat's top, a fist 32x28, the floor ring 32x8 and the dashed Echo 32x4.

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
  S: 'steelDeep',
  p: 'panel',
  a: 'amber',
  w: 'white',
  e: 'echo',
  E: 'echoDeep',
  r: 'echoRim',
  R: 'refuse',
  C: 'capRed',
}

function blank(w: number, h: number): string[][] {
  return Array.from({ length: h }, () => new Array<string>(w).fill('.'))
}

function put(grid: string[][], x0: number, y0: number, x1: number, y1: number, ch: string): void {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) grid[y][x] = ch
}

function mask(grid: string[][]): Mask {
  return grid.map((row) => row.join(''))
}

/** The body: 56 wide, 95 high. Torso rows 27..94, head and hat rows 0..26 (40 wide, cols 8..47). */
export const FISTS_BODY: Mask = (() => {
  const g = blank(56, 95)
  // Torso: a violet coat with darker sides, a brass belt and two light buttons.
  put(g, 0, 27, 55, 94, 'v')
  put(g, 0, 27, 5, 94, 'V')
  put(g, 50, 27, 55, 94, 'V')
  put(g, 8, 60, 47, 63, 'd')
  put(g, 24, 68, 31, 73, 'y')
  put(g, 10, 68, 15, 73, 'y')
  put(g, 40, 68, 45, 73, 'y')
  // Head: a cream clock face in a violet frame.
  put(g, 8, 8, 47, 26, 'v')
  put(g, 12, 11, 43, 23, 'c')
  put(g, 18, 14, 21, 17, 'd')
  put(g, 34, 14, 37, 17, 'd')
  put(g, 25, 18, 30, 21, 'y')
  // Hat: a tall violet top hat with a brass band.
  put(g, 8, 0, 47, 7, 'V')
  put(g, 10, 0, 45, 3, 'l')
  put(g, 8, 5, 47, 7, 'b')
  return mask(g)
})()

/** The lamp, lit: 12x8, amber with a bright core. */
export const FISTS_LAMP_LIT: Mask = (() => {
  const g = blank(12, 8)
  put(g, 0, 0, 11, 7, 'y')
  put(g, 2, 1, 9, 6, 'a')
  put(g, 4, 2, 7, 5, 'w')
  return mask(g)
})()

/** The lamp, dark: 12x8, cold steel. */
export const FISTS_LAMP_DARK: Mask = (() => {
  const g = blank(12, 8)
  put(g, 0, 0, 11, 7, 's')
  put(g, 2, 1, 9, 6, 'S')
  put(g, 4, 2, 7, 5, 'p')
  return mask(g)
})()

/** A fist: 32x28, brass with a lighter knuckle band and a darker wrist. */
export const FISTS_FIST: Mask = (() => {
  const g = blank(32, 28)
  put(g, 0, 0, 31, 27, 'b')
  put(g, 2, 2, 29, 12, 'y')
  put(g, 2, 18, 29, 25, 'd')
  put(g, 6, 5, 25, 9, 'b')
  return mask(g)
})()

/** The ring on the floor: 32x8, a red ellipse outline (effects carry no sepia outline). */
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

/** The dashed Echo: 32x4, a dashed cyan platform (effects carry no sepia outline). */
export const FISTS_HINT: Mask = [
  'EE..rrrrrrrrrrrrrrrrrrrrrrrr..EE',
  'ee..rrrrrrrrrrrrrrrrrrrrrrrr..ee',
  'ee..rrrrrrrrrrrrrrrrrrrrrrrr..ee',
  'EE..rrrrrrrrrrrrrrrrrrrrrrrr..EE',
]
