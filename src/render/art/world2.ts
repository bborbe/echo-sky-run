// World 2's art: the Ferrier's hull, its hatch and bell, and the Drift Relay's marker post.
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

/** The Ferrier's hull: a wide brass ferry body on a steel keel, with a lit lamp amidships. */
export const FERRIER_HULL_W = 64
export const FERRIER_HULL_H = 32

function ferrierHullMask(): Mask {
  const g = grid(FERRIER_HULL_W, FERRIER_HULL_H)
  // The deck line, the body and the keel band.
  rect(g, 4, 2, FERRIER_HULL_W - 8, 4, 'h')
  rect(g, 2, 6, FERRIER_HULL_W - 4, 18, 'b')
  rect(g, 6, 24, FERRIER_HULL_W - 12, 5, 'S')
  // The dark strake between body and keel, and the light rim along the keel's top.
  rect(g, 2, 21, FERRIER_HULL_W - 4, 3, 's')
  rect(g, 6, 24, FERRIER_HULL_W - 12, 1, 'l')
  // Portholes: cream lenses down the body, with an amber lamp at the centre.
  for (const x of [8, 20, 44, 56]) rect(g, x, 10, 4, 4, 'c')
  rect(g, FERRIER_HULL_W / 2 - 3, 9, 6, 6, 'a')
  // The bow and stern taper: clear the corners so the silhouette reads as a hull, not a box.
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j <= i; j++) {
      g[2 + i][1 + j] = CLEAR
      g[2 + i][FERRIER_HULL_W - 2 - j] = CLEAR
    }
  }
  return outlined(toMask(g))
}

export const FERRIER_HULL: Mask = ferrierHullMask()

/** The open hatch on the hull's deck: a steel panel in a brass frame with a cream handle. */
export const FERRIER_HATCH_W = 24
export const FERRIER_HATCH_H = 16

function ferrierHatchMask(): Mask {
  const g = grid(FERRIER_HATCH_W, FERRIER_HATCH_H)
  rect(g, 1, 1, FERRIER_HATCH_W - 2, FERRIER_HATCH_H - 2, 'b')
  rect(g, 4, 4, FERRIER_HATCH_W - 8, FERRIER_HATCH_H - 8, 'S')
  rect(g, 4, 4, FERRIER_HATCH_W - 8, 1, 'l')
  rect(g, FERRIER_HATCH_W / 2 - 3, FERRIER_HATCH_H - 6, 6, 2, 'c')
  rect(g, 2, 2, FERRIER_HATCH_W - 4, 1, 'h')
  return outlined(toMask(g))
}

export const FERRIER_HATCH: Mask = ferrierHatchMask()

/** The bell housing on the Ferrier's back: a flared brass bell over a steel rim. */
export const FERRIER_BELL_W = 24
export const FERRIER_BELL_H = 20

function ferrierBellMask(): Mask {
  const g = grid(FERRIER_BELL_W, FERRIER_BELL_H)
  // The crown, then the flare, widening two pixels a row.
  rect(g, 9, 1, 6, 3, 'h')
  for (let row = 0; row < 11; row++) {
    const inset = 9 - Math.floor(row / 2)
    rect(g, inset, 4 + row, FERRIER_BELL_W - inset * 2, 1, row < 4 ? 'h' : 'b')
  }
  // The mouth: a steel rim with a dark inner lip and a cream highlight.
  rect(g, 2, 15, FERRIER_BELL_W - 4, 3, 'S')
  rect(g, 2, 15, FERRIER_BELL_W - 4, 1, 'l')
  rect(g, 5, 17, FERRIER_BELL_W - 10, 1, 's')
  rect(g, 11, 5, 2, 8, 'c')
  return outlined(toMask(g))
}

export const FERRIER_BELL: Mask = ferrierBellMask()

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
