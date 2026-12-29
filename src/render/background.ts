// The painted layer of art direction C: a smooth canvas under the pixel canvas, off the pixel grid
// (spec § 9 "two render layers"). Everything is painted once into strips at load or resize; a frame
// is a handful of drawImage calls at sub-pixel offsets, which is what makes the parallax glide.

import { HARBOUR_DUSK, HARBOUR_DUSK_SKY, SKY, type SkyPalette } from './art/palette.ts'
import type { ArtKit, ArtKitName, Horizon, MillApproach } from '../levels/art-kit.ts'
import { TILE } from '../physics/constants.ts'
import { VIEW_H } from './camera.ts'
import { BOB_F, HARBOUR_LAYERS, HARBOUR_SUN, paintHarbourLight } from './harbour-scene.ts'
import {
  MEADOW_LAYERS,
  MILL,
  MILL_LAYER,
  NEAR_MILL,
  SAIL_TURN_F,
  SUN,
  VALLEY,
  paintMorning,
  paintGalleryBell,
  paintNearTower,
  paintSails,
  paintValley,
} from './meadow-scene.ts'
import { CROWN_LAYERS, drawCrownLive, paintCrownLight } from './crown-scene.ts'
import { HAZE_TOP, layers, parallaxOffset, skyStops, type Layer, type Shape } from './parallax.ts'
import { FALL_FRAMES, PRISM_BARE_SHORE, PRISM_FALLS, PRISM_LAYERS, paintFallStreaks, paintPrismLight, type Fall } from './prism-scene.ts'
import type { SceneLayer } from './scene-brush.ts'
import { MOON_LAYER, ROOF_LAYER, TEMPEST_CHUTES, TEMPEST_LAYERS, drawTempestLive, paintTempestChute, paintTempestLight } from './tempest-scene.ts'
import { THIRTEENTH_LAYERS, drawThirteenthLive, paintThirteenthClock, paintThirteenthLight, paintThirteenthYard, thirteenthClockCentre, thirteenthClockRadius } from './thirteenth-scene.ts'
import { artCanvas, canvasPixels, context2d, scratchCanvas } from './art-store.ts'

/** The painted canvas's resolution per logical pixel: soft art needs no more. */
export const BG_SCALE = 3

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
  return artCanvas(layer.width * k, VIEW_H * k, (ctx) => {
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
  })
}

/** The full scene of a kit's strip, painted sharp, softened as a whole and faded out over its own rows. */
function paintSceneFull(layer: SceneLayer, ctx: CanvasRenderingContext2D, fullW: number, fullH: number): void {
  const k = BG_SCALE
  const sharp = scratchCanvas(layer.width * k, VIEW_H * k)
  sharp.ctx.scale(k, k)
  // Three copies one strip-width apart, so whatever crosses the seam wraps.
  for (const dx of [-layer.width, 0, layer.width]) {
    sharp.ctx.save()
    sharp.ctx.translate(dx, 0)
    layer.paint(sharp.ctx)
    sharp.ctx.restore()
  }
  ctx.filter = `blur(${layer.blur * k}px)`
  for (const dx of [-fullW, 0, fullW]) ctx.drawImage(sharp.canvas, dx, 0)
  ctx.filter = 'none'
  const fade = ctx.createLinearGradient(0, layer.fadeFrom * k, 0, layer.fadeTo * k)
  fade.addColorStop(0, 'rgba(0,0,0,1)')
  fade.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.globalCompositeOperation = 'destination-in'
  ctx.fillStyle = fade
  ctx.fillRect(0, 0, fullW, fullH)
  ctx.globalCompositeOperation = 'source-over'
}

/**
 * Seed a kept picture once from a scratch canvas already painted. Module-level on purpose: the kept recipe
 * and this seed must not share a closure scope, or the full-size probe would stay alive with every strip.
 */
function seedFrom(source: HTMLCanvasElement, x: number, y: number): (ctx: CanvasRenderingContext2D) => void {
  return (ctx) => ctx.drawImage(source, x, y)
}

/**
 * A kit's strip: painted sharp, softened once as a whole, then faded out over the layer's own rows —
 * before the haze line, or for open water not at all.
 */
function paintSceneLayer(layer: SceneLayer, keepWidth = true): Painted {
  const k = BG_SCALE
  const fullW = layer.width * k
  const fullH = VIEW_H * k
  // First paint in a scratch canvas: the painted span is measured from its pixels, then the kept picture
  // gets the recipe and is seeded with that first paint.
  const probe = scratchCanvas(fullW, fullH)
  paintSceneFull(layer, probe.ctx, fullW, fullH)
  const bounds = paintedBounds(probe.canvas, probe.ctx, keepWidth)
  if (bounds === null) {
    const canvas = artCanvas(
      fullW,
      fullH,
      (ctx, c) => paintSceneFull(layer, ctx, c.width, c.height),
      seedFrom(probe.canvas, 0, 0),
    )
    return { canvas, x: 0, y: 0 }
  }
  const [left, top, w, h] = bounds
  const paint = (ctx: CanvasRenderingContext2D): void => {
    // Paint the full scene straight into the cropped picture: the canvas itself is the clip.
    ctx.save()
    ctx.translate(-left, -top)
    paintSceneFull(layer, ctx, fullW, fullH)
    ctx.restore()
  }
  const canvas = artCanvas(w, h, paint, seedFrom(probe.canvas, -left, -top))
  return { canvas, x: left, y: top }
}

/** A picture without its empty margins, and where its corner stood on the full canvas. */
interface Painted {
  readonly canvas: HTMLCanvasElement
  readonly x: number
  readonly y: number
}

/**
 * The first and last index along one axis that hold any paint, widened by one empty pixel so the edge
 * is filtered as it was on the full canvas. Null when nothing is painted.
 */
export function paintedSpan(length: number, painted: (i: number) => boolean): [number, number] | null {
  let from = 0
  while (from < length && !painted(from)) from++
  if (from === length) return null
  let to = length - 1
  while (!painted(to)) to--
  return [Math.max(0, from - 1), Math.min(length - 1, to + 1)]
}

/**
 * The painted span of a full strip as `[left, top, width, height]`, cutting the empty rows and — unless
 * the strip repeats at its own width — the empty columns. A frame lays all of a kit's strips on one
 * canvas, and a browser without a graphics card stops to draw on the spot once the pictures of a frame
 * take too much memory, counting empty pixels like painted ones: with the full strips a Meadows frame
 * cost about 12 ms, trimmed it costs under 1 ms. Null when nothing is painted.
 */
function paintedBounds(full: HTMLCanvasElement, ctx: CanvasRenderingContext2D, keepWidth: boolean): [number, number, number, number] | null {
  const { width, height } = full
  const alpha = ctx.getImageData(0, 0, width, height).data
  const paintedAt = (x: number, y: number): boolean => alpha[(y * width + x) * 4 + 3] !== 0
  const some = (length: number, test: (i: number) => boolean): boolean => {
    for (let i = 0; i < length; i++) if (test(i)) return true
    return false
  }
  const rows = paintedSpan(height, (y) => some(width, (x) => paintedAt(x, y)))
  if (rows === null) return null
  const cols = keepWidth ? null : paintedSpan(width, (x) => some(height, (y) => paintedAt(x, y)))
  const [left, right] = cols ?? [0, width - 1]
  return [left, rows[0], right - left + 1, rows[1] - rows[0] + 1]
}

/** A strip and how it scrolls, whichever way it was painted. */
interface Strip {
  readonly layer: Pick<SceneLayer, 'name' | 'factor' | 'width' | 'drift' | 'bob' | 'once' | 'fixed'>
  readonly canvas: HTMLCanvasElement
  /** The canvas row its first row stands on: a kit's strip is cut to its painted rows. */
  readonly top: number
}

/** How a kit's horizon is lit: where its sun stands, and the light laid over one of its strips. */
interface KitScene {
  readonly layers: readonly SceneLayer[]
  /** Absent underground: the sky is then its gradient alone. */
  readonly sun?: { readonly x: number; readonly y: number }
  /** The light is painted for the view, down to `lightTo`, and laid on once `lightOver` is drawn. */
  readonly light: (c: CanvasRenderingContext2D, viewW: number) => void
  readonly lightOver: string
  readonly lightTo: number
  /** Falling water: streaks run down each of these, on the named strip. */
  readonly falls?: { readonly over: string; readonly runs: readonly Fall[]; readonly streaks: (c: CanvasRenderingContext2D, fall: Fall) => void }
  /** What moves by itself on the named strip, drawn over each copy of it in the strip's own pixels. */
  readonly live?: (c: CanvasRenderingContext2D, layer: string, frames: number) => void
}
/** Exported for the test that holds each kit to its own scene. */
export const KIT_SCENES: Readonly<Record<ArtKitName, KitScene>> = {
  'windmill-meadows': { layers: MEADOW_LAYERS, sun: SUN, light: paintMorning, lightOver: 'ranges', lightTo: HAZE_TOP },
  'brasswater-harbour': { layers: HARBOUR_LAYERS, sun: HARBOUR_SUN, light: paintHarbourLight, lightOver: 'sea', lightTo: VIEW_H },
  'prism-hollow': {
    layers: PRISM_LAYERS, light: paintPrismLight, lightOver: 'bridge', lightTo: HAZE_TOP, falls: { over: 'falls', runs: PRISM_FALLS, streaks: paintFallStreaks },
  },
  'tempest-works': {
    layers: TEMPEST_LAYERS, light: paintTempestLight, lightOver: 'far', lightTo: HAZE_TOP,
    falls: { over: 'works', runs: TEMPEST_CHUTES, streaks: paintTempestChute }, live: drawTempestLive,
  },
  'crown-of-hours': { layers: CROWN_LAYERS, light: paintCrownLight, lightOver: 'sea', lightTo: HAZE_TOP, live: drawCrownLive },
  'thirteenth-hour': { layers: THIRTEENTH_LAYERS, light: paintThirteenthLight, lightOver: 'town', lightTo: HAZE_TOP, live: drawThirteenthLive },
}

/** Each kit's strips, painted the first time a level asks for the kit and shared by every one after. */
const kitStrips = new Map<ArtKitName, readonly Strip[]>()
function stripsOf(kit: ArtKitName): readonly Strip[] {
  let strips = kitStrips.get(kit)
  if (strips === undefined) {
    strips = KIT_SCENES[kit].layers.map((layer) => {
      const { canvas, y } = paintSceneLayer(layer)
      return { layer, canvas, top: y }
    })
    kitStrips.set(kit, strips)
  }
  return strips
}

/** The cavern's strips with the bare shore in place of the one the giant glowcaps grow on. Painted for the first room that asks. */
let bareShore: readonly Strip[] | null = null
function kitStripsFor(kit: ArtKit): readonly Strip[] {
  const strips = stripsOf(kit.name)
  if (kit.name === 'tempest-works' && kit.setting !== 'roof') return strips.filter((strip) => strip.layer.name !== ROOF_LAYER)
  if (kit.name !== 'prism-hollow' || kit.bareShore !== true) return strips
  if (bareShore === null) {
    const { canvas, y } = paintSceneLayer(PRISM_BARE_SHORE)
    bareShore = strips.map((strip) => (strip.layer.name === PRISM_BARE_SHORE.name ? { layer: PRISM_BARE_SHORE, canvas, top: y } : strip))
  }
  return bareShore
}

/** One fall's streaks, twice its height so it can slide down by a whole height and start again. */
const fallStreaks = new Map<Fall, HTMLCanvasElement>()
function streaksOf(fall: Fall, paint: (c: CanvasRenderingContext2D, fall: Fall) => void): HTMLCanvasElement {
  let canvas = fallStreaks.get(fall)
  if (canvas === undefined) {
    canvas = artCanvas(fall.w * BG_SCALE, (fall.bottom - fall.top) * 2 * BG_SCALE, (ctx) => {
      ctx.scale(BG_SCALE, BG_SCALE)
      paint(ctx, fall)
    })
    fallStreaks.set(fall, canvas)
  }
  return canvas
}

/** The Meadows' mills, which turn and so are not part of a strip. Painted once, on first use. */
interface MeadowScenery {
  /** The horizon's great mill, all but its sails. */
  readonly mill: Painted
  readonly sails: HTMLCanvasElement
  /** The sails of a level's own mill: the same art, painted at its size so it stays sharp. */
  readonly nearSails: HTMLCanvasElement
}
let meadow: MeadowScenery | null = null
function meadowScenery(): MeadowScenery {
  if (meadow === null) {
    const sailsAt = (scale: number): HTMLCanvasElement => {
      const side = (MILL.sailR + 2) * 2 * BG_SCALE * scale
      return artCanvas(side, side, (ctx) => {
        ctx.scale(BG_SCALE * scale, BG_SCALE * scale)
        paintSails(ctx)
      })
    }
    meadow = {
      mill: paintSceneLayer(MILL_LAYER, false),
      sails: sailsAt(1),
      nearSails: sailsAt(NEAR_MILL.sailR / MILL.sailR),
    }
  }
  return meadow
}

/**
 * What lies far below a level over a chasm. Only two levels stand over one, so it is painted when the first
 * of them comes up (`setSky`), with the level's own ground, and not at load.
 */
let valley: HTMLCanvasElement | null = null
function valleyPicture(): HTMLCanvasElement {
  if (valley === null) {
    valley = artCanvas(VALLEY.width * BG_SCALE, VALLEY.height * BG_SCALE, (ctx) => {
      ctx.scale(BG_SCALE, BG_SCALE)
      paintValley(ctx)
    })
  }
  return valley
}

/** Paint a kit's scenery ahead of its first frame: about half a second's work, never inside a run. */
export function preloadScenery(kit: ArtKitName): void {
  stripsOf(kit)
  if (kit === 'windmill-meadows') meadowScenery()
}

/** The soft cyan halo behind an Echo, painted once per colour: its core and how far it reaches. */
function paintGlow(rgb = '159,232,255', alpha = 0.7, r = 22): HTMLCanvasElement {
  const k = BG_SCALE
  return artCanvas(r * 2 * k, r * 2 * k, (ctx, c) => {
    const g = ctx.createRadialGradient(r * k, r * k, 2 * k, r * k, r * k, r * k)
    g.addColorStop(0, `rgba(${rgb},${alpha})`)
    g.addColorStop(1, `rgba(${rgb},0)`)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, c.width, c.height)
  })
}

/** A level's own windmill, in world pixels: its hub, the ground its tower stands on, and its angle. */
export interface NearMill {
  readonly x: number
  readonly y: number
  readonly foot: number
  readonly angle: number
}

interface Scene {
  readonly sky: HTMLCanvasElement
  readonly strips: readonly Strip[]
  readonly light: HTMLCanvasElement | null
}

/** How much of a picture's own colour is left in the evening's tones. */
const OWN_COLOUR = 0.14

/** A copy of a painted picture in other tones: each pixel by its lightness, with a little of its own colour left. */
export function toned(from: HTMLCanvasElement, tones: readonly (readonly [number, string])[]): HTMLCanvasElement {
  return artCanvas(from.width, from.height, (ctx) => {
    ctx.drawImage(from, 0, 0)
    const image = ctx.getImageData(0, 0, from.width, from.height)
    const data = image.data
    const ramp = toneRamp(tones)
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] === 0) continue
      const at = 3 * Math.round(0.3 * data[i] + 0.59 * data[i + 1] + 0.11 * data[i + 2])
      for (let c = 0; c < 3; c++) data[i + c] = ramp[at + c] * (1 - OWN_COLOUR) + data[i + c] * OWN_COLOUR
    }
    ctx.putImageData(image, 0, 0)
  })
}

/** The colour for each of the 256 steps of lightness, three numbers each. */
function toneRamp(tones: readonly (readonly [number, string])[]): Float32Array {
  const ramp = new Float32Array(256 * 3)
  for (let i = 0; i < 256; i++) {
    const v = i / 255
    let n = 1
    while (n < tones.length - 1 && tones[n][0] < v) n++
    const [a, from] = tones[n - 1]
    const [b, to] = tones[n]
    const t = Math.max(0, Math.min(1, (v - a) / (b - a)))
    const [p, q] = [hexRgb(from), hexRgb(to)]
    for (let c = 0; c < 3; c++) ramp[i * 3 + c] = p[c] + (q[c] - p[c]) * t
  }
  return ramp
}

/** The harbour's strips in the evening, painted once and kept: every level with an evening shares them. */
const eveningStrips = new WeakMap<readonly Strip[], readonly Strip[]>()
function duskStrips(strips: readonly Strip[]): readonly Strip[] {
  let dusk = eveningStrips.get(strips)
  if (dusk === undefined) {
    dusk = strips.map((strip) => ({ ...strip, canvas: toned(strip.canvas, HARBOUR_DUSK) }))
    eveningStrips.set(strips, dusk)
  }
  return dusk
}

export class Background {
  private readonly ctx: CanvasRenderingContext2D
  private sky: HTMLCanvasElement | null = null
  /** The level's painted-sky palette; the base `SKY` for 1-1. */
  private skyPalette: SkyPalette = SKY
  /** Painted strips per sky, built once: switching back to a visited level costs no repaint. */
  private readonly stripCache = new WeakMap<SkyPalette, readonly Strip[]>()
  /** The art kit whose scenery is up, or undefined for the base sky's three layers. */
  private kit: ArtKit | undefined
  /** Near towers by height, painted on first sight. */
  private readonly towers = new Map<number, HTMLCanvasElement>()
  /** The kit's low light, painted for the current width; null for the base sky. */
  private light: HTMLCanvasElement | null = null
  /** The Thirteenth Hour level's own sky picture (the great clock face), baked once at its largest reach. */
  private clock: HTMLCanvasElement | null = null
  private clockFace: { readonly fromCol: number; readonly toCol: number; readonly startR: number; readonly endR: number; readonly anchors: readonly { readonly col: number; readonly x: number; readonly y: number }[] } | null = null
  /** The clock face's centre on the screen, reused every frame (no per-frame object). */
  private readonly clockCentre = { x: 0, y: 0 }
  /** B-3's own sky picture (the Clockmaker's Yard), baked once at its logical size, and where it stands per part. */
  private yard: HTMLCanvasElement | null = null
  private yardSpec: { readonly w: number; readonly h: number; readonly anchors: readonly { readonly col: number; readonly x: number; readonly y: number }[] } | null = null
  /** The same scene in a golden evening, for a kit that asks for one: painted with the level, so nothing waits for it in play. */
  private evening: Scene | null = null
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
    this.canvas = canvas
    this.ctx = context2d(canvas)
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

  /** After a restored context: the painted layer stays smooth. */
  restoreContexts(): void {
    this.ctx.imageSmoothingEnabled = true
  }

  /** Blank the painted layer (a frame that met a still-lost picture must never be shown half). */
  clear(): void {
    const ctx = this.ctx
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
    ctx.restore()
  }

  /** Switch to a level's painted sky: reuse its cached strips and repaint the gradient. */
  setSky(sky: SkyPalette, kit?: ArtKit): void {
    if (sky === this.skyPalette && kit === this.kit) return
    this.skyPalette = sky
    this.kit = kit
    this.strips = kit === undefined ? this.stripsFor(sky) : kitStripsFor(kit)
    if (kit?.name === 'thirteenth-hour' && kit.clockFace !== undefined) {
      this.clockFace = kit.clockFace
      this.clock = paintThirteenthClock(kit.clockFace.endR)
    } else {
      this.clockFace = null
      this.clock = null
    }
    if (kit?.name === 'thirteenth-hour' && kit.yard !== undefined) {
      this.yardSpec = kit.yard
      this.yard = paintThirteenthYard(kit.yard.w, kit.yard.h)
    } else {
      this.yardSpec = null
      this.yard = null
    }
    if (kit?.name === 'windmill-meadows' && kit.horizon?.chasm === true) valleyPicture()
    this.paintSky()
  }

  /** A sky's three parallax strips, painted on first visit and kept for every later switch. */
  private stripsFor(sky: SkyPalette): readonly Strip[] {
    let strips = this.stripCache.get(sky)
    if (strips === undefined) {
      strips = layers(sky).map((layer) => ({ layer, canvas: paintLayer(layer), top: 0 }))
      this.stripCache.set(sky, strips)
    }
    return strips
  }

  /** Paint the sky gradient and the sun glow into the offscreen canvas for the current width. */
  private paintSky(): void {
    this.sky = this.skyPicture(this.skyPalette)
    this.paintLight()
    this.evening = null
    if (this.kit?.name === 'brasswater-harbour' && this.kit.dusk === true) {
      this.evening = {
        sky: this.skyPicture(HARBOUR_DUSK_SKY),
        strips: duskStrips(this.strips),
        light: this.light === null ? null : toned(this.light, HARBOUR_DUSK),
      }
    }
  }

  /** A sky's gradient with its sun, for the current width. */
  private skyPicture(palette: SkyPalette): HTMLCanvasElement {
    const k = BG_SCALE
    const viewW = this.viewW
    const kit = this.kit === undefined ? undefined : KIT_SCENES[this.kit.name]
    return artCanvas(viewW * k, VIEW_H * k, (ctx, sky) => {
      const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H * k)
      for (const [t, colour] of skyStops(palette)) grad.addColorStop(t, colour)
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, sky.width, sky.height)
      // The sun's warm glow, high on the right (a kit places its own), kept above the haze line.
      const [r, g, b] = hexRgb(palette.sunGlow)
      const sx = viewW * (kit?.sun?.x ?? 0.78) * k
      const sy = (kit?.sun?.y ?? 52) * k
      const sun = ctx.createRadialGradient(sx, sy, 4 * k, sx, sy, (kit ? 120 : 110) * k)
      sun.addColorStop(0, `rgba(${r},${g},${b},0.85)`)
      sun.addColorStop(1, `rgba(${r},${g},${b},0)`)
      if (kit) {
        // Butter-yellow light lies along the horizon, and the sun adds to the blue rather than covering
        // it: yellow laid over cornflower turns grey, so the light goes through cream first.
        const dawn = ctx.createLinearGradient(0, 60 * k, 0, 150 * k)
        const [hr, hg, hb] = hexRgb(palette.horizon)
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
      if (kit !== undefined && kit.sun === undefined) {
        // No sun reaches a cavern: its sky is the gradient alone.
        ctx.fillStyle = grad
        ctx.fillRect(0, 0, sky.width, sky.height)
      }
    })
  }

  private paintLight(): void {
    const k = BG_SCALE
    const viewW = this.viewW
    const kit = this.kit === undefined ? undefined : KIT_SCENES[this.kit.name]
    this.light = null
    if (kit) {
      this.light = artCanvas(viewW * k, kit.lightTo * k, (ctx) => {
        ctx.scale(k, k)
        kit.light(ctx, viewW)
      })
    }
  }

  /**
   * Opaque pixels in each layer's strip above and below the haze line. In the browser check, which
   * reads the base sky, a layer that draws nothing, or anything below the line, fails. A kit's open water
   * is meant to draw below it.
   */
  layerCoverage(): { name: string; above: number; below: number }[] {
    const k = BG_SCALE
    return this.strips.map(({ layer, canvas, top }) => {
      const data = canvasPixels(canvas).data
      const split = HAZE_TOP * k
      let above = 0
      let below = 0
      for (let y = 0; y < canvas.height; y++) {
        for (let x = 0; x < canvas.width; x++) {
          if (data[(y * canvas.width + x) * 4 + 3] === 0) continue
          if (y + top < split) above++
          else below++
        }
      }
      return { name: layer.name, above, below }
    })
  }

  /**
   * Paint one frame for the camera's position, plus a halo behind each Echo (world coordinates).
   * `frames` is the simulation's own count and drives a kit's slow scenery; the base sky ignores it.
   * `mills` are a meadow level's own windmills, drawn in front of the horizon and behind the play layer, and
   * `height` is the level's own, which a kit's `sink` measures the camera against.
   */
  draw(
    cameraX: number,
    cameraY: number,
    echoes: readonly { x: number; y: number; w: number }[],
    frames = 0,
    mills: readonly NearMill[] = [],
    height = 0,
    dusk = 0,
  ): void {
    const evening = this.evening
    // At either end only one of the two scenes is drawn; between them the evening comes over the day.
    if (evening === null || dusk < 1) this.drawScene(this.sky, this.strips, this.light, cameraX, cameraY, frames, mills, height)
    if (evening !== null && dusk > 0) {
      this.ctx.globalAlpha = Math.min(1, dusk)
      this.drawScene(evening.sky, evening.strips, evening.light, cameraX, cameraY, frames, mills, height)
      this.ctx.globalAlpha = 1
    }
    const ctx = this.ctx
    const k = BG_SCALE
    const glow = this.kit === undefined ? this.glow : this.kitGlow
    for (const e of echoes) {
      const cx = (e.x + e.w / 2 - cameraX) * k
      const cy = (e.y - 8 - cameraY) * k
      ctx.drawImage(glow, cx - glow.width / 2, cy - glow.height / 2)
    }
  }

  private drawScene(
    sky: HTMLCanvasElement | null, strips: readonly Strip[], light: HTMLCanvasElement | null,
    cameraX: number, cameraY: number, frames: number, mills: readonly NearMill[], height: number,
  ): void {
    const ctx = this.ctx
    const k = BG_SCALE
    if (sky) ctx.drawImage(sky, 0, 0)
    // The Thirteenth Hour level's own sky picture: the great clock face, behind the town, nearer every part.
    if (this.clockFace !== null && this.clock !== null) {
      const face = this.clockFace
      const r = thirteenthClockRadius(face, cameraX, this.viewW)
      const centre = thirteenthClockCentre(face, cameraX, this.viewW, this.clockCentre)
      // The baked canvas is square at the largest reach; drawn at (2r + 4) logical px, its radius is r.
      const w = (2 * r + 4) * k
      const h = w
      const cx = centre.x * k
      const cy = centre.y * k
      ctx.drawImage(this.clock, cx - w / 2, cy - h / 2, w, h)
    }
    // The Thirteenth Hour level's own sky picture: the Clockmaker's Yard, behind the town, placed per part.
    if (this.yardSpec !== null && this.yard !== null) {
      const yard = this.yardSpec
      const centre = thirteenthClockCentre(yard, cameraX, this.viewW, this.clockCentre)
      const w = yard.w * k
      const h = yard.h * k
      ctx.drawImage(this.yard, centre.x * k - w / 2, centre.y * k - h / 2, w, h)
    }
    const lightOver = this.kit === undefined ? '' : KIT_SCENES[this.kit.name].lightOver
    const falls = this.kit === undefined ? undefined : KIT_SCENES[this.kit.name].falls
    const live = this.kit === undefined ? undefined : KIT_SCENES[this.kit.name].live
    const meadowKit = this.kit?.name === 'windmill-meadows' ? this.kit : undefined
    const horizon: Horizon | undefined = meadowKit?.horizon
    const openSea = this.kit?.name === 'brasswater-harbour' && this.kit.horizon?.openSea === true
    const millFactor = horizon?.millFactor
    const landmark = horizon?.mill
    const { approach, sails } = horizon ?? {}
    const sink = (Math.max(0, height - VIEW_H - cameraY) * (this.kit?.horizon?.sink ?? 0) - (horizon?.rise ?? 0)) * k
    // A kit may ask for its sun and dial to be paler while the view is inside a column (5-4's wheel room), easing
    // back to full over the six tiles after it.
    const sunOpt = (this.kit?.horizon as { readonly sunAlpha?: { readonly untilCol: number; readonly alpha: number } } | undefined)?.sunAlpha
    const sunAlpha =
      sunOpt === undefined
        ? undefined
        : sunOpt.alpha + (1 - sunOpt.alpha) * Math.max(0, Math.min(1, (cameraX - (sunOpt.untilCol * TILE - this.viewW)) / (6 * TILE)))
    for (const { layer, canvas, top } of strips) {
      if (layer.name === 'land' && horizon?.chasm === true) this.drawValley(cameraX, sink)
      const shift = layer.name === 'land' ? (horizon?.shift ?? 0) : 0
      const off =
        parallaxOffset(cameraX + (frames * (layer.drift ?? 0) - shift) / layer.factor, layer.factor, layer.width) * k
      const bob = (layer.bob ?? 0) * Math.sin((frames / BOB_F) * Math.PI * 2) * k
      const y = (layer.name === 'clouds' || layer.name === MOON_LAYER || layer.fixed === true ? 0 : sink + bob) + top
      if (openSea && layer.once !== undefined) {
        // Once, from the level's start on, and only as far as the strip's own pictures go.
        const x = -cameraX * layer.factor * k
        const w = Math.min(canvas.width, layer.once * k)
        if (x + w > 0) ctx.drawImage(canvas, 0, 0, w, canvas.height, x, y, w, canvas.height)
        continue
      }
      const pale = layer.name === 'sun' && sunAlpha !== undefined && sunAlpha < 1
      if (pale) {
        ctx.save()
        ctx.globalAlpha = sunAlpha!
      }
      for (let x = -off; x < this.viewW * k; x += canvas.width) ctx.drawImage(canvas, x, y)
      if (layer.name === falls?.over) {
        for (const fall of falls.runs) {
          for (let x = -off; x < this.viewW * k; x += canvas.width) this.drawFall(fall, x, sink, frames, falls.streaks)
        }
      }
      if (live !== undefined) {
        for (let x = -off; x < this.viewW * k; x += canvas.width) {
          ctx.save()
          ctx.translate(x, layer.fixed === true ? 0 : sink)
          ctx.scale(k, k)
          live(ctx, layer.name, frames)
          ctx.restore()
        }
      }
      if (pale) ctx.restore()
      if (layer.name === lightOver && light !== null) ctx.drawImage(light, 0, sink)
      // The great mill stands on its hill, unless the level brings it forward of the crest.
      if (meadowKit !== undefined && layer.name === 'land' && millFactor === undefined && landmark === undefined && approach === undefined) {
        for (let x = -off; x < this.viewW * k; x += canvas.width) this.drawHorizonMill(x, sink, frames)
      }
      if (layer.name === 'crest' && millFactor !== undefined && landmark === undefined) {
        this.drawHorizonMill(((horizon?.shift ?? 0) - cameraX * millFactor) * k, sink, frames)
      }
    }
    if (approach !== undefined) this.drawApproach(approach, cameraX, cameraY, frames)
    if (sails !== undefined) {
      this.drawSails((sails.col * TILE - cameraX) * k, (sails.row * TILE - cameraY) * k, sails.reach * k, frames)
    }
    if (landmark !== undefined) {
      const [x, y, foot] = [landmark.col, landmark.hubRow, landmark.footRow].map((t) => t * TILE)
      const angle = 0.42 + (frames / SAIL_TURN_F) * Math.PI * 2
      this.drawNearMill({ x, y, foot, angle }, cameraX, cameraY, (foot - y) / (MILL.base - MILL.hubY))
    }
    if (meadowKit !== undefined) for (const m of mills) this.drawNearMill(m, cameraX, cameraY)
  }

  /** The valley under a chasm level, scrolling with the hills it runs down from. */
  private drawValley(cameraX: number, sink: number): void {
    const k = BG_SCALE
    const valley = valleyPicture()
    const off = parallaxOffset(cameraX, VALLEY.factor, VALLEY.width) * k
    for (let x = -off; x < this.viewW * k; x += valley.width) this.ctx.drawImage(valley, x, VALLEY.top * k + sink)
  }

  /** The moving part of a fall on a strip whose left edge is at `x`: a window on its sliding streaks. */
  private drawFall(fall: Fall, x: number, sink: number, frames: number, paint: (c: CanvasRenderingContext2D, fall: Fall) => void): void {
    const k = BG_SCALE
    const left = x + fall.x * k
    if (left > this.viewW * k || left + fall.w * k < 0) return
    const canvas = streaksOf(fall, paint)
    const h = canvas.height / 2
    const slide = ((frames % FALL_FRAMES) / FALL_FRAMES) * h
    this.ctx.drawImage(canvas, 0, h - slide, canvas.width, h, left, fall.top * k + sink, canvas.width, h)
  }

  /**
   * A level's own mill at its place in the world: the tower, then the sails on the prop's own angle. The
   * prop's sails are as long as its treads need; a landmark's are the horizon mill's, at `sailScale`.
   */
  private drawNearMill(m: NearMill, cameraX: number, cameraY: number, sailScale?: number): void {
    const ctx = this.ctx
    const k = BG_SCALE
    const cx = (m.x - cameraX) * k
    const cy = (m.y - cameraY) * k
    const { nearSails, sails } = meadowScenery()
    const art = sailScale === undefined ? nearSails : sails
    const half = (art.width / 2) * (sailScale ?? 1)
    if (cx + half < 0 || cx - half > this.viewW * k) return
    const hubH = m.foot - m.y
    const tower = this.towerFor(hubH)
    ctx.drawImage(tower, cx - tower.width / 2, cy - NEAR_MILL.head(hubH) * k)
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(m.angle)
    ctx.drawImage(art, -half, -half, half * 2, half * 2)
    ctx.restore()
  }

  /** The kit's four sails about a hub, `reach` canvas px long. */
  private drawSails(cx: number, cy: number, reach: number, frames: number): void {
    if (cx + reach < 0 || cx - reach > this.canvas.width || cy + reach < 0 || cy - reach > this.canvas.height) return
    const ctx = this.ctx
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(0.42 + (frames / SAIL_TURN_F) * Math.PI * 2)
    ctx.drawImage(meadowScenery().nearSails, -reach, -reach, reach * 2, reach * 2)
    ctx.restore()
  }

  /** The mill a level walks up to: it grows with the camera's way, and ends behind the building it is. */
  private drawApproach(a: MillApproach, cameraX: number, cameraY: number, frames: number): void {
    const k = BG_SCALE
    const wall = (a.wallCol * TILE - cameraX) * k
    if (wall <= 0) return
    const t = Math.min(1, Math.max(0, cameraX / (a.over * TILE)))
    const scale = a.fromScale * (a.toScale / a.fromScale) ** t
    const x = ((a.fromCol + (a.toCol - a.fromCol) * t) * TILE - cameraX) * k
    const foot = (a.footRow * TILE - cameraY) * k
    const hubH = MILL.base - MILL.hubY
    // Painted once at its largest and drawn smaller, so it is sharp all the way.
    const full = Math.round(hubH * a.toScale)
    const tower = this.towerFor(full)
    const s = (hubH * scale) / full
    const hub = foot - hubH * scale * k
    const ctx = this.ctx
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 0, wall, this.canvas.height)
    ctx.clip()
    ctx.drawImage(tower, x - (tower.width * s) / 2, hub - NEAR_MILL.head(full) * k * s, tower.width * s, tower.height * s)
    if (a.bell === true) {
      ctx.save()
      ctx.translate(x, foot)
      ctx.scale(scale * k, scale * k)
      paintGalleryBell(ctx, 0.12 * Math.sin(frames / 40))
      ctx.restore()
    }
    this.drawSails(x, hub, (MILL.sailR + 2) * scale * k, frames)
    ctx.restore()
  }

  /** The near mill's tower for a hub `hubH` px over its foot, painted on first sight. */
  private towerFor(hubH: number): HTMLCanvasElement {
    let tower = this.towers.get(hubH)
    if (tower === undefined) {
      tower = artCanvas(NEAR_MILL.halfW(hubH) * 2 * BG_SCALE, (NEAR_MILL.head(hubH) + hubH) * BG_SCALE, (tctx) => {
        tctx.scale(BG_SCALE, BG_SCALE)
        paintNearTower(tctx, hubH)
      })
      this.towers.set(hubH, tower)
    }
    return tower
  }

  /** The horizon's mill on a strip whose left edge is at `x`: tower, then its turning sails. */
  private drawHorizonMill(x: number, sink: number, frames: number): void {
    const ctx = this.ctx
    const k = BG_SCALE
    const { mill, sails } = meadowScenery()
    const half = sails.width / 2
    const cx = x + MILL.x * k
    // The strip carries its long shadow too, so it is culled by more than the sails' reach.
    if (cx + half * 2 < 0 || cx - half * 2 > this.viewW * k) return
    ctx.drawImage(mill.canvas, x + mill.x, sink + mill.y)
    ctx.save()
    ctx.translate(cx, MILL.hubY * k + sink)
    ctx.rotate(0.42 + (frames / SAIL_TURN_F) * Math.PI * 2)
    ctx.drawImage(sails, -half, -half)
    ctx.restore()
  }
}
