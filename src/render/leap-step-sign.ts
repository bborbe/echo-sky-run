// 5-4 step 3's sign: the slime leaps to the place Pip has just left, twice — first into the ring on
// the floor, then from the ring onto the gear plate — and its weight on the gear opens the gate. Three
// dark scenes stacked on the board's own face:
//
//   1  step 1, the ring: the slime on its shelf leaps into the ring (rose dots, arrowhead at the ring);
//      a pale cyan outline of Pip stands where he warped away, in the ring, and the real Pip stands on
//      the Echo platform at the door side with the Echo keycap above; cyan dots with an arrowhead run
//      from the outline to the Echo: warp from the ring and be away at the door;
//   2  step 2, the gear: the slime sits in the ring and leaps from there onto the gear plate (rose dots,
//      arrowhead at the gear), where a pale cyan outline of Pip stands where he warped away; the real
//      Pip stands on the Echo platform at the door side with the Echo keycap; cyan dots with an
//      arrowhead run from the outline on the gear to the Echo: stand on the gear, press the Echo key,
//      warp back;
//   3  what happens: the slime sits on the gear, the wire to the gate is lit, the gate stands open and
//      the real Pip stands at the Echo platform at the door side — away from the gear when it lands.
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
  /** The live slime at rest, 24 x 15 px (the slime's 18 px body centred in its sheet). */
  readonly slime: HTMLCanvasElement
}

export interface LeapStepSignBox {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

/**
 * Where the sign stands: its right edge 34 px right of the cell's centre (clear of the flag two tiles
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

interface KeyLayout {
  readonly lines: readonly string[]
  readonly w: number
  readonly h: number
}

/**
 * One key name's cap layout, made once and kept: the draw path is per frame and must not allocate, so
 * the wrapped lines and the cap's size are cached per key name (a rebound key is a new entry).
 */
const KEY_LAYOUTS = new Map<string, KeyLayout>()

function keyLayout(label: string): KeyLayout {
  let layout = KEY_LAYOUTS.get(label)
  if (layout === undefined) {
    const lines = wrapKey(label, CAP_MAX_CHARS)
    let widest = 0
    for (const line of lines) widest = Math.max(widest, textWidth(line))
    layout = { lines, w: Math.max(15, widest + 6), h: CAP_H + (lines.length - 1) * CAP_LINE_H }
    KEY_LAYOUTS.set(label, layout)
  }
  return layout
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
  const { lines, w, h } = keyLayout(label)
  ctx.fillStyle = '#4A5878'
  ctx.fillRect(x, top, w, h)
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(x + 1, top + 1, w - 2, 12)
  ctx.fillStyle = palette.echoDeep
  ctx.fillRect(x + 1, top + 13, w - 2, h - 14)
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!
    let gx = Math.round(x + Math.floor((w - textWidth(line)) / 2))
    for (let k = 0; k < line.length; k++) {
      ctx.drawImage(art.glyph(line[k]!), gx, top + 2 + i * CAP_LINE_H)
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

/** The slime's ring on the floor: the room's own rose ring, a dark casing with a bright glint, `rx` by `ry`. */
function drawRing(ctx: CanvasRenderingContext2D, palette: Palette, cx: number, cy: number, rx: number, ry: number): void {
  for (let dx = -rx - 1; dx <= rx + 1; dx++) {
    const t = dx / (rx + 1)
    if (Math.abs(t) > 1) continue
    const y = Math.round((ry + 1) * Math.sqrt(Math.max(0, 1 - t * t)))
    ctx.fillStyle = palette.outline
    ctx.fillRect(cx + dx, cy - y - 1, 1, 2)
    ctx.fillRect(cx + dx, cy + y - 1, 1, 2)
  }
  for (let dx = -rx; dx <= rx; dx++) {
    const t = dx / rx
    const y = Math.round(ry * Math.sqrt(Math.max(0, 1 - t * t)))
    ctx.fillStyle = palette.rose
    ctx.fillRect(cx + dx, cy - y - 1, 1, 2)
    ctx.fillRect(cx + dx, cy + y - 1, 1, 2)
  }
  // The glint on the upper-left arc, as the room's ring has it.
  ctx.fillStyle = palette.roseLight
  for (let dx = -Math.round(rx * 0.8); dx <= -Math.round(rx * 0.3); dx++) {
    const t = dx / rx
    const y = Math.round(ry * Math.sqrt(Math.max(0, 1 - t * t)))
    ctx.fillRect(cx + dx, cy - y - 1, 1, 1)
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
 * A pale cyan outline of Pip where he warped away: the 12 x 14 standing box, dashed, in the Echo's
 * bright rim — the place the slime leaps to.
 */
function drawPipGhost(ctx: CanvasRenderingContext2D, palette: Palette, x: number, y: number): void {
  ctx.fillStyle = palette.echoRim
  for (let i = 0; i < 12; i += 4) {
    ctx.fillRect(x + i, y, 2, 1)
    ctx.fillRect(x + i, y + 13, 2, 1)
  }
  for (let i = 0; i < 14; i += 4) {
    ctx.fillRect(x, y + i, 1, 2)
    ctx.fillRect(x + 11, y + i, 1, 2)
  }
  // A small head mark inside, so the outline reads as Pip and not as a plain box.
  ctx.fillRect(x + 3, y + 4, 2, 2)
  ctx.fillRect(x + 7, y + 4, 2, 2)
  ctx.fillRect(x + 4, y + 9, 4, 1)
}

/** A small arrowhead in `colour`, its tip at (x, y), pointing the way given. */
function arrowHead(ctx: CanvasRenderingContext2D, colour: string, x: number, y: number, dir: 'left' | 'right' | 'up' | 'down'): void {
  ctx.fillStyle = colour
  for (let r = 0; r < 3; r++) {
    if (dir === 'right') ctx.fillRect(x - r, y - r, 1, r * 2 + 1)
    else if (dir === 'left') ctx.fillRect(x + r, y - r, 1, r * 2 + 1)
    else if (dir === 'down') ctx.fillRect(x - r, y - r, r * 2 + 1, 1)
    else ctx.fillRect(x - r, y + r, r * 2 + 1, 1)
  }
}

/** A dotted path in one ink: `dots` are panel coordinates, 2 x 2 each. */
function dots(ctx: CanvasRenderingContext2D, colour: string, x: number, y: number, list: readonly (readonly [number, number])[]): void {
  ctx.fillStyle = colour
  for (let i = 0; i < list.length; i++) {
    const d = list[i]!
    ctx.fillRect(x + d[0], y + d[1], 2, 2)
  }
}

/** The boards' dot tables and jump arc, fixed once: the draw path builds no arrays per frame. */
const LEAP_1_SLIME: readonly (readonly [number, number])[] = [[20, 18], [18, 20], [17, 22]]
const LEAP_1_WARP: readonly (readonly [number, number])[] = [[24, 23], [28, 22], [32, 21], [36, 20], [40, 20]]
const LEAP_2_SLIME: readonly (readonly [number, number])[] = [[22, 18], [24, 15], [27, 13], [30, 11]]
const LEAP_2_WARP: readonly (readonly [number, number])[] = [[42, 12], [45, 13], [47, 16]]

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

  // 1 — step 1, the ring: the slime leaps from its shelf into the ring; a pale outline of Pip stands
  // in the ring where he warped away, the real Pip stands on the Echo at the door side.
  {
    const x = left
    const y = panelTop(0)
    const rect = (ink: InkName, px: number, py: number, w: number, h: number): void => {
      ctx.fillStyle = palette[ink]
      ctx.fillRect(x + px, y + py, w, h)
    }
    rect('grassLip', 0, 26, LEAP_STEP_PANEL_W, 1)
    rect('earthLight', 0, 27, LEAP_STEP_PANEL_W, 1)
    // The shelf the slime sits on: a short earth ledge above the ring, left of the Echo.
    rect('grassLip', 20, 15, 24, 1)
    rect('earthLight', 21, 16, 23, 3)
    ctx.drawImage(art.slime, x + 20, y + 0)
    // The ring on the floor where the leap lands; the pale outline of Pip where he warped away, in it.
    drawRing(ctx, palette, x + 12, y + 25, 8, 2)
    drawPipGhost(ctx, palette, x + 6, y + 12)
    // The rose dotted leap from the slime down into the ring, its arrowhead at the ring.
    dots(ctx, palette.roseLight, x, y, LEAP_1_SLIME)
    arrowHead(ctx, palette.roseLight, x + 16, y + 24, 'down')
    // The Echo platform at the door side, the real Pip standing on it, the Echo keycap above it.
    drawMiniPlatform(ctx, palette, x + 44, y + 20)
    art.pip(ctx, x + 46, y + 6)
    const keyW = keyLayout(echoKey).w
    drawKeycap(ctx, art, palette, echoKey, x + 44 + Math.max(0, Math.round((16 - keyW) / 2)), y + 0)
    // The cyan dotted warp from the outline in the ring to the Echo, its arrowhead at the Echo.
    dots(ctx, palette.echoRim, x, y, LEAP_1_WARP)
    arrowHead(ctx, palette.echoRim, x + 43, y + 21, 'right')
  }

  // 2 — step 2, the gear: the slime sits in the ring and leaps from there onto the gear plate where a
  // pale outline of Pip stands; the real Pip stands on the Echo at the door side.
  {
    const x = left
    const y = panelTop(1)
    const rect = (ink: InkName, px: number, py: number, w: number, h: number): void => {
      ctx.fillStyle = palette[ink]
      ctx.fillRect(x + px, y + py, w, h)
    }
    rect('grassLip', 0, 26, LEAP_STEP_PANEL_W, 1)
    rect('earthLight', 0, 27, LEAP_STEP_PANEL_W, 1)
    // The ring at the far left with the slime sitting in it (the same slime as panel 1).
    drawRing(ctx, palette, x + 11, y + 25, 7, 2)
    ctx.drawImage(art.slime, x - 1, y + 11)
    // The rose dotted leap from the ring onto the gear, its arrowhead at the gear.
    dots(ctx, palette.roseLight, x, y, LEAP_2_SLIME)
    arrowHead(ctx, palette.roseLight, x + 33, y + 10, 'right')
    // The gear plate with the pale outline of Pip where he warped away.
    drawGear(ctx, palette, x + 36, y + 20, 6)
    drawPipGhost(ctx, palette, x + 30, y + 6)
    // The Echo platform at the door side with its keycap, the real Pip standing on it.
    drawMiniPlatform(ctx, palette, x + 48, y + 20)
    art.pip(ctx, x + 50, y + 6)
    const keyW = keyLayout(echoKey).w
    drawKeycap(ctx, art, palette, echoKey, x + 48 + Math.max(0, Math.round((16 - keyW) / 2)), y + 0)
    // The cyan dotted warp from the outline on the gear to the Echo, its arrowhead at the Echo.
    dots(ctx, palette.echoRim, x, y, LEAP_2_WARP)
    arrowHead(ctx, palette.echoRim, x + 48, y + 20, 'down')
  }

  // 3 — what happens: the slime sits on the gear, the wire to the gate is lit, the gate stands open and
  // the real Pip stands at the Echo platform at the door side, away from the gear when the slime lands.
  {
    const x = left
    const y = panelTop(2)
    const rect = (ink: InkName, px: number, py: number, w: number, h: number): void => {
      ctx.fillStyle = palette[ink]
      ctx.fillRect(x + px, y + py, w, h)
    }
    rect('grassLip', 0, 26, LEAP_STEP_PANEL_W, 1)
    rect('earthLight', 0, 27, LEAP_STEP_PANEL_W, 1)
    drawGear(ctx, palette, x + 12, y + 20, 5)
    ctx.drawImage(art.slime, x + 0, y + 1)
    // The lit wire from the gear to the gate.
    rect('outline', 18, 21, 16, 4)
    rect('brassLight', 19, 22, 14, 2)
    rect('white', 21, 22, 8, 1)
    // The gate: two brass posts and a lintel, its shutter raised clear of the bright passage.
    rect('outline', 32, 6, 14, 3)
    rect('brass', 33, 7, 12, 1)
    rect('outline', 32, 9, 4, 18)
    rect('brass', 33, 9, 2, 18)
    rect('outline', 42, 9, 4, 18)
    rect('brass', 43, 9, 2, 18)
    rect('outline', 36, 9, 6, 4)
    rect('brass', 37, 10, 4, 2)
    rect('echoRim', 37, 14, 4, 12)
    rect('white', 38, 15, 2, 10)
    // The real Pip stands at the Echo platform at the door side, away from the gear where the slime lands.
    drawMiniPlatform(ctx, palette, x + 48, y + 20)
    art.pip(ctx, x + 50, y + 6)
  }
}
