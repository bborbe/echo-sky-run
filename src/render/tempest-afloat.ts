// Pip and an Echo in Tempest Works' water. The simulation lays both exactly on the surface; drawn like that they stand
// on it with dry feet. So the picture lets them sink in a little and washes the water over what is under its line, thin
// enough to see them through it. Nothing here is read by a rule.

import { TILE } from '../physics/constants.ts'
import { FLOW_LEFT, FLOW_RIGHT, SPARK_EEL, WATER, isSolid, tileAt, type TileMap } from '../physics/tilemap.ts'
import { TEMPEST_PAINT as P } from './art/palette.ts'

type Ctx = CanvasRenderingContext2D
interface Box {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

/**
 * How far under the surface's row the feet of who floats are drawn, and an Echo's underside. An Echo is a step: who
 * jumps off it must see how much room there is over his head, so it and its rider are drawn where they are, but for a px.
 */
export const PIP_SINK = 7
export const ECHO_SINK = 1
/** The bright line of the water lies this far under the top of its tile (`tempest-machines.ts`). */
export const SKIN = 2
/** How thick the water lies over what is under it: thin enough for his outline. */
const WASH = 0.5

const isWater = (ch: string): boolean => ch === WATER || ch === FLOW_RIGHT || ch === FLOW_LEFT || ch === SPARK_EEL

/** True where a column has an open water surface at `row`. */
function openWater(map: TileMap, col: number, row: number): boolean {
  if (col < 0 || col >= map.cols || row < 0 || row >= map.rows) return false
  if (!isWater(tileAt(map, col, row))) return false
  return row === 0 || (!isWater(tileAt(map, col, row - 1)) && !isSolid(tileAt(map, col, row - 1)))
}

/** A bank one can walk out on: solid at the surface's row, and nothing on it. */
function bank(map: TileMap, col: number, row: number): boolean {
  if (col < 0 || col >= map.cols || row < 1) return false
  return isSolid(tileAt(map, col, row)) && !isSolid(tileAt(map, col, row - 1))
}

/** The top of the water a box lies on or is in, in level px, or null when it touches none with an open surface. */
export function surfaceAt(map: TileMap, box: Box): number | null {
  const feet = box.y + box.h
  const [from, to] = [Math.floor(box.x / TILE), Math.floor((box.x + box.w - 0.01) / TILE)]
  for (let row = Math.floor((feet + 0.5) / TILE); row >= 0 && (row + 1) * TILE > box.y; row--) {
    for (let col = from; col <= to; col++) if (openWater(map, col, row)) return row * TILE
  }
  return null
}

/**
 * How far to draw a box under where it is: up to `most` px, less by what is under water already, so that who comes up
 * from below slows into his place. Beside a bank it is no more than the distance to it, so he wades out in a few steps.
 */
export function sinkOf(map: TileMap, box: Box, most: number): number {
  const line = surfaceAt(map, box)
  if (line === null) return 0
  const row = line / TILE
  let sink = most - (box.y + box.h - line)
  const [left, right] = [box.x, box.x + box.w]
  for (let col = Math.floor((left - most) / TILE); col <= Math.floor((right + most) / TILE); col++) {
    if (bank(map, col, row)) sink = Math.min(sink, Math.max(0, col * TILE - right, left - (col + 1) * TILE))
  }
  return Math.max(0, Math.round(sink))
}

/**
 * How much of the water's wash lies over a box, 0 to 1. In the deep he is bright, for there he has to be seen; the wash
 * comes on over the last tile up to the surface, and as he swims out from under a ceiling, never at once.
 */
function washOf(map: TileMap, box: Box): number {
  const line = surfaceAt(map, box)
  if (line === null) return 0
  let open = 0
  for (let col = Math.floor(box.x / TILE); col * TILE < box.x + box.w; col++) {
    if (openWater(map, col, line / TILE)) open += Math.min(box.x + box.w, (col + 1) * TILE) - Math.max(box.x, col * TILE)
  }
  return Math.min(1, Math.max(0, 1 - (box.y - line) / TILE)) * (open / box.w)
}

/** Draws what floats. One for each painter: it keeps a single scratch picture. */
export class Afloat {
  /** Made with the first swimmer. */
  private scratch: { readonly canvas: HTMLCanvasElement; readonly ctx: Ctx } | null = null

  private pad(): { readonly canvas: HTMLCanvasElement; readonly ctx: Ctx } {
    if (this.scratch !== null) return this.scratch
    const canvas = document.createElement('canvas')
    canvas.width = 64
    canvas.height = 64
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('no 2d context')
    return (this.scratch = { canvas, ctx })
  }

  /**
   * A sprite at (x, y), `w` by `h`, with the water washed over what is under `line`, as much as `box`, where he is,
   * asks for: only over the sprite itself, so a charged stretch around him stays as bright as it is.
   */
  drawWashed(ctx: Ctx, img: HTMLCanvasElement, x: number, y: number, w: number, h: number, line: number, map: TileMap, box: Box): void {
    const { canvas, ctx: s } = this.pad()
    s.globalCompositeOperation = 'source-over'
    s.clearRect(0, 0, 64, 64)
    s.drawImage(img, 0, 0, w, h)
    s.globalCompositeOperation = 'source-atop'
    s.globalAlpha = WASH * washOf(map, box)
    s.fillStyle = P.pool
    s.fillRect(0, Math.max(0, line + SKIN - y), w, h)
    s.globalAlpha = 1
    ctx.drawImage(canvas, 0, 0, w, h, x, y, w, h)
  }

  /**
   * The water's line in front of what cuts it, from `left` to `right`, and the rings it sends out to both sides; ahead
   * of who swims, a small wave. `clock` 0 holds the rings still. Only where there is water, never on the bank. In front
   * of an Echo the line is duller, so that its platform stays the brightest thing there; the water comes up to its
   * underside, and foam laps over both ends of its lower edge.
   */
  drawLap(ctx: Ctx, map: TileMap, line: number, left: number, right: number, vx: number, clock: number, raft = false): void {
    const row = line / TILE
    const y = line + SKIN
    const dash = (x: number, dy: number, w: number): void => {
      for (let i = 0; i < w; i++) if (openWater(map, Math.floor((x + i) / TILE), row)) ctx.fillRect(x + i, y + dy, 1, 1)
    }
    ctx.fillStyle = raft ? P.waterDeep : P.waterLit
    dash(left - 1, 0, right - left + 2)
    if (raft) {
      dash(left, -1, right - left)
      ctx.fillStyle = P.foam
      for (const x of [left - 1, right - 5]) dash(x, -2, 6)
    }
    ctx.fillStyle = P.waterLit
    // A ring goes out four px and starts again: a spot of it lights up once in 48 frames.
    const out = Math.floor(clock / 12) % 4
    dash(left - 4, -1, 4)
    dash(right, -1, 4)
    dash(left - 9 - out, -1, 3)
    dash(right + 6 + out, -1, 3)
    if (Math.abs(vx) < 0.6) return
    const ahead = vx > 0 ? right : left - 3
    dash(ahead, -2, 3)
    dash(vx > 0 ? ahead + 1 : ahead - 1, -3, 3)
  }

}

/** The two inks a floating Echo's ripple is drawn in: the ring near the board and the ring further out. */
export interface RippleInks {
  readonly foam: string
  readonly light: string
}

/**
 * The ripple of an Echo that floats on the water: two light rings round its board, both wider than the
 * board (32 px), spreading slowly out from it in front of the board. `clock` 0 holds them still
 * (reduced motion). Only where there is open water, never on the bank or off the map. The draw loop
 * calls it for every floating Echo every frame, so it allocates nothing: no closures, no scratch boxes.
 */
export function drawRipple(ctx: Ctx, map: TileMap, line: number, cx: number, clock: number, ink: RippleInks): void {
  const row = line / TILE
  const cy = line + SKIN
  for (let k = 0; k < 2; k++) {
    // Two rings, half a cycle apart: each grows out from just wider than the board and fades as it goes.
    const t = ((((clock + k * 36) % 72) + 72) % 72) / 72
    const a = 18 + t * 14
    const b = 2 + t * 3
    ctx.fillStyle = k === 0 ? ink.foam : ink.light
    const last = Math.round(a)
    for (let i = -last; i <= last; i++) {
      const x = cx + i
      const col = Math.floor(x / TILE)
      if (col < 0 || col >= map.cols || row < 0 || row >= map.rows) continue
      if (!openWater(map, col, row)) continue
      const yoff = Math.round(b * Math.sqrt(Math.max(0, 1 - (i / a) ** 2)))
      if (yoff === 0) ctx.fillRect(x, cy, 1, 1)
      else {
        ctx.fillRect(x, cy - yoff, 1, 1)
        ctx.fillRect(x, cy + yoff, 1, 1)
      }
    }
  }
}
