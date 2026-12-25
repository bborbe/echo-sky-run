// The Clockmaker in plain shapes: a simple clock figure with his chest dial of 8 beats, the winding
// key (dark and flat when shut, the game's open target look when out), his tool in each room, the
// 42 f warning marks, the outline that stays where the stool, tray or parcel was, and the shut way
// past him. Pure canvas drawing in level px (the painter's ctx is already translated by the camera);
// it reads the field's own view (`ClockmakerDraw`) and never advances anything.

import type { ClockmakerDraw } from '../boss/clockmaker-joined.ts'
import type { Box } from '../physics/collision.ts'
import {
  CM1_STOOL_TOP,
  CM1_WAVE_H,
  CM2_FAR_X,
  CM2_HEIGHT,
  CM2_MARK_X,
  CM2_TROLLEY_W,
  CM4_BOTTOM_FILLER,
  CM4_SLIT,
  CM4_TOP_FILLER,
  CM_BEAT_F,
  CM_BLOW_AT,
  CM_FLOOR_Y,
  type CmMark,
} from '../boss/clockmaker.ts'
import { TILE } from '../physics/constants.ts'
import { GROUND_FILL, GROUND_TOP } from './art/tiles.ts'

type Ctx = CanvasRenderingContext2D

const INK = '#2A1E14'
const CREAM = '#FFF3E2'
const WHITE = '#FFFFFF'
const BRASS = '#D4A52A'
const BRASS_LIGHT = '#FFE07A'
const BRASS_DARK = '#8E6A12'
const COPPER = '#B5562E'
const TIMBER = '#D08E58'
const TIMBER_DARK = '#96603A'
const DARK = '#3A3A36'
const DARKER = '#262622'
const RED = '#E03A2A'
const WARN_LIGHT = '#FFF3B8'
/** The blows' orange; every room's warnings wear it too, so the warning and the blow read as one. */
const BLOW = '#FF8A3D'
/** Room 1's hammer: its handle stands this far left of his body. */
const HAMMER_DX = 6
const BLUE_DARK = '#2C5C99'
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
const BIRD = '#e8a33d'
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
function drawOutline(ctx: Ctx, v: ClockmakerDraw): void {
  const b = v.outline
  if (b === null) return
  rect(ctx, ECHO, b.x, b.y, b.w, b.h, 0.12)
  // A faint silhouette of the tool he showed, inside the dashed box.
  if (v.room === 1) {
    const top = CM_FLOOR_Y - CM1_STOOL_TOP
    rect(ctx, ECHO, b.x + 4, top, 24, 5, 0.3)
    rect(ctx, ECHO, b.x + 7, top + 5, 4, CM_FLOOR_Y - top - 5, 0.3)
    rect(ctx, ECHO, b.x + 21, top + 5, 4, CM_FLOOR_Y - top - 5, 0.3)
  } else if (v.room === 2) {
    rect(ctx, ECHO, b.x, b.y, 32, 4, 0.35)
    rect(ctx, ECHO, b.x + 10, b.y - 12, 12, 12, 0.3)
  } else if (v.room === 3) {
    const px = b.x + b.w / 2 - 7
    const py = b.y + b.h / 2 - 7
    rect(ctx, ECHO, px, py, 14, 14, 0.3)
  }
  // Room 4's outline marks the slit's mouth: the dashed box alone.

  ctx.save()
  ctx.setLineDash([4, 3])
  ctx.lineWidth = 3
  ctx.strokeStyle = INK
  ctx.strokeRect(b.x - 1, b.y - 1, b.w + 2, b.h + 2)
  ctx.lineWidth = 2
  ctx.strokeStyle = ECHO_RIM
  ctx.strokeRect(b.x - 0.5, b.y - 0.5, b.w + 1, b.h + 1)
  ctx.restore()
}

/** One room's winding key: dark and flat when shut, the open target look (bright, ring, red arrow) when out. */
function drawKeyAt(ctx: Ctx, box: Box, open: boolean, frames: number, touched = false): void {
  // Pip rides through it: it rattles, and its arrow hammers down over his head ("from above").
  const k = touched ? { ...box, x: box.x + (frames % 6 < 3 ? -2 : 2) } : box
  if (!open) {
    // Shut: it lies flat and dark.
    rect(ctx, INK, k.x - 1, k.y - 1, k.w + 2, k.h + 2)
    rect(ctx, DARK, k.x, k.y, k.w, k.h)
    rect(ctx, DARKER, k.x + 2, k.y + 2, k.w - 4, k.h - 4)
    rect(ctx, '#55554C', k.x + 2, k.y, k.w - 4, 1)
    // The bow (left) and the teeth (right) as darker notches, so it reads as a key.
    circle(ctx, INK, k.x + 6, k.y + k.h / 2, Math.min(5, k.h / 2 - 1))
    circle(ctx, DARKER, k.x + 6, k.y + k.h / 2, Math.min(3.5, k.h / 2 - 2.5))
    for (let i = 0; i < 2; i++) rect(ctx, INK, k.x + k.w - 8 - i * 6, k.y + k.h - 4, 3, 4)
    return
  }
  const pulse = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(((frames % 60) / 60) * Math.PI * 2))
  // The bright key itself.
  rect(ctx, INK, k.x - 1, k.y - 1, k.w + 2, k.h + 2)
  rect(ctx, BRASS_LIGHT, k.x, k.y, k.w, k.h)
  rect(ctx, WHITE, k.x + 1, k.y + 1, k.w - 2, 2)
  circle(ctx, INK, k.x + 7, k.y + k.h / 2, Math.min(5.5, k.h / 2 - 0.5))
  circle(ctx, WHITE, k.x + 7, k.y + k.h / 2, Math.min(3.5, k.h / 2 - 2))
  for (let i = 0; i < 2; i++) rect(ctx, INK, k.x + k.w - 8 - i * 6, k.y + k.h - 4, 3, 4)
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
  rect(ctx, INK, k.x - 1, k.y - 1, k.w + 2, k.h + 2)
  rect(ctx, BRASS_LIGHT, k.x, k.y, k.w, k.h)
  rect(ctx, WHITE, k.x, k.y, k.w, 2)
  circle(ctx, INK, k.x + 7, k.y + 7, 3.5)
  for (let i = 0; i < 2; i++) rect(ctx, INK, k.x + k.w - 8 - i * 6, k.y + k.h - 4, 3, 4)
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
  for (let x = railX0 + 6; x < railX1 - 4; x += 12) rect(ctx, BRASS, x, railY, 2, 1)
  for (const at of [railX0, railX1 - 3]) {
    rect(ctx, INK, at, railY - 4, 3, 9)
    rect(ctx, BRASS, at + 1, railY - 3, 1, 7)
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
  circle(ctx, INK, cx, cy, 6)
  circle(ctx, BRASS, cx, cy, 4.5)
  circle(ctx, DARKER, cx, cy, 1.5)
  for (const [dx, dy] of [[0, -6], [6, 0], [0, 6], [-6, 0]] as const) rect(ctx, INK, cx + dx - 1, cy + dy - 1, 2, 2)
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
  const x0 = x1 < v.body.x ? v.body.x - 6 : v.body.x + v.body.w + 6
  const y0 = v.body.y + 16
  drawGear(ctx, x0 + (x1 - x0) * t, y0 + (CM_FLOOR_Y - 6 - y0) * t * t)
}

/** Room 3's parcel: riding the bob on beat 4, then set down above his head while the key is out. */
function drawParcel(ctx: Ctx, b: Box): void {
  rect(ctx, INK, b.x - 1, b.y - 1, b.w + 2, b.h + 2)
  rect(ctx, TIMBER, b.x, b.y, b.w, b.h)
  rect(ctx, TIMBER_DARK, b.x + 1, b.y + b.h - 4, b.w - 2, 3)
  rect(ctx, INK, b.x + b.w / 2 - 1, b.y, 2, b.h)
  rect(ctx, INK, b.x, b.y + b.h / 2 - 1, b.w, 2)
  rect(ctx, BRASS_LIGHT, b.x + 2, b.y + 2, 3, 3)
}

/** The hammer on the player's side of him, clear of the golden gate: raised through the wind-up, down on the floor when the blow lands. */
function drawHammer(ctx: Ctx, body: Box, v: ClockmakerDraw): void {
  if (v.preview) return
  const inBeat = v.cycleF % 60
  const attacking = v.beat === 1 || v.beat === 3
  const raised = attacking && inBeat < 42
  const down = attacking && inBeat >= 42
  const hx = body.x - HAMMER_DX
  if (raised) {
    // Raised over his head, shaking a little as it winds up.
    const shake = Math.round(Math.sin(v.cycleF * 1.4))
    rect(ctx, INK, hx - 2 + shake, body.y - 16, 4, body.y + 30 - (body.y - 16))
    rect(ctx, TIMBER, hx - 1 + shake, body.y - 15, 2, body.y + 28 - (body.y - 15))
    rect(ctx, INK, hx - 12 + shake, body.y - 24, 24, 12)
    rect(ctx, BRASS, hx - 11 + shake, body.y - 23, 22, 10)
    rect(ctx, BRASS_LIGHT, hx - 10 + shake, body.y - 22, 20, 2)
  } else if (down) {
    // Struck down onto the floor at his side.
    rect(ctx, INK, hx - 1, body.y + 18, 4, CM_FLOOR_Y - (body.y + 18) - 8)
    rect(ctx, TIMBER, hx, body.y + 19, 2, CM_FLOOR_Y - (body.y + 19) - 10)
    rect(ctx, INK, hx - 11, CM_FLOOR_Y - 16, 24, 12)
    rect(ctx, BRASS, hx - 10, CM_FLOOR_Y - 15, 22, 10)
    rect(ctx, BRASS_LIGHT, hx - 9, CM_FLOOR_Y - 14, 20, 2)
  } else {
    // Resting at his side.
    rect(ctx, INK, hx - 1, body.y + 20, 4, 20)
    rect(ctx, TIMBER, hx, body.y + 21, 2, 18)
    rect(ctx, INK, hx - 6, body.y + 36, 14, 8)
    rect(ctx, BRASS, hx - 5, body.y + 37, 12, 6)
  }
}

/** The Clockmaker: a simple clock figure with his chest dial of 8 beats and the big face's quarters. */
function drawFigure(ctx: Ctx, v: ClockmakerDraw): void {
  const b = v.body
  const x = b.x
  const y = b.y
  const w = b.w
  // The winding crank on his side in the entrance: the one look at him winding himself up.
  if (v.preview) {
    const a = ((v.cycleF % 480) / 480) * Math.PI * 2
    const cx = x + w + 4
    const cy = y + 22
    ctx.strokeStyle = INK
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(cx - 4, cy)
    ctx.lineTo(cx + Math.cos(a) * 10, cy + Math.sin(a) * 10)
    ctx.stroke()
    circle(ctx, INK, cx + Math.cos(a) * 10, cy + Math.sin(a) * 10, 4)
    circle(ctx, BRASS_LIGHT, cx + Math.cos(a) * 10, cy + Math.sin(a) * 10, 2.5)
  }
  // Body: a dark clock case in brass, standing on the floor.
  rect(ctx, INK, x, y + 12, w, b.h - 12)
  rect(ctx, BRASS_DARK, x + 1, y + 13, w - 2, b.h - 14)
  rect(ctx, BRASS, x + 2, y + 14, w - 4, b.h - 16)
  rect(ctx, BRASS_LIGHT, x + 2, y + 14, w - 4, 2)
  // Feet.
  rect(ctx, INK, x + 2, y + b.h - 4, 8, 4)
  rect(ctx, INK, x + w - 10, y + b.h - 4, 8, 4)
  // Head: a round clock face with two eyes looking towards Pip.
  circle(ctx, INK, x + w / 2, y + 10, 11)
  circle(ctx, CREAM, x + w / 2, y + 10, 9)
  rect(ctx, INK, x + w / 2 - 5, y + 8, 3, 3)
  rect(ctx, INK, x + w / 2 + 2, y + 8, 3, 3)
  rect(ctx, INK, x + w / 2 - 2, y + 14, 4, 2)
  // The chest dial of 8 beats: one wedge per beat, the current beat bright, beats 5 to 7 blue.
  const cx = x + w / 2
  const cy = y + 14 + (b.h - 14) / 2
  const r = w <= 28 ? 8 : 9
  circle(ctx, INK, cx, cy, r + 1.5)
  for (let i = 0; i < 8; i++) {
    const beat = i + 1
    // Before the room starts he only winds himself up: the dial stays dark, no beat is lit.
    const current = !v.preview && beat === v.beat
    let color: string
    if (beat <= 3) color = current ? '#FF8A5A' : '#7A3A2A'
    else if (beat === 4) color = current ? BRASS_LIGHT : '#8A6A1A'
    else if (beat <= 7) color = current ? '#A8DCFF' : BLUE_DARK
    else color = current ? '#D8D8D0' : '#55554E'
    const a0 = -Math.PI / 2 + i * (Math.PI / 4) + 0.06
    const a1 = -Math.PI / 2 + (i + 1) * (Math.PI / 4) - 0.06
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.arc(cx, cy, r, a0, a1)
    ctx.closePath()
    ctx.fill()
  }
  circle(ctx, INK, cx, cy, 2)
  circle(ctx, v.preview ? BRASS_DARK : BRASS_LIGHT, cx, cy, 1)
  // The big clock face's four quarters round the dial: one goes out for each room won.
  for (let q = 0; q < v.quarters; q++) {
    const won = q < v.roomsWon
    ctx.strokeStyle = INK
    ctx.lineWidth = 3.5
    ctx.beginPath()
    ctx.arc(cx, cy, r + 3, -Math.PI / 2 + q * (Math.PI / 2) + 0.12, -Math.PI / 2 + (q + 1) * (Math.PI / 2) - 0.12)
    ctx.stroke()
    ctx.strokeStyle = won ? DARKER : v.preview ? BRASS_DARK : BRASS_LIGHT
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(cx, cy, r + 3, -Math.PI / 2 + q * (Math.PI / 2) + 0.12, -Math.PI / 2 + (q + 1) * (Math.PI / 2) - 0.12)
    ctx.stroke()
  }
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
function drawRoom4(ctx: Ctx, v: ClockmakerDraw): void {
  const dx = v.ductOriginX ?? v.originX
  // The duct: the two fillers that narrow the cavity to the 13 px slit, the glazed slit and the
  // streaks drifting left with the wind (their drift stops while the lever is held).
  rect(ctx, DUCT_WALL, dx + CM4_TOP_FILLER.x, CM4_TOP_FILLER.y, CM4_TOP_FILLER.w, CM4_TOP_FILLER.h)
  rect(ctx, DUCT_WALL, dx + CM4_BOTTOM_FILLER.x, CM4_BOTTOM_FILLER.y, CM4_BOTTOM_FILLER.w, CM4_BOTTOM_FILLER.h)
  rect(ctx, DUCT_GLASS, dx + CM4_SLIT.x, CM4_SLIT.y, CM4_SLIT.w, CM4_SLIT.h)
  rect(ctx, DUCT_RIM, dx + CM4_SLIT.x, CM4_SLIT.y, CM4_SLIT.w, 1)
  rect(ctx, DUCT_RIM, dx + CM4_SLIT.x, CM4_SLIT.y + CM4_SLIT.h - 1, CM4_SLIT.w, 1)
  rect(ctx, DUCT_RIM, dx + CM4_SLIT.x + CM4_SLIT.w - 1, CM4_SLIT.y, 1, CM4_SLIT.h)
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
      rect(ctx, SHUTTER_OPEN, x, 0, sh.box.w, 5)
      rect(ctx, SHUTTER_BAR, x, 0, sh.box.w, 1)
    } else {
      const foot = CM_FLOOR_Y - sh.liftPx
      rect(ctx, SHUTTER, x, 0, sh.box.w, foot)
      for (let y = -sh.liftPx; y < foot; y += 8) rect(ctx, SHUTTER_BAR, x, y, sh.box.w, 2)
    }
  }
  // The tin bird of the beat 4 show, flying from the duct mouth to the lever.
  for (const b of v.birds) rect(ctx, BIRD, b.x, b.y, 16, 12)
}

/** The room 2 hanging block baked once from the ground-tile masks (it never moves). */
let passageArt: { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly canvas: HTMLCanvasElement } | null = null

/**
 * Bake room 2's hanging low passage in the map's own ground-tile look: the same masks the tiles use
 * (GROUND_TOP at the top edge, the two earth fills below, the open sides darkened, the lower edge
 * earthDark then the outline), clipped to the solid's own box so the drawn block is the solid.
 */
function bakePassage(b: Box): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = b.w
  canvas.height = b.h
  const c = canvas.getContext('2d')
  if (c === null) return canvas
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
  return canvas
}

/** Room 2's hanging low passage over the pit: drawn like room 3's hanging walls, running out at the picture's top. */
function drawRoom2Passage(ctx: Ctx, b: Box): void {
  if (passageArt === null || passageArt.x !== b.x || passageArt.y !== b.y || passageArt.w !== b.w || passageArt.h !== b.h) {
    passageArt = { x: b.x, y: b.y, w: b.w, h: b.h, canvas: bakePassage(b) }
  }
  ctx.drawImage(passageArt.canvas, Math.round(b.x), Math.round(b.y))
}

/**
 * Draw the whole Clockmaker fight for one frame: the shut gates, the warnings, the outline, the key,
 * the tool of his room, the figure and the hazards. The view is in level px and the painter's ctx is
 * already moved by the camera.
 */
export function drawClockmaker(ctx: Ctx, v: ClockmakerDraw): void {
  for (const b of v.barriers) {
    // Room 4's barrier is its shutter, drawn as the shutter (drawRoom4), not as a gate.
    if (v.shutter !== null && b.x === v.shutter.box.x && b.y === v.shutter.box.y) continue
    drawBarrier(ctx, b)
  }
  // Every room's machines are drawn as soon as they are in the picture, whether the room has started
  // or not: the duct, the rail with the cart and the tray, the hanging passage, every room's key.
  if (v.ductOriginX !== null) drawRoom4(ctx, v)
  if (v.passage !== null) drawRoom2Passage(ctx, v.passage)
  if (v.railOriginX !== null) drawCartAndTray(ctx, v)
  if (v.room !== 2) for (const m of v.tells) if (!onFloor(m)) drawTell(ctx, m, v.frames)
  drawOutline(ctx, v)
  if (v.room === 1) drawStool(ctx, v)
  else if (v.room === 3 && v.parcel !== null) drawParcel(ctx, v.parcel)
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
    drawKeys()
  } else {
    drawKeys()
    drawFigure(ctx, v)
  }
  if (v.room === 1 && !v.preview) drawHammer(ctx, v.body, v)
}

/** A warning on the floor itself, as low as the blow it announces. */
const onFloor = (m: CmMark): boolean => m.box.h <= 8

/** What runs along the floor and its warnings, painted after the boards and lamps: neither may hide them. */
export function drawClockmakerFloor(ctx: Ctx, v: ClockmakerDraw): void {
  // Room 2: the floor the gear will roll along, from where it lands to that bank's wall.
  if (v.room === 2) {
    for (const m of v.tells) {
      const near = m.box.x + m.box.w <= v.originX + CM2_MARK_X
      const from = near ? v.originX + TILE : m.box.x
      const to = near ? m.box.x + m.box.w : v.originX + 33 * TILE
      drawTell(ctx, { ...m, box: { x: from, y: CM_FLOOR_Y - 8, w: to - from, h: 8 } }, v.frames)
      drawTell(ctx, m, v.frames)
    }
  } else for (const m of v.tells) if (onFloor(m)) drawTell(ctx, m, v.frames)
  for (const s of v.sweeps) drawSweep(ctx, s, v.frames)
  drawGears(ctx, v)
  if (v.room === 1) drawWaves(ctx, v)
}
