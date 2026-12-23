// A moving wall's look: a placeholder that reads as a solid bar of crystal from floor to ceiling, and a
// post on the floor at each end of its track, so a player sees where it turns. Drawing only; the body is
// exactly the collision box, and nothing here is read back.
import type { MovingWall } from '../game/walls.ts'
import { PRISM_PAINT } from './art/palette.ts'

/** How far the glow reaches past the body on each side: body and glow together stay within two tiles. */
export const WALL_GLOW_PX = 8
/** The end posts, standing just outside what the wall reaches. */
export const WALL_POST_W = 3
export const WALL_POST_H = 10
/** A facet's slant repeats at this height. */
const FACET_PX = 16

/** The wall with its left edge at `x`. */
export function drawCrystalWall(ctx: CanvasRenderingContext2D, wall: MovingWall, x: number): void {
  const { y, w, h } = wall
  // Glow first, fainter the further out.
  ctx.fillStyle = PRISM_PAINT.cyanLit
  ctx.globalAlpha = 0.16
  ctx.fillRect(x - WALL_GLOW_PX, y, w + 2 * WALL_GLOW_PX, h)
  ctx.globalAlpha = 0.28
  ctx.fillRect(x - WALL_GLOW_PX / 2, y, w + WALL_GLOW_PX, h)
  ctx.globalAlpha = 1
  // The body: a bright bar with a dark edge on each side.
  ctx.fillStyle = PRISM_PAINT.cyanDeep
  ctx.fillRect(x, y, w, h)
  ctx.fillStyle = PRISM_PAINT.cyan
  ctx.fillRect(x + 1, y, w - 2, h)
  ctx.fillStyle = PRISM_PAINT.cyanLit
  ctx.fillRect(x + 3, y, w - 7, h)
  ctx.fillStyle = PRISM_PAINT.heart
  ctx.fillRect(x + 5, y, 2, h)
  // Facets: short slanted cuts down the bar.
  ctx.fillStyle = PRISM_PAINT.violetLit
  for (let at = 0; at + 6 <= h; at += FACET_PX) {
    ctx.fillRect(x + 1, y + at + 4, 4, 2)
    ctx.fillRect(x + 5, y + at + 2, 5, 2)
    ctx.fillRect(x + 10, y + at, w - 11, 2)
  }
}

/** The two posts where the wall turns. */
export function drawWallPosts(ctx: CanvasRenderingContext2D, wall: MovingWall): void {
  const floor = wall.y + wall.h
  for (const x of [wall.minX - WALL_POST_W, wall.maxX + wall.w]) {
    ctx.fillStyle = PRISM_PAINT.rockNear
    ctx.fillRect(x - 1, floor - WALL_POST_H - 1, WALL_POST_W + 2, WALL_POST_H + 1)
    ctx.fillStyle = PRISM_PAINT.gill
    ctx.fillRect(x, floor - WALL_POST_H, WALL_POST_W, WALL_POST_H)
  }
}
