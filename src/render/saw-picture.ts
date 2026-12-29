// What a saw looks like, in both styles: one round blade that comes out of a slot in a floor, a wall or a ceiling.
//
// It has three states, and each has a shape of its own, so that a still picture without colour tells them apart. IN is a
// shut slot, flush with its surface, and nothing stands in the way. WARNING is the open slot, its two lids standing up
// like little doors and the rim of the blade shivering between them. OUT is the whole blade, bright teeth and all, as
// wide as its cells.

import { SAW_CUT_F, SAW_PERIOD_F, sawState, type SawState } from '../game/forces.ts'
import { TILE } from '../physics/constants.ts'
import type { TileMap } from '../physics/tilemap.ts'
import { INK, TEMPEST_PAINT as P, TEMPEST_TERRAIN as T, TEMPEST_THEME, type Palette } from './art/palette.ts'
import { findSaws, type Saw } from '../game/saw-blade.ts'

/** The colours of a style. */
export interface SawInks {
  readonly outline: string
  /** The teeth, the brightest thing on it. */
  readonly tooth: string
  readonly face: string
  readonly faceDark: string
  readonly hole: string
  /** The warning colour, and the light in it. */
  readonly warn: string
  readonly warnLit: string
  readonly lampOff: string
  /** The slot's lids. */
  readonly lid: string
  readonly lidEdge: string
}

export const TEMPEST_SAW: SawInks = {
  outline: { ...INK, ...TEMPEST_THEME.ink }.outline, tooth: T.lip, face: T.panelDark, faceDark: T.trimDark, hole: T.hole,
  warn: T.hazard, warnLit: P.lampLit, lampOff: T.bodyDeep, lid: P.pipe, lidEdge: T.trimLit,
}
export const plainSaw = (ink: Palette): SawInks => ({
  outline: ink.outline, tooth: ink.white, face: ink.steelPale, faceDark: ink.steel, hole: ink.steelDeep,
  warn: ink.amber, warnLit: ink.brassLight, lampOff: ink.brassDark, lid: ink.steelMid, lidEdge: ink.steelPale,
})

/** How deep a slot lies in its surface. */
export const SLOT_DEPTH = 5
/** How far the open lids and the rim of the blade reach out while it warns. */
export const WARN_REACH = 6
/** One tooth takes the place of the next in this many frames, so no spot lights up more than three times a second; on a small blade, where the shiver of the warning lies under the teeth, it takes longer. */
const TOOTH_F = 24
const SMALL_TOOTH_F = 40
const TOOTH_PX = 13
/** A turning blade shows a new picture this often, and a shivering one moves this often. */
const TURN_F = 2
const SHIVER_F = 12
/** Teeth to one hole in the face. */
const HOLE_TEETH = 2

/** Which of its pictures a saw shows. */
function sawFrame(frame: number, still: boolean): { readonly state: SawState; readonly step: number } {
  const state = sawState(frame)
  if (still || state === 'in') return { state, step: 0 }
  const t = ((frame % SAW_PERIOD_F) + SAW_PERIOD_F) % SAW_PERIOD_F
  // The shiver is counted back from the cut, so that it ends high, just before the blade jumps out.
  return { state, step: state === 'out' ? Math.floor(t / TURN_F) : Math.floor((SAW_PERIOD_F - 1 - t) / SHIVER_F) % 2 }
}

/** The pictures of the saws in one style. */
export class SawPictures {
  private readonly inks: SawInks
  private readonly pictures = new Map<string, HTMLCanvasElement>()
  private readonly maps = new WeakMap<TileMap, readonly Saw[]>()

  constructor(inks: SawInks) {
    this.inks = inks
  }

  /** The saws of a map: found once, and all their pictures painted with it, so that none is painted in the middle of play. */
  of(map: TileMap): readonly Saw[] {
    let saws = this.maps.get(map)
    if (saws === undefined) {
      saws = findSaws(map)
      this.maps.set(map, saws)
      for (const saw of saws) {
        this.picture(saw, 'in', 0)
        for (const step of [0, 1]) this.picture(saw, 'warning', step)
        for (let step = 0; step * TURN_F < SAW_CUT_F; step++) this.picture(saw, 'out', step)
      }
    }
    return saws
  }

  /**
   * A faint outline of each tall blade's wheel while it warns (B-4 alone, `sawWarningOutline`): the
   * blade's full circle in dots, so a three-tile blade's height is visible before it comes out. Only
   * the blades at least three tiles tall; the small ones already read as one tile. Drawing only.
   */
  drawWarningOutlines(
    ctx: CanvasRenderingContext2D,
    map: TileMap,
    frame: number,
    still: boolean,
    seen: (x: number, y: number, w: number, h: number) => boolean,
    ink: string,
    rim: string = INK.outline,
    alpha = 0.7,
  ): void {
    const saws = this.of(map)
    if (saws.length === 0) return
    const { state } = sawFrame(frame, still)
    if (state !== 'warning') return
    // Two-pixel dots in a darker rim: a thin single-pixel amber dot disappears against the bright sky.
    const dots: { px: number; py: number }[] = []
    for (const saw of saws) {
      if (saw.out < 3 * TILE) continue
      if (!seen(saw.x - SLOT_DEPTH, saw.y - SLOT_DEPTH, saw.w + 2 * SLOT_DEPTH, saw.h + 2 * SLOT_DEPTH)) continue
      const r = saw.r - 0.5
      const steps = Math.max(24, Math.round((2 * Math.PI * r) / 2))
      for (let i = 0; i < steps; i++) {
        if (i % 2 === 1) continue
        const a = (i / steps) * Math.PI * 2
        dots.push({ px: Math.round(saw.cx + Math.cos(a) * r - 1), py: Math.round(saw.cy + Math.sin(a) * r - 1) })
      }
    }
    ctx.fillStyle = rim
    ctx.globalAlpha = alpha
    for (const { px, py } of dots) ctx.fillRect(px - 1, py - 1, 4, 4)
    ctx.fillStyle = ink
    ctx.globalAlpha = Math.min(1, alpha + 0.2)
    for (const { px, py } of dots) ctx.fillRect(px, py, 2, 2)
    ctx.globalAlpha = 1
  }

  /** Draw the saws of a map that are in view, over the walls they come out of. */
  draw(ctx: CanvasRenderingContext2D, map: TileMap, frame: number, still: boolean, seen: (x: number, y: number, w: number, h: number) => boolean): void {
    const saws = this.of(map)
    if (saws.length === 0) return
    const { state, step } = sawFrame(frame, still)
    for (const saw of saws) {
      if (!seen(saw.x - SLOT_DEPTH, saw.y - SLOT_DEPTH, saw.w + 2 * SLOT_DEPTH, saw.h + 2 * SLOT_DEPTH)) continue
      ctx.drawImage(this.picture(saw, state, step), saw.side === 'left' ? saw.x - SLOT_DEPTH : saw.x, saw.side === 'ceiling' ? saw.y - SLOT_DEPTH : saw.y)
    }
  }

  private picture(saw: Saw, state: SawState, step: number): HTMLCanvasElement {
    const key = `${saw.side} ${saw.long} ${saw.out} ${state} ${step}`
    let picture = this.pictures.get(key)
    if (picture === undefined) {
      const flat = saw.side === 'floor' || saw.side === 'ceiling'
      const [w, h] = flat ? [saw.long, saw.out + SLOT_DEPTH] : [saw.out + SLOT_DEPTH, saw.long]
      picture = document.createElement('canvas')
      picture.width = w
      picture.height = h
      const ctx = picture.getContext('2d')
      if (!ctx) throw new Error('no 2d context')
      // `along` runs along the surface; `up` counts away from it: 0 is the first pixel in the open, -1 the first in the wall.
      paintSaw(saw, state, step, this.inks, (along, up, ink) => {
        const deep = up + SLOT_DEPTH
        const [x, y] =
          saw.side === 'floor' ? [along, h - 1 - deep]
          : saw.side === 'ceiling' ? [along, deep]
          : saw.side === 'left' ? [deep, along]
          : [w - 1 - deep, along]
        ctx.fillStyle = ink
        ctx.fillRect(x, y, 1, 1)
      })
      this.pictures.set(key, picture)
    }
    return picture
  }
}

type Put = (along: number, up: number, ink: string) => void
type Box = (along: number, up: number, w: number, h: number, ink: string) => void

function paintSaw(saw: Saw, state: SawState, step: number, inks: SawInks, put: Put): void {
  const box: Box = (along, up, w, h, ink) => {
    for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) put(along + i, up + j, ink)
  }
  paintSlot(saw.long, state, inks, box)
  if (state === 'out') {
    // The arm that holds it, seen where the blade stands clear of its surface.
    if (saw.mid > 0) {
      box(saw.long / 2 - 3, 0, 6, Math.ceil(saw.mid), inks.outline)
      box(saw.long / 2 - 2, 0, 4, Math.ceil(saw.mid), inks.faceDark)
    }
    paintBlade(saw, saw.mid, saw.out, (step * TURN_F) / (saw.r < TILE ? SMALL_TOOTH_F : TOOTH_F), inks, false, put)
  }
  if (state === 'warning') {
    const reach = WARN_REACH - 1 - step
    // Turned so that a tooth's tip is the highest point of the rim.
    paintBlade(saw, reach - saw.r, reach, 0.9, inks, true, put)
    // The lids stand up at either end of the slot.
    for (const end of [0, saw.long - 3]) {
      box(end, 0, 3, WARN_REACH, inks.outline)
      box(end + 1, 0, 1, WARN_REACH - 1, inks.warn)
    }
  }
}

/** The slot, all of it inside the surface. Shut it is a plate one can walk on, with a seam; open it is a dark hole with a glow in it. */
function paintSlot(long: number, state: SawState, inks: SawInks, box: Box): void {
  box(0, -SLOT_DEPTH, long, SLOT_DEPTH, inks.outline)
  if (state === 'in') {
    box(0, -1, long, 1, inks.lidEdge)
    box(1, 1 - SLOT_DEPTH, long - 2, SLOT_DEPTH - 2, inks.lid)
    box(3, -3, long - 6, 1, inks.hole)
  } else {
    box(3, 1 - SLOT_DEPTH, long - 6, SLOT_DEPTH - 1, inks.hole)
    box(3, 1 - SLOT_DEPTH, long - 6, 1, inks.warn)
  }
  // A lamp at either end.
  for (const end of [1, long - 3]) box(end, 1 - SLOT_DEPTH, 2, 2, state === 'in' ? inks.lampOff : inks.warnLit)
}

/**
 * The blade with its middle `mid` px over the surface, turned on by `turn` teeth: what of it lies in the open, up to
 * `top`. A plate of pale steel with hooked teeth: each rises slowly and breaks off, and the gap before it is dark. While
 * it warns only its rim is in sight, and that is orange, not bright.
 */
function paintBlade(saw: Saw, mid: number, top: number, turn: number, inks: SawInks, warns: boolean, put: Put): void {
  const { r, long } = saw
  const holes = Math.max(3, Math.round((2 * Math.PI * r) / TOOTH_PX / HOLE_TEETH))
  const teeth = holes * HOLE_TEETH
  const deep = warns ? 2.5 : Math.min(6, r * 0.3)
  const hub = Math.max(2.5, r * 0.2)
  const groove = r * 0.6
  for (let up = 0; up < top; up++) {
    for (let along = 0; along < long; along++) {
      const [dx, dy] = [along + 0.5 - long / 2, up + 0.5 - mid]
      const d = Math.hypot(dx, dy)
      const at = (Math.atan2(dx, dy) / (2 * Math.PI)) * teeth - turn
      // 0 at a tooth's tip, 1 where the next one begins.
      const back = 1 - (((at % 1) + 1) % 1)
      // The dark of the gaps belongs to the blade: all that hurts is drawn.
      if (d > r - 0.3) continue
      const steel = r - 0.6 - back * deep
      const spoke = (((at / HOLE_TEETH) % 1) + 1) % 1
      put(
        along, up,
        d > steel ? inks.outline
        : warns ? inks.warn
        : d > r - deep - 2 ? inks.tooth
        : d < hub - 1.2 ? inks.warn
        : d < hub ? inks.outline
        : r >= TILE && Math.abs(d - groove) < 1.6 && spoke > 0.3 ? inks.hole
        : inks.face,
      )
    }
  }
}
