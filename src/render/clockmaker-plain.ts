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
// - on beat 4 the bird taps the lever and the wire and the shutter twitch together (view.leverClick
//   and the twitchPx of the view): drawing only, the shutter's solid and the lever's state never
//   change through the tap.

import { Pixels } from './pixel-canvas.ts'
import {
  CM4_BIRD_H,
  CM4_BOTTOM_FILLER,
  CM4_LEDGE,
  CM4_LEVER,
  CM4_SLIT,
  CM4_TOP_FILLER,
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
const TELL = '#d9c05a'
const OUTLINE = '#f7f1c6'

/** Paint one room-4 scene on a new Pixels canvas (cameraWidth * scale wide, 224 * scale high). */
export function paintClockmakerRoom4(scene: PlainRoom4Scene): Pixels {
  const S = scene.scale ?? 2
  const W = scene.cameraWidth
  const H = 14 * TILE
  const px = new Pixels(W * S, H * S)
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
  // The blow's tells on the floor and the ledge (the 42 f warning before each blow).
  for (const m of view.tellMarks) rect(m.box.x, m.box.y, m.box.w, m.box.h, TELL)
  // The lever in the slit: pressed down while held, half down on the beat 4 tap (drawing only).
  if (view.lever !== null) {
    const down = view.leverClick ? 1 : 0
    const held = view.shutter?.open === true
    rect(CM4_LEVER.x, CM4_LEVER.y + (held ? 2 : down), CM4_LEVER.w, CM4_LEVER.h - (held ? 2 : down), held ? LEVER_DOWN : LEVER)
    rect(CM4_LEVER.x + 6, CM4_LEVER.y + (held ? 4 : down + 3), 4, 6, LEVER_KNOB)
  }
  // The outline on beat 4: where the ghost goes (the slit mouth).
  if (view.outline !== null) {
    const o = view.outline.box
    rect(o.x, o.y, o.w, 1, OUTLINE)
    rect(o.x, o.y + o.h - 1, o.w, 1, OUTLINE)
    rect(o.x, o.y, 1, o.h, OUTLINE)
    rect(o.x + o.w - 1, o.y, 1, o.h, OUTLINE)
  }
  // The glowing wire: from the lever up the wall, along the ceiling, down to the shutter. It lights
  // in the same frame the ghost holds the lever; on the beat 4 tap it twitches with the shutter.
  if (view.wire !== null) {
    const w = view.wire
    const tw = w.twitchPx
    const core = w.lit ? WIRE_LIT : WIRE_DARK
    // up the wall from the lever to the ceiling line
    rect(w.x0 - 1, w.y1, 2, w.y0 - w.y1, WIRE_CASE)
    rect(w.x0, w.y1, 1, w.y0 - w.y1, core)
    // along the ceiling (twitching on the tap)
    rect(w.x0, w.y1 + tw - 1, w.x1 - w.x0, 2, WIRE_CASE)
    rect(w.x0, w.y1 + tw, w.x1 - w.x0, 1, core)
    // down to the shutter's top
    rect(w.x1 - 1, w.y1, 2, 8, WIRE_CASE)
    rect(w.x1, w.y1, 1, 8, core)
    if (w.lit) rect(w.x0 - 2, w.y1 - 2, 4, 4, WIRE_LIT)
  }
  // The shutter: clearly raised (open) while the lever is held, full height (closed) otherwise; the
  // beat 4 tap twitches it sideways (drawing only).
  if (view.shutter !== null) {
    const sh = view.shutter
    const x = sh.box.x + sh.twitchPx
    if (sh.open) {
      rect(x, 0, sh.box.w, 5, SHUTTER_OPEN)
      rect(x, 0, sh.box.w, 1, SHUTTER_BAR)
    } else {
      rect(x, 0, sh.box.w, CM_FLOOR_Y, SHUTTER)
      for (let y = 0; y < CM_FLOOR_Y; y += 8) rect(x, y, sh.box.w, 2, SHUTTER_BAR)
    }
  }
  // The key behind it.
  rect(CM_ROOM4.key.x, CM_ROOM4.key.y, CM_ROOM4.key.w, CM_ROOM4.key.h, KEY)
  rect(CM_ROOM4.key.x + 8, CM_ROOM4.key.y + 4, 6, 4, KEY_DARK)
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
  // The Echoes and Pip.
  for (const e of scene.echoes) {
    rect(e.x, e.y, e.w, e.h, GHOST)
    if (e.x < wallRight) rect(e.x, e.y, wallRight - e.x, e.h, GHOST_TIP)
  }
  rect(scene.player.x, scene.player.y, scene.player.w, scene.player.h, PIP)
  return px
}
