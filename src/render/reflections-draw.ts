// What a Prism Hollow room can ask for besides, first of all level 3-3's: Mirror-Slimes with a face, a guard with an
// eye, and gates that a weight on a plate holds open. Every piece is drawn only when the room's own kit names it
// (`PrismKit`); `RoomArt` in `closing-draw.ts` calls them.
//
// Nothing here is read back by a rule. What ages is read off the simulation: the slime's own timer, and for a
// landing, a plate or a gate the run's frame on which it was seen to change (`Changes`).
import { MIRROR_SLIME_ANNOUNCE_F, MIRROR_SLIME_ARC_PX, MIRROR_SLIME_LEAP_F, MIRROR_SLIME_REFORM_F, chaserTarget, type Enemy } from '../game/enemies.ts'
import { switchOf, switchPressed, type Door, type EchoSwitch } from '../game/switches.ts'
import type { ChainRun, GhostSpot, PrismAir } from '../levels/art-kit.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { isOneWay, isSolid, tileAt, type TileMap } from '../physics/tilemap.ts'
import {
  GATE_JAMB_W,
  GATE_LEAF_W,
  GATE_LINTEL_H,
  GUARD_EYE,
  GUARD_H,
  GUARD_STEPS,
  GUARD_W,
  SLIME_H,
  SLIME_SHAPES,
  SLIME_W,
  slimeEyes,
  type Eye,
  type SlimePose,
} from './art/reflections.ts'
import { PRISM_PAINT, PRISM_TERRAIN, type Palette } from './art/palette.ts'
import { fade } from './prism-scene.ts'
import type { FrameLookup, WorldState } from './world.ts'

type Ctx = CanvasRenderingContext2D
interface Rect {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}
const seen = (v: Rect, x: number, y: number, w: number, h: number): boolean => x < v.x + v.w && x + w > v.x && y < v.y + v.h && y + h > v.y

/** Longer ago than anything here lasts. */
const LONG_AGO = 1e6

/**
 * When something was last seen to change, in the run's own frames, so that a pause holds what follows from it. It
 * is forgotten when the frames go back: a new run has seen nothing yet.
 */
export class Changes {
  private readonly at = new WeakMap<object, { on: boolean; from: number; seenAt: number }>()

  /** Frames since `on` last changed for `thing`. Ask once a frame, on screen or not. */
  since(thing: object, on: boolean, frames: number): number {
    const entry = this.at.get(thing)
    if (entry === undefined) {
      this.at.set(thing, { on, from: -LONG_AGO, seenAt: frames })
      return LONG_AGO
    }
    if (frames < entry.seenAt) entry.from = -LONG_AGO
    else if (entry.on !== on) entry.from = frames
    entry.on = on
    entry.seenAt = frames
    return frames - entry.from
  }
}

// ---------------------------------------------------------------------------------------------------
// The slime
// ---------------------------------------------------------------------------------------------------

/** One breath, in frames a pose, and when it blinks. */
const BREATH: readonly number[] = [0, 1, 2, 1]
const BREATH_F = 14
const BLINK_EVERY_F = 170
const BLINK_F = 7
/** The splash of a landing, and the last stretch of a flat slime, in which it swells to rise again. */
export const SPLASH_F = 16
export const SWELL_F = 60

/** Where a leaping slime's middle is `timer` frames into its leap: the rule's own curve. */
export function leapAt(e: Enemy, timer: number): readonly [x: number, y: number] {
  const t = Math.max(0, Math.min(1, timer / MIRROR_SLIME_LEAP_F))
  return [
    e.slimeFromX + (e.slimeTargetX - e.slimeFromX) * t + e.w / 2,
    e.slimeFromY + (e.slimeTargetY - e.slimeFromY) * t - 4 * MIRROR_SLIME_ARC_PX * t * (1 - t) + e.h / 2,
  ]
}
const inRock = (map: TileMap, x: number, y: number): boolean => isSolid(tileAt(map, Math.floor(x / TILE), Math.floor(y / TILE)))

/** The pupils of two eyes that look from (fx, fy) at (tx, ty). */
function pupils(ctx: Ctx, eyes: readonly [Eye, Eye], ox: number, oy: number, fx: number, fy: number, tx: number, ty: number, ink: string): void {
  const far = Math.hypot(tx - fx, ty - fy) || 1
  ctx.fillStyle = ink
  for (let i = 0; i < 2; i++) {
    const eye = eyes[i]
    const size = eye.h < 4 ? 2 : 3
    const x = eye.x + (eye.w - size) / 2 + ((tx - fx) / far) * ((eye.w - size) / 2)
    const y = eye.y + (eye.h - size) / 2 + ((ty - fy) / far) * ((eye.h - size) / 2)
    ctx.fillRect(ox + Math.round(x), oy + Math.round(y), size, size)
  }
}

/** The way a slime is about to take, as beads of light, brighter where it is by now: through the rock and the air alike. */
function drawLeapWay(ctx: Ctx, e: Enemy, from: number, alpha: number): void {
  ctx.fillStyle = PRISM_PAINT.roseLit
  for (let k = 2; k < MIRROR_SLIME_LEAP_F; k += 3) {
    if (k < from) continue
    const [x, y] = leapAt(e, k)
    ctx.globalAlpha = alpha
    ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 2)
  }
  ctx.globalAlpha = 1
}

/** Its image on the spot it will land on, and a ring that closes round it. */
function drawLanding(ctx: Ctx, e: Enemy, share: number, frames: number, frame: FrameLookup, still: boolean): void {
  const cx = e.slimeTargetX + e.w / 2
  const floor = e.slimeTargetY + e.h
  const x = Math.round(cx - SLIME_W / 2)
  const y = Math.round(floor) - SLIME_H
  ctx.globalAlpha = (0.3 + 0.5 * share) * (!still && frames % 6 < 2 ? 0.75 : 1)
  ctx.drawImage(frame('live-slime-image', 0, 1), x, y)
  ctx.globalAlpha = 0.5 + 0.5 * share
  ctx.fillStyle = PRISM_PAINT.roseLit
  // Two marks on the ground that come together under it.
  const out = Math.round(12 + 14 * (1 - share))
  for (let side = -1; side <= 1; side += 2) {
    ctx.fillRect(Math.round(cx) + side * out - 3, Math.round(floor) - 2, 6, 2)
    ctx.fillRect(Math.round(cx) + side * out + (side < 0 ? -3 : 1), Math.round(floor) - 6, 2, 4)
  }
  ctx.globalAlpha = 1
}

/** Which picture a slime wears, and its frame in it. */
export function slimePose(e: Enemy, frames: number, landedF: number, still: boolean): readonly [SlimePose, number] {
  switch (e.slimeState) {
    case 'announce':
      return ['crouch', still ? 0 : Math.floor(e.slimeTimer / 4) % 2]
    case 'leap':
      return ['leap', 0]
    case 'squashed': {
      const left = MIRROR_SLIME_REFORM_F - e.slimeTimer
      if (left > SWELL_F) return ['flat', 0]
      // It heaves itself up: a little, back again, then for good.
      return left > SWELL_F * 0.7 || (left > SWELL_F * 0.45 && left <= SWELL_F * 0.6) ? ['swell', 0] : left > SWELL_F * 0.6 ? ['flat', 0] : ['swell', 1]
    }
    default: {
      if (landedF < SPLASH_F / 2) return ['land', 0]
      if (still) return ['rest', 1]
      // Each breathes at its own time, so two side by side are two.
      const own = frames + Math.round(e.baseX)
      if (own % BLINK_EVERY_F < BLINK_F) return ['blink', 0]
      return ['rest', BREATH[Math.floor(own / BREATH_F) % BREATH.length]]
    }
  }
}

export function drawSlime(ctx: Ctx, view: Rect, e: Enemy, state: WorldState, landedF: number, frame: FrameLookup, still: boolean, palette: Palette): void {
  const { frames, map, player } = state
  const cx = e.x + e.w / 2
  const cy = e.y + e.h / 2
  const leaping = e.slimeState === 'leap'
  if (e.slimeState === 'announce' || leaping) {
    const share = leaping ? 1 : e.slimeTimer / MIRROR_SLIME_ANNOUNCE_F
    // Before the leap its start is not set yet: it is where it sits.
    if (!leaping) {
      WAY.w = e.w
      WAY.h = e.h
      WAY.slimeFromX = e.x
      WAY.slimeFromY = e.y
      WAY.slimeTargetX = e.slimeTargetX
      WAY.slimeTargetY = e.slimeTargetY
      drawLeapWay(ctx, WAY as Enemy, 0, 0.25 + 0.55 * share)
    } else drawLeapWay(ctx, e, e.slimeTimer, 0.8)
    if (seen(view, e.slimeTargetX - 30, e.slimeTargetY - 10, e.w + 60, e.h + 20)) drawLanding(ctx, e, share, frames, frame, still)
  }
  const flat = e.slimeState === 'squashed'
  const left = MIRROR_SLIME_REFORM_F - e.slimeTimer
  // It rises again at home, wherever it was stomped: its image is there first.
  if (flat && left <= SWELL_F && Math.hypot(e.baseX - e.x, e.baseY - e.y) > TILE) {
    HOME.w = e.w
    HOME.h = e.h
    HOME.slimeTargetX = e.baseX
    HOME.slimeTargetY = e.baseY
    drawLanding(ctx, HOME as Enemy, 1 - left / SWELL_F, frames, frame, still)
  }
  if (!seen(view, e.x - 20, e.y - 20, e.w + 40, e.h + 40)) return
  const [pose, at] = slimePose(e, frames, landedF, still)
  const img = frame(`live-slime-${pose}`, at, 1)
  const shake = !still && (e.slimeState === 'announce' || (flat && left <= SWELL_F)) ? (frames % 4 < 2 ? 1 : 0) : 0
  const x = Math.round(cx - SLIME_W / 2) + shake
  const y = Math.round(e.y + e.h) - SLIME_H
  if (leaping && inRock(map, cx, cy)) {
    // In the rock it is a gleam in the stone, not a body: it goes through as light goes through crystal.
    for (let i = 3; i >= 0; i--) {
      const [gx, gy] = leapAt(e, e.slimeTimer - i * 2)
      ctx.globalAlpha = i === 0 ? 0.85 : 0.4 - i * 0.1
      ctx.drawImage(frame('live-slime-image', 0, 1), Math.round(gx - SLIME_W / 2), Math.round(gy + e.h / 2) - SLIME_H)
    }
    ctx.globalAlpha = 1
  } else {
    ctx.drawImage(img, x, y)
    const shape = SLIME_SHAPES[pose][at]
    if (shape.eyes !== 'shut') {
      // At rest it watches Pip; about to leap, the spot it is going to.
      const aims = e.slimeState === 'announce' || leaping
      const tx = aims ? e.slimeTargetX + e.w / 2 : player.x + PLAYER_W / 2
      const ty = aims ? e.slimeTargetY + e.h / 2 : player.y + player.h / 2
      pupils(ctx, slimeEyes(shape), x, y, cx, cy, tx, ty, palette.outline)
    }
  }
  if (still) return
  if (leaping) {
    // Where it went into the rock or came out of it, the stone flashes and sheds a few chips.
    for (let k = 1; k <= 8; k++) {
      const [ax, ay] = leapAt(e, e.slimeTimer - k)
      const [bx, by] = leapAt(e, e.slimeTimer - k + 1)
      if (e.slimeTimer - k < 0 || inRock(map, ax, ay) === inRock(map, bx, by)) continue
      ctx.globalAlpha = 1 - k / 9
      ctx.fillStyle = palette.white
      ctx.fillRect(Math.round(bx) - 6 - k, Math.round(by) - 1, 12 + 2 * k, 2)
      ctx.fillRect(Math.round(bx) - 1, Math.round(by) - 6 - k, 2, 12 + 2 * k)
      ctx.fillStyle = PRISM_TERRAIN.lip
      for (let i = 0; i < 4; i++) ctx.fillRect(Math.round(bx + (i - 1.5) * k * 1.6), Math.round(by - 4 + k * k * 0.18 + (i % 2) * 5), 2, 2)
    }
    ctx.globalAlpha = 1
  }
  if (landedF < SPLASH_F && !flat && !leaping) {
    const t = landedF / SPLASH_F
    ctx.globalAlpha = 1 - t
    ctx.fillStyle = palette.rose
    for (let i = 0; i < 6; i++) {
      const out = (i - 2.5) * (5 + 14 * t)
      ctx.fillRect(Math.round(cx + out) - 1, Math.round(e.y + e.h - 3 - Math.sin(t * Math.PI) * (6 + (i % 3) * 5)), 3, 3)
    }
    ctx.globalAlpha = 1
  }
  if (flat) {
    // Bubbles come up out of it all the time, more and faster towards the end: it is not done.
    ctx.fillStyle = palette.roseLight
    const count = left <= SWELL_F ? 5 : 2
    for (let i = 0; i < count; i++) {
      const t = ((e.slimeTimer + i * 17) % 34) / 34
      ctx.globalAlpha = 0.9 * (1 - t)
      ctx.fillRect(Math.round(cx - 8 + ((i * 7) % 17)), Math.round(e.y + e.h - 5 - t * 12), 2, 2)
    }
    ctx.globalAlpha = 1
  }
}
/** Scratch slimes for the way of a leap that has not begun and for the image at home. Refilled, never kept. */
const WAY = { w: 0, h: 0, slimeFromX: 0, slimeFromY: 0, slimeTargetX: 0, slimeTargetY: 0 }
const HOME = { w: 0, h: 0, slimeFromX: 0, slimeFromY: 0, slimeTargetX: 0, slimeTargetY: 0 }

// ---------------------------------------------------------------------------------------------------
// The guard
// ---------------------------------------------------------------------------------------------------

/** How long it takes to look along its lane and back, and how far off a thing is that turns its eye all the way. */
const SWEEP_F = 200
const SIDEWAYS_PX = 24
/** How far its iris can leave the middle of the glass. */
const IRIS_PX = 1.9
/** How thick a slab is, lip and all. */
export const SLAB_PX = 4

/** The ends of the lane a guard walks: as far as there is floor or slab under it and no rock before it. */
export function laneOf(map: TileMap, e: Enemy): readonly [from: number, to: number] {
  const row = Math.floor((e.y + e.h - 1) / TILE)
  const floor = (col: number): boolean => !isSolid(tileAt(map, col, row)) && (isSolid(tileAt(map, col, row + 1)) || isOneWay(tileAt(map, col, row + 1)))
  const col = Math.floor((e.x + e.w / 2) / TILE)
  let from = col
  let to = col
  while (floor(from - 1)) from -= 1
  while (floor(to + 1)) to += 1
  return [from * TILE, (to + 1) * TILE]
}

/**
 * The slabs under a guard let Pip up, but not past it: he is hurt as soon as his head is over them. So they glow red
 * from lip to underside, exactly as wide as the box that hurts him, held by its two claws. Rock keeps him out by
 * itself and stays as it is.
 */
function drawGrip(ctx: Ctx, map: TileMap, e: Enemy, palette: Palette): void {
  const feet = e.y + e.h
  if (feet % TILE !== 0) return
  const row = feet / TILE
  const left = Math.round(e.x)
  const right = Math.round(e.x + e.w)
  for (let col = Math.floor(left / TILE); col * TILE < right; col++) {
    if (!isOneWay(tileAt(map, col, row))) continue
    const from = Math.max(left, col * TILE)
    const to = Math.min(right, (col + 1) * TILE)
    ctx.fillStyle = palette.refuse
    ctx.fillRect(from, feet, to - from, SLAB_PX)
    ctx.fillStyle = palette.roseLight
    ctx.fillRect(from, feet + SLAB_PX - 1, to - from, 1)
    ctx.fillStyle = palette.outline
    if (from === left) ctx.fillRect(left, feet, 2, SLAB_PX)
    if (to === right) ctx.fillRect(right - 2, feet, 2, SLAB_PX)
  }
}

export function drawGuard(ctx: Ctx, view: Rect, e: Enemy, state: WorldState, frame: FrameLookup, still: boolean, palette: Palette): void {
  if (!seen(view, e.x - 60, e.y - 40, e.w + 120, e.h + 130)) return
  const { player, echoes, frames } = state
  const x = Math.round(e.x + e.w / 2 - GUARD_W / 2)
  const y = Math.round(e.y + e.h) - GUARD_H
  BODY.x = player.x
  BODY.y = player.y
  BODY.w = PLAYER_W
  BODY.h = player.h
  // Whom it follows, by the rule's own choice.
  const prey = chaserTarget(e, BODY, echoes)
  const ghost = prey !== null && prey !== BODY
  const ex = x + GUARD_EYE.x + 0.5
  const ey = y + GUARD_EYE.y + 0.5
  // With nobody near it is awake all the same: the same red, but dim, and it looks up and down its lane.
  const ink = ghost ? palette.glowCyan : palette.refuse
  let tx = ex
  let ty = ey
  if (prey === null) {
    const [from, to] = laneOf(state.map, e)
    tx = still ? (ex - from > to - ex ? from : to) : from + (to - from) * (0.5 + 0.5 * Math.sin((frames / SWEEP_F) * 2 * Math.PI))
  } else {
    tx = prey.x + prey.w / 2
    ty = ghost ? prey.y - 8 : prey.y + prey.h / 2
  }
  const far = Math.hypot(tx - ex, ty - ey) || 1
  if (prey !== null) {
    // Its look, as beads from its eye to whom it means: red for Pip, the ghost's own cyan for the ghost.
    ctx.fillStyle = ink
    const run = still ? 0 : (frames >> 1) % 8
    for (let d = 14 + run; d < far - 10; d += 8) {
      ctx.globalAlpha = 0.65 * (1 - d / (far + 60))
      ctx.fillRect(Math.round(ex + ((tx - ex) / far) * d) - 1, Math.round(ey + ((ty - ey) / far) * d) - 1, 2, 2)
    }
    ctx.globalAlpha = 1
  }
  ctx.drawImage(frame('guard-roll', ((Math.round(e.x) % GUARD_STEPS) + GUARD_STEPS) % GUARD_STEPS, 1), x, y)
  drawGrip(ctx, state.map, e, palette)
  // The eye: its iris moves in the glass to where it looks. It is never shut.
  const turn = prey === null ? Math.min(1, far / SIDEWAYS_PX) : 1
  const ix = Math.round(ex + ((tx - ex) / far) * IRIS_PX * turn)
  const iy = Math.round(ey + ((ty - ey) / far) * IRIS_PX)
  if (prey !== null) {
    // Whoever it has seen, its whole glass is lit.
    ctx.fillStyle = ink
    ctx.globalAlpha = 0.4
    ctx.fillRect(x + 7, y + 5, 8, 8)
    ctx.globalAlpha = 1
  }
  ctx.fillStyle = ink
  ctx.globalAlpha = prey === null ? 0.6 : 1
  ctx.fillRect(ix - 2, iy - 3, 4, 6)
  ctx.fillRect(ix - 3, iy - 2, 6, 4)
  ctx.globalAlpha = 1
  ctx.fillStyle = palette.outline
  ctx.fillRect(ix - 1, iy - 1, 2, 2)
  ctx.fillStyle = palette.white
  ctx.fillRect(ix - 2, iy - 2, 1, 1)
}
/** Pip's box for the rule that is asked. Refilled, never kept. */
const BODY = { x: 0, y: 0, w: 0, h: 0 }

// ---------------------------------------------------------------------------------------------------
// Plates, wires and gates
// ---------------------------------------------------------------------------------------------------

/**
 * How long the light runs from a plate to its gate. The rule opens the gate at once, so its leaves part at once, and
 * are out of the way when the light arrives: then the doorway lights up, flashes and sends out its rays.
 */
export const RUN_F = 10
/** How long the gate flashes then, how long its rays and the plate's last, and the dust of a gate that shuts. */
const GATE_FLASH_F = 12
export const PULSE_F = 26
const GATE_DUST_F = 14
/** How high the slab of a plate stands over its floor, free and pressed. */
const PLATE_UP = 7
const PLATE_DOWN = 3
/** How far a pressed plate's light reaches. */
export const PLATE_GLOW_R = 30

/** True while something the rule counts lies on `sw`. */
function pressedNow(sw: EchoSwitch, state: WorldState): boolean {
  BODY.x = state.player.x
  BODY.y = state.player.y
  BODY.w = PLAYER_W
  BODY.h = state.player.h
  return switchPressed(sw, BODY, state.echoes, state.enemies)
}

export function drawWeightGate(ctx: Ctx, door: Door, sinceF: number, frame: FrameLookup, still: boolean, palette: Palette): void {
  const { x, y, w, h } = door
  const top = y + GATE_LINTEL_H
  const gap = w - 2 * GATE_JAMB_W
  /** Frames since the light got here; below 0 it is still on its way. */
  const litF = still ? Infinity : sinceF - RUN_F
  if (door.open && litF < 0) {
    // Never whole again, so that nobody takes an open gate for a shut one.
    const leaf = Math.ceil((GATE_LEAF_W - 1) * (-litF / RUN_F))
    const tall = h - GATE_LINTEL_H
    ctx.drawImage(frame('weight-gate-leaf', 0, 1), GATE_LEAF_W - leaf, 0, leaf, tall, x + GATE_JAMB_W, top, leaf, tall)
    ctx.drawImage(frame('weight-gate-leaf', 0, -1), 0, 0, leaf, tall, x + w - GATE_JAMB_W - leaf, top, leaf, tall)
  } else if (door.open) {
    ctx.fillStyle = palette.glowCyan
    ctx.globalAlpha = 0.5
    ctx.fillRect(x + GATE_JAMB_W, top, gap, h - GATE_LINTEL_H)
    if (litF < GATE_FLASH_F) {
      ctx.fillStyle = palette.white
      ctx.globalAlpha = 0.85 * (1 - litF / GATE_FLASH_F)
      ctx.fillRect(x + GATE_JAMB_W, top, gap, h - GATE_LINTEL_H)
    }
    ctx.globalAlpha = 1
  } else {
    ctx.drawImage(frame('weight-gate-leaf', 0, 1), x + GATE_JAMB_W, top)
    ctx.drawImage(frame('weight-gate-leaf', 0, -1), x + w - GATE_JAMB_W - GATE_LEAF_W, top)
    ctx.drawImage(frame('weight-gate-seal', 0, 1), x + 3, y + 22)
  }
  ctx.drawImage(frame('weight-gate-frame', 0, 1), x, y)
  if (door.open && litF >= 0) {
    // The window in the lintel shines for as long as the weight lies there: nothing runs out.
    ctx.fillStyle = palette.echoRim
    ctx.fillRect(x + 3, y + 4, 10, 3)
  } else if (!door.open && sinceF < GATE_DUST_F && !still) {
    const t = sinceF / GATE_DUST_F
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
  // The moment the light arrives, rays go out from it to both sides: that is seen from the far end of its room.
  if (door.open && litF >= 0 && litF < PULSE_F) {
    const t = litF / PULSE_F
    ctx.fillStyle = palette.glowCyan
    ctx.globalAlpha = 0.7 * (1 - t)
    for (let i = 0; i < 4; i++) {
      const reach = Math.round(10 + 34 * Math.sqrt(t)) - i * 3
      const ry = top + 4 + i * 9
      ctx.fillRect(x - reach, ry, reach - 2, 2)
      ctx.fillRect(x + w + 2, ry, reach - 2, 2)
    }
    ctx.globalAlpha = 1
  }
}

export function drawWeightPlate(ctx: Ctx, sw: EchoSwitch, pressed: boolean, sinceF: number, still: boolean, palette: Palette, glow: HTMLCanvasElement | null): void {
  const h = pressed ? PLATE_DOWN : PLATE_UP
  const floor = sw.y + sw.h
  const top = floor - h
  // A steel tread with a seam of light under it; pressed, it has sunk into its bed and the light is on.
  ctx.fillStyle = palette.outline
  ctx.fillRect(sw.x, top - 1, sw.w, h + 1)
  ctx.fillStyle = palette.steelPale
  ctx.fillRect(sw.x + 1, top, sw.w - 2, 1)
  ctx.fillStyle = palette.steelMid
  ctx.fillRect(sw.x + 1, top + 1, sw.w - 2, 1)
  ctx.fillStyle = pressed ? palette.echoRim : PRISM_PAINT.cyanDeep
  ctx.fillRect(sw.x + 2, top + 2, sw.w - 4, pressed ? 1 : 2)
  if (!pressed) {
    // Its two springs: it can be pushed down.
    ctx.fillStyle = palette.steel
    for (let i = 0; i < 2; i++) ctx.fillRect(sw.x + 4 + i * (sw.w - 11), top + 4, 3, 3)
    return
  }
  if (glow !== null) {
    // Its light, over every tile of it.
    ctx.globalAlpha = sw.w > TILE ? 0.45 : 0.8
    for (let x = sw.x + TILE / 2; x < sw.x + sw.w; x += TILE) ctx.drawImage(glow, x - PLATE_GLOW_R, floor - 4 - PLATE_GLOW_R)
    ctx.globalAlpha = 1
  }
  ctx.fillStyle = palette.glowCyan
  if (sinceF < PULSE_F && !still) {
    const t = sinceF / PULSE_F
    ctx.globalAlpha = 0.9 * (1 - t)
    const out = Math.round(6 + 26 * Math.sqrt(t))
    ctx.fillRect(sw.x - out, floor - 2, out, 2)
    ctx.fillRect(sw.x + sw.w, floor - 2, out, 2)
    ctx.fillRect(Math.round(sw.x + sw.w / 2) - 1, floor - 20 - Math.round(26 * t), 2, 14)
  }
  ctx.globalAlpha = 1
}

/** One straight run of a wire, cut to the view. */
function run(ctx: Ctx, view: Rect, ax: number, ay: number, bx: number, by: number, half: number, ink: string): void {
  const x = Math.max(Math.min(ax, bx) - half, view.x - 4)
  const y = Math.max(Math.min(ay, by) - half, view.y - 4)
  const r = Math.min(Math.max(ax, bx) + half, view.x + view.w + 4)
  const b = Math.min(Math.max(ay, by) + half, view.y + view.h + 4)
  if (r <= x || b <= y) return
  ctx.fillStyle = ink
  ctx.fillRect(x, y, r - x, b - y)
}

/** A wire's way in level px, ready made: from the plate to its gate. */
export interface WirePath {
  readonly xs: readonly number[]
  readonly ys: readonly number[]
  readonly long: number
}
export function wirePath(points: ChainRun['points']): WirePath {
  const xs = points.map(([col]) => Math.round(col * TILE))
  const ys = points.map(([, row]) => Math.round(row * TILE))
  let long = 0
  for (let i = 1; i < xs.length; i++) long += Math.abs(xs[i] - xs[i - 1]) + Math.abs(ys[i] - ys[i - 1])
  return { xs, ys, long }
}
/** The wire to a gate right under its plate. */
export function straightDown(door: Door, sw: EchoSwitch): WirePath {
  const x = door.x + door.w / 2
  return { xs: [x, x], ys: [sw.y + sw.h, door.y], long: Math.abs(door.y - sw.y - sw.h) }
}

/** The wire: dark steel in the rock, lit while the plate is held. As the plate goes down a light runs along it and leaves it lit. */
export function drawWeightWire(ctx: Ctx, view: Rect, path: WirePath, lit: boolean, sinceF: number, still: boolean, palette: Palette): void {
  const { xs, ys } = path
  for (let i = 1; i < xs.length; i++) run(ctx, view, xs[i - 1], ys[i - 1], xs[i], ys[i], 3, palette.outline)
  const running = lit && !still && sinceF < RUN_F
  for (let i = 1; i < xs.length; i++) run(ctx, view, xs[i - 1], ys[i - 1], xs[i], ys[i], 1, lit && !running ? palette.echoRim : palette.steel)
  if (!running) return
  let left = (sinceF / RUN_F) * path.long
  for (let i = 1; i < xs.length; i++) {
    const long = Math.abs(xs[i] - xs[i - 1]) + Math.abs(ys[i] - ys[i - 1])
    if (left > long) {
      run(ctx, view, xs[i - 1], ys[i - 1], xs[i], ys[i], 1, palette.echoRim)
      left -= long
      continue
    }
    const x = xs[i - 1] + Math.sign(xs[i] - xs[i - 1]) * left
    const y = ys[i - 1] + Math.sign(ys[i] - ys[i - 1]) * left
    run(ctx, view, xs[i - 1], ys[i - 1], x, y, 1, palette.echoRim)
    run(ctx, view, x, y, x, y, 6, palette.glowCyan)
    run(ctx, view, x, y, x, y, 3, palette.white)
    return
  }
}

/** The switch of a gate and whether it is held, by the simulation's own pairing and rule. */
export function gateSwitch(state: WorldState, door: Door): EchoSwitch | null {
  return switchOf(state.switches, door)
}
export { pressedNow as weighedDown }

// ---------------------------------------------------------------------------------------------------
// Light and dark in the air
// ---------------------------------------------------------------------------------------------------

/** The lamp's light over a spot for a ghost: a cone that ends in a sharp edge on both sides. */
export function bakeSpot(spot: GhostSpot): BakedAir {
  const canvas = document.createElement('canvas')
  const x = Math.round(spot.fromCol * TILE)
  const w = (canvas.width = Math.round(spot.toCol * TILE) - x)
  const h = (canvas.height = spot.rows * TILE)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('no 2d context')
  for (let y = 0; y < h; y++) {
    const inset = Math.round((w / 2) * 0.7 * (1 - y / h))
    ctx.fillStyle = PRISM_PAINT.amber
    ctx.globalAlpha = 0.16 + 0.34 * (y / h) ** 2
    ctx.fillRect(inset, y, w - 2 * inset, 1)
    ctx.globalAlpha = 0.3
    ctx.fillRect(inset, y, 1, 1)
    ctx.fillRect(w - inset - 1, y, 1, 1)
  }
  return { x, y: spot.floorRow * TILE - h, w, h, art: canvas }
}

/** The floor of such a spot: a lit edge with studs, as long as the stretch that is good. */
export function drawSpotFloor(ctx: Ctx, view: Rect, spot: GhostSpot): void {
  const x = Math.round(spot.fromCol * TILE)
  const w = Math.round(spot.toCol * TILE) - x
  const y = spot.floorRow * TILE
  if (!seen(view, x, y, w, 5)) return
  ctx.fillStyle = PRISM_PAINT.amber
  ctx.fillRect(x, y + 1, w, 4)
  ctx.fillStyle = PRISM_PAINT.amberLit
  ctx.fillRect(x, y, w, 1)
  ctx.fillStyle = PRISM_PAINT.amberDeep
  for (let i = 0; i < 3; i++) ctx.fillRect(x + Math.round((i * (w - 2)) / 2), y + 2, 2, 2)
}

export interface BakedAir {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  readonly art: HTMLCanvasElement
}
export function bakeAir(air: PrismAir): BakedAir {
  const canvas = document.createElement('canvas')
  const w = (canvas.width = (air.toCol - air.fromCol + 1) * TILE)
  const h = (canvas.height = (air.toRow - air.fromRow + 1) * TILE)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('no 2d context')
  const g = ctx.createLinearGradient(0, 0, 0, h)
  if (air.light === 'up') {
    g.addColorStop(0, fade(PRISM_PAINT.amberDeep, 0))
    g.addColorStop(0.3, fade(PRISM_PAINT.amberDeep, 0.6))
    g.addColorStop(1, fade(PRISM_PAINT.amberDeep, 0.25))
  } else {
    // A shade, not a black hole: black is the drop that kills in this world, and this one is a way down.
    g.addColorStop(0, fade(PRISM_TERRAIN.crack, 0))
    g.addColorStop(0.35, fade(PRISM_TERRAIN.crack, 0.5))
    g.addColorStop(1, fade(PRISM_TERRAIN.crack, 0))
  }
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
  return { x: air.fromCol * TILE, y: air.fromRow * TILE, w, h, art: canvas }
}
