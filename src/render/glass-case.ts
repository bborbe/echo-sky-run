// A closed glass case: a brass frame and a pane in front of what is inside, so a creature or a switch in it
// reads as shut in and out of Pip's reach. Drawing only: the walls are the map's own solid tiles.
import { TILE } from '../physics/constants.ts'
import type { Palette } from './art/palette.ts'

/** Where a case stands, in tiles. */
export interface GlassCase {
  readonly col: number
  readonly row: number
  readonly cols: number
  readonly rows: number
  /** True when the box's outer ring of tiles is the case's own frame; false for a window in a wall (a thin rim). */
  readonly framed: boolean
  /**
   * True for a framed case with a dark inside: a thin frame round a near-black panel (the look's
   * outline ink), so what is shut inside it (B-1's golden Royal Beetle and its spikes) stands out
   * against it. Absent on every live case (5-1's cage keeps its glass over the background).
   */
  readonly dark?: boolean
}

type Ctx = CanvasRenderingContext2D

/** The dark inside's frame width, in px: a dark outline and a brass line round the deep-slate panel. */
export const DARK_CASE_RIM_PX = 3

/** The inside box of a dark case: the box inside its thin rim, down to the floor the case stands on. */
function darkInside(c: GlassCase): { readonly x: number; readonly y: number; readonly w: number; readonly h: number } {
  return {
    x: c.col * TILE + DARK_CASE_RIM_PX,
    y: c.row * TILE + DARK_CASE_RIM_PX,
    w: c.cols * TILE - 2 * DARK_CASE_RIM_PX,
    h: c.rows * TILE - DARK_CASE_RIM_PX,
  }
}

/** The case's frame, over the solid tiles that make it. `framed` cases only. */
export function drawCaseFrame(ctx: Ctx, c: GlassCase, palette: Palette): void {
  if (!c.framed) return
  if (c.dark === true) {
    drawDarkCaseFrame(ctx, c, palette)
    return
  }
  const x = c.col * TILE
  const y = c.row * TILE
  const w = c.cols * TILE
  const h = c.rows * TILE
  bar(ctx, x, y, TILE, h, palette)
  bar(ctx, x + w - TILE, y, TILE, h, palette)
  bar(ctx, x, y, w, TILE, palette)
  // A rivet at every tile, so the frame reads as metal plates and not as ground.
  for (let i = 0; i < c.cols; i++) rivet(ctx, x + i * TILE + 7, y + 7, palette)
  for (let i = 1; i < c.rows; i++) {
    rivet(ctx, x + 7, y + i * TILE + 7, palette)
    rivet(ctx, x + w - TILE + 7, y + i * TILE + 7, palette)
  }
}

/** A dark case's frame: the near-black inside, then the thin rim round its top and sides (the floor is its foot). */
function drawDarkCaseFrame(ctx: Ctx, c: GlassCase, palette: Palette): void {
  const x = c.col * TILE
  const y = c.row * TILE
  const w = c.cols * TILE
  const h = c.rows * TILE
  const inside = darkInside(c)
  // The whole box in the look's outline ink first, then the thin rim: a brass line and a lit top edge.
  ctx.fillStyle = palette.outline
  ctx.fillRect(x, y, w, h)
  ctx.fillStyle = palette.brass
  ctx.fillRect(x + 1, y + 1, w - 2, DARK_CASE_RIM_PX - 2)
  ctx.fillRect(x + 1, y + 1, DARK_CASE_RIM_PX - 2, h - 1)
  ctx.fillRect(x + w - (DARK_CASE_RIM_PX - 1), y + 1, DARK_CASE_RIM_PX - 2, h - 1)
  ctx.fillStyle = palette.brassLight
  ctx.fillRect(x + 1, y + 1, w - 2, 1)
  // The inside itself, clean of the rim's fill where the bars ran into it.
  ctx.fillStyle = palette.outline
  ctx.fillRect(inside.x, inside.y, inside.w, inside.h)
}

/** The pane, over everything inside the case: a faint blue, two slanting lights and a bright rim. */
export function drawCasePane(ctx: Ctx, c: GlassCase, palette: Palette): void {
  const inset = c.framed && c.dark !== true ? 1 : 0
  const dark = c.framed === true && c.dark === true
  const box = dark ? darkInside(c) : null
  const x = box === null ? (c.col + inset) * TILE : box.x
  const y = box === null ? (c.row + inset) * TILE : box.y
  const w = box === null ? (c.cols - 2 * inset) * TILE : box.w
  const h = box === null ? (c.rows - inset) * TILE : box.h
  ctx.globalAlpha = 0.16
  ctx.fillStyle = palette.echo
  ctx.fillRect(x, y, w, h)
  // No light streaks over a dark case: they would cross what is shut inside it (B-1's Royal Beetle).
  if (c.dark !== true) {
    ctx.globalAlpha = 0.4
    ctx.fillStyle = palette.echoRim
    for (const [from, wide] of [[0.22, 5], [0.22 + 9 / w, 2]] as const) {
      for (let r = 0; r < h; r++) {
        const at = Math.round(x + w * from + (h - r) / 2)
        const left = Math.max(x, at)
        const right = Math.min(x + w, at + wide)
        if (right > left) ctx.fillRect(left, y + r, right - left, 1)
      }
    }
  }
  ctx.globalAlpha = 1
  ctx.fillStyle = palette.brassDark
  ctx.fillRect(x, y, w, 1)
  ctx.fillRect(x, y + h - 1, w, 1)
  ctx.fillRect(x, y, 1, h)
  ctx.fillRect(x + w - 1, y, 1, h)
}

function bar(ctx: Ctx, x: number, y: number, w: number, h: number, palette: Palette): void {
  ctx.fillStyle = palette.outline
  ctx.fillRect(x, y, w, h)
  ctx.fillStyle = palette.brass
  ctx.fillRect(x + 1, y + 1, w - 2, h - 2)
  ctx.fillStyle = palette.brassLight
  ctx.fillRect(x + 1, y + 1, w - 2, 2)
  ctx.fillStyle = palette.brassDark
  ctx.fillRect(x + 1, y + h - 3, w - 2, 2)
}

function rivet(ctx: Ctx, x: number, y: number, palette: Palette): void {
  ctx.fillStyle = palette.brassDark
  ctx.fillRect(x, y, 2, 2)
}
