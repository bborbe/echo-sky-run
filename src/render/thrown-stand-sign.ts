// 5-3 3b's left chamber sign: only a standing Pip is thrown. Two dark scenes stacked on the board's
// own face:
//
//   when (top)     the ball passes (dim, its arrow to the left) and comes back (bright, its arrow to
//                  the right) at a Pip standing on his Echo — a standing Pip, never one in the air;
//   what (bottom)  the wall at the right with its bright-framed window empty, Pip thrown up through
//                  it, and the ball at the left going right, its dotted path through the opening and
//                  its arrowhead beyond the wall.
//
// No ghost row and no Echo key: the way back is the throw of a standing Pip, not a warp.
// Drawing only: the sim never reads it. 64 x 58, its foot 4 px above the floor row, its left edge on
// the chamber's wall (clear of the flag one tile right of the sign).

import { TILE } from '../physics/constants.ts'
import type { Palette } from './art/palette.ts'

/** The board: the when scene (top) and what happens (bottom), one above the other. */
export const THROWN_STAND_SIGN_W = 64
export const THROWN_STAND_SIGN_H = 58
export const THROWN_STAND_PANEL_W = 54
export const THROWN_STAND_WHEN_H = 34
export const THROWN_STAND_THROW_H = 16
/** The board's foot hangs this many px above the floor row under the sign, on the sign's own post. */
export const THROWN_STAND_SIGN_LIFT = 4
/** Where the standing Pip's middle is in the when scene. */
const STAND_CENTER_X = 28

export interface ThrownStandSignArt {
  /** Mini Pip, 6 x 7 px at 2x (12 x 14), drawn with the painter's own palette. */
  readonly pip: (ctx: CanvasRenderingContext2D, x: number, y: number) => void
}

export interface ThrownStandSignBox {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

/** Where the sign stands: its left edge on the cell's centre minus 24 px, its foot LIFT px over the floor row. */
export function thrownStandSignBox(col: number, row: number): ThrownStandSignBox {
  const cellX = Math.round(col * TILE + TILE / 2)
  const bottom = (row + 1) * TILE - THROWN_STAND_SIGN_LIFT
  return { x: cellX - 24, y: bottom - THROWN_STAND_SIGN_H, w: THROWN_STAND_SIGN_W, h: THROWN_STAND_SIGN_H }
}

/** A left-pointing arrowhead `2 * half + 1` rows tall, its base at `cx + half`, centred on `cy`. */
function drawLeftArrowhead(ctx: CanvasRenderingContext2D, colour: string, cx: number, cy: number, half: number): void {
  ctx.fillStyle = colour
  for (let r = 0; r <= 2 * half; r++) {
    const w = 2 * half + 1 - Math.abs(half - r) * 2
    ctx.fillRect(cx + half - w + 1, cy - half + r, w, 1)
  }
}

/** A right-pointing arrowhead `2 * half + 1` rows tall, its base at `cx - half`, centred on `cy`. */
function drawRightArrowhead(ctx: CanvasRenderingContext2D, colour: string, cx: number, cy: number, half: number): void {
  ctx.fillStyle = colour
  for (let r = 0; r <= 2 * half; r++) {
    const w = 2 * half + 1 - Math.abs(half - r) * 2
    ctx.fillRect(cx - half, cy - half + r, w, 1)
  }
}

/** A brass bob with a dark outline and a bright highlight; `r` is its outer radius. */
function drawBob(ctx: CanvasRenderingContext2D, palette: Palette, cx: number, cy: number, r: number): void {
  ctx.fillStyle = palette.outline
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = palette.brass
  ctx.beginPath()
  ctx.arc(cx, cy, r - 1, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = palette.brassLight
  ctx.fillRect(cx - r + 3, cy - r + 2, 3, 2)
  ctx.fillRect(cx - r + 2, cy - r + 4, 2, 2)
}

/** The bob's arrow: a white arrowhead inside a dark outline, pointing left or right. */
function drawBobArrow(ctx: CanvasRenderingContext2D, palette: Palette, cx: number, cy: number, dir: 1 | -1): void {
  if (dir > 0) {
    drawRightArrowhead(ctx, palette.outline, cx, cy, 4)
    drawRightArrowhead(ctx, palette.white, cx, cy, 3)
  } else {
    drawLeftArrowhead(ctx, palette.outline, cx, cy, 4)
    drawLeftArrowhead(ctx, palette.white, cx, cy, 3)
  }
}

/** The Echo platform at rest: a cyan bar 16 x 4 with a dark edge and a bright top line. */
function drawMiniPlatform(ctx: CanvasRenderingContext2D, palette: Palette, x: number, y: number): void {
  ctx.fillStyle = palette.outline
  ctx.fillRect(x, y, 16, 4)
  ctx.fillStyle = palette.echo
  ctx.fillRect(x + 1, y + 1, 14, 2)
  ctx.fillStyle = palette.echoRim
  ctx.fillRect(x + 1, y + 1, 14, 1)
}

/**
 * Draw the sign's two scenes with the top-left corner of the first at (left, top): the board's frame
 * is drawn by the caller (`drawEchoSign`), these are the pictures on its dark face.
 */
export function drawThrownStandSign(ctx: CanvasRenderingContext2D, left: number, top: number, art: ThrownStandSignArt, palette: Palette): void {
  // When (top): the ball comes from the left going right at a Pip standing on his Echo — the standing
  // Pip is the figure the throw takes.
  {
    const x = left
    const y = top
    const rect = (ink: string, px: number, py: number, w: number, h: number): void => {
      ctx.fillStyle = ink
      ctx.fillRect(x + px, y + py, w, h)
    }
    rect(palette.grassLip, 0, 31, THROWN_STAND_PANEL_W, 1)
    rect(palette.earthLight, 0, 32, THROWN_STAND_PANEL_W, 1)
    // Pip standing on his Echo: the Echo platform under his feet, no jump in him.
    drawMiniPlatform(ctx, palette, x + STAND_CENTER_X - 8, y + 27)
    art.pip(ctx, x + STAND_CENTER_X - 6, y + 13)
    // The bright ball at the left, its arrow to the right: the swing that throws a standing Pip.
    drawBob(ctx, palette, x + 8, y + 22, 6)
    drawBobArrow(ctx, palette, x + 8, y + 22, 1)
  }
  // What happens (bottom): Pip is thrown up and right through the empty bright-framed window in the
  // wall at the right; the ball is at the left going right, and a dotted path runs from it through the
  // opening and a little beyond, its arrowhead behind the wall.
  {
    const x = left
    const y = top + THROWN_STAND_WHEN_H + 2
    const rect = (ink: keyof Palette, px: number, py: number, w: number, h: number): void => {
      ctx.fillStyle = palette[ink]
      ctx.fillRect(x + px, y + py, w, h)
    }
    // The floor line, and the piece of wall on it at the right with the bright-framed opening.
    rect('grassLip', 0, 15, THROWN_STAND_PANEL_W, 1)
    rect('outline', 38, 0, 16, 15)
    rect('earthLight', 39, 1, 14, 13)
    rect('earthPale', 41, 2, 10, 4)
    rect('white', 40, 1, 12, 1)
    rect('echoRim', 40, 6, 12, 1)
    rect('echoRim', 40, 1, 1, 6)
    rect('echoRim', 51, 1, 1, 6)
    // The dotted path from the ball through the opening and a little beyond, its arrowhead behind the wall.
    const dots: readonly (readonly [number, number])[] = [
      [14, 10], [17, 10], [20, 9], [23, 9], [26, 9], [29, 8], [32, 8], [35, 7], [38, 7], [41, 6], [44, 6], [47, 5], [50, 5], [52, 4],
    ]
    for (const [px, py] of dots) rect('echoRim', px, py, 1, 1)
    drawRightArrowhead(ctx, palette.echoRim, x + 53, y + 4, 2)
    // Pip in flight between the ball and the wall, clear of both; speed lines trail to his left.
    art.pip(ctx, x + 22, y + 1)
    rect('echoRim', 12, 4, 6, 1)
    rect('echoRim', 14, 10, 5, 1)
    // The ball at the left, bright, its arrow to the right.
    drawBob(ctx, palette, x + 6, y + 9, 5)
    drawBobArrow(ctx, palette, x + 6, y + 9, 1)
  }
}
