// 5-4 step 3's sign: the slime leaps to the place Pip has just left, twice — first into the ring on
// the floor, then from the ring onto the gear plate — and its weight on the gear opens the gate. Three
// dark scenes stacked on the board's own face:
//
//   1  step 1, the ring: the slime on its shelf leaps into the ring (rose dots, arrowhead at the ring);
//      a pale cyan outline of Pip stands where he warped away, in the ring, and the real Pip stands on
//      the Echo platform at the door side with the Echo keycap above him; cyan dots with an arrowhead
//      run from the outline to the Echo: warp from the ring and be away at the door;
//   2  step 2, the gear: the slime sits in the ring and leaps from there onto the gear plate (rose dots,
//      arrowhead at the gear), where a pale cyan outline of Pip stands where he warped away; the real
//      Pip stands on the Echo platform at the door side with the Echo keycap above him; cyan dots with
//      an arrowhead run from the outline on the gear to the Echo: stand on the gear, press the Echo
//      key, warp back;
//   3  what happens: the slime sits on the gear, the wire to the gate is lit, the gate stands open and
//      the real Pip stands at the Echo platform at the door side — away from the gear when it lands.
//
// The Echo keycap sits above the real Pip's head, never over him: the panels are tall enough for the
// cap (up to two wrapped lines, 22 px) above the 14 px Pip on his platform. Its layout is the shared
// one of the king's board (`keyLayout` in `sign-keycap.ts`), so a rebound key such as RIGHT CTRL or
// BACKSPACE wraps into lines inside the panel, and the layout is cached per key name by the painter
// (`world.ts`): a frame allocates nothing here.
//
// Drawing only: the sim never reads it. 99 x 136, its foot 4 px over the floor, left of the flag at
// the room's door (it grows upward and leftward from the sign cell's centre): top y 308 is 4 px below
// the view's top at the rest line (y 304) and its left edge x 983 is still in view at 299 px with the
// full sprint lead (cam.x 978.5) from the flag.

import { TILE } from '../physics/constants.ts'
import type { InkName, Palette } from './art/palette.ts'
import { drawKeycap, type KeyLayout } from './sign-keycap.ts'

/** The board: three stacked scenes inside its frame. */
export const LEAP_STEP_SIGN_W = 99
export const LEAP_STEP_SIGN_H = 136
export const LEAP_STEP_PANEL_W = 89
export const LEAP_STEP_PANEL_H = 42
/** The gap between two scenes (the board's dark face shows through). */
export const LEAP_STEP_GAP = 2
/** The board's foot hangs this many px above the floor row under the sign, on the sign's own post. */
export const LEAP_STEP_SIGN_LIFT = 4
/** The Echo platform at the door side (right) and the real Pip standing on it, in every scene. */
export const LEAP_STEP_ECHO = { platformX: 71, platformY: 36, pipX: 73, pipY: 22 } as const
/** The floor's top row inside each panel: a bright grass lip over earth. */
const FLOOR_Y = 40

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

/** The boards' dot tables, fixed once: the draw path builds no arrays per frame. */
const LEAP_1_SLIME: readonly (readonly [number, number])[] = [[19, 19], [19, 22], [18, 25], [18, 28], [18, 31], [18, 34]]
const LEAP_1_WARP: readonly (readonly [number, number])[] = [[22, 33], [27, 34], [32, 35], [37, 35], [42, 36], [47, 36], [52, 37], [57, 37], [62, 37], [66, 37]]
const LEAP_2_SLIME: readonly (readonly [number, number])[] = [[22, 31], [24, 28], [27, 26], [30, 24]]
const LEAP_2_WARP: readonly (readonly [number, number])[] = [[45, 29], [50, 31], [55, 33], [60, 35], [65, 36]]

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
  echo: KeyLayout,
): void {
  const panelTop = (i: number): number => top + i * (LEAP_STEP_PANEL_H + LEAP_STEP_GAP)
  // The Echo keycap above the real Pip's head, right of everything the scenes draw in the top rows:
  // its layout is the painter's cached one (the bound key's name), so a frame allocates nothing here.
  const capX = (x: number): number => x + Math.max(1, Math.min(LEAP_STEP_PANEL_W - 1 - echo.w, LEAP_STEP_ECHO.platformX + Math.floor((16 - echo.w) / 2)))
  // The door side, shared by all three scenes: the Echo platform, the real Pip on it, the keycap above.
  const drawDoor = (x: number, y: number, withKey: boolean): void => {
    drawMiniPlatform(ctx, palette, x + LEAP_STEP_ECHO.platformX, y + LEAP_STEP_ECHO.platformY)
    art.pip(ctx, x + LEAP_STEP_ECHO.pipX, y + LEAP_STEP_ECHO.pipY)
    if (withKey) drawKeycap(ctx, palette, echo, capX(x), y, true, 0, art.glyph)
  }

  // 1 — step 1, the ring: the slime leaps from its shelf into the ring; a pale outline of Pip stands
  // in the ring where he warped away, the real Pip stands on the Echo at the door side.
  {
    const x = left
    const y = panelTop(0)
    const rect = (ink: InkName, px: number, py: number, w: number, h: number): void => {
      ctx.fillStyle = palette[ink]
      ctx.fillRect(x + px, y + py, w, h)
    }
    rect('grassLip', 0, FLOOR_Y, LEAP_STEP_PANEL_W, 1)
    rect('earthLight', 0, FLOOR_Y + 1, LEAP_STEP_PANEL_W, 1)
    // The shelf the slime sits on at the upper left: a short earth ledge above the ring.
    rect('grassLip', 0, 15, 24, 1)
    rect('earthLight', 1, 16, 23, 3)
    ctx.drawImage(art.slime, x + 0, y + 0)
    // The ring on the floor where the leap lands; the pale outline of Pip where he warped away, in it.
    drawRing(ctx, palette, x + 12, y + 39, 8, 2)
    drawPipGhost(ctx, palette, x + 6, y + 26)
    // The rose dotted leap from the slime down into the ring, its arrowhead at the ring.
    dots(ctx, palette.roseLight, x, y, LEAP_1_SLIME)
    arrowHead(ctx, palette.roseLight, x + 18, y + 36, 'down')
    // The Echo platform at the door side, the real Pip on it, the Echo keycap above him.
    drawDoor(x, y, true)
    // The cyan dotted warp from the outline in the ring to the Echo, its arrowhead at the Echo.
    dots(ctx, palette.echoRim, x, y, LEAP_1_WARP)
    arrowHead(ctx, palette.echoRim, x + 70, y + 37, 'right')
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
    rect('grassLip', 0, FLOOR_Y, LEAP_STEP_PANEL_W, 1)
    rect('earthLight', 0, FLOOR_Y + 1, LEAP_STEP_PANEL_W, 1)
    // The ring at the far left with the slime sitting in it (the same slime as panel 1).
    drawRing(ctx, palette, x + 11, y + 39, 7, 2)
    ctx.drawImage(art.slime, x - 1, y + 25)
    // The rose dotted leap from the ring onto the gear, its arrowhead at the gear.
    dots(ctx, palette.roseLight, x, y, LEAP_2_SLIME)
    arrowHead(ctx, palette.roseLight, x + 33, y + 23, 'right')
    // The gear plate with the pale outline of Pip where he warped away.
    drawGear(ctx, palette, x + 36, y + 33, 5)
    drawPipGhost(ctx, palette, x + 30, y + 19)
    // The Echo platform at the door side with its keycap, the real Pip standing on it.
    drawDoor(x, y, true)
    // The cyan dotted warp from the outline on the gear to the Echo, its arrowhead at the Echo.
    dots(ctx, palette.echoRim, x, y, LEAP_2_WARP)
    arrowHead(ctx, palette.echoRim, x + 70, y + 37, 'right')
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
    rect('grassLip', 0, FLOOR_Y, LEAP_STEP_PANEL_W, 1)
    rect('earthLight', 0, FLOOR_Y + 1, LEAP_STEP_PANEL_W, 1)
    drawGear(ctx, palette, x + 14, y + 33, 5)
    ctx.drawImage(art.slime, x + 0, y + 13)
    // The lit wire from the gear to the gate.
    rect('outline', 20, 35, 36, 4)
    rect('brassLight', 21, 36, 34, 2)
    rect('white', 23, 36, 8, 1)
    // The gate: two brass posts and a lintel, its shutter raised clear of the bright passage.
    rect('outline', 54, 20, 14, 3)
    rect('brass', 55, 21, 12, 1)
    rect('outline', 54, 23, 4, 18)
    rect('brass', 55, 23, 2, 18)
    rect('outline', 64, 23, 4, 18)
    rect('brass', 65, 23, 2, 18)
    rect('outline', 58, 23, 6, 4)
    rect('brass', 59, 24, 4, 2)
    rect('echoRim', 59, 28, 4, 12)
    rect('white', 60, 29, 2, 10)
    // The real Pip stands at the Echo platform at the door side, away from the gear where the slime lands.
    drawDoor(x, y, false)
  }
}
