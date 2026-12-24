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
}

type Ctx = CanvasRenderingContext2D

/** The case's frame, over the solid tiles that make it. `framed` cases only. */
export function drawCaseFrame(ctx: Ctx, c: GlassCase, palette: Palette): void {
  if (!c.framed) return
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

/** The pane, over everything inside the case: a faint blue, two slanting lights and a bright rim. */
export function drawCasePane(ctx: Ctx, c: GlassCase, palette: Palette): void {
  const inset = c.framed ? 1 : 0
  const x = (c.col + inset) * TILE
  const y = (c.row + inset) * TILE
  const w = (c.cols - 2 * inset) * TILE
  const h = (c.rows - inset) * TILE
  ctx.globalAlpha = 0.16
  ctx.fillStyle = palette.echo
  ctx.fillRect(x, y, w, h)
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
