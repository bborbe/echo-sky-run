// The Clockmaker, the court hare (`art/clockmaker.ts`), with his chest dial of 8 beats, the winding
// key (dark and flat when shut, the game's open target look when out), his tool in each room, the
// 42 f warning marks, the outline that stays where the stool, tray or parcel was, and the shut way
// past him. Pure canvas drawing in level px (the painter's ctx is already translated by the camera);
// it reads the field's own view (`ClockmakerDraw`) and never advances anything.

import { CM_FAREWELL_F, CM_REEL_F, type ClockmakerDraw } from '../boss/clockmaker-joined.ts'
import type { Box } from '../physics/collision.ts'
import {
  CM1_STOOL_TOP,
  CM1_WAVE_H,
  CM2_FAR_X,
  CM2_HEIGHT,
  CM2_MARK_X,
  CM2_TROLLEY_W,
  CM4_BLOW_H,
  CM4_BOTTOM_FILLER,
  CM4_MOUTH_ZONE,
  CM4_PULL_STREAK_F,
  CM4_SLIT,
  CM4_TOP_FILLER,
  CM_BEAT_F,
  CM_BLOW_AT,
  CM_FLOOR_Y,
  CM_ROOM4,
  type CmMark,
} from '../boss/clockmaker.ts'
import { TILE } from '../physics/constants.ts'
import { FONT, GLYPH_GAP, GLYPH_H, GLYPH_W } from './art/font.ts'
import { wrapKey } from './sign-keycap.ts'
import {
  HARE_DIAL,
  HARE_FOOT,
  HARE_GEAR,
  HARE_INKS,
  HARE_PARCEL,
  HARE_POSES,
  HARE_X,
  KEY_PAD,
  crankEnd,
  hareBird,
  hareDial,
  hareHammer,
  hareKey,
  hareMask,
  type HarePoseName,
} from './art/clockmaker.ts'
import { CLEAR, type Mask } from './art/mask.ts'
import { CROWN_TERRAIN } from './art/palette.ts'
import { GROUND_FILL, GROUND_TOP } from './art/tiles.ts'
import { artCanvas } from './art-store.ts'


type Ctx = CanvasRenderingContext2D

const INK = '#2A1E14'
const INK_CROWN = '#1A1330'
/** Room 3: where the box hangs once it is through the bars (the wall ends at x 336), in room px. */
const CM3_BOX_X = 339
const CM3_BOX_Y = 102
const WHITE = '#FFFFFF'
const BRASS = '#D4A52A'
const BRASS_LIGHT = '#FFE07A'
const BRASS_DARK = '#8E6A12'
const COPPER = '#B5562E'
const TIMBER = '#D08E58'
const TIMBER_DARK = '#96603A'
const RED = '#E03A2A'
const WARN_LIGHT = '#FFF3B8'
/** The blows' orange; every room's warnings wear it too, so the warning and the blow read as one. */
const BLOW = '#FF8A3D'
/** Room 1's hammer: its handle stands this far left of his body. */
const HAMMER_DX = 6
const ECHO = '#9FE8FF'
const ECHO_RIM = '#E9FBFF'
// Room 4's duct, in the same plain colours as the model's own room picture (clockmaker-plain.ts).
const DUCT_WALL = '#4a525e'
const DUCT_GLASS = '#2d4a63'
const DUCT_RIM = '#7fd4ff'
const STREAK = '#bfe9ff'
const LEVER = '#e06c3a'
const LEVER_DOWN = '#b5502a'
const LEVER_KNOB = '#ffd166'
const SHUTTER = '#c0392b'
const SHUTTER_BAR = '#7b241c'
const SHUTTER_OPEN = '#8e3b2f'
const WIRE_CASE = '#6b5a2a'
const WIRE_DARK = '#4a4430'
const WIRE_LIT = '#ffe66b'
// Room 4's warning, blow and rhythm lamps: dark orange for the warning, bright white and red for the
// blow (bright means "hurts"), and three lamps whose shapes — filled, hollow, exclamation — tell the
// state without colour alone.
const WARN_LINE = '#FF9A2E'
const WARN_SPARK = '#FFD34A'
const WAVE_RED = '#F03B2E'
const WAVE_DARK = '#A82018'
const DUST = '#E9D9B4'
const LAMP_GREEN = '#55D66B'
const LAMP_OFF = '#2A241C'
const LAMP_RED = '#FF4438'
const LAMP_GLOW = '#FFF2A8'
const GOLD = '#FFD34A'
const GOLD_LIGHT = '#FFF2A8'
const SHAKE_X = [0, 2, 0, -2] as const
const DUST_SPOTS = [
  [6, -4, 4],
  [26, -7, 3],
  [48, -3, 5],
  [92, -6, 4],
  [130, -4, 3],
  [170, -7, 4],
  [220, -3, 3],
] as const

/** What room 4's floor drawing reads from the world beside the fight's own view. */
export interface ClockmakerLook {
  /** Reduced motion: no shake, no bobbing pulse (rings and arrows hold still). */
  readonly reducedMotion: boolean
  /** Room 4's ghost lamp: home (pulse and arrow), carried or out. */
  readonly lampGhost?: 'home' | 'carried' | 'out'
  /** The live Echoes, for the wind streaks that reach for a ghost and the lever's shrinking ring. */
  readonly echoes: readonly {
    readonly x: number
    readonly y: number
    readonly w: number
    readonly h: number
    readonly life?: number
    readonly maxLife?: number
    readonly pullFromX?: number
    readonly pullFromY?: number
  }[]
  /** True when C would work right now: the dashed mouth box turns gold and solid. */
  readonly gold: boolean
  /** The player's own bound Echo key name (`state.echoKey`, e.g. 'C', 'SPACE', 'CONTEXTMENU'): the gold
   *  mouth box shows it, wrapped inside the box when it is long. Absent reads 'C'. */
  readonly echoKey?: string
}

/** The default look, shared: no new object per frame. */
const NO_LOOK: ClockmakerLook = { reducedMotion: false, echoes: [], gold: false }
// The map's own ground-tile colours (the base palette the plain test rooms are drawn in), so room 2's
// hanging low passage is drawn with the same ground masks as room 3's hanging walls.
const TILE_INK: Readonly<Record<string, string>> = {
  L: '#2F5E33',
  G: '#8FCB76',
  g: '#4F9A4E',
  d: '#5E4436',
  D: '#46322A',
  p: '#94705A',
  P: '#7A5A48',
  o: '#2A1E14',
}

/** His sprites, each baked once: a mask never changes, only which one is shown. */
const baked = new Map<string, HTMLCanvasElement>()
function sprite(ctx: Ctx, name: string, mask: () => Mask, x: number, y: number): void {
  let canvas = baked.get(name)
  if (canvas === undefined) {
    const rows = mask()
    canvas = artCanvas(Math.max(...rows.map((r) => r.length)), rows.length, (c) => {
      rows.forEach((row, j) => {
        for (let i = 0; i < row.length; i++) {
          if (row[i] === CLEAR) continue
          c.fillStyle = HARE_INKS[row[i]!]!
          c.fillRect(i, j, 1, 1)
        }
      })
    })
    baked.set(name, canvas)
  }
  ctx.drawImage(canvas, Math.round(x), Math.round(y))
}

/** What he does this frame, from the fight's own view: the pose shows the beat before the blow lands. */
export function harePoseOf(v: Pick<ClockmakerDraw, 'preview' | 'room' | 'beat' | 'cycleF' | 'frames' | 'roomWon' | 'roomsWon' | 'quarters'>, toFar: boolean | null = null): HarePoseName {
  if (v.roomsWon >= v.quarters) return 'beaten'
  if (v.roomWon) return 'hit'
  if (v.preview) return v.room === 2 ? 'ride' : v.room >= 3 ? 'duck' : 'wind'
  const f = v.cycleF % CM_BEAT_F
  if (v.room === 2) {
    // The gear comes from his hand: he lifts it, throws it, and rides on.
    const throws = v.beat <= 3 && f < 2 * GEAR_HOLD_F
    if (!throws || toFar === null) return 'ride'
    return f < GEAR_HOLD_F ? (toFar ? 'rideBackFar' : 'rideBack') : toFar ? 'rideOutFar' : 'rideOut'
  }
  // Rooms 3 and 4: his key hangs at his head's height, so he ducks and it never covers his face.
  // Room 4's warning and blow reuse room 1's hammer: raised through the 42 f wind-up, down for the 18 f blow.
  if (v.room === 3) return v.beat === 8 ? 'duckLaugh' : v.beat <= 4 ? 'duckPoint' : 'duck'
  if (v.room === 4) {
    if (v.beat >= 1 && v.beat <= 3) return f < CM_BLOW_AT ? 'hammerUp' : 'hammerDown'
    return v.beat === 8 ? 'duckLaugh' : v.beat === 4 ? 'duckPoint' : 'duck'
  }
  if (v.beat === 8) return 'laugh'
  if (v.room === 1 && (v.beat === 1 || v.beat === 3)) return f < CM_BLOW_AT ? 'hammerUp' : 'hammerDown'
  return v.frames % 190 < 7 ? 'blink' : 'stand'
}

function rect(ctx: Ctx, color: string, x: number, y: number, w: number, h: number, alpha = 1): void {
  if (w <= 0 || h <= 0) return
  ctx.globalAlpha = alpha
  ctx.fillStyle = color
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
  ctx.globalAlpha = 1
}

function frame(ctx: Ctx, color: string, x: number, y: number, w: number, h: number, t = 1, alpha = 1): void {
  rect(ctx, color, x, y, w, t, alpha)
  rect(ctx, color, x, y + h - t, w, t, alpha)
  rect(ctx, color, x, y, t, h, alpha)
  rect(ctx, color, x + w - t, y, t, h, alpha)
}

function circle(ctx: Ctx, color: string, cx: number, cy: number, r: number, alpha = 1): void {
  ctx.globalAlpha = alpha
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.globalAlpha = 1
}

/** Small pixel-font label: uppercase glyphs drawn as whole-pixel rects (the overlay font's own). */
function pixelText(ctx: Ctx, text: string, x: number, y: number, color: string): void {
  let gx = Math.round(x)
  for (const ch of text) {
    const glyph = FONT[ch]
    if (glyph !== undefined) {
      for (let row = 0; row < glyph.length; row++) {
        const line = glyph[row]!
        for (let col = 0; col < GLYPH_W; col++) if (line[col] === '#') rect(ctx, color, gx + col, y + row, 1, 1)
      }
    }
    gx += GLYPH_W + GLYPH_GAP
  }
}

function pixelTextOutlined(ctx: Ctx, text: string, x: number, y: number, color: string): void {
  pixelText(ctx, text, x - 1, y, INK)
  pixelText(ctx, text, x + 1, y, INK)
  pixelText(ctx, text, x, y - 1, INK)
  pixelText(ctx, text, x, y + 1, INK)
  pixelText(ctx, text, x, y, color)
}

const textW = (text: string): number => text.length * (GLYPH_W + GLYPH_GAP) - GLYPH_GAP

/** The room 4 blow beat (1..3) while its 18 hurting frames run, else 0. */
function room4BlowBeat(v: ClockmakerDraw): number {
  if (v.room !== 4 || v.preview || v.roomWon) return 0
  if (v.beat < 1 || v.beat > 3) return 0
  return v.cycleF % CM_BEAT_F >= CM_BLOW_AT ? v.beat : 0
}

/** Room 4's 2 px blow shake: zero under reduced motion or outside the 18 hurting frames. */
function room4Shake(v: ClockmakerDraw, reducedMotion: boolean): number {
  if (reducedMotion) return 0
  const beat = room4BlowBeat(v)
  if (beat === 0) return 0
  return SHAKE_X[Math.floor((v.cycleF % CM_BEAT_F - CM_BLOW_AT) / 3) % 4]!
}

/** The lamp state over the red column: 0 = lit, 1 = out, 2 = green calm, 3 = red warning. */
function room4LampKind(v: ClockmakerDraw, lamp: number): 0 | 1 | 2 | 3 {
  if (v.preview || v.roomWon) return 2
  const c = v.cycleF
  if (c < 180) {
    // Each blow puts one out: after 42, 102 and 162.
    const blows = c >= 162 ? 3 : c >= 102 ? 2 : c >= 42 ? 1 : 0
    return lamp < blows ? 1 : 0
  }
  if (c < 420) return 2
  // Last 60 frames: the lamps turn red one by one at 420, 440 and 460.
  const red = c >= 460 ? 3 : c >= 440 ? 2 : c >= 420 ? 1 : 0
  return lamp < red ? 3 : 2
}

/** The shrinking ring on the red column: a frame whose height shrinks with the ghost's life left. */
function drawHeldColumnRing(ctx: Ctx, x: number, w: number, t: number): void {
  if (t <= 0) return
  const m = 3
  const cx = x + w / 2
  const cy = CM_FLOOR_Y / 2
  const halfW = w / 2 + m
  const halfH = Math.max(2, (CM_FLOOR_Y / 2 + m) * t)
  rect(ctx, INK, cx - halfW, cy - halfH, 2 * halfW, 2 * halfH, 0.18)
  frame(ctx, INK, cx - halfW - 2, cy - halfH - 2, 2 * halfW + 4, 2 * halfH + 4, 2)
  frame(ctx, GOLD, cx - halfW, cy - halfH, 2 * halfW, 2 * halfH, 2)
}

/** A closed gate at a room's barrier: the way past him stays shut until the key is stomped. */
function drawBarrier(ctx: Ctx, b: Box): void {
  rect(ctx, INK, b.x, b.y, b.w, b.h)
  rect(ctx, BRASS_DARK, b.x + 1, b.y, b.w - 2, b.h)
  for (const at of [2, 6, 10, 14]) rect(ctx, BRASS, b.x + at, b.y + 1, 2, b.h - 2)
  for (const y of [24, b.h / 2 - 2, b.h - 28]) {
    rect(ctx, INK, b.x, b.y + y - 1, b.w, 6)
    rect(ctx, BRASS_LIGHT, b.x + 1, b.y + y, b.w - 2, 4)
  }
  // The lock plate in the middle: a dark square with a brass keyhole.
  rect(ctx, INK, b.x + 1, b.y + b.h / 2 - 10, b.w - 2, 18)
  rect(ctx, BRASS, b.x + 4, b.y + b.h / 2 - 6, b.w - 8, 10)
  rect(ctx, INK, b.x + b.w / 2 - 1, b.y + b.h / 2 - 4, 2, 5)
}

/** The 42 f warning marks: a bright pulsing mark at the place the blow will land. */
function drawTell(ctx: Ctx, m: CmMark, frames: number): void {
  const b = m.box
  const pulse = 0.5 + 0.5 * Math.sin(frames / 4)
  // Orange, against the pale sky; on the floor, where the band is thin, nearly solid.
  rect(ctx, BLOW, b.x, b.y, b.w, b.h, onFloor(m) ? 0.65 + 0.3 * pulse : 0.35 + 0.4 * pulse)
  // Stripes so the mark reads as a warning band and not as part of the floor.
  if (b.w > 40) {
    for (let x = b.x + 3; x < b.x + b.w - 3; x += 9) rect(ctx, WARN_LIGHT, x, b.y + 1, 3, b.h - 2, 0.65 + 0.3 * pulse)
  } else if (b.h > 40) {
    for (let y = b.y + 3; y < b.y + b.h - 3; y += 10) rect(ctx, WARN_LIGHT, b.x + 2, y, b.w - 4, 3, 0.65 + 0.3 * pulse)
  } else {
    // A small mark (room 2's gear shadow): a gear-shaped warning standing on the floor where it lands.
    const cx = b.x + b.w / 2
    const cy = b.y + b.h - 6
    circle(ctx, INK, cx, cy, 6.5, 0.9)
    for (const [dx, dy] of [[0, -6.5], [6.5, 0], [0, 6.5], [-6.5, 0]] as const) rect(ctx, INK, cx + dx - 2, cy + dy - 2, 4, 4, 0.9)
    circle(ctx, BLOW, cx, cy, 5, 0.55 + 0.4 * pulse)
    circle(ctx, WARN_LIGHT, cx, cy, 2.5, 0.65 + 0.3 * pulse)
    circle(ctx, INK, cx, cy, 1.2, 0.9)
    return
  }
  frame(ctx, INK, b.x - 1, b.y - 1, b.w + 2, b.h + 2, 1)
}

/** A live floor sweep: the strip that hurts right now. */
function drawSweep(ctx: Ctx, b: Box, frames: number): void {
  const pulse = 0.5 + 0.5 * Math.sin(frames / 3)
  rect(ctx, RED, b.x, b.y, b.w, b.h, 0.45 + 0.35 * pulse)
  for (let x = b.x + 2; x < b.x + b.w - 2; x += 8) rect(ctx, WARN_LIGHT, x, b.y + 1, 3, b.h - 2, 0.55 + 0.4 * pulse)
  frame(ctx, INK, b.x - 1, b.y - 1, b.w + 2, b.h + 2, 1)
}

/** The outline that stays where the stool, tray or parcel was, until the key goes in. */
function drawOutline(ctx: Ctx, v: ClockmakerDraw, look: ClockmakerLook): void {
  let bx: number
  let by: number
  let bw: number
  let bh: number
  if (v.outline !== null) {
    bx = v.outline.x
    by = v.outline.y
    bw = v.outline.w
    bh = v.outline.h
  } else if (v.room === 4 && !v.preview && !v.roomWon && look.lampGhost === 'carried') {
    // The mouth's box is there whenever C works (the ghost is carried), also in the waves and after 420.
    bx = v.originX + CM4_MOUTH_ZONE.x
    by = CM4_MOUTH_ZONE.y
    bw = CM4_MOUTH_ZONE.w
    bh = CM4_MOUTH_ZONE.h
  } else return
  rect(ctx, ECHO, bx, by, bw, bh, 0.12)
  // A faint silhouette of the tool he showed, inside the dashed box.
  if (v.room === 1) {
    const top = CM_FLOOR_Y - CM1_STOOL_TOP
    rect(ctx, ECHO, bx + 4, top, 24, 5, 0.3)
    rect(ctx, ECHO, bx + 7, top + 5, 4, CM_FLOOR_Y - top - 5, 0.3)
    rect(ctx, ECHO, bx + 21, top + 5, 4, CM_FLOOR_Y - top - 5, 0.3)
  } else if (v.room === 2) {
    rect(ctx, ECHO, bx, by, 32, 4, 0.35)
    rect(ctx, ECHO, bx + 10, by - 12, 12, 12, 0.3)
  } else if (v.room === 3) {
    const px = bx + bw / 2 - 7
    const py = by + bh / 2 - 7
    rect(ctx, ECHO, px, py, 14, 14, 0.3)
  }
  // Room 4's outline marks the real duct mouth (the pull's own reach): dashed cyan, or solid gold
  // with the player's Echo key while C would work. The solid frame and the key tell it beside the colour.
  if (v.room === 4) {
    if (look.gold) {
      frame(ctx, INK, bx - 2, by - 2, bw + 4, bh + 4, 2)
      frame(ctx, GOLD, bx - 1, by - 1, bw + 2, bh + 2, 2)
      drawMouthKey(ctx, look.echoKey ?? 'C', bx, by, bw, bh)
      return
    }
    ctx.save()
    ctx.setLineDash([4, 3])
    ctx.lineWidth = 3
    ctx.strokeStyle = INK
    ctx.strokeRect(bx - 1, by - 1, bw + 2, bh + 2)
    ctx.lineWidth = 2
    ctx.strokeStyle = ECHO_RIM
    ctx.strokeRect(bx - 0.5, by - 0.5, bw + 1, bh + 1)
    ctx.restore()
    return
  }
  ctx.save()
  ctx.setLineDash([4, 3])
  ctx.lineWidth = 3
  ctx.strokeStyle = INK
  ctx.strokeRect(bx - 1, by - 1, bw + 2, bh + 2)
  ctx.lineWidth = 2
  ctx.strokeStyle = ECHO_RIM
  ctx.strokeRect(bx - 0.5, by - 0.5, bw + 1, bh + 1)
  ctx.restore()
}

/** One key name's wrapped gold-mouth lines, and the box width (characters a line) they were wrapped for. */
interface MouthKeyLines {
  readonly max: number
  readonly lines: readonly string[]
}

/** The gold mouth's wrapped key lines, kept per key name so a frame allocates nothing (a Map lookup). */
const MOUTH_KEY_LINES = new Map<string, MouthKeyLines>()

/** The most key names the gold mouth's cache keeps before it starts afresh (the bound Echo key is one). */
const MOUTH_KEY_CACHE_MAX = 32

/**
 * The gold mouth's wrapped lines for `key` in a box `max` characters wide: short names on one line,
 * long ones wrapped (7 characters a line in the 56 px box). Cached per key name and width — the same
 * array comes back every frame, so drawing the gold box allocates nothing.
 */
export function mouthKeyLines(key: string, max: number): readonly string[] {
  const hit = MOUTH_KEY_LINES.get(key)
  if (hit !== undefined && hit.max === max) return hit.lines
  const lines = wrapKey(key, max)
  if (hit === undefined && MOUTH_KEY_LINES.size >= MOUTH_KEY_CACHE_MAX) MOUTH_KEY_LINES.clear()
  MOUTH_KEY_LINES.set(key, { max, lines })
  return lines
}

/**
 * The player's own Echo key in the gold mouth box (room 4), right-aligned at its top-right corner:
 * short names on one line, long ones wrapped inside the box (7 characters a line in its 56 px). 'C'
 * draws at the same pixel as the fixed letter did (x = bx + bw - 10, y = by + 4). The lines come from
 * `mouthKeyLines`, cached per key name, so a frame allocates nothing.
 */
function drawMouthKey(ctx: Ctx, key: string, bx: number, by: number, bw: number, bh: number): void {
  const max = Math.max(1, Math.floor((bw - 10 + GLYPH_GAP) / (GLYPH_W + GLYPH_GAP)))
  const lines = mouthKeyLines(key, max)
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!
    const x = bx + bw - 5 - textW(line)
    const y = by + 4 + i * (GLYPH_H + 1)
    if (y + GLYPH_H > by + bh) break
    pixelTextOutlined(ctx, line, x, y, GOLD_LIGHT)
  }
}

/** Room 4's miss arrow: the word and an arrow saying which way the missed ghost needs to go. */
function drawMissHint(ctx: Ctx, v: ClockmakerDraw, look: ClockmakerLook): void {
  const hint = v.echoMissHint
  if (hint === null || v.room !== 4 || v.outline === null) return
  const text = hint === 'higher' ? 'HIGHER' : hint === 'lower' ? 'LOWER' : 'CLOSER'
  const b = v.outline
  const bob = look.reducedMotion ? 0 : Math.round(Math.sin(v.frames / 5))
  const cx = b.x + Math.round(b.w / 2)
  const ty = b.y - 24 - bob
  pixelTextOutlined(ctx, text, cx - Math.round(textW(text) / 2), ty, WARN_LIGHT)
  const ax = cx - 4
  const ay = ty + 10
  if (hint === 'higher') {
    rect(ctx, INK, ax - 1, ay - 1, 10, 10)
    for (let r = 0; r < 7; r++) rect(ctx, WARN_LIGHT, ax + r, ay + 7 - r, 8 - 2 * r, 1)
  } else if (hint === 'lower') {
    rect(ctx, INK, ax - 1, ay - 1, 10, 10)
    for (let r = 0; r < 7; r++) rect(ctx, WARN_LIGHT, ax + r, ay + r, 8 - 2 * r, 1)
  } else {
    rect(ctx, INK, ax - 1, ay - 1, 10, 10)
    for (let r = 0; r < 8; r++) rect(ctx, WARN_LIGHT, ax + 8 - r, ay + r, 1, 8 - 2 * r)
  }
}

/** One room's winding key: dark and flat when shut, the open target look (bright, ring, red arrow) when out. */
function drawKeyAt(ctx: Ctx, box: Box, open: boolean, frames: number, touched = false): void {
  // Pip rides through it: it rattles, and its arrow hammers down over his head ("from above").
  const k = touched ? { ...box, x: box.x + (frames % 6 < 3 ? -2 : 2) } : box
  // The same key shut and open: dull steel, or gold with the target ring. Room 4's held look is the
  // same golden key: it can still be struck after the ghost goes, and the ghost's time is on the column.
  sprite(ctx, `key-${k.w}-${open}`, () => hareKey(k.w, open), k.x - KEY_PAD.x, k.y - KEY_PAD.top)
  if (!open) return
  const pulse = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(((frames % 60) / 60) * Math.PI * 2))
  // The target ring: a slow breath round the key, as every boss's open target has.
  const g = 4
  ctx.globalAlpha = pulse
  ctx.lineWidth = 3
  ctx.strokeStyle = INK
  ctx.strokeRect(k.x - g - 1, k.y - g - 1, k.w + 2 * g + 2, k.h + 2 * g + 2)
  ctx.lineWidth = 2
  ctx.strokeStyle = touched ? BLOW : WHITE
  ctx.strokeRect(k.x - g, k.y - g, k.w + 2 * g, k.h + 2 * g)
  ctx.globalAlpha = 1
  // The red arrow above it, pointing down and bobbing.
  const cx = box.x + k.w / 2
  const bob = touched ? Math.round(16 - 14 * ((frames % 20) / 20)) : Math.round(2 * Math.sin((frames % 40) / 40 * Math.PI * 2))
  const top = k.y - (touched ? 36 : 20) - bob
  rect(ctx, INK, cx - 3, top, 6, 7)
  rect(ctx, RED, cx - 2, top + 1, 4, 5)
  for (let r = 0; r < 8; r++) {
    const w = 14 - r * 1.8
    rect(ctx, INK, cx - w / 2, top + 6 + r, w, 1)
  }
  for (let r = 1; r < 7; r++) {
    const w = 10 - r * 1.6
    rect(ctx, RED, cx - w / 2, top + 7 + r, w, 1)
  }
}

/** Room 2's won key: a bright brass step to stand on, with no ring and no arrow (it is no target now). */
function drawKeyStep(ctx: Ctx, k: Box): void {
  sprite(ctx, `key-${k.w}-true`, () => hareKey(k.w, true), k.x - KEY_PAD.x, k.y - KEY_PAD.top)
}

/** Room 1's stool on beat 4: it stands at the mark's place, its top at the height he showed. */
function drawStool(ctx: Ctx, v: ClockmakerDraw): void {
  if (v.stoolTop < 0) return
  // The stool fills the mark's own place (the model's box): its top at the height he showed.
  const w = v.mark.w
  const x = v.mark.x + 2
  const top = v.stoolTop
  rect(ctx, INK, x, top, w - 4, 8)
  rect(ctx, TIMBER, x + 1, top + 1, w - 6, 6)
  rect(ctx, TIMBER_DARK, x + 1, top + 5, w - 6, 2)
  rect(ctx, INK, x + 3, top + 8, 6, CM_FLOOR_Y - top - 8)
  rect(ctx, TIMBER, x + 4, top + 8, 4, CM_FLOOR_Y - top - 8)
  rect(ctx, INK, x + w - 9, top + 8, 6, CM_FLOOR_Y - top - 8)
  rect(ctx, TIMBER, x + w - 8, top + 8, 4, CM_FLOOR_Y - top - 8)
  rect(ctx, INK, x + 8, top + 22, w - 20, 4)
  rect(ctx, TIMBER_DARK, x + 9, top + 23, w - 22, 2)
}

/** Room 2's cart and tray on the rail over the pit, and the gears rolling along the banks. */
function drawCartAndTray(ctx: Ctx, v: ClockmakerDraw): void {
  if (v.railOriginX === null) return
  const top = CM_FLOOR_Y - CM2_HEIGHT
  const railY = top + 18
  const railX0 = v.railOriginX + CM2_MARK_X
  const railX1 = v.railOriginX + CM2_FAR_X
  // A thin wire across the pit, held by a hook at each bank: nobody can stand on it, so it must not look like a floor.
  rect(ctx, INK, railX0, railY, railX1 - railX0, 1)
  rect(ctx, INK, railX0, railY + 1, railX1 - railX0, 1)
  for (let x = railX0 + 4; x < railX1 - 4; x += 8) rect(ctx, BRASS_LIGHT, x, railY, 4, 1)
  for (const at of [railX0, railX1 - 3]) {
    rect(ctx, INK, at, railY - 4, 3, 9)
    rect(ctx, BRASS, at + 1, railY - 3, 1, 7)
  }
  // Won: planks lie from bank to bank at the banks' height, each a little apart, with the bright edge of every floor.
  if (v.bridge !== null) {
    const b = v.bridge
    rect(ctx, INK, b.x, b.y - 1, b.w, b.h + 1)
    for (let x = b.x; x < b.x + b.w; x += 12) {
      rect(ctx, TIMBER, x + 1, b.y, 10, b.h - 1)
      rect(ctx, '#FFF7E2', x + 1, b.y, 10, 2)
      rect(ctx, TIMBER_DARK, x + 1, b.y + b.h - 2, 10, 1)
    }
  }
  // His trolley: a low deck on two wheels; he stands on it, and holds the tray while it is beside him.
  const cart = v.cartX
  const deck = top + 13
  rect(ctx, INK, cart - 1, deck, CM2_TROLLEY_W + 2, 5)
  rect(ctx, TIMBER, cart, deck + 1, CM2_TROLLEY_W, 3)
  for (const at of [cart + 6, cart + CM2_TROLLEY_W - 6]) {
    circle(ctx, INK, at, railY, 4)
    circle(ctx, BRASS, at, railY, 2.5)
  }
  // The tray: the mark's own plate at the ghost's place and height, with the oil can on it.
  const tray = v.trayX
  const tw = v.railMark?.w ?? v.mark.w
  const th = Math.max(v.railMark?.h ?? v.mark.h, 4)
  rect(ctx, INK, tray - 1, top - 1, tw + 2, th + 2)
  rect(ctx, BRASS, tray, top, tw, th)
  rect(ctx, BRASS_LIGHT, tray + 1, top, tw - 2, 1)
  rect(ctx, INK, tray + 10, top - 13, 13, 13)
  rect(ctx, COPPER, tray + 11, top - 12, 11, 11)
  rect(ctx, BRASS_LIGHT, tray + 12, top - 11, 9, 2)
  rect(ctx, INK, tray + 20, top - 16, 5, 4)
  rect(ctx, BRASS, tray + 21, top - 15, 3, 2)
}

function drawGear(ctx: Ctx, cx: number, cy: number): void {
  sprite(ctx, 'gear', () => HARE_GEAR, cx - 7, cy - 7)
}

/** The wind-up's first frames he holds the gear up; the rest of it the gear flies to its warning mark. */
const GEAR_HOLD_F = 12

/** Room 2's gears: held up and thrown through the wind-up, on the mark when the blow lands, then rolling. */
function drawGears(ctx: Ctx, v: ClockmakerDraw): void {
  for (const g of v.gears) if (g.alive) drawGear(ctx, g.x + 6, CM_FLOOR_Y - 6)
  if (v.room !== 2 || v.preview || v.beat > 3) return
  const f = v.cycleF % CM_BEAT_F
  const mark = v.tells[0]
  if (mark === undefined || f >= CM_BLOW_AT) return
  const t = Math.max(0, (f - GEAR_HOLD_F) / (CM_BLOW_AT - GEAR_HOLD_F))
  const x1 = mark.box.x + 6
  // From the hand on the side he throws to.
  const mid = v.body.x + v.body.w / 2
  const x0 = x1 < v.body.x ? mid - 19 : mid + 19
  const y0 = v.body.y + v.body.h - 34
  drawGear(ctx, x0 + (x1 - x0) * t, y0 + (CM_FLOOR_Y - 6 - y0) * t * t)
}

/** Room 3's parcel: riding the bob on beat 4, then set down above his head while the key is out. */
function drawParcel(ctx: Ctx, b: Box): void {
  sprite(ctx, 'parcel', () => HARE_PARCEL, b.x - 2, b.y - 8)
}

/** The hammer on the player's side of him, clear of the golden gate: raised through the wind-up, down on the floor when the blow lands. */
function drawHammer(ctx: Ctx, body: Box, v: ClockmakerDraw, reducedMotion = false): void {
  const pose = harePoseOf(v)
  const x = body.x - HAMMER_DX - 13 + besideOf(v.room)
  if (pose === 'hammerUp') {
    const tremble = reducedMotion ? 0 : Math.round(Math.sin(v.cycleF * 1.4))
    sprite(ctx, 'hammer-up', () => hareHammer(false), x + tremble, body.y - 24)
  } else if (pose === 'hammerDown') sprite(ctx, 'hammer-down', () => hareHammer(true), x, CM_FLOOR_Y - 41)
  else if (pose !== 'hit' && pose !== 'beaten') sprite(ctx, 'hammer-down', () => hareHammer(true), x, CM_FLOOR_Y - 41)
}

/** The Clockmaker: a simple clock figure with his chest dial of 8 beats and the big face's quarters. */
function drawFigure(ctx: Ctx, v: ClockmakerDraw): void {
  if (v.farewell !== null) {
    drawFarewell(ctx, v, v.farewell)
    return
  }
  const b = v.body
  const thrown = v.room === 2 ? v.tells[0] : undefined
  let pose = harePoseOf(v, thrown === undefined ? null : thrown.box.x > b.x)
  // Room 4 while the ghost holds the lever: he pulls at his own key in vain.
  if (v.room === 4 && v.shutter?.open === true && !v.preview && !v.roomWon) pose = 'pull'
  // Drawing only: in room 4 he ducks into the low doorway behind his key, so the open key never covers his face.
  const x = Math.round(b.x + b.w / 2) + besideOf(v.room)
  const foot = Math.round(b.y + b.h)
  // The crank on his side while he waits: the one look at him winding himself up.
  if (pose === 'wind') {
    const [dx, dy] = crankEnd(Math.floor(v.frames / 6) % 8)
    ctx.strokeStyle = INK
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(x + 12, foot - 17)
    ctx.lineTo(x + dx, foot + dy)
    ctx.stroke()
    circle(ctx, BRASS_LIGHT, x + dx, foot + dy, 2)
  }
  sprite(ctx, pose, () => hareMask(HARE_POSES[pose]), x - HARE_X, foot - HARE_FOOT)
  // The dial goes down with him when he sinks; before the room starts and after the end no beat is lit.
  const m = (HARE_DIAL.size - 1) / 2
  const beat = v.preview || pose === 'beaten' || v.roomWon ? 0 : v.beat
  const sink = Math.round(HARE_POSES[pose].sink / 2)
  sprite(ctx, `dial-${beat}-${v.roomsWon}`, () => hareDial(beat, v.roomsWon), x + HARE_DIAL.x - m, foot - HARE_DIAL.up - m + sink)
}

/** How far beside the model's body he is drawn: in room 4 in the low doorway behind his key; a hit in room 3 knocks him out from under it. */
const besideOf = (room: number, hit = false): number => (room === 4 ? 22 : room === 3 && hit ? 28 : 0)

const LAST_REEL_F = 18
const LAST_SLIP_F = 12

/**
 * His hit, where it happened: he reels with his crown in the air while one lamp of the dial flickers out, then he hops
 * off to the next room. After the last room the crown slips and he sinks down for good.
 */
function drawFarewell(ctx: Ctx, v: ClockmakerDraw, w: NonNullable<ClockmakerDraw['farewell']>): void {
  const last = v.roomsWon >= v.quarters
  // At the end he goes down faster than Pip runs past him to the goal, so that the player sees it.
  const reel = w.f < (last ? LAST_REEL_F : CM_REEL_F)
  const pose: HarePoseName = reel ? 'hit' : !last ? 'leap' : w.f < LAST_REEL_F + LAST_SLIP_F ? 'slip' : 'beaten'
  const t = reel ? 0 : (w.f - CM_REEL_F) / (CM_FAREWELL_F - CM_REEL_F)
  const shake = reel ? [0, 2, 0, -2][Math.floor(w.f / 3) % 4]! * (w.f < 18 ? 1 : 0) : 0
  const x = Math.round(w.body.x + w.body.w / 2 + besideOf(w.room, true) + shake + (last ? 0 : t * 70))
  const foot = Math.round(w.body.y + w.body.h - (last ? 0 : Math.sin(t * Math.PI * 0.8) * 52))
  ctx.globalAlpha = last ? 1 : Math.min(1, (1 - t) * 3)
  sprite(ctx, pose, () => hareMask(HARE_POSES[pose]), x - HARE_X, foot - HARE_FOOT)
  const out = reel && Math.floor(w.f / 4) % 2 === 0 ? v.roomsWon - 1 : v.roomsWon
  const m = (HARE_DIAL.size - 1) / 2
  sprite(ctx, `dial-0-${out}`, () => hareDial(0, out), x + HARE_DIAL.x - m, foot - HARE_DIAL.up - m + Math.round(HARE_POSES[pose].sink / 2))
  ctx.globalAlpha = 1
}

/** Room 1's hammer waves: the low front running along the floor, jumped over. */
function drawWaves(ctx: Ctx, v: ClockmakerDraw): void {
  for (const w of v.waves) {
    const x = w.x
    const top = CM_FLOOR_Y - CM1_WAVE_H
    // A short tail behind the front, on the side it came from.
    const tail = w.dir < 0 ? x + 8 : x - 8 - 14
    // The hammer makes the wave, not his body: nothing is drawn before it has left the hammer's head
    // (to the left) or his far side (to the right).
    if (w.dir < 0 ? x > v.body.x - HAMMER_DX : x < v.body.x + v.body.w) continue
    if (w.dir < 0 ? tail + 14 <= v.body.x : tail >= v.body.x + v.body.w) rect(ctx, BRASS_LIGHT, tail, top + 2, 14, 6, 0.55)
    rect(ctx, INK, x - 8, top, 16, CM1_WAVE_H)
    rect(ctx, BLOW, x - 7, top + 1, 14, CM1_WAVE_H - 2)
    rect(ctx, WHITE, x - 6, top + 1, 12, 2)
  }
}

/**
 * Room 4 (the bellows duct): the duct's slit and its drifting streaks, the lever, the glowing wire
 * up the wall and along the ceiling to the shutter, the shutter itself (drawn to the top edge of the
 * picture while shut; raised while the lever is held; lifted a little under the beat 4 bird) and
 * the beat 4 bird. All boxes come from the model's own view, in level px.
 */
function drawRoom4(ctx: Ctx, v: ClockmakerDraw, crown: boolean): void {
  const wall = crown ? CROWN_TERRAIN.bodyDark : DUCT_WALL
  const glass = crown ? '#4B4168' : DUCT_GLASS
  const rim = crown ? CROWN_TERRAIN.gold : DUCT_RIM
  const [shut, bar, raised] = crown ? ['#9C2540', '#D79B35', '#741A34'] as const : [SHUTTER, SHUTTER_BAR, SHUTTER_OPEN] as const
  const dx = v.ductOriginX ?? v.originX
  // The duct: the two fillers that narrow the cavity to the 13 px slit, the glazed slit and the
  // streaks drifting left with the wind (their drift stops while the lever is held).
  rect(ctx, wall, dx + CM4_TOP_FILLER.x, CM4_TOP_FILLER.y, CM4_TOP_FILLER.w, CM4_TOP_FILLER.h)
  rect(ctx, wall, dx + CM4_BOTTOM_FILLER.x, CM4_BOTTOM_FILLER.y, CM4_BOTTOM_FILLER.w, CM4_BOTTOM_FILLER.h)
  rect(ctx, glass, dx + CM4_SLIT.x, CM4_SLIT.y, CM4_SLIT.w, CM4_SLIT.h)
  rect(ctx, rim, dx + CM4_SLIT.x, CM4_SLIT.y, CM4_SLIT.w, 1)
  rect(ctx, rim, dx + CM4_SLIT.x, CM4_SLIT.y + CM4_SLIT.h - 1, CM4_SLIT.w, 1)
  rect(ctx, rim, dx + CM4_SLIT.x + CM4_SLIT.w - 1, CM4_SLIT.y, 1, CM4_SLIT.h)
  const shift = Math.floor(v.streakShift) % 16
  for (let i = 0; i < 8; i++) {
    const y = CM4_SLIT.y + 2 + (i % 4) * 3
    const x = dx + CM4_SLIT.x + ((i * 16 + 16 - shift + 128) % 128)
    rect(ctx, STREAK, x, y, 9, 1)
    rect(ctx, STREAK, x, y - 1, 1, 3)
    rect(ctx, STREAK, x + 1, y, 1, 1)
  }
  // The lever in the slit: pressed down while the ghost holds it, and while the beat 4 bird does (drawing only).
  if (v.lever !== null) {
    const held = v.shutter?.open === true || v.leverClick
    rect(ctx, INK, v.lever.x - 1, v.lever.y + (held ? 2 : 0) - 1, v.lever.w + 2, v.lever.h - (held ? 2 : 0) + 2)
    rect(ctx, held ? LEVER_DOWN : LEVER, v.lever.x, v.lever.y + (held ? 2 : 0), v.lever.w, v.lever.h - (held ? 2 : 0))
    rect(ctx, LEVER_KNOB, v.lever.x + 6, v.lever.y + (held ? 4 : 3), 4, 6)
  }
  // The glowing wire: up the wall from the lever, along the ceiling, down to the shutter's top. It
  // lights in the same frame the lever goes down, under the ghost or the bird.
  if (v.wire !== null) {
    const w = v.wire
    const core = w.lit ? WIRE_LIT : WIRE_DARK
    rect(ctx, WIRE_CASE, w.x0 - 1, w.y1, 2, w.y0 - w.y1)
    rect(ctx, core, w.x0, w.y1, 1, w.y0 - w.y1)
    rect(ctx, WIRE_CASE, w.x0, w.y1 - 1, w.x1 - w.x0, 2)
    rect(ctx, core, w.x0, w.y1, w.x1 - w.x0, 1)
    rect(ctx, WIRE_CASE, w.x1 - 1, w.y1, 2, 8)
    rect(ctx, core, w.x1, w.y1, 1, 8)
    if (w.lit) rect(ctx, WIRE_LIT, w.x0 - 2, w.y1 - 2, 4, 4)
  }
  // The shutter: full height and drawn to the top edge of the picture while closed (its solid runs
  // above the picture, to -192); raised (open) while the lever is held; under the bird it hangs a little raised.
  if (v.shutter !== null) {
    const sh = v.shutter
    const x = sh.box.x
    if (sh.open) {
      rect(ctx, raised, x, 0, sh.box.w, 5)
      rect(ctx, bar, x, 0, sh.box.w, 1)
    } else {
      const foot = CM_FLOOR_Y - sh.liftPx
      rect(ctx, shut, x, 0, sh.box.w, foot)
      for (let y = -sh.liftPx; y < foot; y += 8) rect(ctx, bar, x, y, sh.box.w, 2)
    }
  }
  // The tin bird of the beat 4 show, flying from the duct mouth to the lever.
  const wing = Math.floor(v.frames / 6) % 2 === 0 ? 'up' : 'down'
  for (const b of v.birds) sprite(ctx, `bird-${wing}`, () => hareBird(wing), b.x - 2, b.y - 3)
}

/** The same block in the Crown's materials: blue lacquer in a running bond, gold along its open sides and its underside. */
function bakeCrownPassage(b: Box): HTMLCanvasElement {
  return artCanvas(b.w, b.h, (c) => {
    const T = CROWN_TERRAIN
    const trim = [INK_CROWN, T.goldLit, T.gold, T.goldDeep]
    for (let y = 0; y < b.h; y++) {
      const row = Math.floor(y / TILE)
      for (let x = 0; x < b.w; x++) {
        const edge = Math.min(x, b.w - 1 - x, b.h - 1 - y)
        const u = (x + (row & 1) * 24) % 48
        const v = y % TILE
        const deep = (Math.floor((x + (row & 1) * 24) / 48) * 7 + row * 5) % 3 === 0
        c.fillStyle = trim[edge] ?? (u === 0 || v === 0 ? T.bodyDeep : v === 1 ? T.shine : deep ? T.bodyDark : T.body)
        c.fillRect(x, y, 1, 1)
      }
    }
  })
}

/** The room 2 hanging block baked once from the ground-tile masks (it never moves). */
let passageArt: { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly crown: boolean; readonly canvas: HTMLCanvasElement } | null = null

/**
 * Bake room 2's hanging low passage in the map's own ground-tile look: the same masks the tiles use
 * (GROUND_TOP at the top edge, the two earth fills below, the open sides darkened, the lower edge
 * earthDark then the outline), clipped to the solid's own box so the drawn block is the solid.
 */
function bakePassage(b: Box): HTMLCanvasElement {
  return artCanvas(b.w, b.h, (c) => {
    const x0 = Math.round(b.x)
    for (let y = 0; y < b.h; y++) {
      const row = Math.floor(y / 16)
      for (let x = 0; x < b.w; x++) {
        const col = Math.floor((x0 + x) / 16)
        const base = row === 0 ? GROUND_TOP : GROUND_FILL[(col * 7 + row * 3) % GROUND_FILL.length]!
        const px = (x0 + x) % 16
        let ch = base[y % 16]![px]!
        const top = row === 0
        if (x === 0 || x === b.w - 1) {
          if (top && y === 0) ch = '.'
          else if (top && y === 1) ch = 'L'
          else ch = ch === 'G' || ch === 'g' || ch === 'L' ? 'L' : 'D'
        }
        if (y === b.h - 1) ch = ch === '.' ? '.' : 'o'
        else if (y === b.h - 2) ch = ch === '.' ? '.' : 'D'
        const ink = TILE_INK[ch]
        if (ink === undefined) continue
        c.fillStyle = ink
        c.fillRect(x, y, 1, 1)
      }
    }
  })
}

/** Room 2's hanging low passage over the pit: drawn like room 3's hanging walls, running out at the picture's top. */
function drawRoom2Passage(ctx: Ctx, b: Box, crown: boolean): void {
  if (passageArt === null || passageArt.x !== b.x || passageArt.y !== b.y || passageArt.w !== b.w || passageArt.h !== b.h || passageArt.crown !== crown) {
    passageArt = { x: b.x, y: b.y, w: b.w, h: b.h, crown, canvas: crown ? bakeCrownPassage(b) : bakePassage(b) }
  }
  ctx.drawImage(passageArt.canvas, Math.round(b.x), Math.round(b.y))
}

/**
 * Draw the whole Clockmaker fight for one frame: the shut gates, the warnings, the outline, the key,
 * the tool of his room, the figure and the hazards. The view is in level px and the painter's ctx is
 * already moved by the camera.
 */
export function drawClockmaker(ctx: Ctx, v: ClockmakerDraw, crown = false, look: ClockmakerLook = NO_LOOK): void {
  const shake = room4Shake(v, look.reducedMotion)
  if (shake !== 0) {
    ctx.save()
    ctx.translate(shake, 0)
  }
  for (const b of v.barriers) {
    // Room 4's barrier is its shutter, drawn as the shutter (drawRoom4), not as a gate.
    if (v.shutter !== null && b.x === v.shutter.box.x && b.y === v.shutter.box.y) continue
    drawBarrier(ctx, b)
  }
  // Every room's machines are drawn as soon as they are in the picture, whether the room has started
  // or not: the duct, the rail with the cart and the tray, the hanging passage, every room's key.
  if (v.ductOriginX !== null) drawRoom4(ctx, v, crown)
  if (v.passage !== null) drawRoom2Passage(ctx, v.passage, crown)
  if (v.railOriginX !== null) drawCartAndTray(ctx, v)
  if (v.room !== 2) for (const m of v.tells) if (!onFloor(m)) drawTell(ctx, m, v.frames)
  drawOutline(ctx, v, look)
  drawMissHint(ctx, v, look)
  if (v.room === 1) drawStool(ctx, v)
  else if (v.room === 3 && v.parcel !== null) {
    // Once it is through it hangs on the bars' far side: in the picture at every window shape, clear of the key's arrow.
    const held = v.beat >= 5
    drawParcel(ctx, held ? { ...v.parcel, x: v.originX + CM3_BOX_X, y: CM3_BOX_Y } : v.parcel)
  }
  const held = v.room === 4 && !v.preview && !v.roomWon && v.shutter?.open === true
  let lifeFrac = -1
  if (held) {
    for (let i = 0; i < look.echoes.length; i++) {
      const e = look.echoes[i]!
      const max = e.maxLife ?? 240
      const t = max > 0 ? Math.max(0, Math.min(1, (e.life ?? 0) / max)) : 0
      lifeFrac = lifeFrac < 0 ? t : Math.max(lifeFrac, t)
    }
  }
  const keyOf = (k: Box): boolean => k.x === v.key.x && k.y === v.key.y
  const drawKeys = (): void => {
    for (const k of v.keys) {
      if (v.keyStep !== null && k.x === v.keyStep.x && k.y === v.keyStep.y) drawKeyStep(ctx, k)
      else drawKeyAt(ctx, k, keyOf(k) && v.keyOpen, v.frames, keyOf(k) && v.keyTouched)
    }
  }
  if (v.room === 4) {
    // Room 4: the Clockmaker stands behind the key, so the key with its ring and red arrow stays clear.
    drawFigure(ctx, v)
    if (!v.preview && v.farewell === null) drawHammer(ctx, v.body, v, look.reducedMotion)
    drawKeys()
  } else {
    drawKeys()
    drawFigure(ctx, v)
    if (v.room === 1 && !v.preview && v.farewell === null) drawHammer(ctx, v.body, v, look.reducedMotion)
  }
  // Room 4: while the ghost holds the lever its own time is a shrinking ring on the red column.
  if (held && v.shutter !== null) drawHeldColumnRing(ctx, v.shutter.box.x, v.shutter.box.w, lifeFrac)
  if (shake !== 0) ctx.restore()
}

/** Room 4's warning: a thin dark orange line growing along the floor from the rabbit's end to the wall. */
function drawRoom4Warning(ctx: Ctx, v: ClockmakerDraw): void {
  if (v.room !== 4 || v.preview || v.roomWon || v.beat < 1 || v.beat > 3) return
  const f = v.cycleF % CM_BEAT_F
  if (f >= CM_BLOW_AT) return
  const origin = v.ductOriginX ?? v.originX
  const wallX = origin + CM4_SLIT.x + CM4_SLIT.w
  const rightX = v.originX + (CM_ROOM4.cols - 1) * TILE
  const startX = Math.min(v.body.x + v.body.w, rightX)
  const t = (f + 1) / CM_BLOW_AT
  const x0 = Math.round(startX + (wallX - startX) * t)
  const w = startX - x0
  // A bright orange core with a dark rim, so it reads on the pink clouds and the gold floor edge.
  rect(ctx, INK, x0 - 1, CM_FLOOR_Y - 5, w + 2, 5)
  rect(ctx, WARN_LINE, x0, CM_FLOOR_Y - 4, w, 3)
  // The growing tip: a small spark (dark rim, bright centre), calmer than the red and white blow.
  rect(ctx, INK, x0 - 2, CM_FLOOR_Y - 5, 5, 5)
  rect(ctx, WARN_SPARK, x0 - 1, CM_FLOOR_Y - 4, 3, 3)
  rect(ctx, WARN_LINE, x0, CM_FLOOR_Y - 3, 1, 1)
}

/** Room 4's blow: the bright white and red wave on the whole floor for all 18 frames at its true height. */
function drawRoom4Blow(ctx: Ctx, v: ClockmakerDraw, look: ClockmakerLook): void {
  const beat = room4BlowBeat(v)
  if (beat === 0) return
  const origin = v.ductOriginX ?? v.originX
  const wallX = origin + CM4_SLIT.x + CM4_SLIT.w
  const rightX = v.originX + (CM_ROOM4.cols - 1) * TILE
  const h = CM4_BLOW_H[beat - 1]!
  const y = CM_FLOOR_Y - h
  rect(ctx, WAVE_DARK, wallX, y, rightX - wallX, h)
  rect(ctx, WAVE_RED, wallX, y + 1, rightX - wallX, Math.max(1, h - 2))
  rect(ctx, WHITE, wallX, y, rightX - wallX, 2)
  rect(ctx, WHITE, wallX, y + h - 1, rightX - wallX, 1)
  const off = look.reducedMotion ? 0 : v.cycleF % CM_BEAT_F - CM_BLOW_AT
  for (let i = 0; i < 6; i++) {
    const x = wallX + 6 + ((i * 44 + off * 2) % Math.max(1, rightX - wallX - 18))
    rect(ctx, WHITE, x, y + 2, 10, Math.max(1, h - 4), 0.75)
  }
  for (let i = 0; i < DUST_SPOTS.length; i++) {
    const spot = DUST_SPOTS[i]!
    rect(ctx, DUST, wallX + spot[0], CM_FLOOR_Y - 4 + spot[1], spot[2], 2, 0.85)
  }
}

/** Room 4's three lamps over the red column: lit, out, green calm or red warning, each a distinct shape. */
function drawRoom4Lamps(ctx: Ctx, v: ClockmakerDraw): void {
  if (v.room !== 4 || v.shutter === null) return
  const x = v.shutter.box.x + 1
  const y = 4
  rect(ctx, INK, x - 1, y - 1, 18, 10)
  rect(ctx, '#3A3026', x, y, 16, 8)
  for (let i = 0; i < 3; i++) {
    const lx = x + 1 + i * 5
    const ly = y + 2
    const kind = room4LampKind(v, i)
    rect(ctx, INK, lx - 1, ly - 1, 6, 6)
    if (kind === 0) {
      rect(ctx, '#C98A2A', lx, ly, 4, 4)
      rect(ctx, LAMP_GLOW, lx + 1, ly + 1, 2, 2)
    } else if (kind === 1) {
      rect(ctx, LAMP_OFF, lx, ly, 4, 4)
      rect(ctx, '#5A4A32', lx + 1, ly + 1, 2, 2)
    } else if (kind === 2) {
      rect(ctx, LAMP_GREEN, lx, ly, 4, 4)
      rect(ctx, LAMP_GLOW, lx + 1, ly + 1, 2, 2)
    } else {
      rect(ctx, LAMP_RED, lx, ly, 4, 4)
      rect(ctx, WHITE, lx + 2, ly, 1, 3)
      rect(ctx, WHITE, lx + 2, ly + 3, 1, 1)
    }
  }
}

/** Room 4's lamp pulse and arrow until the ghost is fetched; steady under reduced motion. */
function drawRoom4LampPulse(ctx: Ctx, v: ClockmakerDraw, look: ClockmakerLook): void {
  if (v.room !== 4 || v.preview || v.roomWon) return
  if (look.lampGhost !== undefined && look.lampGhost !== 'home') return
  const origin = v.ductOriginX ?? v.originX
  const cx = origin + CM_ROOM4.lamp.col * TILE + TILE / 2
  const cy = (CM_ROOM4.lamp.row - 2) * TILE + 24
  const pulse = look.reducedMotion ? 0 : Math.round(1 + Math.sin(v.frames / 8))
  const r = 10 + pulse
  frame(ctx, ECHO_RIM, cx - r, cy - r, r * 2, r * 2, 2)
  const bob = look.reducedMotion ? 0 : Math.round(Math.sin(v.frames / 10))
  const ay = cy - r - 8 + bob
  rect(ctx, INK, cx - 4, ay - 1, 9, 7)
  rect(ctx, LAMP_GLOW, cx - 3, ay, 7, 1)
  for (let row = 0; row < 4; row++) rect(ctx, LAMP_GLOW, cx - 3 + row, ay + 1 + row, 7 - 2 * row, 1)
}

/** Room 4's wind streaks: for a few frames after the mouth captures a ghost, from where it was pressed. */
function drawRoom4WindPull(ctx: Ctx, v: ClockmakerDraw, look: ClockmakerLook): void {
  if (v.room !== 4 || v.preview || v.roomWon) return
  const origin = v.ductOriginX ?? v.originX
  const face = origin + CM4_SLIT.x + CM4_SLIT.w
  for (let i = 0; i < look.echoes.length; i++) {
    const e = look.echoes[i]!
    const fromX = e.pullFromX
    const fromY = e.pullFromY
    if (fromX === undefined || fromY === undefined) continue
    const age = (e.maxLife ?? 240) - (e.life ?? 0)
    if (age < 0 || age >= CM4_PULL_STREAK_F) continue
    if (fromX <= face) continue
    const fade = 1 - age / CM4_PULL_STREAK_F
    const shift = look.reducedMotion ? 0 : Math.floor(v.frames / 2) % 8
    const len = Math.max(4, Math.round(fromX - face))
    for (let k = 0; k < 3; k++) {
      const y = Math.round(fromY) + k
      rect(ctx, STREAK, face, y, len, 1, 0.45 + 0.55 * fade)
      rect(ctx, ECHO_RIM, face + ((len - shift + 16) % Math.max(1, len)), y, 4, 1, 0.55 + 0.45 * fade)
    }
    for (let k = 0; k < 2; k++) {
      const ax = Math.min(fromX - 3, face + 6 + k * 7)
      rect(ctx, ECHO_RIM, ax, Math.round(fromY) + 1, 1, 3, 0.6 + 0.4 * fade)
      rect(ctx, ECHO_RIM, ax + 1, Math.round(fromY) + 2, 1, 1, 0.6 + 0.4 * fade)
    }
  }
}

/** A warning on the floor itself, as low as the blow it announces. */
const onFloor = (m: CmMark): boolean => m.box.h <= 8

/** What runs along the floor and its warnings, painted after the boards and lamps: neither may hide them. */
export function drawClockmakerFloor(ctx: Ctx, v: ClockmakerDraw, look: ClockmakerLook = NO_LOOK): void {
  const shake = room4Shake(v, look.reducedMotion)
  if (shake !== 0) {
    ctx.save()
    ctx.translate(shake, 0)
  }
  // Room 2: the floor the gear will roll along, from where it lands to that bank's wall.
  if (v.room === 2) {
    for (const m of v.tells) {
      const near = m.box.x + m.box.w <= v.originX + CM2_MARK_X
      const from = near ? v.originX + TILE : m.box.x
      const to = near ? m.box.x + m.box.w : v.originX + 33 * TILE
      drawTell(ctx, { ...m, box: { x: from, y: CM_FLOOR_Y - 8, w: to - from, h: 8 } }, v.frames)
      drawTell(ctx, m, v.frames)
    }
  } else if (v.room === 4) {
    drawRoom4WindPull(ctx, v, look)
    drawRoom4Warning(ctx, v)
    drawRoom4Blow(ctx, v, look)
    drawRoom4Lamps(ctx, v)
    drawRoom4LampPulse(ctx, v, look)
  } else for (const m of v.tells) if (onFloor(m)) drawTell(ctx, m, v.frames)
  for (const s of v.sweeps) drawSweep(ctx, s, v.frames)
  drawGears(ctx, v)
  if (v.room === 1) drawWaves(ctx, v)
  if (shake !== 0) ctx.restore()
}
