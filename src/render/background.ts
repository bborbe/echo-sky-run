// The painted layer of art direction C: a smooth canvas under the pixel canvas, off the pixel grid
// (spec § 9 "two render layers"). Everything is painted once into strips at load or resize; a frame
// is a handful of drawImage calls at sub-pixel offsets, which is what makes the parallax glide.

import { SKY, type SkyPalette } from './art/palette.ts'
import type { ArtKitName } from '../levels/art-kit.ts'
import { VIEW_H } from './camera.ts'
import { MEADOW_LAYERS, MILL, SAIL_TURN_F, SUN, paintMorning, paintSails, type SceneLayer } from './meadow-scene.ts'
import { HAZE_TOP, layers, parallaxOffset, skyStops, type Layer, type Shape } from './parallax.ts'

/** The painted canvas's resolution per logical pixel: soft art needs no more. */
export const BG_SCALE = 3

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w))
  c.height = Math.max(1, Math.round(h))
  const ctx = c.getContext('2d')
  if (!ctx) throw new Error('no 2d context')
  return [c, ctx]
}

/** `#rrggbb` to its three channels, for the sun glow's rgba stops. */
function hexRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function paintShape(ctx: CanvasRenderingContext2D, s: Shape, dx: number): void {
  ctx.fillStyle = s.colour
  if (s.kind === 'ellipse') {
    ctx.globalAlpha = s.alpha ?? 1
    ctx.beginPath()
    ctx.ellipse(s.x + dx, s.y, s.rx, s.ry, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.globalAlpha = 1
  } else if (s.kind === 'rect') {
    ctx.fillRect(s.x + dx, s.y, s.w, s.h)
  } else {
    // A gear: a disc with eight square teeth and a hole the sky shows through.
    ctx.beginPath()
    ctx.arc(s.x + dx, s.y, s.r, 0, Math.PI * 2)
    ctx.fill()
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4
      ctx.save()
      ctx.translate(s.x + dx + Math.cos(a) * (s.r + 2), s.y + Math.sin(a) * (s.r + 2))
      ctx.rotate(a)
      ctx.fillRect(-2.5, -2.5, 5, 5)
      ctx.restore()
    }
    ctx.globalCompositeOperation = 'destination-out'
    ctx.beginPath()
    ctx.arc(s.x + dx, s.y, s.r * 0.35, 0, Math.PI * 2)
    ctx.fill()
    ctx.globalCompositeOperation = 'source-over'
  }
}

/** One layer as a horizontally repeating strip, blurred and faded out before the haze line. */
function paintLayer(layer: Layer): HTMLCanvasElement {
  const k = BG_SCALE
  const [c, ctx] = makeCanvas(layer.width * k, VIEW_H * k)
  ctx.scale(k, k)
  ctx.filter = `blur(${layer.blur * k}px)`
  // Shapes near the strip's seam are painted twice, one strip-width apart, so the wrap is invisible.
  for (const dx of [-layer.width, 0, layer.width]) for (const s of layer.shapes) paintShape(ctx, s, dx)
  ctx.filter = 'none'
  // Fade the layer out from fadeFrom to fadeTo and clear everything below: no art in a gap.
  const fade = ctx.createLinearGradient(0, layer.fadeFrom, 0, layer.fadeTo)
  fade.addColorStop(0, 'rgba(0,0,0,1)')
  fade.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.globalCompositeOperation = 'destination-in'
  ctx.fillStyle = fade
  ctx.fillRect(0, 0, layer.width, layer.fadeTo)
  ctx.globalCompositeOperation = 'destination-out'
  ctx.fillRect(0, layer.fadeTo, layer.width, VIEW_H - layer.fadeTo)
  ctx.globalCompositeOperation = 'source-over'
  return c
}

/** A kit's strip: painted sharp, softened once as a whole, then faded out before the haze line. */
function paintSceneLayer(layer: SceneLayer): HTMLCanvasElement {
  const k = BG_SCALE
  const [sharp, sctx] = makeCanvas(layer.width * k, VIEW_H * k)
  sctx.scale(k, k)
  // Three copies one strip-width apart, so whatever crosses the seam wraps.
  for (const dx of [-layer.width, 0, layer.width]) {
    sctx.save()
    sctx.translate(dx, 0)
    layer.paint(sctx)
    sctx.restore()
  }
  const [c, ctx] = makeCanvas(layer.width * k, VIEW_H * k)
  ctx.filter = `blur(${layer.blur * k}px)`
  for (const dx of [-c.width, 0, c.width]) ctx.drawImage(sharp, dx, 0)
  ctx.filter = 'none'
  const fade = ctx.createLinearGradient(0, layer.fadeFrom * k, 0, layer.fadeTo * k)
  fade.addColorStop(0, 'rgba(0,0,0,1)')
  fade.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.globalCompositeOperation = 'destination-in'
  ctx.fillStyle = fade
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.globalCompositeOperation = 'source-over'
  return c
}

/** A strip and how it scrolls, whichever way it was painted. */
interface Strip {
  readonly layer: Pick<SceneLayer, 'name' | 'factor' | 'width' | 'drift'>
  readonly canvas: HTMLCanvasElement
}

/** The Meadows' scenery, painted the first time a level asks for the kit and shared by every one after. */
let meadow: { readonly strips: readonly Strip[]; readonly sails: HTMLCanvasElement } | null = null
function meadowScenery(): { readonly strips: readonly Strip[]; readonly sails: HTMLCanvasElement } {
  if (meadow === null) {
    const side = (MILL.sailR + 2) * 2 * BG_SCALE
    const [sails, ctx] = makeCanvas(side, side)
    ctx.scale(BG_SCALE, BG_SCALE)
    paintSails(ctx)
    meadow = { strips: MEADOW_LAYERS.map((layer) => ({ layer, canvas: paintSceneLayer(layer) })), sails }
  }
  return meadow
}

/** Paint the kit's scenery ahead of its first frame: about half a second's work, never inside a run. */
export function preloadScenery(): void {
  meadowScenery()
}

/** The soft cyan halo behind an Echo, painted once per colour: its core and how far it reaches. */
function paintGlow(rgb = '159,232,255', alpha = 0.7, r = 22): HTMLCanvasElement {
  const k = BG_SCALE
  const [c, ctx] = makeCanvas(r * 2 * k, r * 2 * k)
  const g = ctx.createRadialGradient(r * k, r * k, 2 * k, r * k, r * k, r * k)
  g.addColorStop(0, `rgba(${rgb},${alpha})`)
  g.addColorStop(1, `rgba(${rgb},0)`)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, c.width, c.height)
  return c
}

export class Background {
  private readonly ctx: CanvasRenderingContext2D
  private sky: HTMLCanvasElement | null = null
  /** The level's painted-sky palette; the base `SKY` for 1-1. */
  private skyPalette: SkyPalette = SKY
  /** Painted strips per sky, built once: switching back to a visited level costs no repaint. */
  private readonly stripCache = new WeakMap<SkyPalette, readonly Strip[]>()
  /** The art kit whose scenery is up, or undefined for the base sky's three layers. */
  private kit: ArtKitName | undefined
  /** The kit's low morning light, painted for the current width; null for the base sky. */
  private morning: HTMLCanvasElement | null = null
  private strips = this.stripsFor(this.skyPalette)
  private readonly glow = paintGlow()
  /**
   * A kit's halo is deeper: its landmarks are cream and white, and the pale one leaves the Echo's
   * translucent body lost in front of a mill.
   */
  private readonly kitGlow = paintGlow('70,190,245', 1, 27)
  private viewW = VIEW_H
  private readonly canvas: HTMLCanvasElement

  constructor(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('no 2d context')
    this.canvas = canvas
    this.ctx = ctx
  }

  /** Size the painted canvas to the view and repaint the sky for its width. */
  fit(viewW: number, cssW: number, cssH: number): void {
    const k = BG_SCALE
    this.viewW = viewW
    this.canvas.width = Math.round(viewW * k)
    this.canvas.height = VIEW_H * k
    this.canvas.style.width = `${cssW}px`
    this.canvas.style.height = `${cssH}px`
    // Smooth, deliberately: this is the painted layer, not pixel art.
    this.canvas.style.imageRendering = 'auto'
    this.ctx.imageSmoothingEnabled = true
    this.paintSky()
  }

  /** Switch to a level's painted sky: reuse its cached strips and repaint the gradient. */
  setSky(sky: SkyPalette, kit?: ArtKitName): void {
    if (sky === this.skyPalette && kit === this.kit) return
    this.skyPalette = sky
    this.kit = kit
    this.strips = kit === undefined ? this.stripsFor(sky) : meadowScenery().strips
    this.paintSky()
  }

  /** A sky's three parallax strips, painted on first visit and kept for every later switch. */
  private stripsFor(sky: SkyPalette): readonly Strip[] {
    let strips = this.stripCache.get(sky)
    if (strips === undefined) {
      strips = layers(sky).map((layer) => ({ layer, canvas: paintLayer(layer) }))
      this.stripCache.set(sky, strips)
    }
    return strips
  }

  /** Paint the sky gradient and the sun glow into the offscreen canvas for the current width. */
  private paintSky(): void {
    const k = BG_SCALE
    const [sky, ctx] = makeCanvas(this.viewW * k, VIEW_H * k)
    const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H * k)
    for (const [t, colour] of skyStops(this.skyPalette)) grad.addColorStop(t, colour)
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, sky.width, sky.height)
    // The sun's warm glow, high on the right (a kit places its own), kept above the haze line.
    const [r, g, b] = hexRgb(this.skyPalette.sunGlow)
    const kit = this.kit !== undefined
    const sx = this.viewW * (kit ? SUN.x : 0.78) * k
    const sy = (kit ? SUN.y : 52) * k
    const sun = ctx.createRadialGradient(sx, sy, 4 * k, sx, sy, (kit ? 120 : 110) * k)
    sun.addColorStop(0, `rgba(${r},${g},${b},0.85)`)
    sun.addColorStop(1, `rgba(${r},${g},${b},0)`)
    if (kit) {
      // Butter-yellow light lies along the horizon, and the sun adds to the blue rather than covering
      // it: yellow laid over cornflower turns grey, so the light goes through cream first.
      const dawn = ctx.createLinearGradient(0, 60 * k, 0, 150 * k)
      const [hr, hg, hb] = hexRgb(this.skyPalette.horizon)
      dawn.addColorStop(0, 'rgba(255,250,242,0)')
      dawn.addColorStop(0.6, 'rgba(255,248,230,0.62)')
      dawn.addColorStop(1, `rgba(${hr},${hg},${hb},0.95)`)
      ctx.fillStyle = dawn
      ctx.fillRect(0, 0, sky.width, 160 * k)
      sun.addColorStop(0.4, `rgba(${r},${g},${b},0.35)`)
      ctx.globalCompositeOperation = 'screen'
    }
    ctx.fillStyle = sun
    ctx.fillRect(0, 0, sky.width, 160 * k)
    ctx.globalCompositeOperation = 'source-over'
    if (kit) {
      ctx.fillStyle = '#FFFDF0'
      ctx.beginPath()
      ctx.arc(sx, sy, 11 * k, 0, Math.PI * 2)
      ctx.fill()
    }
    this.sky = sky
    this.morning = null
    if (kit) {
      const [light, lctx] = makeCanvas(this.viewW * k, HAZE_TOP * k)
      lctx.scale(k, k)
      paintMorning(lctx, this.viewW)
      this.morning = light
    }
  }

  /**
   * Opaque pixels in each layer's strip above and below the haze line. A layer that draws nothing,
   * or anything below the line, fails the browser check.
   */
  layerCoverage(): { name: string; above: number; below: number }[] {
    const k = BG_SCALE
    return this.strips.map(({ layer, canvas }) => {
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('no 2d context')
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data
      const split = HAZE_TOP * k
      let above = 0
      let below = 0
      for (let y = 0; y < canvas.height; y++) {
        for (let x = 0; x < canvas.width; x++) {
          if (data[(y * canvas.width + x) * 4 + 3] === 0) continue
          if (y < split) above++
          else below++
        }
      }
      return { name: layer.name, above, below }
    })
  }

  /**
   * Paint one frame for the camera's position, plus a halo behind each Echo (world coordinates).
   * `frames` is the simulation's own count and drives a kit's slow scenery; the base sky ignores it.
   */
  draw(
    cameraX: number,
    cameraY: number,
    echoes: readonly { x: number; y: number; w: number }[],
    frames = 0,
  ): void {
    const ctx = this.ctx
    const k = BG_SCALE
    if (this.sky) ctx.drawImage(this.sky, 0, 0)
    for (const { layer, canvas } of this.strips) {
      const off = parallaxOffset(cameraX + (frames * (layer.drift ?? 0)) / layer.factor, layer.factor, layer.width) * k
      for (let x = -off; x < this.viewW * k; x += canvas.width) ctx.drawImage(canvas, x, 0)
      if (layer.name === 'ranges' && this.morning !== null) ctx.drawImage(this.morning, 0, 0)
      if (layer.name === 'land') this.drawSails(off, canvas.width, frames)
    }
    const glow = this.kit === undefined ? this.glow : this.kitGlow
    for (const e of echoes) {
      const cx = (e.x + e.w / 2 - cameraX) * k
      const cy = (e.y - 8 - cameraY) * k
      ctx.drawImage(glow, cx - glow.width / 2, cy - glow.height / 2)
    }
  }

  /** Turn the mill's sails over every copy of the landmark strip in view: one sprite, one rotation. */
  private drawSails(off: number, stripW: number, frames: number): void {
    const ctx = this.ctx
    const k = BG_SCALE
    const { sails } = meadowScenery()
    const half = sails.width / 2
    for (let x = -off; x < this.viewW * k; x += stripW) {
      const cx = x + MILL.x * k
      if (cx + half < 0 || cx - half > this.viewW * k) continue
      ctx.save()
      ctx.translate(cx, MILL.hubY * k)
      ctx.rotate(0.42 + (frames / SAIL_TURN_F) * Math.PI * 2)
      ctx.drawImage(sails, -half, -half)
      ctx.restore()
    }
  }
}
