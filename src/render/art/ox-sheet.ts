// A sheet of pixels for the big pictures of the Stormwright's ox, drawn from ellipses, limbs and polygons in the
// room's own pixels. A part is laid down with a dark line all round it (`close`); light and shade go only where
// that part already is (`on`). Pure: a pixel is an index into `inks`, 0 where there is none.

export class OxSheet {
  w: number
  h: number
  /** The room pixel of the sheet's upper left corner. */
  left: number
  top: number
  px: Uint8Array
  readonly inks: string[] = ['']
  private part: Uint8Array
  private readonly line: number
  /** The box the part being drawn has touched: laying it down looks nowhere else. */
  private x0 = Infinity
  private y0 = Infinity
  private x1 = -1
  private y1 = -1
  /** True to paint only where the part already is. */
  on = false

  constructor(left: number, top: number, w: number, h: number, line: string) {
    this.left = left
    this.top = top
    this.w = w
    this.h = h
    this.px = new Uint8Array(w * h)
    this.part = new Uint8Array(w * h)
    this.line = this.ink(line)
  }

  private ink(hex: string): number {
    const at = this.inks.indexOf(hex)
    if (at > 0) return at
    this.inks.push(hex)
    return this.inks.length - 1
  }

  private set(x: number, y: number, i: number): void {
    const px = x - this.left
    const py = y - this.top
    if (px < 0 || py < 0 || px >= this.w || py >= this.h) return
    const at = py * this.w + px
    if (this.on && this.part[at] === 0) return
    this.part[at] = i
    if (px < this.x0) this.x0 = px
    if (px > this.x1) this.x1 = px
    if (py < this.y0) this.y0 = py
    if (py > this.y1) this.y1 = py
  }

  rect(x: number, y: number, w: number, h: number, hex: string): this {
    const i = this.ink(hex)
    for (let j = 0; j < h; j++) for (let k = 0; k < w; k++) this.set(Math.round(x) + k, Math.round(y) + j, i)
    return this
  }

  disc(cx: number, cy: number, rx: number, ry: number, hex: string): this {
    const i = this.ink(hex)
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      const dy = (y + 0.5 - cy) / ry
      if (dy < -1 || dy > 1) continue
      const half = rx * Math.sqrt(1 - dy * dy)
      for (let x = Math.ceil(cx - half - 0.5); x <= Math.floor(cx + half - 0.5); x++) this.set(x, y, i)
    }
    return this
  }

  /** A polygon through (x, y) pairs. */
  poly(hex: string, ...pts: number[]): this {
    const i = this.ink(hex)
    const n = pts.length / 2
    let y0 = Infinity
    let y1 = -Infinity
    for (let k = 0; k < n; k++) {
      y0 = Math.min(y0, pts[2 * k + 1])
      y1 = Math.max(y1, pts[2 * k + 1])
    }
    for (let py = Math.floor(y0); py <= Math.ceil(y1); py++) {
      const y = py + 0.5
      const cuts: number[] = []
      for (let k = 0; k < n; k++) {
        const j = (k + 1) % n
        const ya = pts[2 * k + 1]
        const yb = pts[2 * j + 1]
        if (ya <= y !== yb <= y) cuts.push(pts[2 * k] + ((y - ya) / (yb - ya)) * (pts[2 * j] - pts[2 * k]))
      }
      cuts.sort((a, b) => a - b)
      for (let c = 0; c + 1 < cuts.length; c += 2) for (let x = Math.ceil(cuts[c] - 0.5); x <= Math.floor(cuts[c + 1] - 0.5); x++) this.set(x, py, i)
    }
    return this
  }

  /** A limb: thick at both ends as said, straight between them. */
  limb(x0: number, y0: number, r0: number, x1: number, y1: number, r1: number, hex: string): this {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)))
    for (let i = 0; i <= n; i++) {
      const t = i / n
      const r = r0 + (r1 - r0) * t
      this.disc(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, r, r, hex)
    }
    return this
  }

  /** Lay the part down on what is there already, with a dark line round it, and begin the next one. */
  close(line = true): this {
    const { w, h, part, px } = this
    if (line) {
      for (let y = Math.max(0, this.y0 - 1); y <= Math.min(h - 1, this.y1 + 1); y++) {
        for (let x = Math.max(0, this.x0 - 1); x <= Math.min(w - 1, this.x1 + 1); x++) {
          const at = y * w + x
          if (part[at] !== 0) continue
          if ((x > 0 && part[at - 1] !== 0) || (x < w - 1 && part[at + 1] !== 0) || (y > 0 && part[at - w] !== 0) || (y < h - 1 && part[at + w] !== 0)) px[at] = this.line
        }
      }
    }
    for (let y = this.y0; y <= this.y1; y++) {
      for (let at = y * w + this.x0; at <= y * w + this.x1; at++) {
        if (part[at] === 0) continue
        px[at] = part[at]
        part[at] = 0
      }
    }
    this.x0 = this.y0 = Infinity
    this.x1 = this.y1 = -1
    this.on = false
    return this
  }

  /** Shrink the sheet to the box its painted pixels touch, keeping every pixel at its room place. */
  crop(): this {
    let x0 = this.w
    let y0 = this.h
    let x1 = -1
    let y1 = -1
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (this.px[y * this.w + x] === 0) continue
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y < y0) y0 = y
        if (y > y1) y1 = y
      }
    }
    if (x1 < 0 || (x0 === 0 && y0 === 0 && x1 === this.w - 1 && y1 === this.h - 1)) return this
    const w = x1 - x0 + 1
    const h = y1 - y0 + 1
    const px = new Uint8Array(w * h)
    for (let y = 0; y < h; y++) px.set(this.px.subarray((y + y0) * this.w + x0, (y + y0) * this.w + x0 + w), y * w)
    this.left += x0
    this.top += y0
    this.w = w
    this.h = h
    this.px = px
    this.part = new Uint8Array(w * h)
    return this
  }

  /** The colour at a room pixel, or null where the sheet is empty. */
  at(x: number, y: number): string | null {
    const px = x - this.left
    const py = y - this.top
    if (px < 0 || py < 0 || px >= this.w || py >= this.h) return null
    return this.inks[this.px[py * this.w + px]] || null
  }
}
