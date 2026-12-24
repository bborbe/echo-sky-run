// A small letter grid for pictures that are easier to build from parts than to type row by row. The result is a `Mask`:
// one letter a pixel, '.' for nothing.

import { CLEAR, type Mask } from './mask.ts'

export class Sketch {
  readonly w: number
  readonly h: number
  private readonly cells: string[][]

  constructor(w: number, h: number) {
    this.w = w
    this.h = h
    this.cells = Array.from({ length: h }, () => Array.from({ length: w }, () => CLEAR))
  }

  at(x: number, y: number): string {
    return this.cells[y]?.[x] ?? CLEAR
  }

  dot(x: number, y: number, ch: string): this {
    const [px, py] = [Math.round(x), Math.round(y)]
    if (px >= 0 && py >= 0 && px < this.w && py < this.h) this.cells[py][px] = ch
    return this
  }

  rect(x: number, y: number, w: number, h: number, ch: string): this {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.dot(x + i, y + j, ch)
    return this
  }

  /** Every pixel of a box, by what `ink` says for it; null leaves it. */
  area(x0: number, y0: number, x1: number, y1: number, ink: (x: number, y: number) => string | null): this {
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const ch = ink(x, y)
        if (ch !== null) this.dot(x, y, ch)
      }
    }
    return this
  }

  /** Another picture over this one. */
  put(rows: Mask, x: number, y: number): this {
    rows.forEach((row, j) => [...row].forEach((ch, i) => ch !== CLEAR && this.dot(x + i, y + j, ch)))
    return this
  }

  /** One pixel of `ch` round everything that has none yet. */
  outline(ch = 'o'): this {
    const edge: (readonly [number, number])[] = []
    const inked = (x: number, y: number): boolean => this.at(x, y) !== CLEAR && this.at(x, y) !== ch
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (this.at(x, y) === CLEAR && (inked(x - 1, y) || inked(x + 1, y) || inked(x, y - 1) || inked(x, y + 1))) edge.push([x, y])
      }
    }
    for (const [x, y] of edge) this.cells[y][x] = ch
    return this
  }

  get rows(): Mask {
    return this.cells.map((row) => row.join(''))
  }
}
