// 5-4 step 1's sign: the whole move across the wheel's first gap in two pictures side by side, at the
// board size of the game's boards (Pip 16 x 16, the Echo 32 x 4, the Royal Beetle 18 x 18), with the
// player's own bound keys on the keycaps and no words:
//
//   1  Pip bounces off the Royal Beetle with the Jump key held (the keycap sunk with its hold bar
//      full), two speed lines behind him — jump stays held through the stomp;
//   2  the still Echo stands in the gap with the Echo key tapped (its keycap sunk, no hold bar), Pip
//      standing on it, and an arrow from him up and over to the far bank — the Echo stands still
//      here, and you spring from it to the bank.
//
// Drawing only: the sim never reads it. The board is wider than the 44 px room sign (150 x 44), so
// `stompSignBox` places it between the map's left wall and the wheel, hung above the ground on the
// sign's own post.

import { TILE } from '../physics/constants.ts'
import { GLYPH_GAP, GLYPH_W, textWidth } from './art/font.ts'
import type { InkName, Palette } from './art/palette.ts'

/** The wide step-1 sign: two panels side by side inside its frame. */
export const STOMP_SIGN_W = 150
export const STOMP_SIGN_H = 44
export const STOMP_PANEL_W = 71
export const STOMP_PANEL_H = 38
/**
 * The board's foot hangs this many px above the ground row under the sign: clear of the ghost display
 * at the screen's top left (the plate at y 5..24, world y 469..488 at the spawn) and of the lamp beside
 * the sign (its glass from y 576). Pip passes in front of the board when he jumps, as he does before
 * today's boards.
 */
export const STOMP_SIGN_LIFT = 40
/** The gap between the two panels. */
const PANEL_GAP = 2
/** A keycap's height for one line, and the extra for each wrapped line. */
const CAP_H = 14
const CAP_LINE_H = 8
/** The most characters one keycap line holds: the cap stays clear of the pictures on its left. */
const CAP_MAX_CHARS = 5

export interface StompSignArt {
  /** Pip's jump sprite (16 x 16): bouncing off the beetle. */
  readonly pipJump: HTMLCanvasElement
  /** Pip's standing sprite (16 x 16): on the Echo. */
  readonly pipStand: HTMLCanvasElement
  /** The Royal Beetle's walk sprite (18 x 18). */
  readonly beetle: HTMLCanvasElement
  /** The Echo's platform (32 x 4). */
  readonly platform: HTMLCanvasElement
  /** A glyph in the keycap's ink. */
  readonly glyph: (ch: string) => HTMLCanvasElement
}

export interface StompSignBox {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

/** Where the wide sign stands: between the map's left wall and the wheel, its foot STOMP_SIGN_LIFT px above the ground. */
export function stompSignBox(col: number, row: number): StompSignBox {
  const cellX = Math.round(col * TILE + TILE / 2)
  const bottom = (row + 1) * TILE - STOMP_SIGN_LIFT
  const left = Math.max(TILE, Math.round(cellX - STOMP_SIGN_W / 2))
  return { x: left, y: bottom - STOMP_SIGN_H, w: STOMP_SIGN_W, h: STOMP_SIGN_H }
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
 * A keycap with its right edge at `right`, its top at `top`: dark rim, white face, the key's name in
 * the outline ink. Down (pressed) the cap sinks 2 px and loses its coloured side; a held key shows
 * its hold bar filled across the face (`full` 1 for a full hold), a tapped one shows no bar.
 */
function drawKeycap(
  ctx: CanvasRenderingContext2D,
  art: StompSignArt,
  palette: Palette,
  label: string,
  right: number,
  top: number,
  down: boolean,
  full: number,
): void {
  const lines = wrapKey(label, CAP_MAX_CHARS)
  const w = capWidth(lines)
  const h = CAP_H + (lines.length - 1) * CAP_LINE_H
  const x = right - w
  const sink = down ? 2 : 0
  ctx.fillStyle = '#4A5878'
  ctx.fillRect(x, top + sink, w, h - sink)
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(x + 1, top + 1 + sink, w - 2, h - 5)
  if (full > 0) {
    ctx.fillStyle = palette.echo
    ctx.fillRect(x + 1, top + 1 + sink, Math.round((w - 2) * full), h - 5)
  }
  if (!down) {
    ctx.fillStyle = palette.steelPale
    ctx.fillRect(x + 1, top + h - 3, w - 2, 2)
  }
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!
    let gx = Math.round(x + Math.floor((w - textWidth(line)) / 2))
    for (const ch of line) {
      ctx.drawImage(art.glyph(ch), gx, top + sink + 2 + i * CAP_LINE_H)
      gx += GLYPH_W + GLYPH_GAP
    }
  }
}

/** One panel: a dark rim and the light plate the picture lies on. */
function drawPanel(ctx: CanvasRenderingContext2D, palette: Palette, x: number, y: number): void {
  ctx.fillStyle = palette.outline
  ctx.fillRect(x, y, STOMP_PANEL_W, STOMP_PANEL_H)
  ctx.fillStyle = palette.steelPale
  ctx.fillRect(x + 1, y + 1, STOMP_PANEL_W - 2, STOMP_PANEL_H - 2)
}

/**
 * The arrow from Pip on the Echo, up and over, to the bank: a 2 px arc along a quadratic curve from
 * `from` through `control` to `to`, with a two-barbed head at its end pointing on along the curve.
 */
function drawArcArrow(
  ctx: CanvasRenderingContext2D,
  colour: string,
  x: number,
  y: number,
  from: readonly [number, number],
  control: readonly [number, number],
  to: readonly [number, number],
): void {
  ctx.fillStyle = colour
  const steps = 30
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const u = 1 - t
    const px = Math.round(u * u * from[0] + 2 * u * t * control[0] + t * t * to[0])
    const py = Math.round(u * u * from[1] + 2 * u * t * control[1] + t * t * to[1])
    ctx.fillRect(x + px, y + py, 2, 2)
  }
  const len = Math.hypot(to[0] - control[0], to[1] - control[1])
  const ux = (to[0] - control[0]) / len
  const uy = (to[1] - control[1]) / len
  const tipX = to[0] + ux * 3
  const tipY = to[1] + uy * 3
  for (const side of [-1, 1] as const) {
    for (let k = 0; k <= 5; k++) {
      const bx = tipX - ux * k - uy * side * k * 0.75
      const by = tipY - uy * k + ux * side * k * 0.75
      ctx.fillRect(x + Math.round(bx), y + Math.round(by), 2, 2)
    }
  }
}

/**
 * Draw the wide sign's two panels with the top-left corner of the first at (left, top): the board's
 * frame is drawn by the caller (`drawEchoSign`), these are the pictures inside it.
 */
export function drawStompSign(
  ctx: CanvasRenderingContext2D,
  left: number,
  top: number,
  art: StompSignArt,
  palette: Palette,
  jumpKey: string,
  echoKey: string,
): void {
  // Picture 1: Pip bounces off the Royal Beetle, the Jump key held through the stomp.
  {
    const x = left
    const y = top
    drawPanel(ctx, palette, x, y)
    const rect = (ink: InkName, px: number, py: number, w: number, h: number): void => {
      ctx.fillStyle = palette[ink]
      ctx.fillRect(x + px, y + py, w, h)
    }
    // The pillar's top: a solid block, its bright grass lip over earth (the game's own ground colours).
    rect('outline', 5, 30, 26, 7)
    rect('grassLip', 6, 31, 24, 1)
    rect('grassLit', 6, 32, 24, 1)
    rect('earthLight', 6, 33, 24, 4)
    // The Royal Beetle on the pillar, and Pip's jump frame on its back: the stomp.
    ctx.drawImage(art.beetle, x + 9, y + 13)
    ctx.drawImage(art.pipJump, x + 7, y + 3)
    // Two speed lines behind him (he runs on), and the stomp's own bright burst at the contact.
    rect('echoDeep', 1, 8, 6, 1)
    rect('echoDeep', 1, 13, 5, 1)
    rect('brassLight', 2, 15, 3, 1)
    rect('brassLight', 1, 18, 4, 1)
    rect('brassLight', 26, 15, 3, 1)
    rect('brassLight', 26, 18, 4, 1)
    // The Jump key, held: sunk, its hold bar full.
    drawKeycap(ctx, art, palette, jumpKey, x + STOMP_PANEL_W - 4, y + 2, true, 1)
  }
  // Picture 2: the still Echo in the gap with the Echo key, and the arrow from Pip up and over to the bank.
  {
    const x = left + STOMP_PANEL_W + PANEL_GAP
    const y = top
    drawPanel(ctx, palette, x, y)
    const rect = (ink: InkName, px: number, py: number, w: number, h: number): void => {
      ctx.fillStyle = palette[ink]
      ctx.fillRect(x + px, y + py, w, h)
    }
    // The far bank, solid, its bright grass lip over earth.
    rect('outline', 51, 22, 18, 15)
    rect('grassLip', 52, 23, 16, 1)
    rect('grassLit', 52, 24, 16, 1)
    rect('earthLight', 52, 25, 16, 12)
    // The still Echo in the gap: the platform alone, no speed lines; Pip stands on it.
    ctx.drawImage(art.platform, x + 4, y + 28)
    ctx.drawImage(art.pipStand, x + 12, y + 12)
    // The arrow from Pip on the Echo, up and over, to the bank's top.
    drawArcArrow(ctx, palette.echoDeep, x, y, [29, 14], [42, 1], [50, 21])
    // The Echo key, tapped: sunk, no hold bar.
    drawKeycap(ctx, art, palette, echoKey, x + STOMP_PANEL_W - 4, y + 2, true, 0)
  }
}
