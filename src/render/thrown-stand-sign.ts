// 5-3 3b's left chamber sign: in the air the ball pushes you flat against the wall; standing on your
// ghost it throws you high over the wall. Two dark scenes stacked on the board's own face:
//
//   when (top)     Pip in his jump (a small dotted arc, nothing under his feet), the room's own
//                  pendulum ball at him (bright, its arrow to the right) and a short flat arrow into
//                  the wall at the right: pushed sideways, no lift;
//   what (bottom)  Pip standing on his Echo (both feet on it), the ball at him (its arrow to the
//                  right too), and a big dotted arc with an arrowhead high over the wall, through its
//                  bright-framed window.
//
// The ball's arrow points right in both pictures, so nobody reads "left bad, right good".
// No ghost row and no Echo key: the way back is the throw of a standing Pip, not a warp.
// Drawing only: the sim never reads it. 64 x 58, its foot 26 px above the floor row (clear of the glow
// seed in its tile), its left edge on the chamber's wall (clear of the flag one tile right).

import { TILE } from '../physics/constants.ts'
import type { Palette } from './art/palette.ts'
import { drawBob, drawBobArrow, drawRightArrowhead } from './thrown-sign.ts'

/** The board: the when scene (top) and what happens (bottom), one above the other. */
export const THROWN_STAND_SIGN_W = 64
export const THROWN_STAND_SIGN_H = 58
export const THROWN_STAND_PANEL_W = 54
export const THROWN_STAND_WHEN_H = 26
export const THROWN_STAND_THROW_H = 24
/**
 * The board's foot hangs this many px above the floor row under the sign, on the sign's own post: high
 * enough to clear the glow seed standing in the sign's own tile (the seed's tile is the floor row's
 * cell, 16 px tall), so the seed never covers the board.
 */
export const THROWN_STAND_SIGN_LIFT = 26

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

/**
 * The room's own pendulum ball, its chain running up to the pivot at (rodX, rodY): the dark iron rod
 * with its steel highlight, the round brass bob with a dark outline and a highlight, and the white
 * arrow on its face — the way the bob is going. `alpha` is its opacity (1 here: the ball at Pip is
 * always bright in both scenes of this board).
 */
function drawBall(
  ctx: CanvasRenderingContext2D,
  palette: Palette,
  cx: number,
  cy: number,
  r: number,
  rodX: number,
  rodY: number,
  dir: 1 | -1,
  alpha: number,
  clipX0: number,
  clipY0: number,
  clipX1: number,
  clipY1: number,
): void {
  ctx.globalAlpha = alpha
  // The chain: a dark rod with a thin steel highlight, from the bob's middle to the pivot, clipped at
  // the panel's inner edge so it never runs over the board's frame.
  const dx = rodX - cx
  const dy = rodY - cy
  const len = Math.max(1, Math.hypot(dx, dy))
  const steps = Math.ceil(len)
  ctx.fillStyle = palette.outline
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const rx = Math.round(cx + dx * t)
    const ry = Math.round(cy + dy * t)
    if (rx - 1 < clipX0 || rx + 1 > clipX1 || ry - 1 < clipY0 || ry + 1 > clipY1) continue
    ctx.fillRect(rx - 1, ry - 1, 3, 3)
  }
  ctx.fillStyle = palette.steelLight
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const rx = Math.round(cx + dx * t)
    const ry = Math.round(cy + dy * t)
    if (rx < clipX0 || rx > clipX1 || ry < clipY0 || ry > clipY1) continue
    ctx.fillRect(rx, ry, 1, 1)
  }
  // The bob and its white arrow, from the thrown-left sign's own helpers: the way the bob is going.
  drawBob(ctx, palette, cx, cy, r)
  drawBobArrow(ctx, palette, cx, cy, dir)
  ctx.globalAlpha = 1
}

/** The dotted arcs and the flat arrow, fixed once: the draw path builds no arrays per frame. */
const JUMP_ARC: readonly (readonly [number, number])[] = [
  [1, 22], [2, 20], [4, 17], [6, 14], [8, 12], [10, 11], [12, 12], [14, 14], [16, 17], [18, 20], [19, 22],
]
/** The short flat arrow into the wall: a straight horizontal run, no lift. */
const FLAT_ARC: readonly (readonly [number, number])[] = [[29, 14], [32, 14], [35, 14], [38, 14]]
/** The big arc high over the wall, through the window. */
const THROW_ARC: readonly (readonly [number, number])[] = [
  [16, 3], [20, 2], [24, 1], [28, 1], [32, 1], [36, 1], [40, 1], [44, 1], [48, 2],
]

/** A dotted arc in one ink: `arc` entries are panel coordinates, 1 x 1 each. */
function drawArc(ctx: CanvasRenderingContext2D, colour: string, x: number, y: number, arc: readonly (readonly [number, number])[]): void {
  ctx.fillStyle = colour
  for (let i = 0; i < arc.length; i++) {
    const p = arc[i]!
    ctx.fillRect(x + p[0], y + p[1], 1, 1)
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
  // When (top): Pip in the jump, the ball at him (arrow right) and a short flat arrow into the wall:
  // pushed sideways, no lift.
  {
    const x = left
    const y = top
    const rect = (ink: string, px: number, py: number, w: number, h: number): void => {
      ctx.fillStyle = ink
      ctx.fillRect(x + px, y + py, w, h)
    }
    rect(palette.grassLip, 0, 24, THROWN_STAND_PANEL_W, 1)
    rect(palette.earthLight, 0, 25, THROWN_STAND_PANEL_W, 1)
    // The wall at the right: plain earth, the thing he is pushed flat against.
    rect(palette.outline, 42, 2, 12, 22)
    rect(palette.earthLight, 43, 3, 10, 20)
    rect(palette.earthPale, 44, 4, 8, 4)
    // The small jump arc, dotted, from the floor up and down again: Pip is in the air.
    drawArc(ctx, palette.echoRim, x, y, JUMP_ARC)
    // The ball at him, bright, its arrow to the right, its chain up to the pivot (clipped at the panel).
    drawBall(ctx, palette, x + 22, y + 14, 6, x + 34, y, 1, 1, x, y, x + THROWN_STAND_PANEL_W - 1, y + THROWN_STAND_WHEN_H - 1)
    // The short flat arrow from the ball into the wall: horizontal, no lift.
    drawArc(ctx, palette.echoRim, x, y, FLAT_ARC)
    drawRightArrowhead(ctx, palette.echoRim, x + 41, y + 14, 2)
    // Pip in the jump, nothing under his feet.
    art.pip(ctx, x + 4, y + 6)
  }
  // What happens (bottom): Pip standing on his Echo, the ball at him, and the arc with an arrowhead
  // over the wall through its bright-framed window.
  {
    const x = left
    const y = top + THROWN_STAND_WHEN_H + 2
    const rect = (ink: keyof Palette, px: number, py: number, w: number, h: number): void => {
      ctx.fillStyle = palette[ink]
      ctx.fillRect(x + px, y + py, w, h)
    }
    rect('grassLip', 0, 22, THROWN_STAND_PANEL_W, 1)
    rect('earthLight', 0, 23, THROWN_STAND_PANEL_W, 1)
    // The wall at the right with its bright-framed opening high in it.
    rect('outline', 36, 0, 18, 22)
    rect('earthLight', 37, 1, 16, 20)
    rect('earthPale', 39, 2, 12, 6)
    rect('white', 38, 1, 14, 1)
    rect('echoRim', 38, 8, 14, 1)
    rect('echoRim', 38, 1, 1, 7)
    rect('echoRim', 51, 1, 1, 7)
    // The dotted arc from Pip up and over the wall, its arrowhead beyond the wall.
    drawArc(ctx, palette.echoRim, x, y, THROW_ARC)
    drawRightArrowhead(ctx, palette.echoRim, x + 53, y + 3, 2)
    // Pip standing on his Echo at the left, the ball at him (bright, its arrow to the right).
    drawMiniPlatform(ctx, palette, x + 2, y + 18)
    art.pip(ctx, x + 4, y + 4)
    drawBall(ctx, palette, x + 24, y + 12, 6, x + 41, y, 1, 1, x, y, x + THROWN_STAND_PANEL_W - 1, y + THROWN_STAND_THROW_H - 1)
  }
}
