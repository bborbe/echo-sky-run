// A canvas for tests. Node has none, so this one keeps real pixels: enough of one for rectangles, copies and baked
// pictures, which is what the play layer is drawn with. Paths and gradients draw nothing.

/** What lies behind everything: a colour no picture has. */
const BACK = [40, 0, 40] as const
/** A pixel nothing was drawn on. */
export const NOTHING = '#280028'

export class Pixels {
  private w = 0
  private h = 0
  private data = new Float32Array(0)
  /** Rectangles and copies so far. */
  calls = 0
  private dx = 0
  private dy = 0
  private readonly kept: { dx: number; dy: number; alpha: unknown; op: unknown }[] = []
  private readonly own: Record<string, unknown> = {
    fillStyle: '#000000',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    save: (): void => void this.kept.push({ dx: this.dx, dy: this.dy, alpha: this.own.globalAlpha, op: this.own.globalCompositeOperation }),
    restore: (): void => {
      const last = this.kept.pop()
      if (last === undefined) return
      this.dx = last.dx
      this.dy = last.dy
      this.own.globalAlpha = last.alpha
      this.own.globalCompositeOperation = last.op
    },
    translate: (x: number, y: number): void => {
      this.dx += x
      this.dy += y
    },
    clearRect: (x: number, y: number, w: number, h: number): void => {
      for (let j = Math.max(0, y); j < Math.min(this.h, y + h); j++) this.data.fill(0, (j * this.w + Math.max(0, x)) * 4, (j * this.w + Math.min(this.w, x + w)) * 4)
    },
    fillRect: (x: number, y: number, w: number, h: number): void => {
      this.calls++
      const style = String(this.own.fillStyle)
      if (!/^#[0-9a-f]{6}$/i.test(style)) return
      const n = parseInt(style.slice(1), 16)
      for (let py = y; py < y + h; py++) for (let px = x; px < x + w; px++) this.blend(px, py, n >> 16, (n >> 8) & 255, n & 255, Number(this.own.globalAlpha))
    },
    drawImage: (img: { px: Pixels }, ...a: number[]): void => {
      this.calls++
      const from = img.px
      const [sx, sy, sw, sh, x, y, w, h] = a.length === 2 ? [0, 0, from.w, from.h, a[0], a[1], from.w, from.h] : a.length === 4 ? [0, 0, from.w, from.h, ...a] : a
      for (let j = 0; j < h; j++) {
        for (let i = 0; i < w; i++) {
          const [fx, fy] = [Math.floor(sx + (i * sw) / w), Math.floor(sy + (j * sh) / h)]
          if (fx < 0 || fy < 0 || fx >= from.w || fy >= from.h) continue
          const at = (fy * from.w + fx) * 4
          if (from.data[at + 3] > 0) this.blend(x + i, y + j, from.data[at], from.data[at + 1], from.data[at + 2], from.data[at + 3] * Number(this.own.globalAlpha))
        }
      }
    },
    createImageData: (w: number, h: number): unknown => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    getImageData: (x: number, y: number, w: number, h: number): { data: Uint8ClampedArray; width: number; height: number } => {
      const out = new Uint8ClampedArray(w * h * 4)
      for (let j = 0; j < h; j++) {
        for (let i = 0; i < w; i++) {
          const [sx, sy] = [Math.round(x + i), Math.round(y + j)]
          if (sx < 0 || sy < 0 || sx >= this.w || sy >= this.h) continue
          const at = (sy * this.w + sx) * 4
          const to = (j * w + i) * 4
          for (let k = 0; k < 3; k++) out[to + k] = Math.round(this.data[at + k])
          out[to + 3] = Math.round(this.data[at + 3] * 255)
        }
      }
      return { data: out, width: w, height: h }
    },
    putImageData: (img: { data: Uint8ClampedArray; width: number; height: number }, x: number, y: number): void => {
      for (let j = 0; j < img.height; j++) {
        for (let i = 0; i < img.width; i++) {
          if (x + i < 0 || y + j < 0 || x + i >= this.w || y + j >= this.h) continue
          const [to, at] = [((y + j) * this.w + x + i) * 4, (j * img.width + i) * 4]
          for (let k = 0; k < 3; k++) this.data[to + k] = img.data[at + k]
          this.data[to + 3] = img.data[at + 3] / 255
        }
      }
    },
    createLinearGradient: () => ({ addColorStop: (): void => {} }),
    createRadialGradient: () => ({ addColorStop: (): void => {} }),
  }
  /** What a painter is handed. */
  readonly ctx = new Proxy(this.own, { get: (o, k) => (k in o ? o[k as string] : (): void => {}) }) as unknown as CanvasRenderingContext2D

  constructor(w: number, h: number) {
    this.size(w, h)
  }
  size(w: number, h: number): void {
    this.w = w
    this.h = h
    this.data = new Float32Array(w * h * 4)
  }
  get wide(): number { return this.w }
  get high(): number { return this.h }
  private blend(ax: number, ay: number, r: number, g: number, b: number, alpha: number): void {
    const [x, y] = [Math.round(ax + this.dx), Math.round(ay + this.dy)]
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return
    const at = (y * this.w + x) * 4
    const under = this.data[at + 3]
    const atop = this.own.globalCompositeOperation === 'source-atop'
    if (atop && under === 0) return
    const over = atop ? under : alpha + under * (1 - alpha)
    if (over === 0) return
    const mine = atop ? alpha : alpha / over
    ;[r, g, b].forEach((v, i) => (this.data[at + i] = v * mine + this.data[at + i] * (1 - mine)))
    this.data[at + 3] = over
  }
  /** A digest of every pixel's raw value, as 10 hex characters — for a picture regression lock. */
  digest(): string {
    const bytes = new Uint8Array(this.data.buffer, this.data.byteOffset, this.data.byteLength)
    let a = 0x811c9dc5
    let b = 0x9e3779b9
    for (let i = 0; i < bytes.length; i++) {
      a = Math.imul(a ^ bytes[i]!, 0x01000193)
      b = Math.imul(b ^ bytes[bytes.length - 1 - i]!, 0x85ebca6b)
    }
    return (a >>> 0).toString(16).padStart(8, '0') + ((b >>> 0) >>> 24).toString(16).padStart(2, '0')
  }
  /** The colour one sees at a pixel, `#RRGGBB`. */
  at(x: number, y: number): string {
    const i = (y * this.w + x) * 4
    const a = this.data[i + 3]
    return `#${[0, 1, 2].map((k) => Math.round(this.data[i + k] * a + BACK[k] * (1 - a)).toString(16).padStart(2, '0')).join('')}`.toUpperCase()
  }
}

/** Let `document.createElement('canvas')` make such canvases. */
export function installPixelCanvas(): void {
  ;(globalThis as unknown as { document: unknown }).document = {
    createElement: () => {
      const px = new Pixels(1, 1)
      const size = { w: 1, h: 1 }
      return {
        px,
        get width() { return size.w }, set width(v: number) { px.size((size.w = v), size.h) },
        get height() { return size.h }, set height(v: number) { px.size(size.w, (size.h = v)) },
        getContext: () => px.ctx,
      }
    },
  }
}
