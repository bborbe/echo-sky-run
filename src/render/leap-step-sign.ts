// 5-4 step 3's sign: the slime leaps to the place Pip warps away from — so Pip stands on the gear
// plate and warps back to the Echo left at the door. Three dark scenes stacked on the board's own face:
//
//   1  the slime on its shelf with a rose dotted leap down to the gear plate, where Pip stands;
//   2  Pip on the gear plate, the Echo keycap under the Echo platform at the right and a cyan dotted
//      warp arc back to it: stand on the gear, press the Echo key, warp back to the Echo at the door;
//   3  the slime sits on the gear, the wire to the gate is lit and the gate stands open.
//
// Drawing only: the sim never reads it. 74 x 94 like the other dark boards, its foot 4 px over the floor,
// left of the flag at the room's door (it grows upward and leftward from the sign cell's centre).

import { TILE } from '../physics/constants.ts'
import { GLYPH_GAP, GLYPH_W, textWidth } from './art/font.ts'
import type { InkName, Palette } from './art/palette.ts'

/** The board: three stacked scenes inside its frame. */
export const LEAP_STEP_SIGN_W = 74
export const LEAP_STEP_SIGN_H = 94
export const LEAP_STEP_PANEL_W = 64
export const LEAP_STEP_PANEL_H = 28
/** The gap between two scenes (the board's dark face shows through). */
export const LEAP_STEP_GAP = 2
/** The board's foot hangs this many px above the floor row under the sign, on the sign's own post. */
export const LEAP_STEP_SIGN_LIFT = 4
/** A keycap's height for one line, and the extra for each wrapped line. */
const CAP_H = 13
const CAP_LINE_H = 7
/** The most characters one keycap line holds: the cap stays inside the board's face. */
const CAP_MAX_CHARS = 7

export interface LeapStepSignArt {
  /** A glyph in the keycap's ink. */
  readonly glyph: (ch: string) => HTMLCanvasElement
  /** Mini Pip, 6 x 7 px at 2x (12 x 14), drawn with the painter's own palette. */
  readonly pip: (ctx: CanvasRenderingContext2D, x: number, y: number) => void
  /** The live slime at rest, 18 x 15 px. */
  readonly slime: HTMLCanvasElement
}

export interface LeapStepSignBox {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

/**
 * Where the sign stands: its right edge on the cell's centre plus 34 px (clear of the flag two tiles
 * right of the cell), its foot LEAP_STEP_SIGN_LIFT px above the floor row, growing left and up.
 */
export function leapStepSignBox(col: number, row: number): LeapStepSignBox {
  const cellX = Math.round(col * TILE + TILE / 2)
  const bottom = (row + 1) * TILE - LEAP_STEP_SIGN_LIFT
  return { x: cellX - LEAP_STEP_SIGN_W + 34, y: bottom - LEAP_STEP_SIGN_H, w: LEAP_STEP_SIGN_W, h: LEAP_STEP_SIGN_H }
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
 * The Echo keycap, its top-left at (x, top): dark rim, white face, the key's name in the outline ink,
 * its underside in the Echo's deep cyan.
 */
function drawKeycap(
  ctx: CanvasRenderingContext2D,
  art: LeapStepSignArt,
  palette: Palette,
  label: string,
  x: number,
  top: number,
): void {
  const lines = wrapKey(label, CAP_MAX_CHARS)
  const w = capWidth(lines)
  const h = CAP_H + (lines.length - 1) * CAP_LINE_H
  ctx.fillStyle = '#4A5878'
  ctx.fillRect(x, top, w, h)
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(x + 1, top + 1, w - 2, 12)
  ctx.fillStyle = palette.echoDeep
  ctx.fillRect(x + 1, top + 13, w - 2, h - 14)
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!
    let gx = Math.round(x + Math.floor((w - textWidth(line)) / 2))
    for (const ch of line) {
      ctx.drawImage(art.glyph(ch), gx, top + 2 + i * CAP_LINE_H)
      gx += GLYPH_W + GLYPH_GAP
    }
  }
}

/** A filled pixel disc of radius `r`, centred on (cx, cy), in `colour`. */
function disc(ctx: CanvasRenderingContext2D, colour: string, cx: number, cy: number, r: number): void {
  ctx.fillStyle = colour
  for (let dy = -r; dy <= r; dy++) {
    const half = Math.floor(Math.sqrt(Math.max(0, r * r - dy * dy)))
    ctx.fillRect(cx - half, cy + dy, half * 2 + 1, 1)
  }
}

/**
 * The gear plate: a gold wheel with a violet-rose jewel in its middle — the room's own pressure plate,
 * the strongest mark in the picture. `cx, cy` is its middle and `r` its outer radius.
 */
function drawGear(ctx: CanvasRenderingContext2D, palette: Palette, cx: number, cy: number, r: number): void {
  disc(ctx, palette.outline, cx, cy, r + 1)
  disc(ctx, palette.brass, cx, cy, r)
  // The bright upper-left rim, so it reads as a turned wheel.
  ctx.fillStyle = palette.brassLight
  for (let dy = -r; dy <= -1; dy++) {
    const half = Math.floor(Math.sqrt(Math.max(0, r * r - dy * dy)))
    ctx.fillRect(cx - half, cy + dy, Math.max(1, half), 1)
  }
  // Four teeth on the axes, gold with a dark tip.
  ctx.fillStyle = palette.brass
  ctx.fillRect(cx - 1, cy - r - 2, 3, 2)
  ctx.fillRect(cx - 1, cy + r + 1, 3, 2)
  ctx.fillRect(cx - r - 2, cy - 1, 2, 3)
  ctx.fillRect(cx + r + 1, cy - 1, 2, 3)
  // The jewel: a violet glass with a rose glint.
  const jr = Math.max(2, r - 3)
  disc(ctx, palette.violetDark, cx, cy, jr)
  disc(ctx, palette.violet, cx, cy, Math.max(1, jr - 1))
  ctx.fillStyle = palette.roseLight
  ctx.fillRect(cx - 1, cy - Math.max(1, jr - 2), 2, 2)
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

/** A dotted arc in one ink: `dots` are panel coordinates. */
function dots(ctx: CanvasRenderingContext2D, colour: string, x: number, y: number, list: readonly (readonly [number, number])[]): void {
  ctx.fillStyle = colour
  for (const [px, py] of list) ctx.fillRect(x + px, y + py, 2, 2)
}

/**
 * Draw the sign's three scenes with the top-left corner of the first at (left, top): the board's
 * frame is drawn by the caller (`drawEchoSign`), these are the pictures on its dark face.
 */
export function drawLeapStepSign(
  ctx: CanvasRenderingContext2D,
  left: number,
  top: number,
  art: LeapStepSignArt,
  palette: Palette,
  echoKey: string,
): void {
  const panelTop = (i: number): number => top + i * (LEAP_STEP_PANEL_H + LEAP_STEP_GAP)

  // 1: the slime leaps to where Pip stands — the slime on its shelf, a rose dotted leap down to the gear.
  {
    const x = left
    const y = panelTop(0)
    const rect = (ink: InkName, px: number, py: number, w: number, h: number): void => {
      ctx.fillStyle = palette[ink]
      ctx.fillRect(x + px, y + py, w, h)
    }
    rect('grassLip', 0, 26, LEAP_STEP_PANEL_W, 1)
    rect('earthLight', 0, 27, LEAP_STEP_PANEL_W, 1)
    // The shelf the slime sits on: a short earth ledge at the left.
    rect('grassLip', 0, 15, 20, 1)
    rect('earthLight', 1, 16, 19, 3)
    ctx.drawImage(art.slime, x + 1, y + 0)
    // The rose dotted leap from the slime to the gear at the right.
    dots(ctx, palette.roseLight, x, y, [[21, 12], [24, 11], [27, 10], [30, 10], [33, 11], [36, 13], [38, 15]])
    drawGear(ctx, palette, x + 48, y + 20, 6)
    art.pip(ctx, x + 42, y + 0)
  }

  // 2: Pip on the gear, the Echo keycap under the Echo at the right, and the warp back to it.
  {
    const x = left
    const y = panelTop(1)
    const rect = (ink: InkName, px: number, py: number, w: number, h: number): void => {
      ctx.fillStyle = palette[ink]
      ctx.fillRect(x + px, y + py, w, h)
    }
    rect('grassLip', 0, 26, LEAP_STEP_PANEL_W, 1)
    rect('earthLight', 0, 27, LEAP_STEP_PANEL_W, 1)
    drawGear(ctx, palette, x + 12, y + 20, 6)
    art.pip(ctx, x + 6, y + 0)
    // The cyan dotted warp from Pip on the gear back to the Echo platform at the right.
    dots(ctx, palette.echoRim, x, y, [[20, 13], [24, 11], [28, 10], [32, 10], [36, 11], [40, 13], [42, 16], [43, 19]])
    drawMiniPlatform(ctx, palette, x + 44, y + 20)
    const keyLines = wrapKey(echoKey, CAP_MAX_CHARS)
    const keyW = capWidth(keyLines)
    drawKeycap(ctx, art, palette, echoKey, x + 44 + Math.max(0, Math.round((16 - keyW) / 2)), y + 0)
  }

  // 3: the slime sits on the gear, the wire is lit and the gate stands open.
  {
    const x = left
    const y = panelTop(2)
    const rect = (ink: InkName, px: number, py: number, w: number, h: number): void => {
      ctx.fillStyle = palette[ink]
      ctx.fillRect(x + px, y + py, w, h)
    }
    rect('grassLip', 0, 26, LEAP_STEP_PANEL_W, 1)
    rect('earthLight', 0, 27, LEAP_STEP_PANEL_W, 1)
    drawGear(ctx, palette, x + 10, y + 20, 5)
    ctx.drawImage(art.slime, x + 1, y + 1)
    // The lit wire from the gear to the gate.
    rect('outline', 16, 21, 30, 4)
    rect('brassLight', 17, 22, 28, 2)
    rect('white', 20, 22, 12, 1)
    // The gate: two brass posts and a lintel, its shutter raised clear of the bright passage.
    rect('outline', 46, 6, 16, 3)
    rect('brass', 47, 7, 14, 1)
    rect('outline', 46, 9, 4, 18)
    rect('brass', 47, 9, 2, 18)
    rect('outline', 58, 9, 4, 18)
    rect('brass', 59, 9, 2, 18)
    rect('outline', 50, 9, 8, 4)
    rect('brass', 51, 10, 6, 2)
    rect('echoRim', 51, 14, 6, 12)
    rect('white', 52, 15, 4, 10)
  }
}
