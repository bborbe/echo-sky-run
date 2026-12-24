// The board before the pit of 4-2, without a word: he jumps off the bank, leaves the ghost in the air, stands on it while
// the arrow points his way, and jumps on from its end. Its showing is the fan's own cycle, so the arrow turns in step
// with the fan that blows over the pit.
import { FAN_BLOW_F, FAN_PERIOD_F, FAN_STILL_F, fanDirection } from '../game/forces.ts'
import { GLYPH_GAP, GLYPH_W, textWidth } from './art/font.ts'
import { TEMPEST_PAINT as P, TEMPEST_TERRAIN as T } from './art/palette.ts'
import { TILE } from '../physics/constants.ts'
import { AIR_INK } from './tempest-draw.ts'
import type { BoardArt, BoardPaint } from './world.ts'

type Ctx = CanvasRenderingContext2D

export const RIDE_BOARD_W = 104
export const RIDE_BOARD_H = 54
/** It stands on tall posts: he runs and jumps in front of them, and the flag flies below it. */
export const RIDE_BOARD_POST = 54
/** Inside the frame. */
const W = RIDE_BOARD_W - 6
const H = RIDE_BOARD_H - 6
const BANK = { w: 20, y: 38 } as const
const POOL_END = 38
const LEDGE = { x: 82, y: 30 } as const

/** One showing, in frames: the fan's own cycle, so the arrow turns with the fan. */
export const RIDE_F = FAN_PERIOD_F
/** The showing starts as the fan starts to blow left: the jump, the key and the wait come first, then the fan turns his way. */
const SHIFT = FAN_BLOW_F + FAN_STILL_F
const JUMP = [16, 40] as const
const PRESS = [38, 54] as const
const RIDE = [SHIFT, 180] as const
const ON = [184, 208] as const
/** What reduced motion shows: he half way, on the ghost. */
export const RIDE_STILL_F = 150

const share = (t: number, [from, to]: readonly [number, number]): number => Math.max(0, Math.min(1, (t - from) / (to - from)))
/** From one place to another in a jump that rises `up` px over the straight line. */
const leap = (s: number, from: readonly [number, number], to: readonly [number, number], up: number): readonly [number, number] =>
  [from[0] + (to[0] - from[0]) * s, from[1] + (to[1] - from[1]) * s - up * 4 * s * (1 - s)]

/** The ghost's middle and its top, at the start of the ride and at its end; where he stands before and after. */
const GHOST = { from: 38, to: 62, y: 30 } as const
const START = [10, BANK.y] as const
const END = [90, LEDGE.y] as const

export interface RidePicture {
  readonly pressed: boolean
  /** The arrow points his way. */
  readonly right: boolean
  /** The ghost's middle, or null before it is there. */
  readonly ghost: number | null
  /** The middle of his feet. */
  readonly pip: readonly [number, number]
  readonly inAir: boolean
}

/** The picture on `frame` of the level; null is the still one. */
export function ridePicture(frame: number | null): RidePicture {
  // The showing's own frame: the fan is at `frame` of its cycle, and the showing starts `SHIFT` frames into it.
  const t = frame === null ? RIDE_STILL_F : (frame + SHIFT) % RIDE_F
  const ghost = GHOST.from + (GHOST.to - GHOST.from) * share(t, RIDE)
  const pip = t < JUMP[1] ? leap(share(t, JUMP), START, [GHOST.from, GHOST.y], 6) : t < ON[0] ? ([ghost, GHOST.y] as const) : leap(share(t, ON), [GHOST.to, GHOST.y], END, 10)
  return {
    pressed: frame !== null && t >= PRESS[0] && t < PRESS[1],
    // The arrow points his way exactly while the fan blows right, and the other way while it blows left.
    right: frame === null ? true : fanDirection(frame, 1) === 1,
    ghost: t >= JUMP[1] ? ghost : null,
    pip,
    inAir: (t > JUMP[0] && t < JUMP[1]) || (t > ON[0] && t < ON[1]),
  }
}

/** `x` is its left edge and `floor` the ground its posts stand on, in level px. */
export function drawRideOverBoard(ctx: Ctx, x: number, floor: number, art: BoardArt, key: string, frame: number | null, paint: BoardPaint): void {
  const y = floor - RIDE_BOARD_POST - RIDE_BOARD_H
  const rect = (colour: string, rx: number, ry: number, w: number, h: number): void => {
    ctx.fillStyle = colour
    ctx.fillRect(rx, ry, w, h)
  }
  for (const px of [x + 4, x + RIDE_BOARD_W - 8]) {
    rect(paint.post, px, y + RIDE_BOARD_H, 4, RIDE_BOARD_POST)
    rect(paint.postLit, px, y + RIDE_BOARD_H, 1, RIDE_BOARD_POST)
  }
  rect(paint.post, x, y, RIDE_BOARD_W, RIDE_BOARD_H)
  rect(paint.postLit, x, y, RIDE_BOARD_W, 1)
  const left = x + 3
  const top = y + 3
  rect(paint.face, left, top, W, H)
  const now = ridePicture(frame)

  // The bank, the pool, the pit and the ledge.
  rect(paint.post, left, top + BANK.y, BANK.w, H - BANK.y)
  rect(P.pool, left + BANK.w, top + BANK.y + 1, POOL_END - BANK.w, 4)
  rect(P.foam, left + BANK.w, top + BANK.y, POOL_END - BANK.w, 1)
  rect(paint.post, left + BANK.w, top + BANK.y + 5, POOL_END - BANK.w, H - BANK.y - 5)
  rect(paint.post, left + LEDGE.x, top + LEDGE.y, W - LEDGE.x, H - LEDGE.y)

  // The way the air blows, white with a dark edge both ways, as the wind itself is drawn: orange says there that it turns.
  // While the fan is still, no arrow is drawn: the showing is the fan's own cycle.
  const ax = left + 58
  const ay = top + 8
  const blowing = frame === null || fanDirection(frame, 1) !== 0
  for (const [ink, edge] of blowing ? ([[T.hole, 1], [AIR_INK, 0]] as const) : []) {
    rect(ink, ax - edge, ay - 1 - edge, 18 + 2 * edge, 3 + 2 * edge)
    for (let i = 0; i < 5; i++) rect(ink, (now.right ? ax + 18 + i : ax - 1 - i) - edge, ay - 4 + i - edge, 1 + 2 * edge, 9 - 2 * i + 2 * edge)
  }

  // The key, in the corner he jumps up to.
  const keyW = Math.max(17, textWidth(key) + 8)
  const kx = left + 3
  const ky = top + 2 + (now.pressed ? 2 : 0)
  rect('#4A5878', kx, ky, keyW, top + 19 - ky)
  rect('#FFFFFF', kx + 1, ky + 1, keyW - 2, 11)
  rect(paint.keySide, kx + 1, ky + 12, keyW - 2, top + 18 - ky - 12)
  let gx = kx + Math.floor((keyW - textWidth(key)) / 2)
  for (const ch of key) {
    ctx.drawImage(art.glyph(ch), gx, ky + 3)
    gx += GLYPH_W + GLYPH_GAP
  }
  if (now.ghost !== null) ctx.drawImage(art.platform, left + Math.round(now.ghost - art.platform.width / 2), top + GHOST.y)
  const pose = now.inAir ? art.leap : art.ride
  ctx.drawImage(pose, left + Math.round(now.pip[0] - pose.width / 2), top + Math.round(now.pip[1]) - pose.height)
}

/** The box a board covers with its posts, in level px. */
export const rideBoardBox = ({ col, floorRow }: { readonly col: number; readonly floorRow: number }): { x: number; y: number; w: number; h: number } =>
  ({ x: Math.round(col * TILE), y: floorRow * TILE - RIDE_BOARD_POST - RIDE_BOARD_H, w: RIDE_BOARD_W, h: RIDE_BOARD_H })
