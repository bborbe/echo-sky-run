// The board at the start of 4-3: what the level is about, without a word. He jumps over the belt and presses the Echo's
// key; the ghost hangs over the belt, and the belt carries it along with him on it.
import { TILE } from '../physics/constants.ts'
import { GLYPH_GAP, GLYPH_W, textWidth } from './art/font.ts'
import { TEMPEST_PAINT as P, TEMPEST_TERRAIN as T } from './art/palette.ts'
import type { BoardArt, BoardPaint, PropCell } from './world.ts'

type Ctx = CanvasRenderingContext2D

export const BELT_BOARD_W = 104
export const BELT_BOARD_H = 54
export const BELT_BOARD_POST = 9
/** Inside the frame. */
const W = BELT_BOARD_W - 6
const H = BELT_BOARD_H - 6
/** The belt runs along the foot, to the right of the key. */
const BELT = { x: 30, y: H - 9, h: 9 } as const
const ARROW_GAP = 12
/** The ghost's top over the frame's foot, and its left edge at the start and at the end of the ride. */
const TOP = BELT.y - 8
const RIDE = { from: BELT.x + 1, to: W - 33 } as const

/** One showing, in frames: the jump, the press at its top, the ride, and a while to look at the end. */
export const BELT_F = 150
const PRESS = [16, 32] as const
const LANDS = 30
const STARTS = 36
/** What reduced motion shows: the ghost half way with him on it. */
export const BELT_STILL_F = STARTS + 18

export interface BeltPicture {
  readonly pressed: boolean
  /** The ghost is there. */
  readonly ghost: boolean
  /** The ghost's left edge inside the frame, and how high Pip's feet are over its top. */
  readonly x: number
  readonly up: number
}

/** The picture on `frame` of the level; null is the still one. */
export function beltPicture(frame: number | null): BeltPicture {
  const t = frame === null ? BELT_STILL_F : frame % BELT_F
  // Up from the belt to the top of his jump, and down on the ghost.
  const up = t < PRESS[0] ? -7 + Math.round((13 * t) / PRESS[0]) : t < LANDS ? 6 - Math.round((6 * (t - PRESS[0])) / (LANDS - PRESS[0])) : 0
  return {
    pressed: frame !== null && t >= PRESS[0] && t < PRESS[1],
    ghost: t >= PRESS[0],
    // As fast as the arrows below it.
    x: Math.min(RIDE.to, RIDE.from + Math.max(0, t - STARTS)),
    up,
  }
}

export function drawBeltBoard(ctx: Ctx, cell: PropCell, art: BoardArt, key: string, frame: number | null, paint: BoardPaint): void {
  const x = cell.x + TILE / 2 - BELT_BOARD_W / 2
  const y = cell.floor - BELT_BOARD_POST - BELT_BOARD_H
  const rect = (colour: string, rx: number, ry: number, w: number, h: number): void => {
    ctx.fillStyle = colour
    ctx.fillRect(rx, ry, w, h)
  }
  for (const px of [x + 12, x + BELT_BOARD_W - 16]) {
    rect(paint.post, px, y + BELT_BOARD_H, 4, BELT_BOARD_POST)
    rect(paint.postLit, px, y + BELT_BOARD_H, 1, BELT_BOARD_POST)
  }
  rect(paint.post, x, y, BELT_BOARD_W, BELT_BOARD_H)
  rect(paint.postLit, x, y, BELT_BOARD_W, 1)
  const left = x + 3
  const top = y + 3
  rect(paint.face, left, top, W, H)
  const now = beltPicture(frame)

  // The belt, with the level's own arrowheads running to the right.
  rect(T.hole, left + BELT.x, top + BELT.y, W - BELT.x, BELT.h)
  rect(T.trimLit, left + BELT.x, top + BELT.y, W - BELT.x, 1)
  const run = frame === null ? 0 : frame % ARROW_GAP
  ctx.save()
  ctx.beginPath()
  ctx.rect(left + BELT.x, top + BELT.y, W - BELT.x, BELT.h)
  ctx.clip()
  for (let ax = BELT.x + run - ARROW_GAP; ax < W; ax += ARROW_GAP) {
    for (let i = 0; i < 5; i++) rect(P.dial, left + ax + 3 + (i < 3 ? i : 4 - i), top + BELT.y + 2 + i, 2, 1)
  }
  ctx.restore()

  // The key. It goes down as the ghost appears.
  const keyW = Math.max(17, textWidth(key) + 8)
  const kx = left + 15 - Math.floor(keyW / 2)
  const foot = top + H - 4
  const ky = foot - 17 + (now.pressed ? 2 : 0)
  rect('#4A5878', kx, ky, keyW, foot - ky)
  rect('#FFFFFF', kx + 1, ky + 1, keyW - 2, 11)
  rect(paint.keySide, kx + 1, ky + 12, keyW - 2, foot - 1 - ky - 12)
  let gx = kx + Math.floor((keyW - textWidth(key)) / 2)
  for (const ch of key) {
    ctx.drawImage(art.glyph(ch), gx, ky + 3)
    gx += GLYPH_W + GLYPH_GAP
  }

  // The ghost over the belt, and Pip: in the air above it, then riding on it.
  const ex = left + Math.round(now.x)
  if (now.ghost) ctx.drawImage(art.platform, ex, top + TOP)
  const pip = now.ghost && now.up === 0 ? art.ride : art.leap
  ctx.drawImage(pip, ex + Math.round((art.platform.width - pip.width) / 2), top + TOP - now.up - pip.height + (pip === art.ride ? 1 : 0))
}
