// 5-3's right chamber (3b's first room): the ball's left arrow throws Pip left through the window.
// Two dark scenes stacked on the board's own face, with the player's left key held on a keycap:
//
//   when (top)     two balls side by side with a small arrow between them: the left ball, dim, with
//                  its arrow to the RIGHT and Pip standing still to its right; then the bright ball
//                  with its arrow to the LEFT and Pip running left, the pressed left key directly
//                  under him;
//   what (bottom)  a piece of the room's wall at the left, its bright-framed window empty (sky
//                  behind it) and as high above the floor as in the room; the ball at the right; Pip
//                  between them in flight, clear of both; a dotted path from the ball through the
//                  opening and a little beyond, its arrowhead behind the wall.
//
// No ghost and no Echo key: the way on is the throw, not a warp. Drawing only: the sim never reads it.
// The board is 74 x 58, centred on its cell like the 52 px lure picture, and clear of the bob's swing
// and the ghost pad above it.

import { TILE } from '../physics/constants.ts'
import { GLYPH_GAP, GLYPH_W, textWidth } from './art/font.ts'
import type { InkName, Palette } from './art/palette.ts'

/** The wide thrown-left sign: two dark scenes stacked on the board's face. */
export const THROWN_SIGN_W = 74
export const THROWN_SIGN_H = 58
/** The two scenes: when (top) and what (bottom), and the gap between them. */
export const THROWN_PANEL_W = 64
export const THROWN_WHEN_H = 34
export const THROWN_THROW_H = 16
/** The board's foot hangs this many px above the floor row under the sign, on the sign's own post. */
export const THROWN_SIGN_LIFT = 4
/** A keycap's height for one line, and the extra for each wrapped line (two lines fit the when scene). */
const CAP_H = 13
const CAP_LINE_H = 7
/** The most characters one keycap line holds: the cap stays inside the board's face. */
const CAP_MAX_CHARS = 7
/** The running Pip's centre in the when scene, and the key's top row directly under him. */
const RUN_CENTER_X = 54.5
const KEY_TOP = 14

export interface ThrownSignArt {
  /** A glyph in the keycap's ink. */
  readonly glyph: (ch: string) => HTMLCanvasElement
  /** Mini Pip, 6 x 7 px at 2x (12 x 14), drawn with the painter's own palette. */
  readonly pip: (ctx: CanvasRenderingContext2D, x: number, y: number) => void
}

export interface ThrownSignBox {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

/** Where the sign stands: centred on its cell's column, its foot THROWN_SIGN_LIFT px above the floor row. */
export function thrownSignBox(col: number, row: number): ThrownSignBox {
  const cellX = Math.round(col * TILE + TILE / 2)
  const bottom = (row + 1) * TILE - THROWN_SIGN_LIFT
  return { x: Math.round(cellX - THROWN_SIGN_W / 2), y: bottom - THROWN_SIGN_H, w: THROWN_SIGN_W, h: THROWN_SIGN_H }
}

/** Split a key name into lines of at most `max` characters, at a '+' where one falls inside the line. */
function wrapKey(label: string, max: number): string[] {
  const lines: string[] = []
  let rest = label
  while (rest.length > max) {
    let cut = max
    const plus = rest.lastIndexOf('+', max - 1)
    if (plus >= 0) cut = plus + 1
    lines.push(rest.slice(0, cut))
    rest = rest.slice(cut)
  }
  lines.push(rest)
  return lines
}

/** A keycap's width for its lines: the widest line plus the side padding, at least 15 px. */
function capWidth(lines: readonly string[]): number {
  let widest = 0
  for (const line of lines) widest = Math.max(widest, textWidth(line))
  return Math.max(15, widest + 6)
}

/**
 * The held left keycap, its top-left at (x, top): dark rim, white face, the hold bar filled across the
 * face in the Echo's cyan, the key's name in the outline ink. Held, the cap sinks 2 px and shows no
 * coloured side.
 */
function drawKeycap(
  ctx: CanvasRenderingContext2D,
  art: ThrownSignArt,
  palette: Palette,
  label: string,
  x: number,
  top: number,
): void {
  const lines = wrapKey(label, CAP_MAX_CHARS)
  const w = capWidth(lines)
  const h = CAP_H + (lines.length - 1) * CAP_LINE_H
  const sink = 2
  ctx.fillStyle = '#4A5878'
  ctx.fillRect(x, top + sink, w, h - sink)
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(x + 1, top + 1 + sink, w - 2, h - 5)
  ctx.fillStyle = palette.echo
  ctx.fillRect(x + 1, top + 1 + sink, w - 2, h - 5)
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!
    let gx = Math.round(x + Math.floor((w - textWidth(line)) / 2))
    for (const ch of line) {
      ctx.drawImage(art.glyph(ch), gx, top + sink + 2 + i * CAP_LINE_H)
      gx += GLYPH_W + GLYPH_GAP
    }
  }
}

/** A left-pointing arrowhead `2 * half + 1` rows tall, its base at `cx + half`, centred on `cy`. */
export function drawLeftArrowhead(ctx: CanvasRenderingContext2D, colour: string, cx: number, cy: number, half: number): void {
  ctx.fillStyle = colour
  for (let r = 0; r <= 2 * half; r++) {
    const w = 2 * half + 1 - Math.abs(half - r) * 2
    ctx.fillRect(cx + half - w + 1, cy - half + r, w, 1)
  }
}

/** A right-pointing arrowhead `2 * half + 1` rows tall, its base at `cx - half`, centred on `cy`. */
export function drawRightArrowhead(ctx: CanvasRenderingContext2D, colour: string, cx: number, cy: number, half: number): void {
  ctx.fillStyle = colour
  for (let r = 0; r <= 2 * half; r++) {
    const w = 2 * half + 1 - Math.abs(half - r) * 2
    ctx.fillRect(cx - half, cy - half + r, w, 1)
  }
}

/** A brass bob with a dark outline and a bright highlight; `r` is its outer radius. */
export function drawBob(ctx: CanvasRenderingContext2D, palette: Palette, cx: number, cy: number, r: number): void {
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
export function drawBobArrow(ctx: CanvasRenderingContext2D, palette: Palette, cx: number, cy: number, dir: 1 | -1): void {
  if (dir > 0) {
    drawRightArrowhead(ctx, palette.outline, cx, cy, 4)
    drawRightArrowhead(ctx, palette.white, cx, cy, 3)
  } else {
    drawLeftArrowhead(ctx, palette.outline, cx, cy, 4)
    drawLeftArrowhead(ctx, palette.white, cx, cy, 3)
  }
}

/**
 * Draw the sign's two scenes with the top-left corner of the first at (left, top): the board's frame
 * is drawn by the caller (`drawEchoSign`), these are the pictures on its dark face.
 */
export function drawThrownSign(
  ctx: CanvasRenderingContext2D,
  left: number,
  top: number,
  art: ThrownSignArt,
  palette: Palette,
  leftKey: string,
): void {
  // When (top): the dim ball with its arrow right and Pip standing; then the bright ball with its arrow
  // left, Pip running left, and the pressed left key directly under him.
  {
    const x = left
    const y = top
    const rect = (colour: string, px: number, py: number, w: number, h: number): void => {
      ctx.fillStyle = colour
      ctx.fillRect(x + px, y + py, w, h)
    }
    // The left ball: dim, its arrow to the right; Pip stands still to its right.
    ctx.globalAlpha = 0.6
    drawBob(ctx, palette, x + 7, y + 7, 7)
    drawBobArrow(ctx, palette, x + 7, y + 7, 1)
    ctx.globalAlpha = 1
    art.pip(ctx, x + 15, y)
    // The small arrow between the two balls: then.
    for (const [row, w] of [[5, 1], [6, 3], [7, 5], [8, 3], [9, 1]] as const) rect(palette.echoRim, 28, row, w, 1)
    // The right ball: bright, its arrow to the left; Pip runs left, the held left key under him.
    drawBob(ctx, palette, x + 41, y + 7, 7)
    drawBobArrow(ctx, palette, x + 41, y + 7, -1)
    art.pip(ctx, x + 49, y)
    rect(palette.echoRim, 61, 4, 3, 1)
    rect(palette.echoRim, 61, 9, 2, 1)
    const keyLines = wrapKey(leftKey, CAP_MAX_CHARS)
    const keyW = capWidth(keyLines)
    const keyX = Math.min(THROWN_PANEL_W - keyW, Math.max(0, Math.round(RUN_CENTER_X - keyW / 2)))
    drawKeycap(ctx, art, palette, leftKey, x + keyX, y + KEY_TOP)
  }
  // What happens (bottom): Pip is thrown left through the empty bright-framed window; the ball is at the
  // right, Pip is between them in flight, and a dotted path runs from the ball through the opening and
  // a little beyond, its arrowhead behind the wall.
  {
    const x = left
    const y = top + THROWN_WHEN_H + 2
    const rect = (ink: InkName, px: number, py: number, w: number, h: number): void => {
      ctx.fillStyle = palette[ink]
      ctx.fillRect(x + px, y + py, w, h)
    }
    // The floor line, and the piece of wall on it with the bright-framed opening (sky behind it).
    rect('grassLip', 0, 15, THROWN_PANEL_W, 1)
    rect('outline', 6, 0, 14, 15)
    rect('earthLight', 7, 1, 12, 13)
    rect('earthPale', 9, 2, 8, 4)
    rect('white', 8, 1, 10, 1)
    rect('echoRim', 8, 6, 10, 1)
    rect('echoRim', 8, 1, 1, 6)
    rect('echoRim', 17, 1, 1, 6)
    // The dotted path from the ball through the opening and a little beyond, its arrowhead behind the wall.
    const dots: readonly (readonly [number, number])[] = [
      [46, 7], [44, 6], [41, 6], [39, 5], [36, 5], [33, 5], [31, 4], [28, 4], [25, 4], [22, 4],
      [20, 3], [17, 3], [14, 3], [12, 4], [9, 4], [5, 4],
    ]
    for (const [px, py] of dots) rect('echoRim', px, py, 1, 1)
    drawLeftArrowhead(ctx, palette.echoRim, x + 2, y + 4, 2)
    // Pip in flight between the wall and the ball, clear of both; speed lines trail to his right.
    art.pip(ctx, x + 23, y)
    rect('echoRim', 36, 4, 7, 1)
    rect('echoRim', 36, 10, 5, 1)
    // The ball at the right, bright, its arrow to the left.
    drawBob(ctx, palette, x + 54, y + 7, 7)
    drawBobArrow(ctx, palette, x + 54, y + 7, -1)
  }
}
