// The Clockmaker's room 4 (the bellows duct) drawn in the model's plain style: simple shapes only,
// no artwork. Everything drawn comes from the model: the room's constants, the view (streaks, lever,
// shutter, wire, blow tells, the beat 4 bird and twitch) and Pip's and the Echoes' boxes.
//
// What the drawing shows, and what it only shows:
// - the suction streaks are always visible in the duct (also when nobody is near); their drift is
//   `view.streakShift`, which stops while the lever is held (the wind is off then);
// - the lever stands in the slit; while held it is drawn pressed down;
// - the shutter is drawn raised (open) while the lever is held and full height (closed) otherwise;
// - the glowing wire runs from the lever up the wall and along the ceiling to the shutter; it lights
//   in the same frame the ghost holds the lever and goes dark when the lever is let go;
// - on beat 4 the bird presses the lever, the wire glows and the shutter hangs a little raised (view.leverClick
//   and the shutter's liftPx): drawing only, the shutter's solid and the lever's state never
//   change through the tap.

import { Pixels } from './pixel-canvas.ts'
import {
  CM4_BIRD_H,
  CM4_BLOW_H,
  CM4_BOTTOM_FILLER,
  CM4_LEDGE,
  CM4_LEVER,
  CM4_MOUTH_ZONE,
  CM4_SLIT,
  CM4_TOP_FILLER,
  CM_BEAT_F,
  CM_BLOW_AT,
  CM_FLOOR_Y,
  CM_ROOM4,
  type ClockmakerView,
} from '../boss/clockmaker.ts'
import { TILE } from '../physics/constants.ts'

export interface PlainBox {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

export interface PlainRoom4Scene {
  readonly view: ClockmakerView
  readonly player: PlainBox
  readonly echoes: readonly PlainBox[]
  /** Left edge of the picture in room px, and its width in room px. */
  readonly cameraLeft: number
  readonly cameraWidth: number
  /** Pixels per room px (default 2). */
  readonly scale?: number
  /** Exact output size in pixels; when given it sets the scale (height / 224) and the camera width. */
  readonly outWidth?: number
  readonly outHeight?: number
  /** Reduced motion: no pulse or bobbing. */
  readonly reducedMotion?: boolean
  /** Room 4's lamp state; home (or absent) draws the pulse and arrow. */
  readonly lampGhost?: 'home' | 'carried' | 'out'
  /** True when C would work: the dashed mouth box is solid gold. */
  readonly gold?: boolean
  /** The ghost's life fraction 0..1 while the lever is held, for the shrinking ring. */
  readonly ghostLife?: number
}

const WALL = '#5b6472'
const WALL_DARK = '#4a525e'
const SKY = '#1b2440'
const GLASS = '#2d4a63'
const GLASS_RIM = '#7fd4ff'
const STREAK = '#bfe9ff'
const LEVER = '#e06c3a'
const LEVER_DOWN = '#b5502a'
const LEVER_KNOB = '#ffd166'
const SHUTTER = '#c0392b'
const SHUTTER_BAR = '#7b241c'
const SHUTTER_OPEN = '#8e3b2f'
const KEY = '#f4d03f'
const KEY_DARK = '#9a7d0a'
const BODY = '#4a235a'
const LAMP = '#f1c40f'
const LAMP_GLOW = '#fff2a8'
const FLAG = '#2ecc71'
const POLE = '#ecf0f1'
const WIRE_CASE = '#6b5a2a'
const WIRE_DARK = '#4a4430'
const WIRE_LIT = '#ffe66b'
const BIRD = '#e8a33d'
const PIP = '#3498db'
const GHOST = '#8fe3ff'
const GHOST_TIP = '#d6f5ff'
const OUTLINE = '#f7f1c6'
const WARN_LINE = '#FF9A2E'
const WARN_SPARK = '#FFD34A'
const WAVE_RED = '#F03B2E'
const WAVE_DARK = '#A82018'
const WAVE_WHITE = '#FFFFFF'
const DUST = '#E9D9B4'
const LAMP_GREEN = '#55D66B'
const LAMP_OFF = '#2A241C'
const LAMP_RED = '#FF4438'
const LAMP_AMBER = '#C98A2A'
const GOLD = '#FFD34A'
const GOLD_LIGHT = '#FFF2A8'
const INK = '#2A1E14'

/** Paint one room-4 scene on a new Pixels canvas (cameraWidth * scale wide, 224 * scale high). */
export function paintClockmakerRoom4(scene: PlainRoom4Scene): Pixels {
  const H = 14 * TILE
  const S = scene.scale ?? (scene.outHeight !== undefined ? scene.outHeight / H : 2)
  const W = scene.outWidth !== undefined ? scene.outWidth / S : scene.cameraWidth
  const px = new Pixels(scene.outWidth ?? Math.round(W * S), scene.outHeight ?? Math.round(H * S))
  const ctx = px.ctx
  const left = scene.cameraLeft
  const rect = (x: number, y: number, w: number, h: number, color: string): void => {
    const x0 = Math.max(x, left)
    const x1 = Math.min(x + w, left + W)
    const y0 = Math.max(y, 0)
    const y1 = Math.min(y + h, H)
    if (x1 <= x0 || y1 <= y0) return
    ctx.fillStyle = color
    ctx.fillRect(Math.round((x0 - left) * S), Math.round(y0 * S), Math.round((x1 - x0) * S), Math.round((y1 - y0) * S))
  }
  const view = scene.view
  const roomW = CM_ROOM4.cols * TILE
  rect(left, 0, W, H, SKY)
  // The room's solid tiles from the model's room: the left end wall block (cols 0..8) with the duct
  // cavity rows 7..8, the floor (rows 12..13, cols 9..28) and the right wall.
  const wallRight = CM4_SLIT.x + CM4_SLIT.w // 144
  rect(0, 0, wallRight, 112, WALL)
  rect(0, 112, CM4_SLIT.x, 32, WALL) // the wall's end at the duct's closed left end (col 0)
  rect(0, 144, wallRight, H - 144, WALL)
  rect(wallRight, CM_FLOOR_Y, roomW - wallRight - TILE, H - CM_FLOOR_Y, WALL)
  rect(roomW - TILE, 0, TILE, H, WALL)
  // The two fillers that narrow the duct cavity to the 13 px slit.
  rect(CM4_TOP_FILLER.x, CM4_TOP_FILLER.y, CM4_TOP_FILLER.w, CM4_TOP_FILLER.h, WALL_DARK)
  rect(CM4_BOTTOM_FILLER.x, CM4_BOTTOM_FILLER.y, CM4_BOTTOM_FILLER.w, CM4_BOTTOM_FILLER.h, WALL_DARK)
  // The ledge above the way.
  rect(CM4_LEDGE.x, CM4_LEDGE.y, CM4_LEDGE.w, CM4_LEDGE.h, '#8a5a3c')
  rect(CM4_LEDGE.x, CM4_LEDGE.y + CM4_LEDGE.h - 2, CM4_LEDGE.w, 2, '#5a3a24')
  // The glazed duct cavity.
  rect(CM4_SLIT.x, CM4_SLIT.y, CM4_SLIT.w, CM4_SLIT.h, GLASS)
  rect(CM4_SLIT.x, CM4_SLIT.y, CM4_SLIT.w, 1, GLASS_RIM)
  rect(CM4_SLIT.x, CM4_SLIT.y + CM4_SLIT.h - 1, CM4_SLIT.w, 1, GLASS_RIM)
  rect(wallRight - 1, CM4_SLIT.y, 1, CM4_SLIT.h, GLASS_RIM)
  // The suction streaks: always visible, drifting left by view.streakShift (stops while held).
  for (let i = 0; i < 8; i++) {
    const y = 126 + (i % 4) * 3
    const x = CM4_SLIT.x + ((i * 16 + 16 - (view.streakShift % 16) + 128) % 128)
    rect(x, y, 9, 1, STREAK)
    rect(x, y - 1, 1, 3, STREAK)
    rect(x + 1, y, 1, 1, STREAK)
  }
  // The lever in the slit: pressed down while held, half down on the beat 4 tap (drawing only).
  if (view.lever !== null) {
    const down = view.leverClick ? 1 : 0
    const held = view.shutter?.open === true
    rect(CM4_LEVER.x, CM4_LEVER.y + (held ? 2 : down), CM4_LEVER.w, CM4_LEVER.h - (held ? 2 : down), held ? LEVER_DOWN : LEVER)
    rect(CM4_LEVER.x + 6, CM4_LEVER.y + (held ? 4 : down + 3), 4, 6, LEVER_KNOB)
  }
  // The outline on beat 4: where the ghost goes (the slit mouth). Solid gold when C would work.
  if (view.outline !== null) {
    const o = view.outline.box
    const color = scene.gold === true ? GOLD : OUTLINE
    const t = scene.gold === true ? 2 : 1
    rect(o.x, o.y, o.w, t, color)
    rect(o.x, o.y + o.h - t, o.w, t, color)
    rect(o.x, o.y, t, o.h, color)
    rect(o.x + o.w - t, o.y, t, o.h, color)
  }
  // The glowing wire: from the lever up the wall, along the ceiling, down to the shutter. It lights
  // in the same frame the lever goes down, under the ghost or the beat 4 bird.
  if (view.wire !== null) {
    const w = view.wire
    const core = w.lit ? WIRE_LIT : WIRE_DARK
    // up the wall from the lever to the ceiling line
    rect(w.x0 - 1, w.y1, 2, w.y0 - w.y1, WIRE_CASE)
    rect(w.x0, w.y1, 1, w.y0 - w.y1, core)
    // along the ceiling
    rect(w.x0, w.y1 - 1, w.x1 - w.x0, 2, WIRE_CASE)
    rect(w.x0, w.y1, w.x1 - w.x0, 1, core)
    // down to the shutter's top
    rect(w.x1 - 1, w.y1, 2, 8, WIRE_CASE)
    rect(w.x1, w.y1, 1, 8, core)
    if (w.lit) rect(w.x0 - 2, w.y1 - 2, 4, 4, WIRE_LIT)
  }
  // The shutter: clearly raised (open) while the lever is held, full height (closed) otherwise; the
  // beat 4 bird lifts it a little (drawing only).
  if (view.shutter !== null) {
    const sh = view.shutter
    const x = sh.box.x
    if (sh.open) {
      rect(x, 0, sh.box.w, 5, SHUTTER_OPEN)
      rect(x, 0, sh.box.w, 1, SHUTTER_BAR)
    } else {
      const foot = CM_FLOOR_Y - sh.liftPx
      rect(x, 0, sh.box.w, foot, SHUTTER)
      for (let y = 0; y < foot; y += 8) rect(x, y, sh.box.w, 2, SHUTTER_BAR)
    }
  }
  // The rabbit's hammer: raised through the 42 f warning, down on the floor for the 18 f blow.
  const f = view.cycleF % CM_BEAT_F
  const warnBeat = !view.roomWon && view.beat >= 1 && view.beat <= 3
  const bossX = CM_ROOM4.bossX
  if (warnBeat && f < CM_BLOW_AT) {
    rect(bossX - 30, 118, 4, 34, INK)
    rect(bossX - 38, 112, 18, 10, INK)
    rect(bossX - 36, 114, 14, 6, '#9AA3AD')
  } else if (warnBeat) {
    rect(bossX - 30, 146, 4, 26, INK)
    rect(bossX - 38, 168, 18, 10, INK)
    rect(bossX - 36, 170, 14, 6, '#9AA3AD')
  }
  // The key behind it: gold; the ghost's own time is the shrinking ring on the red column.
  rect(CM_ROOM4.key.x, CM_ROOM4.key.y, CM_ROOM4.key.w, CM_ROOM4.key.h, KEY)
  rect(CM_ROOM4.key.x + 8, CM_ROOM4.key.y + 4, 6, 4, KEY_DARK)
  if (view.shutter?.open === true && scene.ghostLife !== undefined && scene.ghostLife > 0) {
    const t = Math.max(0, Math.min(1, scene.ghostLife))
    const sx = view.shutter.box.x
    const cx = sx + view.shutter.box.w / 2
    const cy = CM_FLOOR_Y / 2
    const halfW = view.shutter.box.w / 2 + 3
    const halfH = Math.max(2, (CM_FLOOR_Y / 2 + 3) * t)
    rect(cx - halfW - 1, cy - halfH - 1, 2 * halfW + 2, 2, INK)
    rect(cx - halfW - 1, cy + halfH - 1, 2 * halfW + 2, 2, INK)
    rect(cx - halfW - 1, cy - halfH - 1, 2, 2 * halfH + 2, INK)
    rect(cx + halfW - 1, cy - halfH - 1, 2, 2 * halfH + 2, INK)
    rect(cx - halfW, cy - halfH, 2 * halfW, 2, GOLD_LIGHT)
    rect(cx - halfW, cy + halfH - 2, 2 * halfW, 2, GOLD_LIGHT)
    rect(cx - halfW, cy - halfH, 2, 2 * halfH, GOLD_LIGHT)
    rect(cx + halfW - 2, cy - halfH, 2, 2 * halfH, GOLD_LIGHT)
  }
  // The Clockmaker's body at the right end.
  rect(CM_ROOM4.bossX - 16, CM_FLOOR_Y - 44, 32, 44, BODY)
  // The lamp and the flag on the ledge.
  const lampX = CM_ROOM4.lamp.col * TILE
  const lampY = (CM_ROOM4.lamp.row - 2) * TILE
  rect(lampX, lampY, TILE, 2 * TILE, LAMP)
  rect(lampX + 5, lampY + 8, 6, 10, LAMP_GLOW)
  const flagX = CM_ROOM4.spawn.col * TILE
  const flagY = CM_ROOM4.spawn.row * TILE
  rect(flagX + 3, flagY, 2, TILE, POLE)
  rect(flagX + 5, flagY + 2, 10, 6, FLAG)
  // The beat 4 bird in the duct.
  for (const b of view.birds) rect(b.x, b.y, 16, CM4_BIRD_H, BIRD)
  // Room 4's warning line, blow wave, lamps and lamp pulse (the plain look's own drawing).
  const blowBeat = !view.roomWon && view.beat >= 1 && view.beat <= 3 && f >= CM_BLOW_AT ? view.beat : 0
  const wallFace = CM4_SLIT.x + CM4_SLIT.w
  const rightWall = (CM_ROOM4.cols - 1) * TILE
  if (!view.roomWon && view.beat >= 1 && view.beat <= 3 && f < CM_BLOW_AT) {
    const startX = Math.min(CM_ROOM4.bossX + 16, rightWall)
    const t = (f + 1) / CM_BLOW_AT
    const x0 = Math.round(startX + (wallFace - startX) * t)
    const w = startX - x0
    rect(x0 - 1, CM_FLOOR_Y - 5, w + 2, 5, INK)
    rect(x0, CM_FLOOR_Y - 4, w, 3, WARN_LINE)
    rect(x0 - 2, CM_FLOOR_Y - 5, 5, 5, INK)
    rect(x0 - 1, CM_FLOOR_Y - 4, 3, 3, WARN_SPARK)
    rect(x0, CM_FLOOR_Y - 3, 1, 1, WARN_LINE)
  }
  if (blowBeat !== 0) {
    const h = CM4_BLOW_H[blowBeat - 1]!
    const y = CM_FLOOR_Y - h
    rect(wallFace, y, rightWall - wallFace, h, WAVE_DARK)
    rect(wallFace, y + 1, rightWall - wallFace, Math.max(1, h - 2), WAVE_RED)
    rect(wallFace, y, rightWall - wallFace, 2, WAVE_WHITE)
    rect(wallFace, y + h - 1, rightWall - wallFace, 1, WAVE_WHITE)
    const off = scene.reducedMotion === true ? 0 : f - CM_BLOW_AT
    for (let i = 0; i < 6; i++) {
      const x = wallFace + 6 + ((i * 44 + off * 2) % Math.max(1, rightWall - wallFace - 18))
      rect(x, y + 2, 10, Math.max(1, h - 4), WAVE_WHITE)
    }
    for (const [dx, dy, w] of [
      [6, -4, 4],
      [26, -7, 3],
      [48, -3, 5],
      [92, -6, 4],
      [130, -4, 3],
      [170, -7, 4],
      [220, -3, 3],
    ] as const) {
      rect(wallFace + dx, CM_FLOOR_Y - 4 + dy, w, 2, DUST)
    }
  }
  // The three lamps over the red column.
  if (view.shutter !== null) {
    const sx = view.shutter.box.x + 1
    const sy = 4
    rect(sx - 1, sy - 1, 18, 10, INK)
    rect(sx, sy, 16, 8, '#3A3026')
    for (let i = 0; i < 3; i++) {
      const lx = sx + 1 + i * 5
      const ly = sy + 2
      let kind: 0 | 1 | 2 | 3 = 2
      if (view.roomWon) kind = 2
      else if (view.cycleF < 180) {
        const blows = view.cycleF >= 162 ? 3 : view.cycleF >= 102 ? 2 : view.cycleF >= 42 ? 1 : 0
        kind = i < blows ? 1 : 0
      } else if (view.cycleF >= 420) {
        const red = view.cycleF >= 460 ? 3 : view.cycleF >= 440 ? 2 : 1
        kind = i < red ? 3 : 2
      }
      rect(lx - 1, ly - 1, 6, 6, INK)
      if (kind === 0) {
        rect(lx, ly, 4, 4, LAMP_AMBER)
        rect(lx + 1, ly + 1, 2, 2, LAMP_GLOW)
      } else if (kind === 1) {
        rect(lx, ly, 4, 4, LAMP_OFF)
        rect(lx + 1, ly + 1, 2, 2, '#5A4A32')
      } else if (kind === 2) {
        rect(lx, ly, 4, 4, LAMP_GREEN)
        rect(lx + 1, ly + 1, 2, 2, LAMP_GLOW)
      } else {
        rect(lx, ly, 4, 4, LAMP_RED)
        rect(lx + 2, ly, 1, 3, WAVE_WHITE)
        rect(lx + 2, ly + 3, 1, 1, WAVE_WHITE)
      }
    }
  }
  // The lamp pulse and arrow until the ghost is fetched.
  if (!view.roomWon && (scene.lampGhost === undefined || scene.lampGhost === 'home')) {
    const cx = CM_ROOM4.lamp.col * TILE + TILE / 2
    const cy = (CM_ROOM4.lamp.row - 2) * TILE + 24
    const pulse = scene.reducedMotion === true ? 0 : Math.round(1 + Math.sin(view.cycleF / 8))
    const r = 10 + pulse
    rect(cx - r, cy - r, r * 2, 2, OUTLINE)
    rect(cx - r, cy + r - 2, r * 2, 2, OUTLINE)
    rect(cx - r, cy - r, 2, r * 2, OUTLINE)
    rect(cx + r - 2, cy - r, 2, r * 2, OUTLINE)
    const bob = scene.reducedMotion === true ? 0 : Math.round(Math.sin(view.cycleF / 10))
    const ay = cy - r - 8 + bob
    rect(cx - 4, ay - 1, 9, 7, INK)
    rect(cx - 3, ay, 7, 1, LAMP_GLOW)
    for (let row = 0; row < 4; row++) rect(cx - 3 + row, ay + 1 + row, 7 - 2 * row, 1, LAMP_GLOW)
  }
  // Wind streaks reaching out of the mouth for a ghost near it.
  for (const e of scene.echoes ?? []) {
    if (e.y + e.h <= CM4_MOUTH_ZONE.y || e.y >= CM4_MOUTH_ZONE.y + CM4_MOUTH_ZONE.h) continue
    if (e.x + e.w <= CM4_MOUTH_ZONE.x || e.x >= CM4_MOUTH_ZONE.x + CM4_MOUTH_ZONE.w) continue
    if (e.x > wallFace) {
      const len = Math.max(4, Math.round(e.x - wallFace))
      for (let k = 0; k < 3; k++) rect(wallFace, Math.round(e.y) + k, len, 1, STREAK)
    }
  }
  // The Echoes and Pip.
  for (const e of scene.echoes) {
    rect(e.x, e.y, e.w, e.h, GHOST)
    if (e.x < wallRight) rect(e.x, e.y, wallRight - e.x, e.h, GHOST_TIP)
  }
  rect(scene.player.x, scene.player.y, scene.player.w, scene.player.h, PIP)
  return px
}
