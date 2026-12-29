// 5-4 step 1's sign: the whole move across the wheel's first gap in two pictures side by side, on the
// dark board of the game's own signs, at the size of the game's boards (Pip 16 x 16, the Echo 32 x 4,
// the Crown's Royal Beetle 22 x 38), with the player's own bound keys on the keycaps and no words:
//
//   1  Pip bounces off the Royal Beetle with Run and Jump both held (the two keycaps sunk with their
//      hold bars full), two speed lines behind him and the stomp's bright burst at the contact — the
//      run and the held jump through the stomp;
//   2  Pip high above the ledge, standing on the Echo he has just cast, Run and Jump both held (the
//      second jump off the ghost), the Echo key directly under the ghost he stands on, and the jump
//      arrow off the ghost — a small rise first — up and over to the far bank: cast the Echo while
//      running, high above the ledge, and spring off it at once, still running.
//
// Drawing only: the sim never reads it. The board is wider than the 44 px room sign (150 x 78), so
// `stompSignBox` places it between the map's left wall and the wheel, hung above the ground on the
// sign's own post.

import { TILE } from '../physics/constants.ts'
import { GLYPH_GAP, GLYPH_W, textWidth } from './art/font.ts'
import type { InkName, Palette } from './art/palette.ts'

/** The wide step-1 sign: two panels side by side inside its frame. */
export const STOMP_SIGN_W = 150
export const STOMP_SIGN_H = 78
export const STOMP_PANEL_W = 71
export const STOMP_PANEL_H = 72
/**
 * The board's foot hangs this many px above the ground row under the sign: clear of the lamp beside
 * the sign (its glass from y 576), and its top (490) lies 2 px below the ghost display at the screen's
 * top left (the plate at y 5..24, world y 469..488 at the spawn). Pip passes in front of the board
 * when he jumps, as he does before today's boards.
 */
export const STOMP_SIGN_LIFT = 40
/** The gap between the two panels (filled with the board's brass as a divider). */
const PANEL_GAP = 2
/** A keycap's height for one line, and the extra for each wrapped line. */
const CAP_H = 14
const CAP_LINE_H = 8
/** The most characters one keycap line holds. */
const CAP_MAX_CHARS = 7
/** The keycaps sit this far from the panel's top edge (their rim starts 2 px lower when pressed). */
const CAP_TOP = 1

export interface StompSignArt {
  /** Pip's jump sprite (16 x 16): bouncing off the beetle, and standing on the Echo above the ledge. */
  readonly pipJump: HTMLCanvasElement
  /** The plain Royal Beetle sprite (18 x 18): used when the painter has no Crown guards. */
  readonly beetle: HTMLCanvasElement
  /** The Echo's platform (32 x 4). */
  readonly platform: HTMLCanvasElement
  /** A glyph in the keycap's ink. */
  readonly glyph: (ch: string) => HTMLCanvasElement
  /**
   * The Crown's own Royal Beetle (blue-violet with its gold crown), its box's middle at `cx` and its
   * feet on `floor`, drawn with the guards' own inks. Absent in a plain painter, which falls back to
   * `beetle`.
   */
  readonly drawBeetle?: (ctx: CanvasRenderingContext2D, cx: number, floor: number) => void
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

interface KeyLayout {
  readonly lines: readonly string[]
  readonly w: number
  readonly h: number
}

/**
 * A keycap's lines, width (the widest line plus 4 px, at least 15: the 2 px side padding lets the
 * Run and Jump caps of 'SHIFT' and 'SPACE' sit side by side in the 71 px panel) and height (14 px a
 * line, 8 px each extra).
 */
function keyLayout(label: string, max: number = CAP_MAX_CHARS): KeyLayout {
  const lines = wrapKey(label, max)
  let widest = 0
  for (const line of lines) widest = Math.max(widest, textWidth(line))
  return { lines, w: Math.max(15, widest + 4), h: CAP_H + (lines.length - 1) * CAP_LINE_H }
}

/**
 * A keycap with its left edge at `x`, its top at `top`: dark rim, white face, the key's name in the
 * outline ink. Down (pressed) the cap sinks 2 px and loses its coloured side; a held key shows its
 * hold bar filled across the face (`full` 1 for a full hold), a tapped one shows no bar.
 */
function drawKeycap(
  ctx: CanvasRenderingContext2D,
  art: StompSignArt,
  palette: Palette,
  key: KeyLayout,
  x: number,
  top: number,
  down: boolean,
  full: number,
): void {
  const { lines, w, h } = key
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
 * Draw the wide sign's two panels with the top-left corner of the first at (left, top), on the board's
 * own dark face: the board's frame is drawn by the caller (`drawEchoSign`), these are the pictures
 * inside it, in the signs' bright inks on the dark ground.
 */
export function drawStompSign(
  ctx: CanvasRenderingContext2D,
  left: number,
  top: number,
  art: StompSignArt,
  palette: Palette,
  runKey: string,
  jumpKey: string,
  echoKey: string,
): void {
  // The divider between the two panels: the board's brass through the 2 px gap.
  ctx.fillStyle = palette.brass
  ctx.fillRect(left + STOMP_PANEL_W, top, PANEL_GAP, STOMP_PANEL_H)

  // Picture 1: Pip bounces off the Royal Beetle, Run and Jump both held.
  {
    const x = left
    const y = top
    const rect = (ink: InkName, px: number, py: number, w: number, h: number): void => {
      ctx.fillStyle = palette[ink]
      ctx.fillRect(x + px, y + py, w, h)
    }
    // The pillar's top, in the game's own ground colours: a bright grass lip over earth.
    rect('grassLip', 8, 66, 26, 1)
    rect('grassLit', 8, 67, 26, 1)
    rect('earthLight', 8, 68, 26, 4)
    // The Crown's Royal Beetle (or the plain walk sprite), then Pip's jump frame on its crown: the stomp.
    if (art.drawBeetle !== undefined) art.drawBeetle(ctx, x + 21, y + 66)
    else ctx.drawImage(art.beetle, x + 12, y + 48)
    ctx.drawImage(art.pipJump, x + 6, y + 16)
    // Speed lines behind him (he runs on), and the stomp's own bright burst at the contact.
    rect('echoRim', 1, 20, 4, 1)
    rect('echoRim', 2, 26, 3, 1)
    rect('brassLight', 2, 33, 4, 1)
    rect('brassLight', 1, 37, 5, 1)
    rect('brassLight', 33, 33, 4, 1)
    rect('brassLight', 33, 37, 5, 1)
    // The Run and Jump keys, both held: sunk, their hold bars full. Side by side when they fit, else stacked.
    const run = keyLayout(runKey)
    const jump = keyLayout(jumpKey)
    if (run.w + 2 + jump.w <= STOMP_PANEL_W - 2) {
      const x0 = x + Math.floor((STOMP_PANEL_W - (run.w + 2 + jump.w)) / 2)
      drawKeycap(ctx, art, palette, run, x0, y + CAP_TOP, true, 1)
      drawKeycap(ctx, art, palette, jump, x0 + run.w + 2, y + CAP_TOP, true, 1)
    } else {
      drawKeycap(ctx, art, palette, run, x + STOMP_PANEL_W - 4 - run.w, y + CAP_TOP, true, 1)
      drawKeycap(ctx, art, palette, jump, x + STOMP_PANEL_W - 4 - jump.w, y + CAP_TOP + run.h + 2, true, 1)
    }
  }

  // Picture 2: Pip high above the ledge on the Echo he has just cast, Run and Jump both held, the Echo
  // key directly under the ghost he stands on, and the jump arrow off the ghost — a small rise first —
  // up and over to the far bank.
  {
    const x = left + STOMP_PANEL_W + PANEL_GAP
    const y = top
    const rect = (ink: InkName, px: number, py: number, w: number, h: number): void => {
      ctx.fillStyle = palette[ink]
      ctx.fillRect(x + px, y + py, w, h)
    }
    // The keys at the top: Run and Jump both held, as in picture 1 (side by side, centred). Long key names
    // wrap narrower so the pair still sits in one row — stacked, they would reach down over Pip, the
    // Echo and the arrow. A name that would still need more than two lines is too tall for this picture:
    // the two held caps are drawn there without letters (picture 1 names them), one line tall, so nothing
    // ever covers Pip, the Echo or the arrow.
    let run = keyLayout(runKey)
    let jump = keyLayout(jumpKey)
    if (run.w + 2 + jump.w > STOMP_PANEL_W - 2) {
      for (let max = CAP_MAX_CHARS - 1; max >= 1; max--) {
        run = keyLayout(runKey, max)
        jump = keyLayout(jumpKey, max)
        if (run.w + 2 + jump.w <= STOMP_PANEL_W - 2) break
      }
    }
    const named = run.h <= CAP_H + CAP_LINE_H && jump.h <= CAP_H + CAP_LINE_H
    const runCap = named ? run : { lines: [], w: run.w, h: CAP_H }
    const jumpCap = named ? jump : { lines: [], w: jump.w, h: CAP_H }
    const x0 = x + Math.floor((STOMP_PANEL_W - (runCap.w + 2 + jumpCap.w)) / 2)
    drawKeycap(ctx, art, palette, runCap, x0, y + CAP_TOP, true, 1)
    drawKeycap(ctx, art, palette, jumpCap, x0 + runCap.w + 2, y + CAP_TOP, true, 1)
    const capBottom = CAP_TOP + Math.max(runCap.h, jumpCap.h)
    // The ghost: Pip on the Echo he cast in the air, high above the ledge — a little lower when the caps
    // wrap to two lines, so they never cover him.
    const ghostTop = Math.min(24, Math.max(16, capBottom + 1))
    // The far bank, solid, its bright grass lip over earth — lower than Pip's feet on the Echo.
    rect('grassLip', 54, 46, 16, 1)
    rect('grassLit', 54, 47, 16, 1)
    rect('earthLight', 54, 48, 16, 24)
    // The Echo he cast in the air, at his feet: the platform alone, no speed lines; Pip standing on it.
    ctx.drawImage(art.platform, x + 2, y + ghostTop + 16)
    ctx.drawImage(art.pipJump, x + 4, y + ghostTop)
    // The Echo key: directly under the ghost he stands on — centred under the platform when it fits, else
    // from the panel's left edge.
    const echo = keyLayout(echoKey)
    const echoX = x + Math.max(1, 2 + Math.floor((32 - echo.w) / 2))
    const echoTop = Math.min(ghostTop + 22, STOMP_PANEL_H - 4 - echo.h)
    drawKeycap(ctx, art, palette, echo, echoX, y + echoTop, true, 0)
    // The jump off the ghost: a small rise first, then down onto the bank's lip. The peak lies below the
    // top-row caps and above the Echo key.
    const peak = Math.max(8, capBottom + 4)
    const startY = Math.min(37, Math.max(20, peak + 6))
    const fromX = startY >= 32 ? 35 : 21
    drawArcArrow(ctx, palette.echoRim, x, y, [fromX, startY], [44, peak], [52, 44])
  }
}
