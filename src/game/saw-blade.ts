// Where the saws of a map are, and what they touch. Neighbouring saw cells are one round blade that comes out of a
// floor, a wall or a ceiling. The rule and the picture both read this: the circle that is drawn is the one that hurts.
//
// Pure, with no canvas.

import { TILE } from '../physics/constants.ts'
import { SAW_BLADE, isOneWay, isSolid, tileAt, type TileMap } from '../physics/tilemap.ts'

/** The surface a blade comes out of, named by where it lies. */
export type SawSide = 'floor' | 'ceiling' | 'left' | 'right'

export interface Saw {
  readonly side: SawSide
  /** Its cells, in level px. */
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  /** How long it is along its surface, and how far it stands out of it, in px. */
  readonly long: number
  readonly out: number
  /** The blade's circle: its radius, and how high its middle lies over the surface (below it when negative). */
  readonly r: number
  readonly mid: number
  /** The middle of that circle, in level px. */
  readonly cx: number
  readonly cy: number
  /** What is wrong with it as a piece of a level, or null. It is still drawn and still cuts. */
  readonly fault: string | null
}

/** The longest a blade may be along its surface, in tiles. */
const SAW_LONG_TILES = 3

/** How much smaller the circle that hurts is than the one that is drawn: the tolerance, in the player's favour. */
export const SAW_GRACE_PX = 2

/** The circle that is as wide as the cells along the surface and stands out exactly as far as they do. */
export function sawCircle(long: number, out: number): { readonly r: number; readonly mid: number } {
  const half = long / 2
  const r = out >= half ? half : (half * half + out * out) / (2 * out)
  return { r, mid: out - r }
}

/** Every blade of a map: each group of saw cells that touch side by side is one. */
export function findSaws(map: TileMap): Saw[] {
  const saws: Saw[] = []
  const done = new Set<number>()
  const isSaw = (col: number, row: number): boolean => tileAt(map, col, row) === SAW_BLADE
  for (let row = 0; row < map.rows; row++) {
    for (let col = 0; col < map.cols; col++) {
      if (!isSaw(col, row) || done.has(row * map.cols + col)) continue
      const cells: (readonly [number, number])[] = [[col, row]]
      done.add(row * map.cols + col)
      for (let i = 0; i < cells.length; i++) {
        const [c, r] = cells[i]
        for (const [nc, nr] of [[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]] as const) {
          if (!isSaw(nc, nr) || done.has(nr * map.cols + nc)) continue
          done.add(nr * map.cols + nc)
          cells.push([nc, nr])
        }
      }
      const [left, right] = [Math.min(...cells.map(([c]) => c)), Math.max(...cells.map(([c]) => c))]
      const [top, foot] = [Math.min(...cells.map(([, r]) => r)), Math.max(...cells.map(([, r]) => r))]
      const [cols, rows] = [right - left + 1, foot - top + 1]
      saws.push(sawOn(map, left, top, cols, rows, cells.length === cols * rows))
    }
  }
  return saws
}

/** The blade of a box of cells. It comes out of the side with firm ground all along; of two such, the one it lies flatter on, then floor before ceiling before wall. */
function sawOn(map: TileMap, col: number, row: number, cols: number, rows: number, full: boolean): Saw {
  const solid = (c: number, r: number): boolean => isSolid(tileAt(map, c, r))
  const share = (n: number, at: (i: number) => boolean): number => Array.from({ length: n }, (_, i) => at(i)).filter(Boolean).length / n
  const sides: readonly { readonly side: SawSide; readonly firm: number; readonly flat: boolean }[] = [
    { side: 'floor', firm: share(cols, (i) => solid(col + i, row + rows) || isOneWay(tileAt(map, col + i, row + rows))), flat: rows <= cols },
    { side: 'ceiling', firm: share(cols, (i) => solid(col + i, row - 1)), flat: rows <= cols },
    { side: 'left', firm: share(rows, (i) => solid(col - 1, row + i)), flat: cols <= rows },
    { side: 'right', firm: share(rows, (i) => solid(col + cols, row + i)), flat: cols <= rows },
  ]
  const worth = (s: (typeof sides)[number]): number => (s.firm === 1 ? 2 : s.firm) + (s.flat ? 0.5 : 0)
  const best = sides.reduce((a, b) => (worth(b) > worth(a) ? b : a))
  const { side } = best
  const [x, y, w, h] = [col * TILE, row * TILE, cols * TILE, rows * TILE]
  const [long, out] = side === 'floor' || side === 'ceiling' ? [w, h] : [h, w]
  const { r, mid } = sawCircle(long, out)
  const cx = side === 'left' ? x + mid : side === 'right' ? x + w - mid : x + w / 2
  const cy = side === 'floor' ? y + h - mid : side === 'ceiling' ? y + mid : y + h / 2
  let fault: string | null = null
  if (!full) fault = 'its cells are not a full box'
  else if (best.firm < 1) fault = 'no surface runs all along it'
  else if (out > long) fault = 'it stands out further than it is long'
  else if (long > SAW_LONG_TILES * TILE) fault = 'it is longer than three tiles'
  return { side, x, y, w, h, long, out, r, mid, cx, cy, fault }
}

/** True when a box touches the part of a blade that hurts: its circle inside its cells, less the tolerance. Whether it is out is the clock's to say. */
export function sawTouches(saw: Saw, box: { readonly x: number; readonly y: number; readonly w: number; readonly h: number }): boolean {
  // Only what is inside the cells counts: below its surface the circle goes on, but no blade is there.
  const left = Math.max(box.x, saw.x)
  const right = Math.min(box.x + box.w, saw.x + saw.w)
  const top = Math.max(box.y, saw.y)
  const foot = Math.min(box.y + box.h, saw.y + saw.h)
  if (right <= left || foot <= top) return false
  const dx = Math.max(left - saw.cx, 0, saw.cx - right)
  const dy = Math.max(top - saw.cy, 0, saw.cy - foot)
  return Math.hypot(dx, dy) < saw.r - SAW_GRACE_PX
}
