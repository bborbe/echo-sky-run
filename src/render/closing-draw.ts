// What a Prism Hollow room can ask for beside the kit's shared look, first of all level 3-2's: doors with a
// clock, the sweeping slab, holes that show from above whether they end, a great clock, a bat's crash, gems.
// Every piece is drawn only when the room's own kit names it (`PrismKit`), so no other room changes.
//
// Everything that ages is read off the simulation: the door's own `openUntil`, the bat's own timer, the
// frame count. So a pause holds it, a restart drops it, and a faster screen shows the same.

import { glowBatCrashed, type Enemy } from '../game/enemies.ts'
import { switchOf, type Door, type EchoSwitch } from '../game/switches.ts'
import { SWITCH_TIMED_DOOR_OPEN_F, type TimedDoor } from '../game/timed-door.ts'
import { MOVING_WALL_PERIOD_F, movingWallX, type MovingWall } from '../game/walls.ts'
import type { GreatClock, PrismKit, PrismShaft } from '../levels/art-kit.ts'
import { pastDoor, shutterFollow } from '../levels/cathedral-cues.ts'
import { TILE } from '../physics/constants.ts'
import { CHECKPOINT, CHECKPOINT_AT_HEIGHT, DOOR, ECHO_SWITCH, PISTON, PISTON_PHASE_2, RELIC_COIN, SWITCH_TIMED_DOOR, isSolid, tileAt, type TileMap } from '../physics/tilemap.ts'
import { flagCeilingBottom, isSuperFlag } from './super-flag.ts'
import {
  DOOR_JAMB_W,
  DOOR_LEAF_H,
  DOOR_LEAF_W,
  DOOR_LINTEL_H,
  GREAT_PETALS,
  greatClockPixel,
  slabColour,
  slabInk,
} from './art/closing.ts'
import { GLYPH_GAP, GLYPH_W, textWidth } from './art/font.ts'
import { PRISM_PAINT, PRISM_TERRAIN, type Palette } from './art/palette.ts'
import { CathedralPainter, drawBatFlight, drawOpenLift } from './cathedral-draw.ts'
import { WIRE_LIFT_PX } from './door-wire.ts'
import { fade } from './prism-scene.ts'
import { KeeperCave } from './keeper-cave.ts'
import { KEEPER_WALL_TOP_Y } from '../boss/keeper.ts'
import type { KeeperClockView } from '../game/sim.ts'
import {
  bakeAir,
  bakeSpot,
  Changes,
  drawGuard,
  drawSlime,
  drawSpotFloor,
  drawWeightGate,
  drawWeightPlate,
  drawWeightWire,
  PLATE_GLOW_R,
  gateSwitch,
  straightDown,
  weighedDown,
  wirePath,
  type BakedAir,
  type WirePath,
} from './reflections-draw.ts'
import type { BoardArt, BoardPaint, FrameLookup, WorldState } from './world.ts'
import { artCanvas, scratchCanvas } from './art-store.ts'

type Ctx = CanvasRenderingContext2D

/** The part of the level on screen, in level px. */
export interface View {
  x: number
  y: number
  w: number
  h: number
}
const onScreen = (v: View, x: number, y: number, w: number, h: number): boolean =>
  x < v.x + v.w && x + w > v.x && y < v.y + v.h && y + h > v.y

// ---------------------------------------------------------------------------------------------------
// A door's clock
// ---------------------------------------------------------------------------------------------------

/** The last stretch of a door's clock, in frames: the leaves come out, the lamps turn red and blink. */
export const DOOR_LAST_F = 45
/** Frames the flash of an opening door and the dust of a shut one last. */
const DOOR_FLASH_F = 10
const DOOR_DUST_F = 14

/** Frames left on a switch-started door's clock: 0 while it is shut. */
export function doorTimeLeft(door: TimedDoor, frames: number): number {
  return door.switched === true ? Math.max(0, door.openUntil - frames) : 0
}

/** How many px of each leaf show in the doorway: all of it shut, none open, and coming out at the end. */
export function doorLeafPx(left: number): number {
  if (left <= 0) return DOOR_LEAF_W
  return left >= DOOR_LAST_F ? 0 : Math.min(DOOR_LEAF_W - 2, 1 + Math.floor(((DOOR_LAST_F - left) / DOOR_LAST_F) * (DOOR_LEAF_W - 2)))
}

/** Red in the last stretch, on and off by turns; a steady red for a player who has switched motion off. */
const alarm = (left: number): boolean => left > 0 && left < DOOR_LAST_F
const blinkOff = (left: number, still: boolean): boolean => !still && alarm(left) && left % 8 < 3

/** The first door that `sw` starts, by the simulation's own pairing. */
function doorOf(state: WorldState, sw: EchoSwitch): TimedDoor | undefined {
  const doors = state.timedDoors
  if (doors === undefined) return undefined
  for (let i = 0; i < doors.length; i++) if (doors[i].switched === true && switchOf(state.switches, doors[i]) === sw) return doors[i]
  return undefined
}

/** `follow` is how far a door's leaves have come out after Pip, 0 to 1, beside what its clock says. */
function drawClockDoor(ctx: Ctx, door: TimedDoor, frame: FrameLookup, frames: number, still: boolean, palette: Palette, follow = 0, light = palette.glowCyan): void {
  const { x, y, w, h } = door
  const left = doorTimeLeft(door, frames)
  const top = y + DOOR_LINTEL_H
  const gap = w - 2 * DOOR_JAMB_W
  if (left > 0) {
    // An open door is a lit doorway: the light is what a shut one never has.
    ctx.fillStyle = alarm(left) ? palette.glowRose : light
    ctx.globalAlpha = blinkOff(left, still) ? 0.25 : light === palette.glowCyan ? 0.5 : 0.95
    ctx.fillRect(x + DOOR_JAMB_W, top, gap, h - DOOR_LINTEL_H)
    const since = SWITCH_TIMED_DOOR_OPEN_F - left
    if (since < DOOR_FLASH_F && !still) {
      ctx.fillStyle = palette.white
      ctx.globalAlpha = 0.8 * (1 - since / DOOR_FLASH_F)
      ctx.fillRect(x + DOOR_JAMB_W, top, gap, h - DOOR_LINTEL_H)
    }
    ctx.globalAlpha = 1
  }
  const show = Math.max(doorLeafPx(left), Math.round(follow * DOOR_LEAF_W))
  if (show > 0) {
    const l = frame('clock-door-leaf', 0, 1)
    const r = frame('clock-door-leaf', 0, -1)
    const shiver = !still && alarm(left) && left % 4 < 2 ? 1 : 0
    ctx.drawImage(l, DOOR_LEAF_W - show, 0, show, DOOR_LEAF_H, x + DOOR_JAMB_W, top + shiver, show, DOOR_LEAF_H - shiver)
    ctx.drawImage(r, 0, 0, show, DOOR_LEAF_H, x + w - DOOR_JAMB_W - show, top + shiver, show, DOOR_LEAF_H - shiver)
  }
  if (left === 0) ctx.drawImage(frame('clock-door-seal', 0, 1), x + 3, y + 21)
  ctx.drawImage(frame('clock-door-frame', 0, 1), x, y)
  // One lamp a second, the last to go out on the side the player goes to.
  const lit = blinkOff(left, still) ? 0 : Math.ceil((left * 3) / SWITCH_TIMED_DOOR_OPEN_F)
  ctx.fillStyle = alarm(left) ? palette.refuse : palette.echoRim
  for (let i = 3 - lit; i < 3; i++) ctx.fillRect(x + 3 + i * 4, y + 3, 2, 4)
  // Shut again: dust off the threshold. A door that never opened has nothing to shake off.
  const since = frames - door.openUntil
  if (still || door.openUntil < 0 || since < 0 || since >= DOOR_DUST_F) return
  const t = since / DOOR_DUST_F
  ctx.fillStyle = PRISM_PAINT.stem
  ctx.globalAlpha = 0.8 * (1 - t)
  for (let i = 0; i < 3; i++) {
    const out = 2 + i * 2 + Math.round(t * (6 + i * 4))
    const up = 3 + Math.round(t * i * 4)
    ctx.fillRect(x - out - 2, y + h - up, 3, 3)
    ctx.fillRect(x + w + out - 1, y + h - up, 3, 3)
  }
  ctx.globalAlpha = 1
}

/** The dial round the switch: twelve beads from the top, sin and cos ready made. */
const DIAL_R = 12
const DIAL_BEADS = 12
const DIAL_X = Array.from({ length: DIAL_BEADS }, (_, i) => Math.round(Math.sin(((i + 0.5) / DIAL_BEADS) * Math.PI * 2) * DIAL_R))
const DIAL_Y = Array.from({ length: DIAL_BEADS }, (_, i) => -Math.round(Math.cos(((i + 0.5) / DIAL_BEADS) * Math.PI * 2) * DIAL_R))

/**
 * The dial round a clock switch (3-2): twelve beads from the top,
 * the switch's face lit while its clock runs, and at rest a slow gleam — this is a thing to touch.
 */
export function drawClockDial(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  left: number,
  total: number,
  frame: FrameLookup,
  frames: number,
  still: boolean,
  palette: Palette,
): void {
  const cx = x + w / 2
  const cy = y + h / 2
  const running = left > 0
  const lit = blinkOff(left, still) ? 0 : Math.ceil((left * DIAL_BEADS) / total)
  for (let i = 0; i < DIAL_BEADS; i++) {
    // They go out from the top round to the right, as a hand would pass them.
    const on = running && i >= DIAL_BEADS - lit
    ctx.fillStyle = palette.outline
    ctx.fillRect(cx + DIAL_X[i] - 2, cy + DIAL_Y[i] - 2, 4, 4)
    ctx.fillStyle = on ? (alarm(left) ? palette.refuse : palette.echoRim) : palette.brassDark
    ctx.fillRect(cx + DIAL_X[i] - 1, cy + DIAL_Y[i] - 1, 2, 2)
  }
  ctx.drawImage(frame(running ? 'clock-switch-lit' : 'clock-switch', 0, 1), x, y)
  if (running) return
  // At rest a slow gleam goes over it: this is a thing to touch.
  ctx.globalAlpha = 0.12 + (still ? 0 : 0.12 * Math.sin(frames / 20))
  ctx.fillStyle = palette.brassLight
  ctx.fillRect(x - 1, y + 2, w + 2, h - 4)
  ctx.fillRect(x + 2, y - 1, w - 4, h + 2)
  ctx.globalAlpha = 1
}

function drawClockSwitch(ctx: Ctx, sw: EchoSwitch, left: number, frame: FrameLookup, frames: number, still: boolean, palette: Palette): void {
  drawClockDial(ctx, sw.x, sw.y, sw.w, sw.h, left, SWITCH_TIMED_DOOR_OPEN_F, frame, frames, still, palette)
}

/** Px between two studs of a wire. */
const STUD_PX = 16

/** One upright or level run of a wire, cut to the view: casing, core and studs. */
function wireRun(ctx: Ctx, view: View, upright: boolean, across: number, from: number, to: number, core: string, casing: string): void {
  const lo = upright ? view.y : view.x
  const hi = lo + (upright ? view.h : view.w)
  const a = Math.max(Math.min(from, to), lo - 2)
  const b = Math.min(Math.max(from, to), hi + 2)
  const side = upright ? view.x : view.y
  const size = upright ? view.w : view.h
  if (b <= a || across + 3 < side || across - 3 > side + size) return
  ctx.fillStyle = casing
  if (upright) ctx.fillRect(across - 2, a, 4, b - a)
  else ctx.fillRect(a, across - 2, b - a, 4)
  for (let s = Math.ceil(a / STUD_PX) * STUD_PX; s <= b; s += STUD_PX) ctx.fillRect((upright ? across : s) - 3, (upright ? s : across) - 3, 6, 6)
  ctx.fillStyle = core
  if (upright) ctx.fillRect(across - 1, a, 2, b - a)
  else ctx.fillRect(a, across - 1, b - a, 2)
  for (let s = Math.ceil(a / STUD_PX) * STUD_PX; s <= b; s += STUD_PX) ctx.fillRect((upright ? across : s) - 2, (upright ? s : across) - 2, 4, 4)
}

/** A wire from (x0, y0) to (x1, y1): level first, then upright to the far end. */
export interface ClockWire {
  readonly x0: number
  readonly y0: number
  readonly x1: number
  readonly y1: number
}

/** The wire's length along its level run and then its upright one. */
export function clockWireLength(w: ClockWire): number {
  return Math.abs(w.x1 - w.x0) + Math.abs(w.y1 - w.y0)
}

/**
 * One clock wire: the dark casing always, then the lit core for `litPx` px from (x0, y0) along the
 * level run and then up or down the upright one, with the spark at its head.
 */
export function drawClockWire(
  ctx: Ctx,
  view: View,
  w: ClockWire,
  litPx: number,
  ink: string,
  still: boolean,
  frames: number,
  palette: Palette,
): void {
  const { x0, y0, x1, y1 } = w
  if (!onScreen(view, Math.min(x0, x1) - 4, Math.min(y0, y1) - 4, Math.abs(x1 - x0) + 8, Math.abs(y1 - y0) + 8)) return
  wireRun(ctx, view, false, y0, x0, x1, palette.brassDark, palette.outline)
  wireRun(ctx, view, true, x1, y0, y1, palette.brassDark, palette.outline)
  const total = clockWireLength(w)
  const burns = Math.max(0, Math.min(total, litPx))
  if (burns <= 0) return
  const level = Math.abs(x1 - x0)
  const inDoorRun = Math.min(level, burns)
  const fx = x0 + Math.sign(x1 - x0) * inDoorRun
  const fy = y0 + Math.sign(y1 - y0) * Math.max(0, burns - level)
  wireRun(ctx, view, false, y0, x0, fx, ink, palette.outline)
  if (burns > level) wireRun(ctx, view, true, x1, y0, fy, ink, palette.outline)
  // The spark it burns down with.
  ctx.fillStyle = palette.white
  const r = still ? 3 : 3 + (Math.floor(frames / 3) % 2)
  ctx.fillRect(Math.round(fx) - r, Math.round(fy) - 1, 2 * r, 2)
  ctx.fillRect(Math.round(fx) - 1, Math.round(fy) - r, 2, 2 * r)
}

/**
 * The wire from every switch-started door to its switch, the plain wire's own path. While the clock runs its
 * light burns away from the switch towards the door, and is gone when the door shuts.
 */
function drawClockWires(ctx: Ctx, view: View, state: WorldState, still: boolean, palette: Palette): void {
  const doors = state.timedDoors
  if (doors === undefined) return
  for (let i = 0; i < doors.length; i++) {
    const door = doors[i]
    if (door.switched !== true) continue
    const sw = switchOf(state.switches, door)
    if (sw === null) continue
    const wire: ClockWire = {
      x0: door.x + door.w / 2,
      y0: door.y + door.h - WIRE_LIFT_PX,
      x1: sw.x + sw.w / 2,
      y1: sw.y + sw.h / 2,
    }
    const left = doorTimeLeft(door, state.frames)
    if (left <= 0) {
      drawClockWire(ctx, view, wire, 0, palette.brassDark, still, state.frames, palette)
      continue
    }
    const burns = (clockWireLength(wire) * left) / SWITCH_TIMED_DOOR_OPEN_F
    drawClockWire(ctx, view, wire, burns, alarm(left) ? palette.refuse : palette.echoRim, still, state.frames, palette)
  }
}

/**
 * The Prism Keeper's round 3 clock: the wire from the shutter to the dial, and the dial. While the
 * shutter is open the light burns along the wire as 3-2's does; when the shutter first closes, a light
 * runs the other way, from the dome to the dial, so the dial is seen before it is needed.
 */
export function drawKeeperClock(
  ctx: Ctx,
  view: View,
  k: KeeperClockView,
  frames: number,
  still: boolean,
  palette: Palette,
): void {
  const wire: ClockWire = k.wire
  const total = clockWireLength(wire)
  if (k.left > 0) {
    drawClockWire(ctx, view, wire, (total * k.left) / k.total, alarm(k.left) ? palette.refuse : palette.echoRim, still, frames, palette)
  } else if (k.pulse >= 0) {
    drawClockWire(ctx, view, wire, total * Math.max(0, Math.min(1, k.pulse)), palette.echoRim, still, frames, palette)
  } else {
    drawClockWire(ctx, view, wire, 0, palette.echoRim, still, frames, palette)
  }
  drawKeeperDial(ctx, k, frames, still, palette)
}

/** Frames of one slow pulse of the armed Keeper dial: about a second. */
export const KEEPER_DIAL_PULSE_F = 60
/** The dial's drawn radius in px: twice the 16 x 16 hit box, so the clock reads at normal size. */
export const KEEPER_DIAL_FACE_R = 16

/** The armed dial's pulse, 0..1, one slow wave a second; a steady bright value when still (reduced motion). */
export function keeperDialGlow(frames: number, still: boolean): number {
  return still ? 0.75 : 0.5 + 0.5 * Math.sin((frames / KEEPER_DIAL_PULSE_F) * Math.PI * 2)
}

/** How far the halo reaches past the dial at its widest, and how many beads stand round the face. */
const DIAL_HALO_PX = 6
const DIAL_PIC = 2 * (KEEPER_DIAL_FACE_R + DIAL_HALO_PX)
const KEEPER_BEADS = 24

interface KeeperDialArt {
  readonly palette: Palette
  readonly face: HTMLCanvasElement
  readonly awake: HTMLCanvasElement
  readonly halo: HTMLCanvasElement
}
/** The dial's three pictures, painted once: only this one room has it. */
let keeperDialArt: KeeperDialArt | null = null

/** One px of the dial, (dx, dy) from its middle: a clock with a pale face at rest, a lit one while it runs. */
function keeperDialInk(dx: number, dy: number, awake: boolean, p: Palette): string | null {
  const R = KEEPER_DIAL_FACE_R
  const r = Math.hypot(dx, dy)
  if (r > R) return null
  if (r > R - 1.2) return p.outline
  if (r > R - 3.6) return dx + dy < -6 ? p.brassLight : dx + dy > 9 ? p.brassDark : p.brass
  if (r > R - 4.6) return p.outline
  if (r <= 1.8) return awake ? p.white : p.brass
  const turns = (Math.atan2(dx, -dy) / (Math.PI * 2)) * 12
  const quarter = ((Math.round(turns) % 3) + 3) % 3 === 0
  if (Math.abs(turns - Math.round(turns)) < (quarter ? 0.24 : 0.16) && r > (quarter ? R - 7.6 : R - 6.4)) return p.outline
  // Its two hands at rest, twelve and a quarter past. Awake it has one, which is drawn as it turns.
  if (!awake && ((Math.abs(dx) < 1.2 && dy <= 0 && dy > -8) || (Math.abs(dy) < 1.2 && dx >= 0 && dx < 6.5))) return p.outline
  if (awake) return r > R - 8 ? p.echo : p.echoRim
  return dx + dy > 8 ? p.cloudShade : p.cream
}

function bakeKeeperDial(palette: Palette): KeeperDialArt {
  const mid = DIAL_PIC / 2
  const [face, awake] = [false, true].map((on) =>
    artCanvas(DIAL_PIC, DIAL_PIC, (ctx) => {
      for (let y = 0; y < DIAL_PIC; y++) {
        for (let x = 0; x < DIAL_PIC; x++) {
          const ink = keeperDialInk(x + 0.5 - mid, y + 0.5 - mid, on, palette)
          if (ink === null) continue
          ctx.fillStyle = ink
          ctx.fillRect(x, y, 1, 1)
        }
      }
    }),
  )
  const halo = artCanvas(DIAL_PIC, DIAL_PIC, (ctx) => {
    const g = ctx.createRadialGradient(mid, mid, KEEPER_DIAL_FACE_R - 2, mid, mid, mid)
    g.addColorStop(0, palette.brassLight)
    g.addColorStop(0.4, fade(palette.brassLight, 0.6))
    g.addColorStop(1, fade(palette.brassLight, 0))
    ctx.fillStyle = g
    ctx.fillRect(0, 0, DIAL_PIC, DIAL_PIC)
  })
  return { palette, face, awake, halo }
}

/**
 * The Keeper's dial: a clock 32 px wide round the 16 x 16 box that Pip touches, hung from the roof. At rest it breathes
 * with `keeperDialGlow`, so that it never passes for scenery; touched, its face is lit, its hand goes once round and
 * the beads behind the hand go out. Drawing only: the box and the touch do not move.
 */
function drawKeeperDial(ctx: Ctx, k: KeeperClockView, frames: number, still: boolean, palette: Palette): void {
  if (keeperDialArt === null || keeperDialArt.palette !== palette) keeperDialArt = bakeKeeperDial(palette)
  const art = keeperDialArt
  const cx = k.dial.x + k.dial.w / 2
  const cy = k.dial.y + k.dial.h / 2
  const x = cx - DIAL_PIC / 2
  const y = cy - DIAL_PIC / 2
  // The iron rod it hangs from.
  const roof = KEEPER_WALL_TOP_Y
  ctx.fillStyle = palette.outline
  ctx.fillRect(cx - 2, roof, 4, cy - 12 - roof)
  ctx.fillStyle = palette.steel
  ctx.fillRect(cx - 1, roof, 2, cy - 12 - roof)
  ctx.fillStyle = palette.steelLight
  for (let at = roof + 8; at < cy - 18; at += 12) ctx.fillRect(cx - 1, at, 2, 2)
  const running = k.left > 0
  if (!running) {
    ctx.globalAlpha = k.armed ? 0.25 + 0.6 * keeperDialGlow(frames, still) : 0.15
    ctx.drawImage(art.halo, x, y)
    ctx.globalAlpha = 1
    ctx.drawImage(art.face, x, y)
    return
  }
  ctx.drawImage(art.awake, x, y)
  const gone = 1 - k.left / k.total
  ctx.fillStyle = alarm(k.left) ? palette.refuse : palette.outline
  for (let r = 1; r < 10; r++) ctx.fillRect(Math.round(cx + Math.sin(gone * Math.PI * 2) * r) - 1, Math.round(cy - Math.cos(gone * Math.PI * 2) * r) - 1, 2, 2)
  const lit = blinkOff(k.left, still) ? 0 : Math.ceil((k.left * KEEPER_BEADS) / k.total)
  for (let i = 0; i < KEEPER_BEADS; i++) {
    const a = ((i + 0.5) / KEEPER_BEADS) * Math.PI * 2
    const bx = Math.round(cx + Math.sin(a) * (KEEPER_DIAL_FACE_R + 3))
    const by = Math.round(cy - Math.cos(a) * (KEEPER_DIAL_FACE_R + 3))
    ctx.fillStyle = palette.outline
    ctx.fillRect(bx - 2, by - 2, 4, 4)
    ctx.fillStyle = i >= KEEPER_BEADS - lit ? (alarm(k.left) ? palette.refuse : palette.echoRim) : palette.brassDark
    ctx.fillRect(bx - 1, by - 1, 2, 2)
  }
}

// ---------------------------------------------------------------------------------------------------
// The sweeping slab
// ---------------------------------------------------------------------------------------------------

/** Frames the stop's lamp and the dust of a turn last. */
export const SLAB_TURN_F = 18
/** How long a puff of grit lies behind the slab's foot, and how many there are. */
const GRIT_F = 32
const GRITS = 8
const RAIL_H = 6

/** Frames since the slab turned at its right end (`side` 1) or its left one (-1), or -1 when that is long ago. */
export function slabTurnedF(wall: MovingWall, frames: number, side: -1 | 1): number {
  const at = frames + wall.phase + (side < 0 ? MOVING_WALL_PERIOD_F / 2 : 0)
  // At the start of a run it stands at its right end, but it has not come from anywhere.
  const since = at % MOVING_WALL_PERIOD_F
  return since < SLAB_TURN_F && frames >= MOVING_WALL_PERIOD_F / 2 ? since : -1
}

/** The y the tunnel's roof ends at over the wall's track: the slab is seen from there to the floor. */
export function tunnelTop(map: TileMap, wall: MovingWall): number {
  const col = Math.floor(wall.minX / TILE)
  let row = Math.floor((wall.y + wall.h) / TILE) - 1
  while (row > 0 && row * TILE > wall.y && !isSolid(tileAt(map, col, row - 1))) row--
  return Math.max(wall.y, row * TILE)
}

function paintSlab(wall: MovingWall, palette: Palette): HTMLCanvasElement {
  return artCanvas(wall.w, wall.h, (ctx) => {
    for (let y = 0; y < wall.h; y++) {
      for (let x = 0; x < wall.w; x++) {
        ctx.fillStyle = slabColour(slabInk(x, wall.h - 1 - y, wall.w), palette)
        ctx.fillRect(x, y, 1, 1)
      }
    }
  })
}

function drawSlab(ctx: Ctx, view: View, wall: MovingWall, top: number, slab: HTMLCanvasElement, frame: FrameLookup, frames: number, still: boolean, palette: Palette): void {
  const floor = wall.y + wall.h
  const x0 = wall.minX
  const x1 = wall.maxX + wall.w
  if (!onScreen(view, x0 - 12, top, x1 - x0 + 24, floor - top + 8)) return
  // The rail it hangs from, and the groove it stands in, under the floor's own bright line.
  const from = Math.max(x0 - 2, Math.floor(view.x))
  const to = Math.min(x1 + 2, Math.ceil(view.x + view.w))
  if (to > from) {
    ctx.fillStyle = palette.outline
    ctx.fillRect(from, top, to - from, RAIL_H)
    ctx.fillRect(from, floor + 1, to - from, 5)
    ctx.fillStyle = palette.steel
    ctx.fillRect(from, top + 1, to - from, 3)
    ctx.fillRect(from, floor + 2, to - from, 1)
    ctx.fillStyle = palette.steelPale
    ctx.fillRect(from, top + 1, to - from, 1)
    ctx.fillStyle = palette.steelDeep
    for (let s = Math.ceil(from / 8) * 8; s < to; s += 8) {
      ctx.fillRect(s, top + 2, 2, 3)
      ctx.fillRect(s, floor + 3, 4, 2)
    }
  }
  const stop = frame('track-stop', 0, 1)
  for (let side: -1 | 1 = -1; side <= 1; side += 2) {
    const sx = side < 0 ? x0 - stop.width - 1 : x1 + 1
    const since = slabTurnedF(wall, frames, side as -1 | 1)
    ctx.drawImage(stop, sx, floor - stop.height)
    if (since < 0) continue
    ctx.fillStyle = palette.white
    ctx.globalAlpha = 1 - since / SLAB_TURN_F
    ctx.fillRect(sx + 2, floor - stop.height + 1, 3, 3)
    ctx.fillStyle = PRISM_PAINT.amberLit
    ctx.globalAlpha = 0.5 * (1 - since / SLAB_TURN_F)
    ctx.fillRect(sx - 3, floor - stop.height - 3, 13, 11)
    ctx.globalAlpha = 1
  }
  const x = Math.round(movingWallX(wall, frames))
  if (!onScreen(view, x - 40, top, wall.w + 80, floor - top)) return
  const cut = top + RAIL_H - 1 - wall.y
  ctx.drawImage(slab, 0, cut, wall.w, wall.h - cut, x, wall.y + cut, wall.w, wall.h - cut)
  // The carriage it hangs from.
  ctx.fillStyle = palette.outline
  ctx.fillRect(x - 2, top + 2, wall.w + 4, 6)
  ctx.fillStyle = palette.steelMid
  ctx.fillRect(x - 1, top + 3, wall.w + 2, 4)
  ctx.fillStyle = palette.steelPale
  ctx.fillRect(x + 1, top + 3, 3, 3)
  ctx.fillRect(x + wall.w - 4, top + 3, 3, 3)
  if (still) return
  // Grit ground out at its foot and sparks at its rail: each stays where the slab was when it fell.
  for (let i = 0; i < GRITS; i++) {
    const age = (frames + i * (GRIT_F / GRITS)) % GRIT_F
    if (age > frames) continue
    const then = movingWallX(wall, frames - age)
    const back = then < movingWallX(wall, frames - age - 1) ? then + wall.w : then
    const out = back > then ? 1 : -1
    const t = age / GRIT_F
    ctx.fillStyle = i % 2 === 0 ? PRISM_PAINT.stem : PRISM_PAINT.agate
    ctx.globalAlpha = 0.9 * (1 - t)
    // A puff swells as it settles.
    const size = 3 + Math.floor(t * 2)
    ctx.fillRect(Math.round(back + out * age * 0.3) - 1, Math.round(floor - size - t * (3 + (i % 3) * 3)), size, size)
    if (i % 2 === 0 && t < 0.5) {
      ctx.fillStyle = PRISM_PAINT.amberLit
      ctx.fillRect(Math.round(back + out * age * 0.5), Math.round(top + RAIL_H + 2 + age * age * 0.12), 1, 2)
    }
  }
  // Chips it pushes along in front of it.
  const ahead = movingWallX(wall, frames + 1) > movingWallX(wall, frames) ? 1 : -1
  const lead = ahead > 0 ? x + wall.w : x
  ctx.globalAlpha = 1
  ctx.fillStyle = PRISM_TERRAIN.crust
  for (let i = 0; i < 3; i++) {
    const hop = Math.abs(((frames * 2 + i * 9) % 16) - 8) >> 1
    ctx.fillRect(lead + ahead * (2 + i * 3) - 1, floor - 2 - (i === 0 ? 0 : hop), 2, 2)
  }
}

// ---------------------------------------------------------------------------------------------------
// Holes, the great clock, the crash
// ---------------------------------------------------------------------------------------------------

interface BakedShaft {
  readonly spec: PrismShaft
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  readonly art: HTMLCanvasElement
}
/** How far the light of a lit hole stands up over the floor, and the dark over one that has no ground. */
const SPILL_PX = 26
const DARK_PX = 24

function bakeShaft(spec: PrismShaft): BakedShaft {
  const w = (spec.toCol - spec.fromCol + 1) * TILE
  const depth = (spec.toRow - spec.fromRow + 1) * TILE
  const rise = spec.end === 'lit' ? SPILL_PX : DARK_PX
  const canvas = artCanvas(w, depth + rise, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, depth + rise)
    if (spec.end === 'lit') {
      // Warm and opaque enough to be lamplight on rock, not a haze over the cavern's blue.
      g.addColorStop(0, fade(PRISM_PAINT.amber, 0))
      g.addColorStop(rise / (depth + rise), fade(PRISM_PAINT.amber, 0.5))
      g.addColorStop((rise + 1) / (depth + rise), fade(PRISM_PAINT.amber, 0.72))
      g.addColorStop(0.7, fade(PRISM_PAINT.amber, 0.95))
      g.addColorStop(1, fade(PRISM_PAINT.amberLit, 1))
    } else {
      // The dark stands up out of it, its mouth is a cold violet, and two rows down it is black: nothing down there
      // gives light, and nothing is there to land on.
      const mouth = rise / (depth + rise)
      g.addColorStop(0, fade(PRISM_TERRAIN.crack, 0))
      g.addColorStop(mouth, fade(PRISM_TERRAIN.crack, 0.5))
      g.addColorStop(mouth + 1 / (depth + rise), fade(PRISM_PAINT.violetDeep, 0.95))
      g.addColorStop(Math.min(1, mouth + (2 * TILE) / (depth + rise)), fade(PRISM_TERRAIN.crack, 1))
      g.addColorStop(1, fade(PRISM_TERRAIN.crack, 1))
    }
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, depth + rise)
  })
  return { spec, x: spec.fromCol * TILE, y: spec.fromRow * TILE - rise, w, h: depth + rise, art: canvas }
}

/** Motes rise out of a hole with ground under it; crumbs fall into one that has none. */
function drawShaftMotes(ctx: Ctx, s: BakedShaft, frames: number): void {
  const lit = s.spec.end === 'lit'
  const run = lit ? s.h : 6 * TILE
  const count = lit ? 5 : 8
  const size = lit ? 2 : 3
  ctx.fillStyle = lit ? PRISM_PAINT.amberLit : PRISM_PAINT.violetLit
  for (let i = 0; i < count; i++) {
    const t = ((frames + i * 37) % 150) / 150
    // A crumb breaks off one of the two rims; a mote wanders up the middle.
    const x = lit ? s.x + 3 + ((i * 7) % (s.w - 6)) + Math.sin(frames / 25 + i) * 2 : i % 2 === 0 ? s.x + 2 + i : s.x + s.w - 4 - i
    const y = lit ? s.y + s.h - t * run : s.y + DARK_PX + t * t * run
    ctx.globalAlpha = lit ? 0.9 * Math.sin(t * Math.PI) : 0.9 * (1 - t)
    ctx.fillRect(Math.round(x), Math.round(y), size, size)
  }
  ctx.globalAlpha = 1
}

/** A round glow, `r` px wide each way from its middle. */
function paintGlow(heart: string, rim: string, r: number): HTMLCanvasElement {
  return artCanvas(2 * r, 2 * r, (ctx) => {
    const g = ctx.createRadialGradient(r, r, 1, r, r, r)
    g.addColorStop(0, fade(heart, 0.9))
    g.addColorStop(0.4, fade(rim, 0.45))
    g.addColorStop(1, fade(rim, 0))
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 2 * r, 2 * r)
  })
}
const GEM_GLOW_R = 18

interface BakedClock {
  readonly cx: number
  readonly cy: number
  /** Each chain's x and the y of the rock it hangs from. */
  readonly chains: readonly { readonly x: number; readonly top: number }[]
  readonly asleep: HTMLCanvasElement
  readonly awake: HTMLCanvasElement
  readonly petals: readonly { readonly art: HTMLCanvasElement; readonly x: number; readonly y: number }[]
  readonly glow: HTMLCanvasElement
}

/** Seed a baked picture once from pixels already computed; module-level so the kept recipe shares no scope. */
function seedImage(image: ImageData): (ctx: CanvasRenderingContext2D) => void {
  return (ctx) => ctx.putImageData(image, 0, 0)
}

/** How much of the sleeping clock shows. */
const ASLEEP_ALPHA = 0.75

/** How high on the rim the chains take hold, as a share of its reach. */
const CHAIN_AT = 0.84

function bakeClock(spec: GreatClock, map: TileMap): BakedClock {
  const R = spec.reach
  const cx = Math.round(spec.col * TILE)
  const cy = Math.round(spec.row * TILE)
  const chains = [-1, 1].map((side) => {
    const x = cx + side * Math.round(R * 0.5)
    let row = Math.floor((cy - R * CHAIN_AT) / TILE)
    while (row > 0 && !isSolid(tileAt(map, Math.floor(x / TILE), row - 1))) row--
    return { x, top: row * TILE }
  })
  // One pass over the face: the clock asleep and awake, and for each crystal its burning pixels and their box.
  const size = 2 * R + 1
  const clockImages = (ctx: CanvasRenderingContext2D): { dark: ImageData; face: ImageData; burning: { l: number; t: number; r: number; b: number; dots: { readonly x: number; readonly y: number; readonly hex: string }[] }[] } => {
    const dark = ctx.createImageData(size, size)
    const face = ctx.createImageData(size, size)
    const burning = Array.from({ length: GREAT_PETALS }, () => ({ l: R, t: R, r: -R, b: -R, dots: [] as { readonly x: number; readonly y: number; readonly hex: string }[] }))
    for (let y = -R; y <= R; y++) {
      for (let x = -R; x <= R; x++) {
        const pixel = greatClockPixel(x, y, R)
        if (pixel === null) continue
        setPixel(dark, x + R, y + R, PRISM_PAINT[pixel.asleep])
        setPixel(face, x + R, y + R, PRISM_PAINT[pixel.awake])
        if (pixel.petal < 0) continue
        const p = burning[pixel.petal]
        p.l = Math.min(p.l, x)
        p.t = Math.min(p.t, y)
        p.r = Math.max(p.r, x)
        p.b = Math.max(p.b, y)
        p.dots.push({ x, y, hex: PRISM_PAINT[pixel.lit] })
      }
    }
    return { dark, face, burning }
  }
  const first = clockImages(scratchCanvas(1, 1).ctx)
  const asleep = artCanvas(
    size,
    size,
    (ctx) => ctx.putImageData(clockImages(ctx).dark, 0, 0),
    seedImage(first.dark),
  )
  const awake = artCanvas(
    size,
    size,
    (ctx) => ctx.putImageData(clockImages(ctx).face, 0, 0),
    seedImage(first.face),
  )
  const petals = first.burning.map((p) => {
    const pw = p.r - p.l + 1
    const ph = p.b - p.t + 1
    const art = artCanvas(pw, ph, (pctx) => {
      const image = pctx.createImageData(pw, ph)
      for (const dot of p.dots) setPixel(image, dot.x - p.l, dot.y - p.t, dot.hex)
      pctx.putImageData(image, 0, 0)
    })
    return { art, x: p.l, y: p.t }
  })
  return { cx, cy, chains, asleep, awake, petals, glow: paintGlow(PRISM_PAINT.roseLit, PRISM_PAINT.rose, 2 * R) }
}

/** One opaque pixel of an image, `#rrggbb`. */
function setPixel(image: ImageData, x: number, y: number, hex: string): void {
  const n = parseInt(hex.slice(1), 16)
  const at = (y * image.width + x) * 4
  image.data[at] = n >> 16
  image.data[at + 1] = (n >> 8) & 255
  image.data[at + 2] = n & 255
  image.data[at + 3] = 255
}

/** Frames the burst of a crash lasts, its first flash, and the light it leaves in the wall. Its age is the bat's own pause. */
const CRASH_F = 24
export const PANE_LIT_F = 42
const FLASH_F = 8

/** The splinters of a crash: which way each flies, away from the rock on the left. */
const SPLINTERS: readonly (readonly [number, number])[] = [[1.5, -1.5], [2.2, -0.7], [1.1, -2.2], [2, 0.3], [0.7, -1], [1.6, -2.4]]

function drawCrash(ctx: Ctx, bat: Enemy, map: TileMap, kit: PrismKit, still: boolean, palette: Palette): void {
  if (!glowBatCrashed(bat)) return
  const age = bat.batTimer
  const cy = Math.round(bat.y + bat.h / 2)
  const side = bat.batTargetX < bat.x + bat.w / 2 ? -1 : 1
  const x = Math.round(side < 0 ? bat.x : bat.x + bat.w)
  const col = Math.floor((x + side * 2) / TILE)
  // Dazed for the whole of its pause: three stars over its head.
  ctx.fillStyle = palette.brassLight
  for (let i = 0; i < 3; i++) {
    const a = (still ? 0 : age / 7) + (i * Math.PI * 2) / 3
    ctx.fillRect(Math.round(bat.x + bat.w / 2 + Math.cos(a) * 9) - 1, Math.round(bat.y - 5 + Math.sin(a) * 2.5) - 1, 2, 2)
  }
  if (still || !isSolid(tileAt(map, col, Math.floor(cy / TILE)))) return
  // The pane lights up from the blow, up and down, and shines dimly through the rock it is set in, so the crash is
  // seen from the wall's other side too. Then it dies away: it held.
  const pane = kit.crystalPanes?.find((p) => p.col === col)
  if (pane !== undefined && age < PANE_LIT_F) {
    const top = pane.fromRow * TILE
    const foot = (pane.toRow + 1) * TILE
    ctx.fillStyle = PRISM_TERRAIN.lip
    for (let k = 1; k <= 8; k++) {
      const reach = k * (3 + Math.min(age, 8) / 2)
      const from = Math.max(top, cy - reach)
      const tall = Math.min(foot, cy + reach) - from
      ctx.globalAlpha = 0.2 * (1 - age / PANE_LIT_F)
      ctx.fillRect(pane.side === 'right' ? (col + 1) * TILE - 8 : col * TILE + 1, from, 7, tall)
      ctx.globalAlpha = 0.07 * (1 - age / PANE_LIT_F)
      ctx.fillRect(col * TILE, from, TILE, tall)
    }
    ctx.globalAlpha = 1
  }
  if (age >= CRASH_F) return
  const t = age / CRASH_F
  if (age < FLASH_F) {
    // A star bursts from the spot, longest where the bat came from.
    ctx.globalAlpha = 1 - age / (FLASH_F + 2)
    ctx.fillStyle = palette.white
    for (let r = 3 + age; r < 12 + 2 * age; r += 3) {
      const d = Math.round(r * 0.7)
      ctx.fillRect(x - 1, cy - r, 3, 3)
      ctx.fillRect(x - 1, cy + r - 2, 3, 3)
      ctx.fillRect(x - side * d - 1, cy - d, 3, 3)
      ctx.fillRect(x - side * d - 1, cy + d - 2, 3, 3)
    }
  }
  ctx.globalAlpha = 1 - t * t
  const size = t < 0.6 ? 3 : 2
  for (let i = 0; i < SPLINTERS.length; i++) {
    ctx.fillStyle = i % 2 === 0 ? PRISM_TERRAIN.lip : PRISM_TERRAIN.slabLit
    ctx.fillRect(Math.round(x - side * SPLINTERS[i][0] * age) - 1, Math.round(cy + SPLINTERS[i][1] * age + 0.16 * age * age) - 1, size, size)
  }
  ctx.globalAlpha = 1
}

// ---------------------------------------------------------------------------------------------------
// The board
// ---------------------------------------------------------------------------------------------------

/** Where the door board of the sign in the cell at `cellX` stands, in level px, down to its floor. */
export function doorBoardBox(cellX: number, floor: number): { readonly x: number; readonly y: number; readonly w: number; readonly h: number } {
  const h = DOOR_BOARD_H + DOOR_BOARD_POST
  return { x: Math.round(cellX + TILE / 2 - DOOR_BOARD_W / 2), y: floor - h, w: DOOR_BOARD_W, h }
}

/** Where the sign's own board stands, in level px, for a line that hangs under it. */
export function captionBoardBox(kit: PrismKit, cellX: number, floor: number): { readonly x: number; readonly y: number; readonly w: number; readonly h: number } {
  if (kit.board === 'door') return doorBoardBox(cellX, floor)
  return { x: Math.round(cellX + TILE / 2 - WARP_BOARD.w / 2), y: floor - WARP_BOARD.h, w: WARP_BOARD.w, h: WARP_BOARD.h }
}
/** The warp board with its posts, as `world.ts` draws it. */
const WARP_BOARD = { w: 124, h: 63 } as const

/** The door board: low enough for the walkway it stands on, three rows high. */
export const DOOR_BOARD_W = 140
export const DOOR_BOARD_H = 41
const DOOR_BOARD_POST = 5

/**
 * The door board, three pictures left to right: the ghost left at a shut door, Pip on the switch far from it,
 * and Pip back on his ghost with the door open in front of him. Painted once for each key and each beat of it.
 */
function paintDoorBoard(art: BoardArt, frame: FrameLookup, key: string, pressed: boolean, P: BoardPaint, palette: Palette): HTMLCanvasElement {
  const W = DOOR_BOARD_W
  const H = DOOR_BOARD_H
  return artCanvas(W, H + DOOR_BOARD_POST, (ctx) => {
  const rect = (colour: string, x: number, y: number, w: number, h: number): void => {
    ctx.fillStyle = colour
    ctx.fillRect(x, y, w, h)
  }
  for (const px of [16, W - 20]) {
    rect(P.post, px, H, 4, DOOR_BOARD_POST)
    rect(P.postLit, px, H, 1, DOOR_BOARD_POST)
  }
  rect(P.post, 0, 0, W, H)
  rect(P.postLit, 0, 0, W, 1)
  rect(P.face, 3, 3, W - 6, H - 6)
  rect(P.seam, 63, 3, 1, H - 6)
  rect(P.seam, 87, 3, 1, H - 6)
  const base = H - 6
  const door = (dx: number, open: boolean): void => {
    rect(palette.outline, dx, base - 27, 12, 27)
    rect(palette.brass, dx + 1, base - 26, 10, 26)
    if (open) rect(palette.glowCyan, dx + 3, base - 22, 6, 22)
    else for (let s = 0; s < 4; s++) rect(palette.brassDark, dx + 3, base - 20 + s * 5, 6, 1)
  }
  const arrow = (ax: number, ay: number, w: number): void => {
    rect(P.arrow, ax, ay, w, 2)
    for (let i = 0; i < 3; i++) rect(P.arrow, ax + w + i, ay - 2 + i, 1, 6 - i * 2)
  }
  const stand = (img: HTMLCanvasElement, cx: number, foot: number): void => ctx.drawImage(img, cx - Math.round(img.width / 2), foot - img.height)
  // The key goes down, and the ghost stands by the door.
  const keyW = Math.max(15, textWidth(key) + 6)
  const ky = 6 + (pressed ? 2 : 0)
  rect('#4A5878', 5, ky, keyW, 15)
  rect('#FFFFFF', 6, ky + 1, keyW - 2, 11)
  rect(P.keySide, 6, ky + 12, keyW - 2, 2)
  let gx = 5 + Math.floor((keyW - textWidth(key)) / 2)
  for (const ch of key) {
    ctx.drawImage(art.glyph(ch), gx, ky + 3)
    gx += GLYPH_W + GLYPH_GAP
  }
  stand(art.platform, 33, base)
  stand(art.ghost, 33, base - 4)
  door(50, false)
  // The switch, far off, and Pip on it.
  ctx.drawImage(frame('clock-switch-lit', 0, 1), 68, base - 16)
  stand(art.ride, 76, base - 14)
  // Back on the ghost, and through.
  stand(art.platform, 105, base)
  stand(art.ride, 105, base - 4)
  arrow(114, base - 14, 5)
  door(124, true)
  })
}

// ---------------------------------------------------------------------------------------------------
// The room
// ---------------------------------------------------------------------------------------------------

/** Frames one step of a claimed flag's wave lasts, and the px of its foot, which every length of pole keeps. */
const FLAG_WAVE_F = 8
const FLAG_FOOT = 6

/** What one room's kit asks for. One for each painter. */
export class RoomArt {
  private readonly kit: PrismKit
  private readonly palette: Palette
  private readonly frame: FrameLookup
  private baked = false
  private shafts: readonly BakedShaft[] = []
  private clock: BakedClock | null = null
  private gemGlow: HTMLCanvasElement | null = null
  private airs: readonly BakedAir[] = []
  private plateGlow: HTMLCanvasElement | null = null
  /** When each slime last left the air, and each plate and gate last changed. */
  private readonly changes = new Changes()
  /** What only 3-4's room has. */
  private readonly cathedral: CathedralPainter | null
  /** The wires to weight gates, worked out on first sight. */
  private readonly wires = new WeakMap<Door, WirePath | null>()
  private readonly slabs = new Map<number, HTMLCanvasElement>()
  /** The door board with its key up and down, for the key it was painted with. */
  private readonly boards: { key: string; up: HTMLCanvasElement | null; down: HTMLCanvasElement | null } = { key: '', up: null, down: null }
  /** The view of the frame being drawn. Refilled, never replaced. */
  private readonly view: View = { x: 0, y: 0, w: 0, h: 0 }

  private readonly cave: KeeperCave | null

  constructor(kit: PrismKit, palette: Palette, frame: FrameLookup) {
    this.kit = kit
    this.palette = palette
    this.frame = frame
    this.cave = kit.keeperCave === true ? new KeeperCave(palette) : null
    this.cathedral = kit.cathedral === undefined ? null : new CathedralPainter(kit.cathedral, palette, this.changes)
  }

  look(x: number, y: number, w: number, h: number): void {
    this.view.x = x
    this.view.y = y
    this.view.w = w
    this.view.h = h
  }

  /** The big pictures, painted with the level itself on its first frame: painted on sight, they cost a frame of the run. */
  private bake(map: TileMap): void {
    this.baked = true
    this.shafts = (this.kit.shafts ?? []).map(bakeShaft)
    this.airs = [...(this.kit.airs ?? []).map(bakeAir), ...(this.kit.ghostSpots ?? []).map(bakeSpot)]
    this.cathedral?.bake()
    this.cave?.bake()
    if (this.kit.greatClock !== undefined) this.clock = bakeClock(this.kit.greatClock, map)
    if (this.kit.weightGates === true) this.plateGlow = paintGlow(PRISM_PAINT.cyanLit, PRISM_PAINT.cyan, PLATE_GLOW_R)
    if (this.kit.gemCoins === true) this.gemGlow = paintGlow(PRISM_PAINT.amberLit, PRISM_PAINT.amber, GEM_GLOW_R)
  }

  /** What stands behind the rock: the holes and the great clock. */
  drawBehind(ctx: Ctx, state: WorldState, still: boolean): void {
    if (!this.baked) this.bake(state.map)
    if (this.kit.weightGates === true) {
      // Asked on every frame, on screen or not: what changed out of sight is not news when it comes into view.
      for (const door of state.switches.doors) this.changes.since(door, door.open, state.frames)
    }
    this.cathedral?.drawBehind(ctx, this.view, state, still)
    this.cave?.draw(ctx, state.keeperLook, state.frames, still)
    for (const a of this.airs) if (onScreen(this.view, a.x, a.y, a.w, a.h)) ctx.drawImage(a.art, a.x, a.y)
    for (const s of this.shafts) {
      if (!onScreen(this.view, s.x, s.y, s.w, s.h)) continue
      ctx.drawImage(s.art, s.x, s.y)
      if (!still) drawShaftMotes(ctx, s, state.frames)
    }
    if (this.kit.greatClock !== undefined && this.clock !== null) this.drawGreatClock(ctx, state, still, this.kit.greatClock, this.clock)
  }

  private drawGreatClock(ctx: Ctx, state: WorldState, still: boolean, spec: GreatClock, c: BakedClock): void {
    const cx = spec.col * TILE
    const cy = spec.row * TILE
    const reach = 2 * spec.reach
    if (!onScreen(this.view, cx - reach, cy - reach, 2 * reach, 2 * reach)) return
    let left = 0
    for (const door of state.timedDoors ?? []) if (door.x === spec.door * TILE) left = doorTimeLeft(door, state.frames)
    if (left > 0) {
      ctx.globalAlpha = 0.75
      ctx.drawImage(c.glow, c.cx - reach, c.cy - reach)
    }
    // Asleep it is a shape in the cavern's own dark: whatever stood out here was taken for a machine to ride.
    ctx.globalAlpha = left > 0 ? 1 : ASLEEP_ALPHA
    // The two chains it hangs from.
    for (const { x, top } of c.chains) {
      for (let y = top; y < c.cy - spec.reach * CHAIN_AT; y += 6) {
        ctx.fillStyle = left > 0 ? PRISM_PAINT.chain : PRISM_PAINT.rockFar
        ctx.fillRect(x, y, 2, 4)
        ctx.fillStyle = left > 0 ? PRISM_PAINT.chainLit : PRISM_PAINT.rockFar
        ctx.fillRect(x - 1, y + 3, 4, 2)
      }
    }
    ctx.drawImage(left > 0 ? c.awake : c.asleep, c.cx - spec.reach, c.cy - spec.reach)
    ctx.globalAlpha = 1
    if (left <= 0) return
    // Its crystals burn, and go out one by one round the dial.
    const lit = blinkOff(left, still) ? 0 : Math.ceil((left * GREAT_PETALS) / SWITCH_TIMED_DOOR_OPEN_F)
    for (let i = GREAT_PETALS - lit; i < GREAT_PETALS; i++) {
      const p = c.petals[i]
      ctx.drawImage(p.art, c.cx + p.x, c.cy + p.y)
    }
    // The hand goes once round.
    const turn = (1 - left / SWITCH_TIMED_DOOR_OPEN_F) * Math.PI * 2
    ctx.fillStyle = PRISM_PAINT.gill
    for (let r = 2; r < spec.reach * 0.8; r += 2) {
      const size = r < spec.reach * 0.3 ? 3 : 2
      ctx.fillRect(Math.round(c.cx + Math.sin(turn) * r) - 1, Math.round(c.cy - Math.cos(turn) * r) - 1, size, size)
    }
  }

  /** The way of a gate's wire: the room's own, or straight down from a plate right over it. Null: this one has none. */
  private wireOf(door: Door, sw: EchoSwitch): WirePath | null {
    let path = this.wires.get(door)
    if (path === undefined) {
      const own = this.kit.plateWires?.find((w) => w.door.col * TILE === door.x && (w.door.row + 1) * TILE === door.y + door.h)
      const under = door.x + door.w / 2 >= sw.x && door.x + door.w / 2 <= sw.x + sw.w && door.y >= sw.y + sw.h
      path = own !== undefined ? wirePath(own.points) : under ? straightDown(door, sw) : null
      this.wires.set(door, path)
    }
    return path
  }

  /** Plates that lie on the floor and the wires from them; false when this room keeps the plain ones. */
  drawPlates(ctx: Ctx, state: WorldState, still: boolean): boolean {
    for (const spot of this.kit.ghostSpots ?? []) drawSpotFloor(ctx, this.view, spot)
    if (this.kit.weightGates !== true) return false
    for (const door of state.switches.doors) {
      const sw = gateSwitch(state, door)
      const path = sw === null ? null : this.wireOf(door, sw)
      if (sw === null || path === null) continue
      const on = weighedDown(sw, state)
      drawWeightWire(ctx, this.view, path, on, this.changes.since(path, on, state.frames), still, this.palette)
    }
    for (const sw of state.switches.switches) {
      const on = weighedDown(sw, state)
      const since = this.changes.since(sw, on, state.frames)
      if (sw.plate === true && onScreen(this.view, sw.x - 40, sw.y - 40, sw.w + 80, sw.h + 44)) drawWeightPlate(ctx, sw, on, since, still, this.palette, this.plateGlow)
    }
    return true
  }

  /** An enemy in the room's own look; false when it keeps the shared one. */
  drawEnemy(ctx: Ctx, enemy: Enemy, state: WorldState, still: boolean): boolean {
    if (enemy.kind === 'mirror-slime' && this.kit.liveSlimes === true) {
      const leaping = enemy.slimeState === 'leap'
      const since = this.changes.since(enemy, leaping, state.frames)
      // One that a death took out of the air is new at home, and has not leapt anywhere: it did not land there.
      const leapt = enemy.slimeFromX !== enemy.slimeTargetX || enemy.slimeFromY !== enemy.slimeTargetY
      drawSlime(ctx, this.view, enemy, state, leaping || !leapt ? Infinity : since, this.frame, still, this.palette)
      return true
    }
    if (enemy.kind === 'chaser-bot' && this.kit.guards === true) {
      drawGuard(ctx, this.view, enemy, state, this.frame, still, this.palette)
      return true
    }
    return false
  }

  /** The doors' wires; false when this room keeps the plain ones. A boss's own clock (the Keeper's round 3) draws here too. */
  drawWires(ctx: Ctx, state: WorldState, still: boolean): boolean {
    if (state.keeperClock !== undefined) {
      drawKeeperClock(ctx, this.view, state.keeperClock, state.frames, still, this.palette)
      return true
    }
    if (this.kit.clockDoors !== true) return false
    // The portal stands behind the wire that runs to its door.
    if (this.cathedral !== null) for (const door of state.timedDoors ?? []) this.cathedral.drawPortal(ctx, this.view, door, state)
    drawClockWires(ctx, this.view, state, still, this.palette)
    return true
  }

  /** One prop tile standing on `floor` in the room's own look; false when the room has none for it. */
  drawProp(ctx: Ctx, ch: string, x: number, floor: number, state: WorldState, still: boolean): boolean {
    const { kit, palette, view } = this
    if (kit.clockDoors === true && ch === SWITCH_TIMED_DOOR) {
      if (!onScreen(view, x - 16, floor - 48, 48, 48)) return true
      for (const door of state.timedDoors ?? []) {
        if (door.x !== x || door.y + door.h !== floor) continue
        const follow = kit.cathedral === undefined ? 0 : shutterFollow(pastDoor(kit.cathedral.sunDoor, state.player.x))
        drawClockDoor(ctx, door, this.frame, state.frames, still, palette, follow, kit.cathedral === undefined ? palette.glowCyan : PRISM_PAINT.amberLit)
        this.cathedral?.drawBeam(ctx, view, door, state.frames, follow, blinkOff(doorTimeLeft(door, state.frames), still))
      }
      return true
    }
    if (kit.clockDoors === true && ch === ECHO_SWITCH) {
      if (!onScreen(view, x - 8, floor - 24, 32, 32)) return true
      for (const sw of state.switches.switches) {
        if (sw.x !== x || sw.y + sw.h !== floor) continue
        const door = doorOf(state, sw)
        drawClockSwitch(ctx, sw, door === undefined ? 0 : doorTimeLeft(door, state.frames), this.frame, state.frames, still, palette)
      }
      return true
    }
    if (this.cathedral !== null && (ch === PISTON || ch === PISTON_PHASE_2)) {
      for (const prop of state.props.props) {
        if (prop.kind !== 'piston' || prop.x !== x || prop.y + prop.h !== floor) continue
        if (onScreen(view, x - 8, floor - 90, 48, 110)) drawOpenLift(ctx, prop, state.map, state.frames, still, palette)
      }
      return true
    }
    if (kit.weightGates === true && ch === DOOR) {
      for (const door of state.switches.doors) {
        if (door.x !== x || door.y + door.h !== floor) continue
        const since = this.changes.since(door, door.open, state.frames)
        if (onScreen(view, x - 48, floor - 48, 112, 52)) drawWeightGate(ctx, door, since, this.frame, still, palette)
      }
      return true
    }
    if (kit.gemCoins === true && ch === RELIC_COIN) {
      if (!onScreen(view, x - 8, floor - 24, 32, 32)) return true
      for (const coin of state.relicCoins?.coins ?? []) if (coin.x === x && coin.y === floor - TILE && coin.collected) return true
      this.drawGem(ctx, x + TILE / 2, floor - TILE / 2, still ? 0 : state.frames)
      return true
    }
    if (ch === CHECKPOINT || ch === CHECKPOINT_AT_HEIGHT) {
      const claimed = state.checkpointClaimed && x <= state.respawnX
      // The flag that makes Pip big is the same cave flag with the ? block's mushroom baked in
      // place of the pole knob (11 px taller at the top; the cloth below is unchanged).
      const superFlag = isSuperFlag(state, x, floor - TILE)
      const name = superFlag ? (claimed ? 'cave-flag-super-claimed' : 'cave-flag-super-open') : claimed ? 'cave-flag-claimed' : 'cave-flag-open'
      const img = this.frame(name, claimed && !still ? Math.floor(state.frames / FLAG_WAVE_F) : 0, 1)
      const plainH = superFlag ? img.height - 11 : img.height
      const tall = kit.flagPx ?? plainH
      // A short flag (flagPx) keeps the mushroom within the same height, so the air over it stays;
      // a ceiling right over the pole top shortens the pole under it too.
      let total = superFlag ? (kit.flagPx ?? tall + 11) : tall
      if (superFlag) {
        const ceiling = flagCeilingBottom(state.map, x, floor - total)
        if (ceiling !== null) total = Math.min(total, floor - ceiling)
      }
      if (!onScreen(view, x, floor - total, img.width, total)) return true
      // Knob, cloth and foot as they are, and as much of the pole between them as the flag is tall.
      ctx.drawImage(img, 0, 0, img.width, total - FLAG_FOOT, x, floor - total, img.width, total - FLAG_FOOT)
      ctx.drawImage(img, 0, img.height - FLAG_FOOT, img.width, FLAG_FOOT, x, floor - FLAG_FOOT, img.width, FLAG_FOOT)
      return true
    }
    return false
  }

  private drawGem(ctx: Ctx, cx: number, cy: number, frames: number): void {
    const y = cy + Math.round(Math.sin(frames / 18) * 1.5)
    ctx.globalAlpha = 0.5 + 0.1 * Math.sin(frames / 30)
    if (this.gemGlow !== null) ctx.drawImage(this.gemGlow, cx - GEM_GLOW_R, y - GEM_GLOW_R)
    ctx.globalAlpha = 1
    const gem = this.frame('relic-gem', 0, 1)
    ctx.drawImage(gem, cx - gem.width / 2, y - gem.height / 2)
    // A glint crosses it every second and a half.
    const glint = (frames % 90) - 5
    if (glint < -5 || glint > 5) return
    ctx.fillStyle = this.palette.white
    ctx.fillRect(cx + glint, y - 5 + Math.abs(glint), 1, 10 - 2 * Math.abs(glint))
  }

  /** The door board at a sign, its key going down once a second. */
  drawBoard(ctx: Ctx, cellX: number, floor: number, art: BoardArt, key: string, pressed: boolean, paint: BoardPaint): void {
    const { boards } = this
    if (boards.key !== key) {
      boards.key = key
      boards.up = boards.down = null
    }
    const x = Math.round(cellX + TILE / 2 - DOOR_BOARD_W / 2)
    const y = floor - DOOR_BOARD_POST - DOOR_BOARD_H
    if (!onScreen(this.view, x, y, DOOR_BOARD_W, floor - y)) return
    const at = pressed ? 'down' : 'up'
    ctx.drawImage((boards[at] ??= paintDoorBoard(art, this.frame, key, pressed, paint, this.palette)), x, y)
  }

  /** The sweeping slabs; false when this room keeps the plain bars. */
  drawWalls(ctx: Ctx, state: WorldState, still: boolean): boolean {
    if (this.kit.slabWalls !== true) return false
    for (const wall of state.walls ?? []) {
      let slab = this.slabs.get(wall.h)
      if (slab === undefined) this.slabs.set(wall.h, (slab = paintSlab(wall, this.palette)))
      drawSlab(ctx, this.view, wall, tunnelTop(state.map, wall), slab, this.frame, state.frames, still, this.palette)
    }
    this.cathedral?.drawPassed(ctx, this.view, state, still)
    return true
  }

  /** What shows over the props and under the enemies: a diving bat's trail and blow, and the window the two bats hang in. */
  drawUnderEnemies(ctx: Ctx, state: WorldState, still: boolean): void {
    if (this.cathedral === null) return
    for (const enemy of state.enemies) drawBatFlight(ctx, this.view, enemy, this.frame, still, this.palette)
    this.cathedral.drawBats(ctx, this.view, state, this.frame, still)
  }

  /** What an enemy leaves on the rock it flies into. */
  drawCrash(ctx: Ctx, enemy: Enemy, state: WorldState, still: boolean): void {
    if (this.kit.batCrash !== true || !onScreen(this.view, enemy.x - 60, enemy.y - 60, 136, 136)) return
    drawCrash(ctx, enemy, state.map, this.kit, still, this.palette)
  }
}
