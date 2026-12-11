// The ending's own art: a brass crown and a bright star, drawn on the ending screen. Both are
// `prop`s, so the catalogue's own palette/outline/fill tests walk them and the 1 px sepia outline is
// added by `outlined` like every other sprite. Kept in their own module so the ending's art is one
// place, apart from the Baron's sprites the fight uses. 24×24, so a draw probe can tell them from the
// 16 px tiles.

import type { Keys, Mask } from './mask.ts'

export const ENDING_KEYS: Keys = {
  o: 'outline',
  h: 'brassLight',
  a: 'brass',
  d: 'brassDark',
  w: 'white',
  e: 'echo',
}

const W = 24
const H = 24

function blank(): string[][] {
  return Array.from({ length: H }, () => new Array<string>(W).fill('.'))
}

function rect(grid: string[][], x0: number, y0: number, x1: number, y1: number, ch: string): void {
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) grid[y][x] = ch
  }
}

/** The crown: three brassLight points over a brass band with two bright gems and a shadowed base. */
function crown(): Mask {
  const grid = blank()
  rect(grid, 3, 3, 6, 8, 'h')
  rect(grid, 10, 2, 13, 8, 'h')
  rect(grid, 17, 3, 20, 8, 'h')
  rect(grid, 2, 9, 21, 18, 'a')
  rect(grid, 3, 10, 20, 12, 'h')
  rect(grid, 3, 17, 20, 17, 'd')
  rect(grid, 6, 14, 8, 16, 'w')
  rect(grid, 15, 14, 17, 16, 'w')
  return grid.map((row) => row.join(''))
}

/** The star: an Echo-cyan cross with a brass core and a white centre. */
function star(): Mask {
  const grid = blank()
  rect(grid, 10, 4, 13, 19, 'e')
  rect(grid, 4, 10, 19, 13, 'e')
  rect(grid, 9, 9, 14, 14, 'a')
  rect(grid, 10, 10, 13, 13, 'w')
  return grid.map((row) => row.join(''))
}

export const ENDING_CROWN: Mask = crown()
export const ENDING_STAR: Mask = star()
