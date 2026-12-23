// The board at the start of 4-2: what the level is about, without a word. He presses the Echo's key where the water
// is; the stream carries the ghost along under the bank, and he runs above it. When it lies on the switch the gate at
// the end goes up, and he is through.
import { TILE } from '../physics/constants.ts'
import { GLYPH_GAP, GLYPH_W, textWidth } from './art/font.ts'
import { INK, TEMPEST_PAINT as P, TEMPEST_TERRAIN as T } from './art/palette.ts'
import type { BoardArt, BoardPaint, PropCell } from './world.ts'

type Ctx = CanvasRenderingContext2D

/** It hangs between the well and the low roof of the first stream, and its top stays under that roof. */
export const STREAM_BOARD_W = 104
export const STREAM_BOARD_H = 54
export const STREAM_BOARD_POST = 9
/** Inside the frame. */
const W = STREAM_BOARD_W - 6
const H = STREAM_BOARD_H - 6
const WATER = 40
const BANK = { from: 34, y: 20, h: 3 } as const
const GATE = { x: 78, w: 8 } as const
/** The button at the stream's end, as wide as its stand. */
const SWITCH = { x: 83, w: 11 } as const
/** From the ghost's first place to the one on the switch, and from Pip's first step to the gate and through it. */
const ECHO_WAY = { from: 2, to: 62 } as const
const PIP_WAY = { from: 42, wait: 67, to: 90 } as const

/** A curl of foam in a current to the right, as the machines draw it, small; and from one to the next. */
const FOAM = ['....#####.', '.####...##', '#.......#.'] as const
const FOAM_GAP = 20

/** One showing, in frames: the press, the drift, the gate, and a while to look at it. */
export const STREAM_F = 230
const PRESS = [14, 30] as const
const DRIFT = [34, 144] as const
const OPENS = [148, 160] as const
const THROUGH = [160, 184] as const
/** What reduced motion shows: the ghost half way, and he beside it. */
export const STREAM_STILL_F = 92

const share = (t: number, [from, to]: readonly [number, number]): number => Math.max(0, Math.min(1, (t - from) / (to - from)))

export interface StreamPicture {
  readonly pressed: boolean
  /** The ghost is there, and how far along the stream it is, 0 to 1. */
  readonly ghost: boolean
  readonly drift: number
  /** How far the gate is up, 0 to 1. */
  readonly open: number
  /** Pip's left edge inside the frame, and whether he walks. */
  readonly pip: number
  readonly walks: boolean
}

/** The picture on `frame` of the level; null is the still one. */
export function streamPicture(frame: number | null): StreamPicture {
  const t = frame === null ? STREAM_STILL_F : frame % STREAM_F
  const drift = share(t, DRIFT)
  // He walks a little faster than the stream, and waits at the gate.
  const along = Math.min(1, drift * 1.25)
  const through = share(t, THROUGH)
  return {
    pressed: frame !== null && t >= PRESS[0] && t < PRESS[1],
    ghost: t >= PRESS[0],
    drift,
    open: share(t, OPENS),
    pip: PIP_WAY.from + (PIP_WAY.wait - PIP_WAY.from) * along + (PIP_WAY.to - PIP_WAY.wait) * through,
    walks: frame !== null && ((drift > 0 && along < 1) || (through > 0 && through < 1)),
  }
}

export function drawStreamBoard(ctx: Ctx, cell: PropCell, art: BoardArt, walk: readonly HTMLCanvasElement[], key: string, frame: number | null, paint: BoardPaint): void {
  const x = cell.x + TILE / 2 - STREAM_BOARD_W / 2
  const y = cell.floor - STREAM_BOARD_POST - STREAM_BOARD_H
  const rect = (colour: string, rx: number, ry: number, w: number, h: number): void => {
    ctx.fillStyle = colour
    ctx.fillRect(rx, ry, w, h)
  }
  for (const px of [x + 12, x + STREAM_BOARD_W - 16]) {
    rect(paint.post, px, y + STREAM_BOARD_H, 4, STREAM_BOARD_POST)
    rect(paint.postLit, px, y + STREAM_BOARD_H, 1, STREAM_BOARD_POST)
  }
  rect(paint.post, x, y, STREAM_BOARD_W, STREAM_BOARD_H)
  rect(paint.postLit, x, y, STREAM_BOARD_W, 1)
  const left = x + 3
  const top = y + 3
  rect(paint.face, left, top, W, H)
  const now = streamPicture(frame)

  // The water, with the level's own curls of foam in it. They run as fast as the ghost does.
  rect(P.pool, left, top + WATER, W, H - WATER)
  rect(P.foam, left, top + WATER, W, 1)
  const run = frame === null ? 0 : Math.floor(frame * 0.55) % FOAM_GAP
  ctx.save()
  ctx.beginPath()
  ctx.rect(left, top + WATER, W, H - WATER)
  ctx.clip()
  for (let cx = run - FOAM_GAP; cx < W; cx += FOAM_GAP) FOAM.forEach((line, j) => [...line].forEach((dot, i) => dot === '#' && rect(P.foam, left + cx + i, top + WATER + 3 + j, 1, 1)))
  ctx.restore()

  // The bank over it, the gate that stands on it, and the switch below.
  rect(paint.post, left + BANK.from, top + BANK.y, W - BANK.from, BANK.h)
  // Both as the level itself draws them: a blue button on a stand, and upright bars that go up into the lintel.
  const held = now.open > 0
  const button = held ? 2 : 5
  rect(T.hole, left + SWITCH.x, top + WATER - 4, SWITCH.w, 4)
  rect(T.trimLit, left + SWITCH.x + 1, top + WATER - 3, SWITCH.w - 2, 2)
  rect(T.hole, left + SWITCH.x + 1, top + WATER - 4 - button, SWITCH.w - 2, button)
  rect(held ? INK.echoRim : INK.echo, left + SWITCH.x + 2, top + WATER - 3 - button, SWITCH.w - 4, button - 1)
  const bars = Math.round((1 - now.open) * (BANK.y - 2))
  rect(T.hole, left + GATE.x - 1, top, GATE.w + 2, 2 + bars)
  for (let i = 0; i < GATE.w; i += 3) rect(T.trimLit, left + GATE.x + i, top + 2, 2, bars)

  // The key, over the place in the water where he presses it, and the ghost it leaves there.
  const keyW = Math.max(17, textWidth(key) + 8)
  const kx = left + 18 - Math.floor(keyW / 2)
  const ky = top + 2 + (now.pressed ? 2 : 0)
  rect('#4A5878', kx, ky, keyW, top + 19 - ky)
  rect('#FFFFFF', kx + 1, ky + 1, keyW - 2, 11)
  rect(paint.keySide, kx + 1, ky + 12, keyW - 2, top + 18 - ky - 12)
  let gx = kx + Math.floor((keyW - textWidth(key)) / 2)
  for (const ch of key) {
    ctx.drawImage(art.glyph(ch), gx, ky + 3)
    gx += GLYPH_W + GLYPH_GAP
  }
  if (now.ghost) {
    const ex = left + Math.round(ECHO_WAY.from + (ECHO_WAY.to - ECHO_WAY.from) * now.drift)
    ctx.drawImage(art.ghost, ex + Math.round((art.platform.width - art.ghost.width) / 2), top + WATER - 2 - art.ghost.height)
    ctx.drawImage(art.platform, ex, top + WATER - 2)
  }
  const pose = now.walks && walk.length > 0 ? walk[Math.floor((frame ?? 0) / 6) % walk.length] : art.ride
  ctx.drawImage(pose, left + Math.round(now.pip) - Math.round(pose.width / 2), top + BANK.y - pose.height)
}
