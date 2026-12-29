// 5-4 step 2's sign: two pictures side by side on the dark board of the game's own signs, at the size of
// the game's boards (Pip 16 x 16, the Echo 32 x 4, the Crown's Royal Chaser 28 x 40), with the player's
// own bound Echo key on the keycap and no words:
//
//   1  Pip in the jump, running (speed lines behind him), taps the Echo key (the cap under him, sunk, no
//      hold bar) and the ghost leaves him to the right with its own speed lines: the Echo cast while
//      running flies on.
//   2  the ghost far right, the Royal Chaser rolling after it past the net (his dust behind him), and
//      Pip already on the net, climbing up (a small arrow up): the king goes after the ghost, away from
//      the net, and the free moment is for the net.
//
// No SHIFT on it: plain C works better here (the study of 2026-12-29: plain C in 15 of 20 timings,
// SHIFT+C in 10 to 13), and the keycap shows the Echo key alone. Drawing only: the sim never reads it.
// The board is 140 x 78 px, wider than the 44 px room sign, so `leadSignBox` hangs it on the chamber wall
// at col 56, row 35, 38 px above the floor on its post, whole in the picture from every place the
// operator stood at 16:9 and 4:3.

import { TILE } from '../physics/constants.ts'
import type { InkName, Palette } from './art/palette.ts'
import { CAP_H, CAP_LINE_H, CAP_TOP, drawKeycap, keyLayout } from './sign-keycap.ts'

/** The wide step-2 sign: two panels side by side inside its frame. */
export const LEAD_SIGN_W = 140
export const LEAD_SIGN_H = 78
export const LEAD_PANEL_W = 66
export const LEAD_PANEL_H = 72
/** The gap between the two panels (filled with the board's brass as a divider). */
const PANEL_GAP = 2
/**
 * The board's foot hangs this many px above the floor row under the sign (row 36 at col 56: foot y 538,
 * top y 460), on the sign's own post: 24 px above Pip's head on the floor (his top y 562), 14 px above a
 * normal cast's ghost (the Echo left in the air at y 552.5, 24.5 px over the floor), and clear of the Royal
 * Chaser at his resting place (his picture's top y 552); its top lies 4 px below the ghost display at
 * the screen's top left at the standing spots (camY 432: the plate at world y 437..456). Pip passes in
 * front of the board when he jumps, as he does before today's boards.
 */
export const LEAD_SIGN_LIFT = 38
/** The ground line in both panels: the floor's top row inside the panel. */
const FLOOR_Y = 64
/** The net in picture 2: its left edge, its top spar's row and its width. */
export const LEAD_NET = { x: 2, y: 12, w: 16 } as const
/** The Royal Chaser in picture 2: the box's middle x and the floor his rollers stand on. */
export const LEAD_CHASER = { cx: 44, floor: FLOOR_Y } as const
/** The Royal Chaser's picture size: his box's middle is its middle, its last row is the floor's edge. */
export const LEAD_CHASER_W = 28
export const LEAD_CHASER_H = 40

export interface LeadSignArt {
  /** Pip's jump sprite (16 x 16): in the jump, running. */
  readonly pipJump: HTMLCanvasElement
  /** Pip's climbing sprite (16 x 16): on the net, going up. */
  readonly pipClimb: HTMLCanvasElement
  /** The Echo's platform (32 x 4). */
  readonly platform: HTMLCanvasElement
  /** A glyph in the keycap's ink. */
  readonly glyph: (ch: string) => HTMLCanvasElement
  /**
   * The Crown's own Royal Chaser (his 28 x 40 picture, rollers on `floor`), rolling right after the
   * ghost, drawn with the guards' own inks. Absent in a plain painter, which falls back to `drawPlainChaser`.
   */
  readonly drawChaser?: (ctx: CanvasRenderingContext2D, cx: number, floor: number) => void
}

export interface LeadSignBox {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

/** Where the wide sign stands: centred on its cell, its foot LEAD_SIGN_LIFT px above the floor row, on its post. */
export function leadSignBox(col: number, row: number): LeadSignBox {
  const cellX = Math.round(col * TILE + TILE / 2)
  const bottom = (row + 1) * TILE - LEAD_SIGN_LIFT
  const left = Math.max(TILE, Math.round(cellX - LEAD_SIGN_W / 2))
  return { x: left, y: bottom - LEAD_SIGN_H, w: LEAD_SIGN_W, h: LEAD_SIGN_H }
}

/**
 * The plain painter's Royal Chaser (a painter without the Crown guards): the tower in his brass crown,
 * the visor's single Echo-blue band (his prey is the ghost), the clock in his chest, the rollers under
 * the base and the dust trailing behind him — the same 28 x 40 box as the Crown's own picture.
 */
function drawPlainChaser(ctx: CanvasRenderingContext2D, x: number, y: number, palette: Palette): void {
  const rect = (ink: InkName, px: number, py: number, w: number, h: number): void => {
    ctx.fillStyle = palette[ink]
    ctx.fillRect(x + px, y + py, w, h)
  }
  // The dust behind his rollers.
  rect('steelMid', 24, 61, 4, 2)
  rect('steelMid', 20, 62, 3, 1)
  // The crown: three points over its band.
  rect('brassLight', 34, 25, 2, 4)
  rect('brassLight', 40, 24, 2, 5)
  rect('brassLight', 46, 25, 2, 4)
  rect('brass', 33, 29, 22, 2)
  rect('brassLight', 33, 29, 22, 1)
  // The helmet and the visor's one band, Echo blue: he is after the ghost.
  rect('outline', 32, 31, 24, 11)
  rect('steelLight', 33, 32, 22, 9)
  rect('echoDeep', 34, 35, 20, 3)
  rect('echo', 34, 36, 20, 1)
  // The collar.
  rect('outline', 31, 42, 26, 3)
  rect('brassLight', 32, 42, 24, 1)
  rect('brass', 32, 43, 24, 2)
  // The body and the clock in his chest, at five minutes to twelve.
  rect('outline', 33, 45, 22, 15)
  rect('brass', 34, 46, 20, 13)
  rect('brassLight', 34, 46, 20, 1)
  rect('outline', 41, 49, 6, 6)
  rect('brassLight', 42, 50, 4, 4)
  rect('white', 43, 51, 2, 2)
  // The gauntlet reaching forward.
  rect('brassLight', 53, 46, 3, 6)
  // The base and its three rollers.
  rect('outline', 31, 59, 26, 5)
  rect('brass', 32, 60, 24, 3)
  rect('brassLight', 32, 60, 24, 1)
  rect('steel', 34, 61, 4, 3)
  rect('steel', 41, 61, 4, 3)
  rect('steel', 48, 61, 4, 3)
  rect('brassLight', 35, 62, 2, 1)
  rect('brassLight', 42, 62, 2, 1)
  rect('brassLight', 49, 62, 2, 1)
}

/**
 * The net at the left of picture 2: a bright spar across its top, the two side ropes and a diamond mesh
 * between them, in the room's own gold net's inks — sparse, so Pip reads in front of it.
 */
function drawNet(ctx: CanvasRenderingContext2D, x: number, y: number, palette: Palette): void {
  const rect = (ink: InkName, px: number, py: number, w: number, h: number): void => {
    ctx.fillStyle = palette[ink]
    ctx.fillRect(x + px, y + py, w, h)
  }
  const { x: nx, y: ny, w: nw } = LEAD_NET
  rect('brassLight', nx, ny, nw, 1)
  rect('brass', nx, ny + 1, nw, 1)
  rect('brass', nx, ny + 2, 1, FLOOR_Y - ny - 2)
  rect('brass', nx + nw - 1, ny + 2, 1, FLOOR_Y - ny - 2)
  ctx.fillStyle = palette.brass
  for (let gy = ny + 2; gy < FLOOR_Y; gy++) {
    for (let gx = nx + 1; gx < nx + nw - 1; gx++) {
      const a = (gx + gy) % 8
      const b = (gx - gy + 8000) % 8
      if (a !== 0 && b !== 0) continue
      if (a === 0 && b === 0) ctx.fillStyle = palette.brassLight
      else ctx.fillStyle = palette.brass
      ctx.fillRect(x + gx, y + gy, 1, 1)
    }
  }
}

/**
 * Draw the wide sign's two panels with the top-left corner of the first at (left, top), on the board's
 * own dark face: the board's frame is drawn by the caller (`drawEchoSign`), these are the pictures
 * inside it, in the signs' bright inks on the dark ground.
 */
export function drawLeadSign(
  ctx: CanvasRenderingContext2D,
  left: number,
  top: number,
  art: LeadSignArt,
  palette: Palette,
  echoKey: string,
): void {
  // The divider between the two panels: the board's brass through the 2 px gap.
  ctx.fillStyle = palette.brass
  ctx.fillRect(left + LEAD_PANEL_W, top, PANEL_GAP, LEAD_PANEL_H)

  // Picture 1: Pip in the jump, running, taps the Echo key; the ghost leaves him to the right.
  {
    const x = left
    const y = top
    const rect = (ink: InkName, px: number, py: number, w: number, h: number): void => {
      ctx.fillStyle = palette[ink]
      ctx.fillRect(x + px, y + py, w, h)
    }
    // The chamber floor: a bright grass lip over earth.
    rect('grassLip', 4, FLOOR_Y, 58, 1)
    rect('grassLit', 4, FLOOR_Y + 1, 58, 1)
    rect('earthLight', 4, FLOOR_Y + 2, 58, 6)
    // The speed lines behind Pip (he runs): bright near him, brass further back.
    rect('echoRim', 1, 13, 4, 1)
    rect('echoRim', 0, 18, 5, 1)
    rect('brassLight', 1, 23, 4, 1)
    rect('brassLight', 2, 27, 3, 1)
    // Pip in the jump at the left, in the air.
    ctx.drawImage(art.pipJump, x + 6, y + 10)
    // The Echo key, tapped (sunk, no hold bar), directly under Pip.
    const echo = keyLayout(echoKey)
    const echoX = x + Math.max(1, Math.min(LEAD_PANEL_W - 1 - echo.w, 6 + Math.floor((16 - echo.w) / 2)))
    const echoTop = y + 30
    drawKeycap(ctx, palette, echo, echoX, echoTop, true, 0, art.glyph)
    // The ghost just leaving to the right, in the air, with its own speed lines behind it.
    ctx.drawImage(art.platform, x + 32, y + 22)
    rect('echoRim', 24, 23, 7, 1)
    rect('echoRim', 26, 25, 5, 1)
  }

  // Picture 2: the ghost far right, the Royal Chaser rolling after it past the net, and Pip already on
  // the net, climbing up.
  {
    const x = left + LEAD_PANEL_W + PANEL_GAP
    const y = top
    const rect = (ink: InkName, px: number, py: number, w: number, h: number): void => {
      ctx.fillStyle = palette[ink]
      ctx.fillRect(x + px, y + py, w, h)
    }
    // The hall floor: a bright grass lip over earth.
    rect('grassLip', 0, FLOOR_Y, LEAD_PANEL_W, 1)
    rect('grassLit', 0, FLOOR_Y + 1, LEAD_PANEL_W, 1)
    rect('earthLight', 0, FLOOR_Y + 2, LEAD_PANEL_W, 6)
    // The net at the left, and Pip on it, climbing up.
    drawNet(ctx, x, y, palette)
    ctx.drawImage(art.pipClimb, x + 2, y + 28)
    // The small arrow up above him.
    rect('echoRim', 9, 16, 2, 1)
    rect('echoRim', 8, 17, 4, 1)
    rect('echoRim', 7, 18, 6, 1)
    rect('echoRim', 9, 19, 2, 7)
    // The ghost far right, in the air, with its own speed lines behind it.
    ctx.drawImage(art.platform, x + 32, y + 12)
    rect('echoRim', 24, 13, 7, 1)
    rect('echoRim', 26, 15, 5, 1)
    // The king rolling after it, past the net: the Crown's own Royal Chaser when the painter has him.
    if (art.drawChaser !== undefined) art.drawChaser(ctx, x + LEAD_CHASER.cx, y + LEAD_CHASER.floor)
    else drawPlainChaser(ctx, x, y, palette)
  }
}

// The keycap's line height is re-exported for the sign's tests: a wrapped name's second line sits this
// far below the first.
export { CAP_H, CAP_LINE_H, CAP_TOP }
