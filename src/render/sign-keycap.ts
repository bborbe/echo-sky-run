// The keycaps of the wide room signs (5-4 step 1's stomp sign and step 2's king sign): the player's own
// bound key names on the same face the 44 px boards use — dark rim, white face, the name in the outline
// ink. Down (pressed) the cap sinks 2 px and loses its coloured side; a held key shows its hold bar
// filled across the face (`full` 1 for a full hold), a tapped one shows no bar. A long key name wraps
// into lines inside its panel, so it never leaves the board.

import { GLYPH_GAP, GLYPH_W, textWidth } from './art/font.ts'
import type { Palette } from './art/palette.ts'

/** A keycap's height for one line, and the extra for each wrapped line. */
export const CAP_H = 14
export const CAP_LINE_H = 8
/** The most characters one keycap line holds. */
export const CAP_MAX_CHARS = 7
/** The keycaps sit this far from the panel's top edge (their rim starts 2 px lower when pressed). */
export const CAP_TOP = 1

export interface KeyLayout {
  readonly lines: readonly string[]
  readonly w: number
  readonly h: number
}

/** Split a key name into lines of at most `max` characters, at a '+' where one falls inside the line. */
export function wrapKey(label: string, max: number): string[] {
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

/**
 * A keycap's lines, width (the widest line plus 4 px, at least 15: the 2 px side padding lets the
 * Run and Jump caps of 'SHIFT' and 'SPACE' sit side by side in the 71 px panel) and height (14 px a
 * line, 8 px each extra).
 */
export function keyLayout(label: string, max: number = CAP_MAX_CHARS): KeyLayout {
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
export function drawKeycap(
  ctx: CanvasRenderingContext2D,
  palette: Palette,
  key: KeyLayout,
  x: number,
  top: number,
  down: boolean,
  full: number,
  glyph: (ch: string) => HTMLCanvasElement,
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
      ctx.drawImage(glyph(ch), gx, top + sink + 2 + i * CAP_LINE_H)
      gx += GLYPH_W + GLYPH_GAP
    }
  }
}
