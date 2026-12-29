// 5-3's right chamber (3b's first room): the ball's left arrow throws Pip left through the window.
// Two dark scenes stacked on the board's own face, with the player's left key held on a keycap:
//
//   top     the turn: the brass bob wears a big white left arrow, and a curved arrow over it shows the
//           arrow turning left; the held left key sits on its keycap (sunk, the hold bar full);
//   bottom  the throw: Pip flies left through the bright-framed window in the wall, speed lines behind
//           him and a left arrow above, and the bob at the right strikes him.
//
// No ghost and no Echo key: the way on is the throw, not a warp. Drawing only: the sim never reads it.
// The board is wider and taller than the 44 x 28 room sign (72 x 54), centred on its cell like the 52 px
// lure picture, and clear of the bob's swing and the ghost pad above it.

import { TILE } from '../physics/constants.ts'
import { GLYPH_GAP, GLYPH_W, textWidth } from './art/font.ts'
import type { InkName, Palette } from './art/palette.ts'

/** The wide thrown-left sign: two dark scenes stacked on the board's face. */
export const THROWN_SIGN_W = 72
export const THROWN_SIGN_H = 54
/** The two scenes: the turn (top) and the throw (bottom), and the gap between them. */
export const THROWN_PANEL_W = 62
export const THROWN_TURN_H = 32
export const THROWN_THROW_H = 14
/** The board's foot hangs this many px above the floor row under the sign, on the sign's own post. */
export const THROWN_SIGN_LIFT = 6
/** A keycap's height for one line, and the extra for each wrapped line. */
const CAP_H = 14
const CAP_LINE_H = 8
/** The most characters one keycap line holds: the cap stays clear of the bob on its left. */
const CAP_MAX_CHARS = 5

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
 * The held left keycap, its right edge at `right` and its top at `top`: dark rim, white face, the hold
 * bar filled across the face in the Echo's cyan, the key's name in the outline ink. Held, the cap sinks
 * 2 px and shows no coloured side.
 */
function drawKeycap(
  ctx: CanvasRenderingContext2D,
  art: ThrownSignArt,
  palette: Palette,
  label: string,
  right: number,
  top: number,
): void {
  const lines = wrapKey(label, CAP_MAX_CHARS)
  const w = capWidth(lines)
  const h = CAP_H + (lines.length - 1) * CAP_LINE_H
  const x = right - w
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
function drawLeftArrowhead(ctx: CanvasRenderingContext2D, colour: string, cx: number, cy: number, half: number): void {
  ctx.fillStyle = colour
  for (let r = 0; r <= 2 * half; r++) {
    const w = 2 * half + 1 - Math.abs(half - r) * 2
    ctx.fillRect(cx + half - w + 1, cy - half + r, w, 1)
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

/** The bob's own left arrow: a white arrowhead inside a dark outline, as the bob wears in the room. */
function drawBobLeftArrow(ctx: CanvasRenderingContext2D, palette: Palette, cx: number, cy: number): void {
  drawLeftArrowhead(ctx, palette.outline, cx, cy, 4)
  drawLeftArrowhead(ctx, palette.white, cx, cy, 3)
}

/**
 * The curved arrow over the bob: a dotted arc from its right side over the top to its left, ending in
 * a white arrowhead pointing on down-left — the arrow turning left.
 */
function drawTurnArc(ctx: CanvasRenderingContext2D, palette: Palette, cx: number, cy: number, r: number): void {
  const from = (-35 * Math.PI) / 180
  const to = (-145 * Math.PI) / 180
  const steps = 24
  ctx.fillStyle = palette.echoRim
  for (let i = 0; i <= steps; i += 2) {
    const t = from + ((to - from) * i) / steps
    ctx.fillRect(Math.round(cx + r * Math.cos(t)), Math.round(cy + r * Math.sin(t)), 1, 1)
  }
  const ex = cx + r * Math.cos(to)
  const ey = cy + r * Math.sin(to)
  const dx = Math.sin(to)
  const dy = -Math.cos(to)
  const tx = ex + dx * 3
  const ty = ey + dy * 3
  const px = -dy
  const py = dx
  ctx.fillStyle = palette.white
  for (let k = 0; k <= 3; k++) {
    ctx.fillRect(Math.round(tx - dx * k + px * k * 0.6), Math.round(ty - dy * k + py * k * 0.6), 1, 1)
    ctx.fillRect(Math.round(tx - dx * k - px * k * 0.6), Math.round(ty - dy * k - py * k * 0.6), 1, 1)
  }
}

/** A 13 x 9 left arrow: an 8 px shaft with a 5-row head, pointing left. */
function drawLeftArrow(ctx: CanvasRenderingContext2D, colour: string, x: number, y: number): void {
  drawLeftArrowhead(ctx, colour, x + 4, y + 4, 4)
  ctx.fillStyle = colour
  ctx.fillRect(x + 5, y + 3, 8, 2)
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
  // The turn (top): the bob's left arrow and the curved arrow turning left; the held left key on its keycap.
  {
    const x = left
    const y = top
    const bx = x + 10
    const by = y + 10
    drawTurnArc(ctx, palette, bx, by, 9)
    drawBob(ctx, palette, bx, by, 7)
    drawBobLeftArrow(ctx, palette, bx, by)
    drawKeycap(ctx, art, palette, leftKey, x + THROWN_PANEL_W - 4, y)
  }
  // The throw (bottom): Pip flies left through the bright-framed window; the bob at the right strikes him.
  {
    const x = left
    const y = top + THROWN_TURN_H + 2
    const rect = (ink: InkName, px: number, py: number, w: number, h: number): void => {
      ctx.fillStyle = palette[ink]
      ctx.fillRect(x + px, y + py, w, h)
    }
    // The wall, with the bright-framed window opening in its middle.
    rect('outline', 2, 0, 10, 14)
    rect('earthLight', 3, 1, 8, 12)
    rect('steelDeep', 3, 4, 8, 6)
    rect('white', 2, 3, 10, 1)
    rect('echoRim', 2, 10, 10, 1)
    rect('echoRim', 2, 3, 1, 8)
    rect('echoRim', 11, 3, 1, 8)
    // Pip flying left through the opening, speed lines trailing to his right.
    art.pip(ctx, x + 4, y)
    rect('echoRim', 16, 3, 8, 1)
    rect('echoRim', 16, 9, 6, 1)
    // The left arrow above him, and the bob at the right striking him.
    drawLeftArrow(ctx, palette.echoRim, x + 25, y + 2)
    rect('brassLight', 39, 2, 2, 2)
    rect('white', 41, 5, 2, 2)
    rect('brassLight', 38, 8, 2, 2)
    rect('white', 40, 11, 2, 2)
    drawBob(ctx, palette, x + 52, y + 7, 7)
    drawBobLeftArrow(ctx, palette, x + 52, y + 7)
  }
}
