// World 2's art: the Drift Relay's marker post.
//
// Generated from rectangles rather than hand-typed, so a size change is one constant and the shapes
// cannot drift out of alignment. Every mask is outlined in sepia by `outlined()` before it leaves this
// file — the art tests require a character's and a prop's boundary pixels to be the outline colour.

import { CLEAR, outlined, type Keys, type Mask } from './mask.ts'

/** The palette keys the world 2 props draw with. The same names the piston uses, so a reader who knows
 *  one prop can read the others. */
export const WORLD2_KEYS: Keys = {
  o: 'outline',
  b: 'brass',
  h: 'brassLight',
  s: 'brassDark',
  S: 'steel',
  l: 'steelLight',
  c: 'cream',
  a: 'amber',
}

type Grid = string[][]

function grid(w: number, h: number): Grid {
  return Array.from({ length: h }, () => Array.from({ length: w }, () => CLEAR))
}

function rect(g: Grid, x: number, y: number, w: number, h: number, key: string): void {
  for (let py = Math.max(0, y); py < Math.min(g.length, y + h); py++) {
    for (let px = Math.max(0, x); px < Math.min(g[py].length, x + w); px++) g[py][px] = key
  }
}

function toMask(g: Grid): Mask {
  return g.map((row) => row.join(''))
}

/** The Drift Relay's marker post: a steel pole with a brass cap and a lit band, one per beat's lip. */
export const DRIFT_POST_W = 16
export const DRIFT_POST_H = 24

function driftPostMask(): Mask {
  const g = grid(DRIFT_POST_W, DRIFT_POST_H)
  // The pole.
  rect(g, 6, 4, 4, DRIFT_POST_H - 4, 'S')
  rect(g, 6, 4, 1, DRIFT_POST_H - 4, 'l')
  // The cap and its brass collar.
  rect(g, 4, 1, 8, 3, 'h')
  rect(g, 4, 4, 8, 2, 'b')
  // The lit band: amber over a cream highlight, so the marker reads at a glance.
  rect(g, 3, 9, 10, 3, 'a')
  rect(g, 3, 9, 10, 1, 'c')
  // A dark foot so the post sits on the tile rather than floating.
  rect(g, 4, DRIFT_POST_H - 3, 8, 3, 's')
  return outlined(toMask(g))
}

export const DRIFT_POST: Mask = driftPostMask()
