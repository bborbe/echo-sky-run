// What every art kit's play layer is drawn on: one grid of palette indices for the whole level, baked
// once. A kit owns its inks and its brushwork; the grid, the pen and the hash are the same for all.

/** Index 0 is transparent; every other index names one of the kit's inks. */
export interface KitGrid {
  readonly w: number
  readonly h: number
  readonly data: Uint8Array
}

/** A deterministic hash of two integers in [0, 1): the art varies by place, never by run. */
export function hash(x: number, y: number): number {
  let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}

/**
 * Extra columns baked beside a map, on each side, for a room narrower than the view: the grid is
 * wider than the map by `left + right` columns, and the map sits at `left * TILE`. The room's own
 * pixels are drawn at their own coordinates, so nothing inside it changes.
 */
export interface Pad {
  readonly left: number
  readonly right: number
}

/** No extra columns: the grid is the map's own size and the map sits at the origin. */
export const NO_PAD: Pad = { left: 0, right: 0 }

export class Pen<Ink extends string> {
  readonly grid: KitGrid
  private readonly index: ReadonlyMap<Ink, number>
  /** Where the map's pixel (0, 0) sits in the grid: non-zero only for a padded grid. */
  private readonly originX: number
  private readonly originY: number

  constructor(w: number, h: number, index: ReadonlyMap<Ink, number>, originX = 0, originY = 0) {
    this.grid = { w, h, data: new Uint8Array(w * h) }
    this.index = index
    this.originX = originX
    this.originY = originY
  }

  dot(x: number, y: number, ink: Ink): void {
    const px = Math.round(x) + this.originX
    const py = Math.round(y) + this.originY
    if (px < 0 || py < 0 || px >= this.grid.w || py >= this.grid.h) return
    this.grid.data[py * this.grid.w + px] = this.index.get(ink) ?? 0
  }

  rect(x: number, y: number, w: number, h: number, ink: Ink): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.dot(x + i, y + j, ink)
  }

  wipe(x: number, y: number): void {
    const px = x + this.originX
    const py = y + this.originY
    if (px < 0 || py < 0 || px >= this.grid.w || py >= this.grid.h) return
    this.grid.data[py * this.grid.w + px] = 0
  }
}

/** The map column whose material a column outside the map continues: the edge column on its side. */
export function edgeColOf(col: number, cols: number): number {
  return col < 0 ? 0 : col >= cols ? cols - 1 : col
}
