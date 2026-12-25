/**
 * The Clockmaker's ending: five pictures and the credits, drawn at the game's own pixel resolution and
 * view width (398 px at 16:9, 358 at 16:10, 299 at 4:3 — every picture is laid out from the view's
 * centre so nothing is cut off at any of them). The timeline is pure and a unit test; the painter
 * draws one frame for a clock in seconds. The renderer calls it once a frame while the `clockending`
 * screen is up.
 *
 * World 1's `ending` screen (the Clockwork Baron's) is a different screen and stays as it is.
 *
 * The Clockmaker in pictures 1 and 2 is a placeholder: `drawClockmaker` is the one function to
 * replace when his look is accepted.
 */
import { VIEW_H } from './camera.ts'
import { ECHO_KEYS, ghostMask } from './art/fx.ts'
import { FONT, GLYPH_GAP, GLYPH_H, GLYPH_W, textWidth } from './art/font.ts'
import type { Keys, Mask } from './art/mask.ts'
import { INK, SKY } from './art/palette.ts'
import { PIP_KEYS, PIP_SMALL, type PipPose } from './art/pip.ts'
import { GROUND_FILL, GROUND_TOP, TILE_KEYS } from './art/tiles.ts'
import { WORLD5_AREA } from '../levels/map.ts'
import type { MusicTrack } from '../audio/score.ts'

/** The music the ending plays: World 5's own theme, "Loose Springs" — the Clockmaker's world. */
export const CLOCKMAKER_ENDING_MUSIC: MusicTrack = 'world-5'

/** Keys are ignored this long at the start: the player has just been hammering jump for the last stomp. */
export const CLOCKMAKER_ENDING_IGNORE_SKIP_S = 1

/**
 * Picture 1's clock: the tick slows to one last beat, then silence, then the music starts. The times
 * are seconds from the start of the ending.
 */
export const CLOCKMAKER_TICK_S: readonly number[] = [0.05, 0.5, 1.05, 1.75, 2.55]
export const CLOCKMAKER_LAST_TICK_S = 3.15
export const CLOCKMAKER_MUSIC_START_S = 3.6

/** The five pictures, in seconds: 27 s from the last hit to the map again. */
export const CLOCKMAKER_PICTURE_S: readonly number[] = [5, 5, 6, 5, 6]
export const CLOCKMAKER_ENDING_TOTAL_S = CLOCKMAKER_PICTURE_S.reduce((sum, s) => sum + s, 0)

/** The credits, exactly: the title, the author line, the thanks. Nothing else, no roles. */
export const CLOCKMAKER_CREDITS: readonly string[] = ['ECHO SKY RUN', 'A GAME BY BENJAMIN BORBE', 'THANK YOU FOR PLAYING']

/** Where the ending is at `seconds`: which picture (1 to 5), how far into it, and whether it has ended. */
export interface ClockmakerEndingFrame {
  readonly picture: number
  readonly local: number
  readonly done: boolean
}

export function clockmakerEndingAt(seconds: number): ClockmakerEndingFrame {
  const t = Math.max(0, seconds)
  let start = 0
  for (let i = 0; i < CLOCKMAKER_PICTURE_S.length; i++) {
    const dur = CLOCKMAKER_PICTURE_S[i]
    if (t < start + dur) return { picture: i + 1, local: t - start, done: false }
    start += dur
  }
  const last = CLOCKMAKER_PICTURE_S.length
  return { picture: last, local: CLOCKMAKER_PICTURE_S[last - 1], done: true }
}

/** True once the credits have run out: the shell returns to the map by itself. */
export function clockmakerEndingDone(seconds: number): boolean {
  return seconds >= CLOCKMAKER_ENDING_TOTAL_S
}

/** True once a key may skip the ending to the map. */
export function clockmakerEndingSkippable(seconds: number): boolean {
  return seconds >= CLOCKMAKER_ENDING_IGNORE_SKIP_S
}

// ---- colours and a small pixel brush ------------------------------------------------------------

const OUTLINE = INK.outline

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v))
}

function ease(v: number): number {
  const x = clamp01(v)
  return x * x * (3 - 2 * x)
}

function mixHex(a: string, b: string, t: number): string {
  const k = clamp01(t)
  const [ra, ga, ba] = [parseInt(a.slice(1, 3), 16), parseInt(a.slice(3, 5), 16), parseInt(a.slice(5, 7), 16)]
  const [rb, gb, bb] = [parseInt(b.slice(1, 3), 16), parseInt(b.slice(3, 5), 16), parseInt(b.slice(5, 7), 16)]
  const to = (v: number): string => Math.round(v).toString(16).padStart(2, '0')
  return `#${to(ra + (rb - ra) * k)}${to(ga + (gb - ga) * k)}${to(ba + (bb - ba) * k)}`
}

function colourOf(keys: Keys, ch: string): string {
  const ink = keys[ch]
  return ink === undefined ? '#FF00FF' : INK[ink]
}

/** A pixel brush over a 2D context: whole pixels only, rectangles, discs and masks. */
class Brush {
  private clipRect: readonly [number, number, number, number] | null = null
  readonly ctx: CanvasRenderingContext2D
  constructor(ctx: CanvasRenderingContext2D) {
    this.ctx = ctx
  }

  clip(x: number, y: number, w: number, h: number): this {
    this.clipRect = [x, y, x + w, y + h]
    return this
  }

  noclip(): this {
    this.clipRect = null
    return this
  }

  fill(x: number, y: number, w: number, h: number, hex: string, a = 1): void {
    const c = this.ctx
    let x0 = Math.max(0, Math.round(x))
    let y0 = Math.max(0, Math.round(y))
    let x1 = Math.round(x + w)
    let y1 = Math.round(y + h)
    if (this.clipRect !== null) {
      x0 = Math.max(x0, this.clipRect[0])
      y0 = Math.max(y0, this.clipRect[1])
      x1 = Math.min(x1, this.clipRect[2])
      y1 = Math.min(y1, this.clipRect[3])
    }
    if (x1 <= x0 || y1 <= y0) return
    const prev = c.globalAlpha
    if (a < 1) c.globalAlpha = prev * a
    c.fillStyle = hex
    c.fillRect(x0, y0, x1 - x0, y1 - y0)
    if (a < 1) c.globalAlpha = prev
  }

  grad(x: number, y: number, w: number, h: number, stops: readonly (readonly [number, string])[], a = 1): void {
    for (let j = 0; j < h; j++) {
      const t = h <= 1 ? 0 : j / (h - 1)
      let k = 0
      while (k < stops.length - 2 && t > stops[k + 1][0]) k++
      const [t0, c0] = stops[k]
      const [t1, c1] = stops[k + 1]
      this.fill(x, y + j, w, 1, mixHex(c0, c1, (t - t0) / (t1 - t0 || 1)), a)
    }
  }

  disc(cx: number, cy: number, r: number, hex: string, a = 1): void {
    for (let y = Math.floor(cy - r - 1); y <= Math.ceil(cy + r + 1); y++) {
      for (let x = Math.floor(cx - r - 1); x <= Math.ceil(cx + r + 1); x++) {
        const dx = x + 0.5 - cx
        const dy = y + 0.5 - cy
        if (dx * dx + dy * dy <= r * r) this.fill(x, y, 1, 1, hex, a)
      }
    }
  }

  ring(cx: number, cy: number, r: number, t: number, hex: string, a = 1): void {
    for (let y = Math.floor(cy - r - 1); y <= Math.ceil(cy + r + 1); y++) {
      for (let x = Math.floor(cx - r - 1); x <= Math.ceil(cx + r + 1); x++) {
        const dx = x + 0.5 - cx
        const dy = y + 0.5 - cy
        const d = Math.sqrt(dx * dx + dy * dy)
        if (d <= r && d >= r - t) this.fill(x, y, 1, 1, hex, a)
      }
    }
  }

  ellipse(cx: number, cy: number, rx: number, ry: number, hex: string, a = 1): void {
    for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++) {
      for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
        const dx = (x + 0.5 - cx) / rx
        const dy = (y + 0.5 - cy) / ry
        if (dx * dx + dy * dy <= 1) this.fill(x, y, 1, 1, hex, a)
      }
    }
  }

  line(x0: number, y0: number, x1: number, y1: number, hex: string, a = 1, t = 1): void {
    const minX = Math.floor(Math.min(x0, x1) - t - 1)
    const maxX = Math.ceil(Math.max(x0, x1) + t + 1)
    const minY = Math.floor(Math.min(y0, y1) - t - 1)
    const maxY = Math.ceil(Math.max(y0, y1) + t + 1)
    const vx = x1 - x0
    const vy = y1 - y0
    const len2 = vx * vx + vy * vy || 1
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const px = x + 0.5
        const py = y + 0.5
        const u = Math.max(0, Math.min(1, ((px - x0) * vx + (py - y0) * vy) / len2))
        const dx = px - (x0 + u * vx)
        const dy = py - (y0 + u * vy)
        if (dx * dx + dy * dy <= (t / 2) * (t / 2)) this.fill(x, y, 1, 1, hex, a)
      }
    }
  }

  poly(points: readonly (readonly [number, number])[], hex: string, a = 1): void {
    let minY = Infinity
    let maxY = -Infinity
    for (const [, y] of points) {
      minY = Math.min(minY, y)
      maxY = Math.max(maxY, y)
    }
    for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
      const py = y + 0.5
      const xs: number[] = []
      for (let i = 0; i < points.length; i++) {
        const [x1, y1] = points[i]
        const [x2, y2] = points[(i + 1) % points.length]
        if ((y1 <= py && y2 > py) || (y2 <= py && y1 > py)) xs.push(x1 + ((py - y1) / (y2 - y1)) * (x2 - x1))
      }
      xs.sort((m, n) => m - n)
      for (let k = 0; k + 1 < xs.length; k += 2) {
        for (let x = Math.ceil(xs[k] - 0.5); x <= Math.floor(xs[k + 1] - 0.5); x++) this.fill(x, y, 1, 1, hex, a)
      }
    }
  }

  mask(rows: Mask, keys: Keys, x: number, y: number): void {
    for (let j = 0; j < rows.length; j++) {
      const row = rows[j]
      for (let i = 0; i < row.length; i++) {
        const ch = row[i]
        if (ch === '.' || ch === ' ') continue
        this.fill(x + i, y + j, 1, 1, colourOf(keys, ch))
      }
    }
  }
}

// ---- baked layers and sprites -------------------------------------------------------------------

const layerCache = new Map<string, HTMLCanvasElement>()
const spriteCache = new Map<string, HTMLCanvasElement>()

function newCanvas(w: number, h: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(w))
  canvas.height = Math.max(1, Math.round(h))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('no 2d context')
  ctx.imageSmoothingEnabled = false
  return { canvas, ctx }
}

/** A full-view picture layer, baked once per view width and drawn with one blit a frame. */
function layer(key: string, viewW: number, paint: (b: Brush) => void): HTMLCanvasElement {
  const id = `${key}|${viewW}`
  let img = layerCache.get(id)
  if (img === undefined) {
    const made = newCanvas(viewW, VIEW_H)
    paint(new Brush(made.ctx))
    img = made.canvas
    layerCache.set(id, img)
  }
  return img
}

/** A small sprite canvas, baked once. */
function sprite(key: string, w: number, h: number, paint: (b: Brush) => void): HTMLCanvasElement {
  let img = spriteCache.get(key)
  if (img === undefined) {
    const made = newCanvas(w, h)
    paint(new Brush(made.ctx))
    img = made.canvas
    spriteCache.set(key, img)
  }
  return img
}

function pipSprite(pose: PipPose, index: number): HTMLCanvasElement {
  const frames = PIP_SMALL[pose]
  const frame = frames[Math.min(index, frames.length - 1)]
  return sprite(`pip-${pose}-${index}`, frame[0].length, frame.length, (b) => b.mask(frame, PIP_KEYS, 0, 0))
}

/** The glass ghost of a Pip frame: the same 16x16 sprite with the same 1 px outline (no extra border). */
function ghostFrame(index: number): Mask {
  const g = ghostMask(PIP_SMALL.run[index % PIP_SMALL.run.length])
  return g.slice(1, -1).map((row) => row.slice(1, -1))
}

function ghostSprite(index: number): HTMLCanvasElement {
  const frame = ghostFrame(index)
  return sprite(`ghost-${index}`, frame[0].length, frame.length, (b) => b.mask(frame, ECHO_KEYS, 0, 0))
}

/** Paint one line of pixel-font text onto a brush at (dx, dy), one `#` per glyph pixel block. */
function paintGlyphs(b: Brush, text: string, scale: number, dx: number, dy: number, colour: string): void {
  let cx = dx
  for (const ch of text) {
    const g = FONT[ch]
    if (g !== undefined) {
      for (let j = 0; j < GLYPH_H; j++) {
        for (let i = 0; i < GLYPH_W; i++) {
          if (g[j][i] === '#') b.fill(cx + i * scale, dy + j * scale, scale, scale, colour)
        }
      }
    }
    cx += (GLYPH_W + GLYPH_GAP) * scale
  }
}

/** A line of pixel text baked once: `#` ink in the given colour, with an optional 1 px shadow. */
function textSprite(text: string, hex: string, scale = 1, shadow: string | null = null): HTMLCanvasElement {
  const w = textWidth(text) * scale + (shadow === null ? 0 : scale)
  const h = GLYPH_H * scale + (shadow === null ? 0 : scale)
  return sprite(`text|${text}|${hex}|${scale}|${shadow ?? ''}`, w, h, (b) => {
    if (shadow !== null) paintGlyphs(b, text, scale, scale, scale, shadow)
    paintGlyphs(b, text, scale, 0, 0, hex)
  })
}

/** Draw a baked text line centred on `cx`, top edge `y`, with its 1 px shadow when one is given. */
function drawText(ctx: CanvasRenderingContext2D, text: string, cx: number, y: number, hex: string, scale = 1, shadow: string | null = null, a = 1): void {
  const img = textSprite(text, hex, scale, shadow)
  const w = textWidth(text) * scale
  const prev = ctx.globalAlpha
  if (a < 1) ctx.globalAlpha = prev * a
  ctx.drawImage(img, Math.round(cx - w / 2), Math.round(y))
  if (a < 1) ctx.globalAlpha = prev
}

function drawAt(ctx: CanvasRenderingContext2D, img: HTMLCanvasElement, x: number, y: number, a = 1): void {
  const prev = ctx.globalAlpha
  if (a < 1) ctx.globalAlpha = prev * a
  ctx.drawImage(img, Math.round(x), Math.round(y))
  if (a < 1) ctx.globalAlpha = prev
}

// ---- shared picture parts -----------------------------------------------------------------------

function cloud(b: Brush, cx: number, cy: number, r: number, shade = '#A8B4C4', a = 1): void {
  const white = SKY.cloud
  b.ellipse(cx - r * 0.9, cy + r * 0.2, r * 0.9, r * 0.55, white, a)
  b.ellipse(cx + r * 0.8, cy + r * 0.25, r * 0.85, r * 0.5, white, a)
  b.ellipse(cx, cy - r * 0.15, r * 1.05, r * 0.7, white, a)
  b.ellipse(cx - r * 0.2, cy + r * 0.45, r * 1.25, r * 0.32, shade, a * 0.75)
}

function floorTiles(b: Brush, viewW: number, top: number, rows = 2): void {
  for (let c = 0; c * 16 < viewW; c++) {
    b.mask(GROUND_TOP, TILE_KEYS, c * 16, top)
    for (let r = 1; r < rows; r++) b.mask(GROUND_FILL[(c + r) % 2], TILE_KEYS, c * 16, top + r * 16)
  }
}

function gear(b: Brush, cx: number, cy: number, r: number, hex: string, hub: string): void {
  b.disc(cx, cy, r, hex)
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2
    b.fill(Math.round(cx + Math.cos(a) * (r + 2.5) - 2.5), Math.round(cy + Math.sin(a) * (r + 2.5) - 2.5), 5, 5, hex)
  }
  b.disc(cx, cy, r * 0.55, hub)
  b.disc(cx, cy, r * 0.22, hex)
}

/**
 * The finished mark: a gold seal with a tick and two red ribbon tails, 16x18 from (x, y). The same
 * mark sits by the map's title and on the finished level's tile, and in picture 5.
 */
export function drawFinishedMark(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  const b = new Brush(ctx)
  b.poly([[x + 3, y + 9], [x + 7, y + 9], [x + 5, y + 18], [x + 1, y + 18]], '#C8402A')
  b.poly([[x + 9, y + 9], [x + 13, y + 9], [x + 15, y + 18], [x + 11, y + 18]], '#A02E20')
  b.line(x + 4.5, y + 12, x + 4.5, y + 17, '#FFE3A2', 0.8, 1)
  b.disc(x + 8, y + 7, 8, '#8E6A12')
  b.disc(x + 8, y + 7, 7, '#FFD873')
  b.ring(x + 8, y + 7, 7, 1, '#FFF0B0')
  b.disc(x + 8, y + 7, 4.5, '#FFF7E2')
  for (const [dx, dy] of [[-2, 0], [-1, 1], [0, 2], [1, 1], [2, 0], [3, -1], [4, -2]]) b.fill(x + 8 + dx, y + 7 + dy, 1, 1, '#2F5E33')
}

/**
 * The Clockmaker as drawn in pictures 1 and 2: tall dark coat, chest dial, hooded head with a brass
 * crown, the wind-up key on his back. `x` is his middle, `feetY` his feet. A PLACEHOLDER: replace
 * this one function when his look is accepted.
 */
export function drawClockmaker(ctx: CanvasRenderingContext2D, x: number, feetY: number, look: { readonly handsBack?: boolean; readonly dialLit?: boolean } = {}): void {
  const b = new Brush(ctx)
  const y = feetY
  const { handsBack = false, dialLit = true } = look
  b.ellipse(x, y + 1, 22, 4, '#0E0A1C', 0.55)
  b.poly([[x - 15, y - 78], [x + 15, y - 78], [x + 19, y], [x - 19, y]], '#2B2858')
  b.poly([[x - 15, y - 78], [x - 11, y - 78], [x - 15, y], [x - 19, y]], '#4A4580')
  b.line(x - 19, y, x + 19, y, '#1A1330', 1, 2)
  for (const by of [y - 30, y - 22, y - 14]) b.disc(x + 2, by, 1.6, '#D4A52A')
  if (handsBack) {
    b.poly([[x + 14, y - 74], [x + 19, y - 72], [x + 21, y - 40], [x + 16, y - 40]], '#3A3560')
    b.disc(x + 19, y - 37, 3.2, '#D4A52A')
    b.disc(x + 19, y - 37, 1.4, '#8E6A12')
  } else {
    for (const s of [-1, 1]) {
      b.fill(x + s * 19 - 2.5, y - 74, 5, 46, '#2B2858')
      b.disc(x + s * 19, y - 27, 3.4, '#D4A52A')
      b.disc(x + s * 19, y - 27, 1.5, '#8E6A12')
    }
  }
  b.fill(x - 18, y - 36, 36, 3, '#8E6A12')
  b.disc(x, y - 56, 12, '#8E6A12')
  b.disc(x, y - 56, 11, '#D4A52A')
  b.disc(x, y - 56, 8.6, dialLit ? '#FFF3E2' : '#1E1A40')
  if (dialLit) {
    b.ring(x, y - 56, 8.6, 1, '#2A1E14', 0.5)
    b.line(x, y - 56, x, y - 62, '#2A1E14', 1, 2)
    b.line(x, y - 56, x + 4, y - 58, '#2A1E14', 1, 2)
    b.disc(x, y - 56, 1.6, '#D4A52A')
  } else {
    b.line(x, y - 56, x, y - 61, '#6A5F86', 1, 1.5)
    b.line(x, y - 56, x + 3, y - 57, '#6A5F86', 1, 1.5)
    b.disc(x, y - 56, 1.4, '#6A5F86')
  }
  b.disc(x, y - 92, 12, '#1A1330')
  b.disc(x, y - 92, 11, '#2B2858')
  b.disc(x, y - 89, 7.5, '#3A3560')
  b.fill(x - 5, y - 93, 3, 3, '#8E8AC0')
  b.fill(x + 2, y - 93, 3, 3, '#8E8AC0')
  b.fill(x - 3, y - 84, 6, 1, '#1A1330')
  b.poly([[x - 10, y - 101], [x + 10, y - 101], [x + 10, y - 114], [x + 5, y - 106], [x, y - 116], [x - 5, y - 106], [x - 10, y - 114]], '#FFE07A')
  b.fill(x - 10, y - 102, 20, 2, '#D4A52A')
  b.line(x - 10, y - 101, x + 10, y - 101, '#8E6A12', 1, 1)
  b.ring(x + 27, y - 66, 5, 2.5, '#8E6A12')
  b.fill(x + 18, y - 68, 10, 3, '#8E6A12')
}

function hammer(b: Brush, x: number, y: number): void {
  b.fill(x, y, 17, 13, OUTLINE)
  b.fill(x + 1, y + 1, 15, 11, '#6B7A90')
  b.fill(x + 2, y + 2, 13, 3, '#AEB8C4')
  b.fill(x + 1, y + 9, 15, 3, '#3F4A5C')
  b.fill(x + 17, y + 4, 27, 5, OUTLINE)
  b.fill(x + 17, y + 5, 26, 3, '#D08E58')
  b.fill(x + 18, y + 5, 24, 1, '#EFC38C')
  b.fill(x + 41, y + 3, 3, 7, '#8E6A12')
}

function parcel(b: Brush, x: number, y: number): void {
  b.fill(x, y, 20, 16, OUTLINE)
  b.fill(x + 1, y + 1, 18, 14, '#B5562E')
  b.fill(x + 1, y + 1, 18, 3, '#CC8A55')
  b.fill(x + 9, y + 1, 2, 14, '#FFF3E2')
  b.fill(x + 1, y + 7, 18, 2, '#FFF3E2')
  b.ring(x + 6, y - 1, 3, 1.5, '#FFF3E2')
  b.ring(x + 14, y - 1, 3, 1.5, '#FFF3E2')
}

function tinBird(b: Brush, x: number, y: number, wing: 'up' | 'down'): void {
  b.ellipse(x + 6, y + 5, 6.5, 3.5, OUTLINE)
  b.ellipse(x + 6, y + 5, 5.5, 2.6, '#AEB8C4')
  b.fill(x + 4, y + 3, 4, 1, '#E6EDF4')
  b.disc(x + 2, y + 3, 2.6, OUTLINE)
  b.disc(x + 2, y + 3, 1.9, '#AEB8C4')
  b.fill(x - 1, y + 3, 2, 2, '#FFB021')
  b.fill(x + 1, y + 2, 1, 1, OUTLINE)
  b.fill(x + 11, y + 4, 3, 2, '#6B7A90')
  if (wing === 'up') {
    b.poly([[x + 4, y + 3], [x + 9, y + 3], [x + 6, y - 3]], OUTLINE)
    b.poly([[x + 5, y + 3], [x + 8, y + 3], [x + 6, y - 1]], '#6B7A90')
  } else {
    b.poly([[x + 3, y + 4], [x + 10, y + 4], [x + 8, y + 9]], OUTLINE)
    b.poly([[x + 4, y + 5], [x + 9, y + 5], [x + 8, y + 8]], '#6B7A90')
  }
}

/** The open key lying flat: bow at (x, y), shaft to the right, bit teeth downward. */
function keyFlat(b: Brush, x: number, y: number): void {
  b.ellipse(x + 20, y + 3, 36, 15, '#FFE07A', 0.26)
  b.ellipse(x + 20, y + 3, 25, 9, '#FFE07A', 0.24)
  b.ring(x, y, 11.5, 2.5, '#8E6A12')
  b.ring(x, y, 9.6, 3.6, '#FFE07A')
  b.ring(x, y, 9.6, 1.1, '#FFF3E2')
  b.fill(x + 9, y - 3, 27, 7, '#8E6A12')
  b.fill(x + 10, y - 2, 25, 5, '#FFE07A')
  b.fill(x + 11, y - 2, 23, 1, '#FFF3E2')
  for (const [tx, tw, th] of [[23, 5, 9], [30, 5, 7]]) {
    b.fill(x + tx - 1, y + 2, tw + 2, th + 2, '#8E6A12')
    b.fill(x + tx, y + 3, tw, th, '#FFE07A')
    b.fill(x + tx, y + 3, 1, th, '#FFF3E2')
  }
}

/** The key standing upright: bow at the top (cx, top), bit at the bottom (foot). */
function keyUpright(b: Brush, cx: number, top: number, foot: number, glow = 1): void {
  b.ellipse(cx + 2, (top + foot) / 2 + 4, 19, (foot - top) / 2 + 2, '#FFD35A', 0.3 * glow)
  b.ellipse(cx + 2, (top + foot) / 2 + 6, 11, (foot - top) / 2 - 2, '#FFE07A', 0.22 * glow)
  b.ring(cx, top + 11, 11.5, 2.5, '#8E6A12')
  b.ring(cx, top + 11, 9.6, 3.6, '#FFE07A')
  b.ring(cx, top + 11, 9.6, 1.1, '#FFF3E2')
  b.fill(cx - 3, top + 21, 7, foot - top - 21, '#8E6A12')
  b.fill(cx - 2, top + 22, 5, foot - top - 22, '#FFE07A')
  b.fill(cx - 2, top + 22, 1, foot - top - 22, '#FFF3E2')
  b.fill(cx + 2, foot - 22, 12, 8, '#8E6A12')
  b.fill(cx + 3, foot - 21, 10, 6, '#FFE07A')
  b.fill(cx + 3, foot - 21, 10, 1, '#FFF3E2')
  b.fill(cx + 2, foot - 13, 9, 7, '#8E6A12')
  b.fill(cx + 3, foot - 12, 7, 5, '#FFE07A')
  b.fill(cx + 3, foot - 12, 7, 1, '#FFF3E2')
}

// ---- picture 1: The key turns -------------------------------------------------------------------

const CLOCK_R = 52
const CLOCK_Y = 84

/** Picture 1's layout: the sketch's spacing at 16:9, pulled in at 4:3 so nothing is cut off at the edges. */
function pic1Geom(viewW: number): { readonly cx: number; readonly clockX: number; readonly makerX: number; readonly keyX: number; readonly gearX: number } {
  const cx = Math.round(viewW / 2)
  const k = clamp01((viewW - 299) / 99)
  return {
    cx,
    clockX: Math.round(cx - (76 + 15 * k)),
    makerX: Math.round(cx + (84 + 35 * k)),
    keyX: Math.round(cx - (12 + 3 * k)),
    gearX: Math.round(cx + (80 + 30 * k)),
  }
}

/** Picture 1's hammer box: 44 wide (head 17, handle 27), hung still above the floor to the Clockmaker's right. */
export function picture1Hammer(viewW: number): { readonly x0: number; readonly x1: number; readonly gearX: number } {
  const { makerX, gearX } = pic1Geom(viewW)
  const k = clamp01((viewW - 299) / 99)
  const x0 = makerX + Math.round(14 + 6 * k)
  return { x0, x1: x0 + 44, gearX }
}

function bakePicture1(viewW: number): HTMLCanvasElement {
  return layer('p1', viewW, (b) => {
    const { cx, clockX, makerX, keyX, gearX } = pic1Geom(viewW)
    const clockY = CLOCK_Y
    b.grad(0, 0, viewW, 204, [[0, '#15112A'], [0.55, '#241B40'], [1, '#30224A']])
    gear(b, gearX, 46, 22, '#2A2148', '#1B1535')
    gear(b, Math.round(cx - 135), 132, 16, '#2A2148', '#1B1535')
    gear(b, Math.round(cx - 3), 30, 12, '#2A2148', '#1B1535')
    floorTiles(b, viewW, 204, 2)

    // the big clock face: rim, a dark dial with all four quarters out, dividers, ticks, hub
    b.disc(clockX + 3, clockY + 4, CLOCK_R + 1, '#0E0A1C', 0.5)
    b.disc(clockX, clockY, CLOCK_R, '#8E6A12')
    b.disc(clockX, clockY, CLOCK_R - 2, '#D4A52A')
    b.ring(clockX, clockY, CLOCK_R - 1, 1.5, '#FFE07A')
    b.disc(clockX, clockY, 46, '#2B2858')
    b.line(clockX - 45, clockY, clockX + 45, clockY, '#2A1E14', 0.9, 1.4)
    b.line(clockX, clockY - 45, clockX, clockY + 45, '#2A1E14', 0.9, 1.4)
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2
      const dx = Math.sin(a)
      const dy = -Math.cos(a)
      b.line(clockX + dx * 37, clockY + dy * 37, clockX + dx * 43.5, clockY + dy * 43.5, '#8A84C4', 1, k % 3 === 0 ? 2.4 : 1.5)
    }
    b.disc(clockX, clockY, 4.5, '#D4A52A')
    b.disc(clockX, clockY, 2.5, '#2A1E14')

    // the open key on the floor
    keyFlat(b, keyX, 194)

    // the Clockmaker, run down, still (placeholder look)
    drawClockmaker(b.ctx, makerX, 204, { dialLit: false })

    // hammer, cart, parcel and tin birds hang still
    hammer(b, picture1Hammer(viewW).x0, 52)
    parcel(b, makerX - 66, 54)
    tinBird(b, makerX - 68, 24, 'up')
    tinBird(b, makerX - 42, 30, 'down')
    // the cart stands on the floor beside the Clockmaker, stopped
    const kx = makerX + 24
    const ky = 178
    b.fill(kx, ky, 36, 16, OUTLINE)
    b.fill(kx + 1, ky + 1, 34, 14, '#D08E58')
    b.fill(kx + 1, ky + 1, 34, 3, '#EFC38C')
    b.fill(kx + 1, ky + 11, 34, 4, '#96603A')
    b.fill(kx + 8, ky - 7, 20, 8, OUTLINE)
    b.fill(kx + 9, ky - 6, 18, 7, '#7A8AA0')
    b.disc(kx + 14, ky - 3, 4, '#D4A52A')
    b.disc(kx + 14, ky - 3, 1.5, '#8E6A12')
    b.disc(kx + 23, ky - 2, 4, '#FFE07A')
    b.disc(kx + 23, ky - 2, 1.5, '#8E6A12')
    for (const wx of [kx + 9, kx + 27]) {
      b.disc(wx, ky + 19, 7, OUTLINE)
      b.disc(wx, ky + 19, 6, '#3F4A5C')
      b.disc(wx, ky + 19, 2.5, '#D4A52A')
    }
  })
}

function drawPicture1(ctx: CanvasRenderingContext2D, viewW: number, t: number): void {
  const { clockX, keyX } = pic1Geom(viewW)
  const clockY = CLOCK_Y
  const pipX = keyX + 18
  ctx.drawImage(bakePicture1(viewW), 0, 0)
  const b = new Brush(ctx)

  // the last lit quarter goes out: lit falls from 1 to 0 between 0.35 s and 2.25 s
  const lit = 1 - ease(clamp01((t - 0.35) / 1.9))
  if (lit > 0.004) {
    b.clip(clockX - 46, clockY - 46, 46, 46)
    b.disc(clockX, clockY, 45.5, mixHex('#2B2858', '#FFD35A', lit))
    b.disc(clockX - 20, clockY - 20, 26, '#FFE07A', 0.7 * lit)
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2
      const dx = Math.sin(a)
      const dy = -Math.cos(a)
      if (clockX + dx * 41 < clockX && clockY + dy * 41 < clockY) {
        b.line(clockX + dx * 37, clockY + dy * 37, clockX + dx * 43.5, clockY + dy * 43.5, '#2A1E14', lit, k % 3 === 0 ? 2.4 : 1.5)
      }
    }
    b.noclip()
  }
  // dark flecks creep into the last quarter as it dims, and three sparks leave its rim
  const dim = 1 - lit
  if (dim > 0.05) {
    b.fill(clockX - 38, clockY - 8, 6, 4, '#2B2858', 0.75 * dim)
    b.fill(clockX - 10, clockY - 40, 5, 5, '#2B2858', 0.75 * dim)
  }
  if (t > 0.5 && t < 2.6) {
    const k = clamp01((t - 0.5) / 2.1)
    for (const [sx, sy, ox, oy] of [[clockX - 44, clockY - 46, -8, -6], [clockX - 30, clockY - 56, 2, -9], [clockX - 56, clockY - 30, -8, 4]]) {
      b.fill(sx + ox * k, sy + oy * k, 2, 2, '#FFE07A', 0.85 * (1 - k))
    }
  }
  // the hands, stopped at the last beat (both at twelve), shown while the quarter is lit
  b.line(clockX, clockY, clockX, clockY - 36, '#2A1E14', lit, 3)
  b.line(clockX, clockY, clockX, clockY - 24, '#2A1E14', lit, 4.5)
  b.disc(clockX, clockY, 4.5, '#D4A52A')

  // Pip's stomp: a flash and a burst beside him, clear of his body
  if (t < 0.7) {
    const a = 1 - clamp01((t - 0.15) / 0.55)
    b.ellipse(pipX - 8, 192, 3, 1.2, '#FFFFFF', 0.8 * a)
    b.ellipse(pipX + 24, 192, 3, 1.2, '#FFFFFF', 0.8 * a)
    for (const [x0, y0, x1, y1] of [[pipX - 9, 185, pipX - 17, 182], [pipX + 25, 185, pipX + 33, 182], [pipX - 10, 190, pipX - 18, 193], [pipX + 26, 190, pipX + 34, 193]]) {
      b.line(x0, y0, x1, y1, '#FFF3E2', 0.95 * a, 1.6)
    }
    b.disc(pipX - 22, 180, 1.8, '#FFF3E2', 0.85 * a)
    b.disc(pipX + 39, 185, 1.8, '#FFF3E2', 0.85 * a)
  }
  // Pip stands on the key's shaft, whole: the last bit of the fall the first fifth of a second, then upright
  b.ellipse(pipX + 8, 191, 7, 1.3, '#8E6A12', 0.55)
  if (t < 0.2) drawAt(ctx, pipSprite('fall', 0), pipX, 192 - 16 - Math.round((0.2 - t) * 16))
  else drawAt(ctx, pipSprite('idle', 0), pipX, 192 - 16)
}

// ---- picture 2: The case opens ------------------------------------------------------------------

interface CaseGeom {
  readonly cx: number
  readonly caseX: number
  readonly caseW: number
  readonly ox: number
  readonly oy: number
  readonly ow: number
  readonly oh: number
  readonly hingeX: number
  readonly makerX: number
  readonly keyX: number
}

function caseGeom(viewW: number): CaseGeom {
  const cx = Math.round(viewW / 2)
  const caseW = 76
  const caseX = cx - 135
  return { cx, caseX, caseW, ox: caseX + 8, oy: 92, ow: 60, oh: 92, hingeX: caseX + caseW, makerX: cx, keyX: cx + 72 }
}

function bakePicture2(viewW: number): HTMLCanvasElement {
  const g = caseGeom(viewW)
  return layer('p2', viewW, (b) => {
    b.grad(0, 0, viewW, 190, [[0, '#161128'], [0.6, '#241B40'], [1, '#2E2148']])
    floorTiles(b, viewW, 190, 3)

    // the clock case, standing on the floor, its door shut for now
    b.ellipse(g.caseX + g.caseW / 2, 192, 46, 5, '#0E0A1C', 0.55)
    b.poly([[g.caseX, 46], [g.caseX + 8, 28], [g.caseX + g.caseW / 2, 16], [g.caseX + g.caseW - 8, 28], [g.caseX + g.caseW, 46]], '#4A4580')
    b.line(g.caseX + 8, 28, g.caseX + g.caseW / 2, 16, '#FFE07A', 1, 2)
    b.line(g.caseX + g.caseW / 2, 16, g.caseX + g.caseW - 8, 28, '#D4A52A', 1, 2)
    b.disc(g.caseX + g.caseW / 2, 20, 5, '#D4A52A')
    b.disc(g.caseX + g.caseW / 2, 20, 3, '#FFE07A')
    b.fill(g.caseX, 44, g.caseW, 146, '#2B2858')
    b.fill(g.caseX, 44, g.caseW, 3, '#D4A52A')
    b.fill(g.caseX, 187, g.caseW, 3, '#8E6A12')
    b.fill(g.caseX, 44, 3, 146, '#FFE07A')
    b.fill(g.caseX + g.caseW - 3, 44, 3, 146, '#8E6A12')
    b.fill(g.caseX + 6, 46, 2, 142, '#4A4580')
    // the dead dial at the top of the case
    const dx = g.caseX + g.caseW / 2
    b.disc(dx, 68, 16, '#8E6A12')
    b.disc(dx, 68, 15, '#D4A52A')
    b.disc(dx, 68, 12, '#1E1A40')
    b.line(dx, 68, dx, 59, '#6A5F86', 1, 2)
    b.line(dx, 68, dx + 6, 70, '#6A5F86', 1, 2)
    b.disc(dx, 68, 1.6, '#6A5F86')
    // feet
    b.fill(g.caseX + 4, 190, 10, 4, '#1A1330')
    b.fill(g.caseX + g.caseW - 14, 190, 10, 4, '#1A1330')
    // the doorway, shut: a dark panel with a brass border
    b.fill(g.ox, g.oy, g.ow, g.oh, '#1E1A40')
    b.fill(g.ox, g.oy, g.ow, 2, '#1A1430')
    b.fill(g.ox, g.oy + g.oh - 2, g.ow, 2, '#1A1430')
    b.fill(g.ox, g.oy, 2, g.oh, '#1A1430')
    b.fill(g.ox + g.ow - 2, g.oy, 2, g.oh, '#1A1430')
    b.line(g.ox + 6, g.oy + 6, g.ox + g.ow - 6, g.oy + g.oh - 6, '#2B2858', 1, 1)

    // the Clockmaker, hands folded back, his chest dial dark (placeholder look)
    drawClockmaker(b.ctx, g.makerX, 190, { handsBack: true, dialLit: false })
  })
}

function drawPicture2(ctx: CanvasRenderingContext2D, viewW: number, t: number): void {
  const g = caseGeom(viewW)
  ctx.drawImage(bakePicture2(viewW), 0, 0)
  const b = new Brush(ctx)

  // the door swings open onto a dawn sky over the islands
  const e = ease(clamp01(t / 1.2))
  if (e > 0.01) {
    const rx = g.ox + g.ow * (1 - e)
    b.clip(rx, g.oy, g.ox + g.ow - rx, g.oh)
    b.grad(g.ox, g.oy, g.ow, g.oh, [[0, '#3E5F9E'], [0.4, '#A87A9A'], [0.68, '#F2A65A'], [0.86, '#FFD98C'], [1, '#FFE3A2']])
    b.disc(g.ox + 32, 158, 20, '#FFE8C2', 0.55)
    b.disc(g.ox + 32, 158, 11, '#FFF4D2')
    b.fill(g.ox, 164, g.ow, 20, '#D98A6A')
    b.ellipse(g.ox + 10, 164, 15, 8, '#8A6E9E')
    b.ellipse(g.ox + 46, 164, 17, 7, '#7A5E90')
    b.ellipse(g.ox + 26, 166, 22, 5, '#5E4A7A')
    b.fill(g.ox + 29, 166, 6, 1, '#FFE3A2', 0.9)
    b.fill(g.ox + 28, 170, 8, 1, '#FFE3A2', 0.8)
    b.fill(g.ox + 30, 174, 4, 1, '#FFE3A2', 0.7)
    b.noclip()
  }
  if (e > 0.02) {
    // the door leaf, hinged on the right of the case and swung out to the right
    const hx = g.hingeX
    const ftx = hx + 32 * e
    const fty = 96 - 10 * e
    const fby = 186 - 8 * e
    b.poly([[hx, 96], [ftx, fty], [ftx, fby], [hx, 186]], '#3B2F66')
    b.poly([[hx + 4 * e, 102], [hx + 27 * e, fty + 8], [hx + 27 * e, fby - 8], [hx + 4 * e, 178]], '#2B2858')
    b.line(hx, 96, ftx, fty, '#FFE07A', 1, 2)
    b.line(ftx, fty, ftx, fby, '#D4A52A', 1, 2)
    b.line(hx, 186, ftx, fby, '#8E6A12', 1, 2)
    b.disc(hx + 25 * e, 138, 2.4, '#FFE07A')
  }

  // light spreads across the floor from the open case
  const s = ease(clamp01((t - 0.5) / 2.4))
  if (s > 0.01) {
    const right = g.ox + g.ow + s * (viewW - g.ox - g.ow)
    b.poly([[g.ox, 190], [g.ox + g.ow, 190], [right, 224], [g.ox + g.ow + 34 * s, 224]], '#FFE3A2', 0.36)
    b.ellipse(g.ox + g.ow + 4, 202, 78 * s, 9, '#FFE9B8', 0.35)
    b.ellipse(g.ox + g.ow + 158, 212, 80 * s, 10, '#FFE9B8', 0.22)
  }
  // a few stars twinkle
  for (const [fx, fy] of [[0.7, 0.08], [0.86, 0.2], [0.93, 0.07], [0.6, 0.05], [0.97, 0.27]]) {
    const a = 0.55 + 0.35 * Math.sin(t * 2 + fx * 20)
    b.fill(Math.round(viewW * fx), Math.round(190 * fy), 2, 2, '#C8C0E8', a)
  }

  // the key falls and stands upright in the grass
  const fall = clamp01((t - 0.7) / 1.1)
  const drop = fall < 1 ? Math.round(-(1 - fall) * (1 - fall) * 70) : 0
  const top = 128 + drop
  const foot = 198 + drop
  b.ellipse(g.keyX, 196, 24, 5, '#FFE9B8', 0.55 * ease(clamp01((t - 1.6) / 0.6)))
  if (fall < 1) {
    for (let i = 0; i < 3; i++) b.fill(g.keyX - 1, 128 + drop - 14 - i * 7, 2, 2, '#FFE07A', 0.55 - i * 0.12)
  }
  keyUpright(b, g.keyX, top, foot, ease(clamp01((t - 1.7) / 0.6)))
  // grass blades over its foot
  for (const [gx, gy, gh] of [[g.keyX - 8, 198, 4], [g.keyX - 4, 199, 3], [g.keyX + 5, 198, 5], [g.keyX + 9, 199, 3], [g.keyX - 11, 199, 3], [g.keyX + 12, 199, 2]]) {
    b.line(gx, gy, gx + (gx < g.keyX ? -1 : 1), gy - gh, '#8FCB76', 0.95, 1.4)
  }
  b.fill(g.keyX - 12, 198, 26, 2, '#4F9A4E', 0.8)
  // a small glint on the key once it stands
  if (t > 2.2) {
    const a = 0.4 + 0.5 * Math.abs(Math.sin((t - 2.2) * 3))
    b.fill(g.keyX - 6, 140, 2, 2, '#FFF3E2', a)
    b.fill(g.keyX + 9, 172, 2, 2, '#FFF3E2', a * 0.8)
  }
}

// ---- the five worlds as islands -----------------------------------------------------------------

const WORLDS = [
  { name: 'MEADOW', glow: '#8FCB76', cloth: '#4F9A4E', clothLit: '#8FCB76' },
  { name: 'HARBOUR', glow: '#6FD0CC', cloth: '#3BA3B2', clothLit: '#C6F3E6' },
  { name: 'PRISM', glow: '#BFA9F8', cloth: '#6E57BE', clothLit: '#BFA9F8' },
  { name: 'TEMPEST', glow: '#7CA6AC', cloth: '#456E7E', clothLit: '#7CA6AC' },
  { name: 'CROWN', glow: '#FFD873', cloth: '#D79B35', clothLit: '#FFE07A' },
] as const

const ISLAND_COLS = [
  { lip: '#2F5E33', face: '#4F9A4E', faceLit: '#8FCB76', body: '#5E4436', bodyShade: '#46322A', rim: '#7A5A48' },
  { lip: '#3BA3B2', face: '#6FD0CC', faceLit: '#C6F3E6', body: '#96603A', bodyShade: '#6B4224', rim: '#D08E58' },
  { lip: '#31508A', face: '#1D2458', faceLit: '#8A7AC8', body: '#171A45', bodyShade: '#100F30', rim: '#463C86' },
  { lip: '#557E90', face: '#2C4B62', faceLit: '#7CA6AC', body: '#1B3042', bodyShade: '#14273A', rim: '#3B5F74' },
  { lip: '#FFE07A', face: '#D79B35', faceLit: '#FFE07A', body: '#5E3B2A', bodyShade: '#3A2418', rim: '#93602A' },
]

/** Island width for a view: 66 px where there is room, narrower at 4:3 so five fit with a gap. */
function islandWidth(viewW: number): number {
  return Math.min(66, Math.floor((viewW - 24) / 5))
}

function islandCentres(viewW: number): readonly number[] {
  const w = islandWidth(viewW)
  const gap = (viewW - 5 * w) / 6
  return Array.from({ length: 5 }, (_, i) => Math.round(gap + w / 2 + i * (w + gap)))
}

/** A floating island with its world standing on it; returns its surface line y. */
function skyIsland(b: Brush, i: number, cx: number, top: number, viewW: number): number {
  const { lip, face, faceLit, body, bodyShade, rim } = ISLAND_COLS[i]
  const surf = top + 8
  const w = islandWidth(viewW)
  b.poly([[cx - w / 2, surf], [cx + w / 2, surf], [cx + w / 2 - 8, surf + 14], [cx + 6, top + 40], [cx - 6, top + 40], [cx - w / 2 + 8, surf + 14]], body)
  b.poly([[cx + 4, surf], [cx + w / 2, surf], [cx + w / 2 - 8, surf + 14], [cx + 6, top + 40], [cx + 2, surf + 22]], bodyShade)
  b.line(cx - w / 2 + 8, surf + 14, cx + w / 2 - 8, surf + 14, rim, 0.6, 1)
  b.ellipse(cx, surf, w / 2, 7, lip)
  b.ellipse(cx, surf + 1.5, w / 2 - 2, 5.4, face)
  b.ellipse(cx - 6, surf - 0.5, w / 2 - 10, 2, faceLit, 0.9)
  const s = surf
  if (i === 0) {
    // Meadow: windmill and a tree
    b.ellipse(cx + 4, s + 1, 24, 6, '#7FB968')
    b.ellipse(cx - 6, s, 20, 5, '#8FCB76')
    b.fill(cx - 15, s - 18, 10, 18, '#FFF6E0')
    b.fill(cx - 7, s - 18, 2, 18, '#E2C9A4')
    b.poly([[cx - 17, s - 18], [cx - 10, s - 25], [cx - 3, s - 18]], '#EA6652')
    b.line(cx - 10, s - 15, cx - 19, s - 15, '#FFF3E2', 1, 2)
    b.line(cx - 10, s - 15, cx - 1, s - 15, '#FFF3E2', 1, 2)
    b.line(cx - 10, s - 24, cx - 10, s - 6, '#FFF3E2', 1, 2)
    b.disc(cx - 10, s - 15, 2.5, '#96603A')
    b.fill(cx + 9, s - 8, 3, 8, '#7A3218')
    b.disc(cx + 10.5, s - 13, 7, '#3F7A44')
    b.disc(cx + 9, s - 15, 5, '#6FAA58')
    b.disc(cx + 8, s - 16, 3, '#A2D060')
  } else if (i === 1) {
    // Brasswater Harbour: sailboat, buoy and a dock post
    b.fill(cx - 24, s - 5, 3, 5, '#96603A')
    b.poly([[cx - 16, s - 6], [cx + 8, s - 6], [cx + 4, s - 1], [cx - 12, s - 1]], '#2C4F86')
    b.line(cx - 16, s - 6, cx + 8, s - 6, '#5C88C2', 1, 1.5)
    b.line(cx - 3, s - 6, cx - 3, s - 24, '#7A3218', 1, 2)
    b.poly([[cx - 1, s - 23], [cx - 1, s - 7], [cx + 10, s - 7]], '#FFF4DC')
    b.poly([[cx - 5, s - 22], [cx - 5, s - 7], [cx - 14, s - 7]], '#E2D2BC')
    b.poly([[cx - 4, s - 25], [cx + 3, s - 23], [cx - 4, s - 20]], '#F2BE55')
    b.line(cx + 14, s - 11, cx + 14, s - 7, '#7A3218', 1, 1.5)
    b.disc(cx + 14, s - 6, 3.5, '#C8402A')
    b.fill(cx + 13, s - 8, 3, 2, '#FFF4DC')
  } else if (i === 2) {
    // Prism Hollow: glowing crystals
    const lm = cx + 2
    const crystals: readonly (readonly [number, number, string, string])[] = [[-14, 18, '#D9628F', '#FFB3CF'], [-5, 24, '#2FB4C4', '#8DF0E6'], [6, 17, '#6E57BE', '#BFA9F8']]
    for (const [dx, h, col, lit] of crystals) {
      b.poly([[lm + dx - 5, s], [lm + dx, s - h], [lm + dx + 5, s]], col)
      b.poly([[lm + dx - 1, s], [lm + dx, s - h], [lm + dx + 2, s]], lit)
    }
    b.fill(lm + 10, s - 19, 2, 2, '#CFFBF2', 0.9)
    b.fill(lm - 12, s - 20, 2, 2, '#CFFBF2', 0.9)
  } else if (i === 3) {
    // Tempest Works: works tower with lit windows, a storm cloud and a bolt
    const lm = cx + 2
    b.fill(lm - 11, s - 20, 20, 20, '#223B50')
    b.fill(lm - 11, s - 20, 3, 20, '#2C4B62')
    b.fill(lm - 14, s - 22, 26, 3, '#14273A')
    b.fill(lm - 14, s - 22, 26, 1, '#557E90')
    for (const [wx, wy] of [[lm - 7, s - 17], [lm, s - 17], [lm - 3, s - 9]]) {
      b.fill(wx, wy, 5, 5, '#FF9C3E')
      b.fill(wx, wy, 5, 1, '#FFE0A3')
    }
    b.fill(lm + 11, s - 13, 5, 13, '#1B3042')
    b.fill(lm + 11, s - 13, 5, 2, '#557E90')
    b.ellipse(lm - 13, s - 20, 8, 3.5, '#14273A')
    for (const [x0, y0, x1, y1] of [[lm - 13, s - 17, lm - 17, s - 11], [lm - 17, s - 11, lm - 13, s - 11], [lm - 13, s - 11, lm - 17, s - 4]]) b.line(x0, y0, x1, y1, '#FFE0A3', 1, 1.8)
  } else {
    // Crown of Hours: palace front with its clock and a red roof
    const lm = cx + 2
    b.fill(lm - 14, s - 16, 28, 16, '#F6DDBC')
    b.fill(lm - 14, s - 16, 28, 2, '#FFF7E2')
    b.poly([[lm - 17, s - 16], [lm, s - 24], [lm + 17, s - 16]], '#C46468')
    b.line(lm - 17, s - 16, lm, s - 24, '#E07A80', 1, 1.5)
    b.fill(lm - 17, s - 16, 34, 2, '#FFD873')
    b.disc(lm, s - 10, 5.5, '#D4A52A')
    b.disc(lm, s - 10, 4.2, '#FFF7E2')
    b.line(lm, s - 10, lm, s - 13, '#2A1E14', 1, 1.1)
    b.line(lm, s - 10, lm + 2, s - 10, '#2A1E14', 1, 1.1)
    for (const dx of [-11, -6, 3, 8]) b.fill(lm + dx, s - 7, 3, 7, '#D79B35')
    b.fill(lm - 3, s - 6, 6, 6, '#93602A')
    b.disc(lm, s - 6, 2.5, '#93602A')
  }
  return s
}

// ---- picture 3: The sky runs --------------------------------------------------------------------

const SKY_RUN_SPEED = 54 // px/s the path slides left under the runners
const SKY_GROUND = 112
const GHOST_BACK = [34, 62, 90, 118, 148] // px behind Pip, nearest first

function skyBackdrop(b: Brush, viewW: number): void {
  b.grad(0, 0, viewW, VIEW_H, [[0, SKY.top], [0.42, '#B9C9EC'], [0.72, SKY.mid], [1, SKY.horizon]])
  const sunX = viewW - 46
  b.disc(sunX, 34, 30, '#FFE8C2', 0.55)
  b.disc(sunX, 34, 19, '#FFE8C2', 0.8)
  b.disc(sunX, 34, 12, '#FFF4D2')
  cloud(b, viewW * 0.1, 46, 13)
  cloud(b, viewW * 0.35, 26, 11)
  cloud(b, viewW * 0.63, 70, 14)
  cloud(b, viewW * 0.06, 104, 9)
  cloud(b, viewW * 0.96, 76, 8)
  cloud(b, viewW * 0.24, 92, 8)
}

function bakePicture3(viewW: number): HTMLCanvasElement {
  return layer('p3', viewW, (b) => {
    skyBackdrop(b, viewW)
    const centres = islandCentres(viewW)
    for (let i = 0; i < 5; i++) skyIsland(b, i, centres[i], 164, viewW)
    cloud(b, viewW * 0.2, 140, 6)
    cloud(b, viewW * 0.5, 136, 6)
    cloud(b, viewW * 0.8, 138, 6)
  })
}

/** One 16 px column of the thin sky path: the grass edge of the game's ground tile over two earth rows. */
function pathStrip(): HTMLCanvasElement {
  return sprite('path-strip', 16, 8, (b) => {
    b.mask(GROUND_TOP.slice(0, 5), TILE_KEYS, 0, 0)
    b.fill(0, 5, 16, 1, '#5E4436')
    b.fill(0, 6, 16, 1, '#46322A')
    b.fill(0, 7, 16, 1, '#FFE9C8', 0.35)
  })
}

function drawPicture3(ctx: CanvasRenderingContext2D, viewW: number, t: number): void {
  ctx.drawImage(bakePicture3(viewW), 0, 0)
  const b = new Brush(ctx)
  // the path slides left under the runners
  const strip = pathStrip()
  const scroll = Math.floor(t * SKY_RUN_SPEED) % 16
  for (let x = -scroll; x < viewW; x += 16) ctx.drawImage(strip, x, SKY_GROUND)

  const pipX = viewW - 58
  const ground = SKY_GROUND
  // the five ghosts catch up from behind, one after another, each in its own step
  for (let i = 0; i < 5; i++) {
    const catchUp = ease(clamp01((t - 0.3 - i * 0.25) / 2.4))
    const lag = (1 - catchUp) * (18 + i * 10)
    const gx = Math.round(pipX - GHOST_BACK[i] - lag)
    const frame = (Math.floor(t * 9) + i) % PIP_SMALL.run.length
    const hop = frame % 2 === 0 ? 0 : -2
    b.disc(gx + 8, ground - 8 + hop, 12, WORLDS[i].glow, 0.3)
    b.ellipse(gx + 8, ground - 1, 8, 2, WORLDS[i].glow, 0.7)
    ctx.drawImage(ghostSprite(frame), gx, ground - 16 + hop)
  }
  // Pip in front, sprinting
  b.ellipse(pipX + 8, ground - 1, 11, 2.5, '#FFFFFF', 0.5)
  const pipFrame = Math.floor(t * 10) % PIP_SMALL.sprint.length
  ctx.drawImage(pipSprite('sprint', pipFrame), pipX, ground - 16)
  // dust behind Pip and behind the group
  const drift = (t * 40) % 12
  b.disc(pipX - 6 - drift, ground - 2, 2.4, '#FFFFFF', 0.85 * (1 - drift / 12))
  b.disc(pipX - 12 - drift, ground - 4, 1.8, '#FFFFFF', 0.65 * (1 - drift / 12))
  b.disc(pipX - 154 - drift * 0.6, ground - 2, 2.2, '#FFFFFF', 0.8 * (1 - drift / 12))
  b.disc(pipX - 160 - drift * 0.6, ground - 4, 1.6, '#FFFFFF', 0.6 * (1 - drift / 12))
}

// ---- picture 4: The worlds together -------------------------------------------------------------

const PICTURE4_TOPS = [116, 104, 124, 108, 120]

function ribbonHalf(viewW: number): number {
  return Math.min(129, Math.round(viewW / 2 - 32))
}

function pennantX(cx: number, viewW: number): number {
  return Math.round(cx - (islandWidth(viewW) / 2 - 3))
}

function lampX(cx: number, viewW: number): number {
  return Math.round(cx + (islandWidth(viewW) / 2 - 3))
}

/** A cloud of picture 4: centre and radius, as `cloud()` draws it. */
export interface Picture4Cloud {
  readonly cx: number
  readonly cy: number
  readonly r: number
}

/** Picture 4's clouds: the sky's, two at the sides above the islands, and the low ones in the gaps. */
export function picture4Clouds(viewW: number): readonly Picture4Cloud[] {
  const centres = islandCentres(viewW)
  const clouds: Picture4Cloud[] = [
    { cx: viewW * 0.08, cy: 50, r: 12 },
    { cx: viewW * 0.38, cy: 40, r: 10 },
    { cx: viewW * 0.66, cy: 50, r: 11 },
    { cx: viewW * 0.79, cy: 60, r: 7 },
    { cx: viewW * 0.05, cy: 86, r: 8 },
    { cx: viewW * 0.95, cy: 84, r: 8 },
  ]
  for (let i = 0; i + 1 < 5; i++) clouds.push({ cx: (centres[i] + centres[i + 1]) / 2, cy: 174, r: 4 })
  return clouds
}

/** A cloud's bounding box as `cloud()` draws it: its widest ellipse, top to bottom. */
export function cloudBox(c: Picture4Cloud): { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number } {
  return { x0: c.cx - c.r * 1.8, y0: c.cy - c.r * 0.85, x1: c.cx + c.r * 1.65, y1: c.cy + c.r * 0.77 }
}

/** The world names under picture 4's islands, each just under its own island: its text box. */
export function picture4Names(viewW: number): readonly { readonly name: string; readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }[] {
  const centres = islandCentres(viewW)
  return WORLDS.map((w, i) => {
    const x = Math.round(centres[i] - textWidth(w.name) / 2)
    const y = PICTURE4_TOPS[i] + 43
    return { name: w.name, x0: x, y0: y, x1: x + textWidth(w.name), y1: y + GLYPH_H }
  })
}

function bakePicture4(viewW: number): HTMLCanvasElement {
  return layer('p4', viewW, (b) => {
    b.grad(0, 0, viewW, VIEW_H, [[0, '#7FA2DA'], [0.34, '#B9C4E8'], [0.62, '#F2C7B0'], [0.84, '#FFD9A0'], [1, '#FFE3A2']])
    const sunX = viewW - 30
    b.disc(sunX, 30, 30, '#FFE8C2', 0.6)
    b.disc(sunX, 30, 16, '#FFF4D2')
    for (const c of picture4Clouds(viewW)) cloud(b, c.cx, c.cy, c.r)

    const centres = islandCentres(viewW)
    for (let i = 0; i < 5; i++) {
      const cx = centres[i]
      const s = skyIsland(b, i, cx, PICTURE4_TOPS[i], viewW)
      // the pennant's pole and the lamp's post stand on the island; their light and cloth move per frame
      const px = pennantX(cx, viewW)
      const lx = lampX(cx, viewW)
      b.line(px, s - 2, px, s - 14, '#3A2418', 1, 1.4)
      b.fill(px, s - 4, 2, 2, '#3A2418')
      b.fill(lx - 1, s - 8, 3, 6, '#3A2418')
      b.fill(lx, s - 4, 2, 2, '#8E6A12')
      b.disc(lx + 0.5, s - 9.5, 3.2, '#8E6A12')
    }
    // world names just under their own island, in one plain dark colour that reads on the pale sky
    for (const n of picture4Names(viewW)) b.ctx.drawImage(textSprite(n.name, '#3A2418'), n.x0, n.y0)
  })
}

function drawPicture4(ctx: CanvasRenderingContext2D, viewW: number, t: number): void {
  ctx.drawImage(bakePicture4(viewW), 0, 0)
  const b = new Brush(ctx)
  const cx = Math.round(viewW / 2)
  const centres = islandCentres(viewW)

  // each pennant waves in its world's colour, each lamp light pulses warm
  for (let i = 0; i < 5; i++) {
    const s = PICTURE4_TOPS[i] + 8
    const px = pennantX(centres[i], viewW)
    const lx = lampX(centres[i], viewW)
    const wave = Math.round(Math.sin(t * 4 + i * 1.3))
    for (let j = 0; j < 5; j++) {
      const w = 6 - j
      b.fill(px + 1 + (j === 0 ? 0 : wave), s - 16 + j, w, 1, j === 0 ? WORLDS[i].clothLit : WORLDS[i].cloth)
    }
    const pulse = 0.28 + 0.12 * Math.sin(t * 3 + i * 1.7)
    b.disc(lx + 0.5, s - 9.5, 6, '#FFD35A', pulse)
    b.disc(lx + 0.5, s - 9.5, 4, '#FFE08A', 0.45)
    b.disc(lx + 0.5, s - 9.5, 2.5, '#FFE08A')
    b.disc(lx + 0.5, s - 9.5, 1.2, '#FFF4D2')
  }
  // a few sparks rise from the lamps
  for (let i = 0; i < 5; i++) {
    const s = PICTURE4_TOPS[i] + 8
    const lx = lampX(centres[i], viewW)
    const k = (t * 0.9 + i * 0.23) % 1
    b.fill(lx, s - 14 - Math.round(k * 12), 1, 1, '#FFF4D2', 0.8 * (1 - k))
  }

  // the ribbon unfurls from the centre outward, then its title fades in
  const hw = ribbonHalf(viewW)
  const e = ease(clamp01(t / 1.2))
  if (e > 0.01) {
    const ry = 10
    const rh = 18
    const half = hw * e
    const x0 = Math.round(cx - half)
    const x1 = Math.round(cx + half)
    if (e > 0.85) {
      // the forked tails at both ends
      b.poly([[x0 - 26, ry + 4], [x0 + 4, ry], [x0 + 4, ry + rh], [x0 - 26, ry + rh + 4], [x0 - 16, ry + 4 + rh / 2]], '#8A2A1C')
      b.poly([[x1 + 26, ry + 4], [x1 - 4, ry], [x1 - 4, ry + rh], [x1 + 26, ry + rh + 4], [x1 + 16, ry + 4 + rh / 2]], '#8A2A1C')
    }
    b.fill(x0, ry, x1 - x0, rh, '#C8402A')
    b.fill(x0, ry, x1 - x0, 3, '#EA6652')
    b.fill(x0, ry + rh - 3, x1 - x0, 3, '#8A2A1C')
    b.fill(x0, ry, 3, rh, '#8A2A1C')
    b.fill(x1 - 3, ry, 3, rh, '#8A2A1C')
    const ta = clamp01((t - 0.9) / 0.5)
    if (ta > 0) drawText(ctx, 'ECHO SKY RUN', cx, ry + 6, '#FFF3E2', 1, '#5A1A10', ta)
  }
}

// ---- picture 5: The End -------------------------------------------------------------------------

const CREDIT_REST_Y = [130, 146, 162]
const CREDIT_ROLL_START_S = 1
const CREDIT_ROLL_S = 2.4
const CREDIT_ROLL_PX = 84

function mapNodeIds(): readonly string[] {
  return WORLD5_AREA.nodeIds
}

/** The tiles of picture 5's map row: a disc 30 wide, 18 px between tiles. */
export function picture5Nodes(viewW: number): readonly { readonly id: string; readonly x: number }[] {
  const ids = mapNodeIds()
  const total = ids.length * 30 + (ids.length - 1) * 18
  const start = Math.round(viewW / 2 - total / 2)
  return ids.map((id, i) => ({ id, x: start + i * 48 }))
}

function bakePicture5(viewW: number): HTMLCanvasElement {
  return layer('p5', viewW, (b) => {
    const cx = Math.round(viewW / 2)
    b.fill(0, 0, viewW, VIEW_H, INK.panel)
    for (const [fx, fy] of [[0.05, 0.13], [0.94, 0.18], [0.07, 0.67], [0.94, 0.75], [0.08, 0.9], [0.92, 0.91]]) b.fill(Math.round(viewW * fx), Math.round(VIEW_H * fy), 3, 3, '#2A2440')
    b.fill(4, 4, viewW - 8, 2, '#D4A52A')
    b.fill(4, VIEW_H - 6, viewW - 8, 2, '#8E6A12')
    b.fill(4, 4, 2, VIEW_H - 8, '#FFE07A')
    b.fill(viewW - 6, 4, 2, VIEW_H - 8, '#8E6A12')

    // the map's title with the finished mark beside it
    const heading = WORLD5_AREA.heading
    const hw = textWidth(heading)
    const hx = Math.round(cx - hw / 2)
    b.ctx.drawImage(textSprite(heading, INK.brassLight, 1, OUTLINE), hx, 14)
    drawFinishedMark(b.ctx, hx - 22, 9)

    // the level tiles, linked tile to tile by a dashed brass trail
    const nodes = picture5Nodes(viewW)
    for (let i = 0; i + 1 < nodes.length; i++) {
      for (let x = nodes[i].x + 30; x + 3 <= nodes[i + 1].x; x += 5) b.fill(x, 49, 3, 1, INK.brass)
    }
    for (let i = 0; i < nodes.length; i++) {
      const x = nodes[i].x
      const last = i === nodes.length - 1
      b.fill(x, 42, 30, 14, last ? INK.brassLight : INK.brass)
      b.fill(x + 1, 43, 28, 12, INK.panel)
      const label = nodes[i].id
      b.ctx.drawImage(textSprite(label, last ? INK.brassLight : INK.cream), Math.round(x + 15 - textWidth(label) / 2), 46)
    }
    // the finished mark beside the last tile's number, clear of it
    const lastNode = nodes[nodes.length - 1]
    drawFinishedMark(b.ctx, lastNode.x + 32, 32)

    // the dark band the credits come to rest on
    b.fill(10, 126, viewW - 20, 62, '#0E0A1C', 0.82)
    b.fill(10, 126, viewW - 20, 1, '#D4A52A')
    b.fill(10, 187, viewW - 20, 1, '#8E6A12')
  })
}

function drawPicture5(ctx: CanvasRenderingContext2D, viewW: number, t: number, lines: string[]): void {
  ctx.drawImage(bakePicture5(viewW), 0, 0)
  const cx = Math.round(viewW / 2)
  // THE END
  const endAlpha = clamp01((t - 0.2) / 0.5)
  if (endAlpha > 0) {
    const img = textSprite('THE END', '#FFE07A', 4, OUTLINE)
    drawAt(ctx, img, cx - textWidth('THE END') * 4 / 2 - 2, 80, endAlpha)
    lines.push('THE END')
  }
  // the credits roll up over the map to their rest and hold there
  const roll = 1 - ease(clamp01((t - CREDIT_ROLL_START_S) / CREDIT_ROLL_S))
  const offset = Math.round(roll * CREDIT_ROLL_PX)
  for (let i = 0; i < CLOCKMAKER_CREDITS.length; i++) {
    const text = CLOCKMAKER_CREDITS[i]
    const hex = i === 2 ? '#FFE07A' : '#FFF3E2'
    const img = textSprite(text, hex, 1, '#0E0A1C')
    const y = CREDIT_REST_Y[i] + offset
    if (y < VIEW_H) {
      drawAt(ctx, img, cx - textWidth(text) / 2, y)
      if (roll === 0) lines.push(text)
    }
  }
}

// ---- the frame the renderer draws ---------------------------------------------------------------

export interface ClockmakerEndingDraw {
  readonly picture: number
  /** The overlay lines drawn this frame, for the browser check (THE END and the three credits at rest). */
  readonly lines: readonly string[]
}

/**
 * Draw the ending at `seconds` on a context already scaled to the logical view (viewW x VIEW_H).
 * Pictures are baked once per view width; the moving parts are drawn over them each frame.
 */
export function drawClockmakerEnding(ctx: CanvasRenderingContext2D, viewW: number, seconds: number): ClockmakerEndingDraw {
  const frame = clockmakerEndingAt(seconds)
  const lines: string[] = []
  if (frame.picture === 1) drawPicture1(ctx, viewW, frame.local)
  else if (frame.picture === 2) drawPicture2(ctx, viewW, frame.local)
  else if (frame.picture === 3) drawPicture3(ctx, viewW, frame.local)
  else if (frame.picture === 4) drawPicture4(ctx, viewW, frame.local)
  else drawPicture5(ctx, viewW, frame.local, lines)
  return { picture: frame.picture, lines }
}

/** Forget the baked layers (a test seam; the view width keys them anyway). */
export function clearClockmakerEndingCache(): void {
  layerCache.clear()
  spriteCache.clear()
}
