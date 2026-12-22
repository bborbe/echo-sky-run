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

export class Pen<Ink extends string> {
  readonly grid: KitGrid
  private readonly index: ReadonlyMap<Ink, number>

  constructor(w: number, h: number, index: ReadonlyMap<Ink, number>) {
    this.grid = { w, h, data: new Uint8Array(w * h) }
    this.index = index
  }

  dot(x: number, y: number, ink: Ink): void {
    const px = Math.round(x)
    const py = Math.round(y)
    if (px < 0 || py < 0 || px >= this.grid.w || py >= this.grid.h) return
    this.grid.data[py * this.grid.w + px] = this.index.get(ink) ?? 0
  }

  rect(x: number, y: number, w: number, h: number, ink: Ink): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.dot(x + i, y + j, ink)
  }

  wipe(x: number, y: number): void {
    if (x < 0 || y < 0 || x >= this.grid.w || y >= this.grid.h) return
    this.grid.data[y * this.grid.w + x] = 0
  }
}
