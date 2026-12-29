// The Crown of Hours' machines on the play layer: which picture each one shows, and what moves on it. The pictures are
// `art/crown-machines.ts`.
//
// The ghost lamp is World 5's own: `liveLamp` reads from the game what each lamp shows, and `drawLamp` draws it. He is
// home, he is away, he is out and can be called back, he has just been taken, or he is on his way home.

import { switchOf, type EchoSwitch, type SwitchField } from '../game/switches.ts'
import { TILE } from '../physics/constants.ts'
import { isSolid, tileAt, type TileMap } from '../physics/tilemap.ts'
import { SLING_H } from './art/harbour.ts'
import { MUSHROOM } from './art/props.ts'
import { CLEAR, type Mask } from './art/mask.ts'
import {
  CLOCK_GATE, CLOCK_GATE_OPEN, CLOCK_LIGHT_H, CROWN_FLAG_H, CROWN_FLAG_STEPS, CROWN_FLAG_W, CROWN_INKS, FACE, GATE, GATE_H, GATE_OPEN, GATE_W, GOAL_H, GOAL_W, LAMP_GLASS, LAMP_H, LAMP_W, PLATE_HANG_PX, RECALL, SWITCH_H, SWITCH_W, clockSwitchMask, containerMask, flagMask, goalMask, hatch, lampMask, plateMask, switchMask,
} from './art/crown-machines.ts'
import { paintRim, rimAround } from './crown-rim.ts'
import { PLANK_W, WAITING_GHOST } from './plate-draw.ts'

type Ctx = CanvasRenderingContext2D

/** The mushroom on the super flag's pole top, in this look's own inks, and how far it rises above the flag. */
const SUPER_MUSHROOM: Mask = MUSHROOM.map((row) => row.replace(/r/g, 'A').replace(/W/g, 'H').replace(/w/g, 'V').replace(/k/g, 'X').padEnd(CROWN_FLAG_W, '.'))
const SUPER_FLAG_TOP = 9

/**
 * The flag that makes Pip big: the same flag, with the Mushroom from the ? block in place of the
 * ball on the top of its pole — the same 16×16 drawing and size, baked into the cached flag sprite
 * (the ball rows are dropped, so the cloth below stays at the same place on the pole and is
 * unchanged).
 */
export function superFlagMask(claimed: boolean, step = 0): Mask {
  return [...SUPER_MUSHROOM, ...flagMask(claimed, step).slice(7)]
}

/** Frames he takes from the lamp to Pip, and on his way back (the length of the flight the game shows). */
export const TAKE_F = 18
export const COME_F = 24

/** What a lamp shows. `t` runs from 0 to 1; `x` and `y` are where he goes to or comes from. */
export type LampLook =
  | { readonly kind: 'lit' }
  | { readonly kind: 'dark' }
  | { readonly kind: 'recall' }
  | { readonly kind: 'taken'; readonly t: number; readonly x: number; readonly y: number }
  | { readonly kind: 'coming'; readonly t: number; readonly x: number; readonly y: number }

/** What the game knows of its lamps at a frame, as `WorldState` hands it on. */
export interface LampsNow {
  /** The room Pip is in, and where the one ghost is; undefined while the room has no lamp. */
  readonly room: number
  readonly ghost: 'home' | 'carried' | 'out' | undefined
  /** His flight from an Echo that has faded back to this room's lamp, and out of the lamp of `room` to Pip. */
  readonly fly?: { readonly fromX: number; readonly fromY: number; readonly t: number }
  readonly take?: { readonly room: number; readonly t: number; readonly toX: number; readonly toY: number }
  /** Reduced motion: no flights, only where he is. */
  readonly still: boolean
}

/**
 * What the lamp of room `i` shows. All lamps of the rooms reached so far share the one ghost, so they are lit together
 * and dark together; a later room's lamp has not been reached and is lit.
 */
export function liveLamp(i: number, now: LampsNow): LampLook {
  const { fly, take } = now
  if (i > now.room || now.ghost === undefined) return { kind: 'lit' }
  if (now.ghost === 'home') return !now.still && i === now.room && fly !== undefined && fly.t < 1 ? { kind: 'coming', t: Math.max(0, fly.t), x: fly.fromX, y: fly.fromY } : { kind: 'lit' }
  if (now.ghost === 'out') return i === now.room ? { kind: 'recall' } : { kind: 'dark' }
  return !now.still && take !== undefined && take.room === i && take.t < 1 ? { kind: 'taken', t: take.t, x: take.toX, y: take.toY } : { kind: 'dark' }
}

/** How far a gate lifts, and a switch jumps, when something bumps the switch without pressing it (`switchNudged`). */
export const CROWN_GATE_NUDGE_PX = 4
export const CROWN_SWITCH_NUDGE_PX = 2

/** A door as the simulation keeps it: its box, whether it is open, and (a latching door) its latch state. */
interface DoorBox {
  readonly x: number
  readonly y: number
  readonly open: boolean
  /** A latching door: drawn with the brass hook on the wall above it. */
  readonly latches?: boolean
  readonly latched?: boolean
}

/** The run of doors side by side in the same row that this one belongs to. */
function doorRun(doors: readonly DoorBox[], door: DoorBox): { readonly from: number; readonly to: number } {
  const has = (x: number): boolean => doors.some((d) => d.y === door.y && d.x === x)
  let from = door.x
  let to = door.x
  while (has(from - TILE)) from -= TILE
  while (has(to + TILE)) to += TILE
  return { from, to }
}

/** True when the air directly above the run of doors is open: a hatch lies in a floor, a wall above marks upright gates. */
function openAbove(map: TileMap, y: number, from: number, to: number): boolean {
  const row = Math.round(y / TILE) - 1
  for (let col = Math.round(from / TILE); col <= Math.round(to / TILE); col++) if (isSolid(tileAt(map, col, row))) return false
  return true
}

/**
 * How many doors make the hatch this one belongs to, or 0 when it is not its first. A door is a gate, or a run of them
 * side by side with open air above is one hatch; upright gates under a wall stay gates.
 */
export function hatchTiles(map: TileMap, doors: readonly DoorBox[], door: DoorBox): number {
  const { from, to } = doorRun(doors, door)
  const n = Math.round((to - from) / TILE) + 1
  if (n === 1 || !openAbove(map, door.y, from, to)) return 1
  return door.x === from ? n : 0
}

export function canvasOf(rows: Mask, inks: Readonly<Record<string, string>> = CROWN_INKS, flip = false): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = rows[0].length
  canvas.height = rows.length
  const c = canvas.getContext('2d')
  if (!c) throw new Error('no 2d context')
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === CLEAR) return
    const ink = inks[ch]
    if (ink === undefined) throw new Error(`a Crown picture uses '${ch}', which has no ink`)
    c.fillStyle = ink
    c.fillRect(flip ? row.length - 1 - x : x, y, 1, 1)
  }))
  return canvas
}

export class CrownMachines {
  private readonly baked = new Map<string, HTMLCanvasElement>()

  /** A picture by its name, painted the first time it is asked for. */
  private picture(key: string, make: () => HTMLCanvasElement): HTMLCanvasElement {
    let img = this.baked.get(key)
    if (img === undefined) {
      img = make()
      this.baked.set(key, img)
    }
    return img
  }

  /**
   * A gate, or the hatch that several of them side by side in a floor are. Each door's own box and its own state. A
   * `bumped` gate rattles in place — a 1 px shake either side and a brass bolt at its foot — and stays shut: no gap
   * and no light under it, so a gate that only twitched no longer reads as opened. `hang` is how far the leaf has
   * crept down into an open doorway (`gateHangs`): the top `hang` px of the shut leaf are drawn over the open gate,
   * so the last second of the Echo that holds it is seen at the gate as well. A latching door (`latches`) carries a
   * brass hook on the wall above it: open and empty while it is shut, closed on the raised leaf while it is latched
   * open.
   */
  drawDoor(ctx: Ctx, map: TileMap, doors: readonly DoorBox[], door: DoorBox, bumped = false, hang = 0, clock = 0): void {
    const tiles = hatchTiles(map, doors, door)
    if (tiles === 0) return
    if (tiles === 1) {
      const img = this.picture(`gate-${door.open}`, () => canvasOf(door.open ? GATE_OPEN : GATE))
      if (bumped && !door.open) {
        // The rattle: 1 px either side, every two frames; a still clock holds it at the right.
        const shake = clock === 0 ? 1 : Math.floor(clock / 2) % 2 === 0 ? 1 : -1
        ctx.drawImage(img, door.x + shake, door.y)
        // The brass bolt at the foot: the gate is held, not opened.
        const P = CROWN_INKS
        ctx.fillStyle = P.o
        ctx.fillRect(door.x + 4, door.y + 40, 8, 1)
        ctx.fillRect(door.x + 4, door.y + 47, 8, 1)
        ctx.fillStyle = P.G
        ctx.fillRect(door.x + 4, door.y + 41, 8, 6)
        ctx.fillStyle = P.g
        ctx.fillRect(door.x + 4, door.y + 45, 8, 2)
        ctx.fillStyle = P.o
        ctx.fillRect(door.x + 7, door.y + 43, 2, 3)
      } else {
        ctx.drawImage(img, door.x, door.y)
      }
      // The closing warning: the shut leaf's top `hang` px creep down into an open doorway.
      const creep = door.open ? Math.min(GATE_H, hang) : 0
      if (creep > 0) ctx.drawImage(this.picture('gate-false', () => canvasOf(GATE)), 0, 0, GATE_W, creep, door.x, door.y, GATE_W, creep)
      // The hook closes only when the door is really latched open: a switch press or Pip in the doorway can
      // hold the door up without latching it, and the hook must not promise it will stay up.
      if (door.latches === true) this.drawLatchHook(ctx, door.x, door.y, door.latched === true)
      return
    }
    const states = Array.from({ length: tiles }, (_, i) => doors.find((d) => d.y === door.y && d.x === door.x + i * TILE)?.open === true)
    const img = this.picture(`hatch-${tiles}-${states.map((open) => (open ? 'o' : 's')).join('')}`, () => canvasOf(hatch(tiles, states)))
    ctx.drawImage(img, door.x, door.y)
    const creep = states.some((open) => open) ? Math.min(GATE_H, hang) : 0
    if (creep > 0) {
      const shut = this.picture(`hatch-shut-${tiles}`, () => canvasOf(hatch(tiles, false)))
      ctx.drawImage(shut, 0, 0, tiles * 16, creep, door.x, door.y, tiles * 16, creep)
    }
  }

  /**
   * The brass hook of a latching door, on the wall above the doorway (its top-left at `x`, `y`). Shut, the hook
   * hangs open and empty — two prongs apart, nothing in its jaws. Latched open, the hook has closed on the raised
   * leaf and holds it: the clear sign that the door stays up while Pip is on its far side.
   */
  drawLatchHook(ctx: Ctx, x: number, y: number, caught: boolean): void {
    const P = CROWN_INKS
    const rect = (ch: string, rx: number, ry: number, w: number, h: number): void => {
      ctx.fillStyle = P[ch] as string
      ctx.fillRect(x + rx, y + ry, w, h)
    }
    // The bracket on the wall above the doorway, and the stem down from it.
    rect('o', -1, -22, 18, 7)
    rect('g', 0, -21, 16, 5)
    rect('G', 0, -21, 16, 1)
    rect('o', 6, -16, 5, 12)
    rect('g', 7, -15, 3, 11)
    rect('G', 7, -15, 1, 11)
    if (!caught) {
      // Open and empty: two prongs apart, nothing between them.
      rect('o', 1, -8, 5, 11)
      rect('g', 2, -7, 3, 9)
      rect('G', 2, -7, 1, 9)
      rect('o', 11, -8, 5, 11)
      rect('g', 12, -7, 3, 9)
      rect('G', 12, -7, 1, 9)
      rect('o', 1, 2, 3, 3)
      rect('g', 2, 2, 1, 2)
      rect('o', 13, 2, 3, 3)
      rect('g', 13, 2, 1, 2)
      return
    }
    // Closed on the raised leaf: the jaws shut around it and hold it.
    rect('o', -1, -8, 18, 13)
    rect('g', 0, -7, 16, 11)
    rect('G', 0, -7, 16, 1)
    rect('o', 3, -5, 10, 7)
    rect('G', 4, -4, 8, 5)
    rect('g', 4, -2, 8, 2)
    rect('G', 4, -4, 8, 1)
    rect('o', 1, 3, 14, 4)
    rect('g', 2, 4, 12, 2)
  }

  /** A gate on a clock, its box's corner at (x, y). `left` is how much of its time is left, 1 to 0; 0 is shut. */
  drawClockGate(ctx: Ctx, x: number, y: number, left: number): void {
    ctx.drawImage(this.picture(`clock-gate-${left > 0}`, () => canvasOf(left > 0 ? CLOCK_GATE_OPEN : CLOCK_GATE)), x, y)
    if (left <= 0) return
    // The light in both jambs sinks as the time runs out.
    const h = Math.max(1, Math.ceil(Math.min(1, left) * CLOCK_LIGHT_H))
    ctx.fillStyle = CROWN_INKS.I
    for (const slot of [1, GATE_W - 2]) ctx.fillRect(x + slot, y + GATE_H - 3 - h, 1, h)
  }

  /**
   * A switch in the tile at (x, y): its wheel reaches two px over the tile on every side. A `bumped` one jolts: it jumps
   * and its wheel is knocked round, and its glass stays as dim as before. A `clock` switch is the clock gate's gear:
   * the same wheel with an ivory dial and the hands.
   */
  drawSwitch(ctx: Ctx, x: number, y: number, pressed: boolean, bumped = false, clock = false): void {
    const jolt = bumped && !pressed
    const img = this.picture(`switch-${pressed}-${jolt}-${clock}`, () => canvasOf(clock ? clockSwitchMask(pressed, jolt) : switchMask(pressed, jolt)))
    ctx.drawImage(img, x - (SWITCH_W - TILE) / 2, y - (SWITCH_H - TILE) / 2 - (jolt ? CROWN_SWITCH_NUDGE_PX : 0))
  }

  /**
   * A checkpoint whose tile's left edge is `x` and whose foot stands on `floor`. `clock` 0 holds the
   * cloth still. `superFlag` picks the cached picture with the Mushroom on the pole top (the flag
   * that makes Pip big), painted once with the rest.
   */
  drawFlag(ctx: Ctx, x: number, floor: number, claimed: boolean, clock: number, superFlag = false, total = CROWN_FLAG_H + SUPER_FLAG_TOP): void {
    const step = claimed ? Math.floor(clock / 9) % CROWN_FLAG_STEPS : 0
    if (superFlag) {
      const img = this.picture(`flag-super-${claimed}-${step}`, () => canvasOf(superFlagMask(claimed, step)))
      // A low ceiling shortens the pole: the top (mushroom and cloth) stops under it and the foot stays.
      if (total < img.height) {
        const foot = 4
        ctx.drawImage(img, 0, 0, img.width, total - foot, x, floor - total, img.width, total - foot)
        ctx.drawImage(img, 0, img.height - foot, img.width, foot, x, floor - foot, img.width, foot)
        return
      }
      ctx.drawImage(img, x, floor - img.height)
      return
    }
    ctx.drawImage(this.picture(`flag-${claimed}-${step}`, () => canvasOf(flagMask(claimed, step))), x, floor - CROWN_FLAG_H)
  }

  /** The goal, its pole over the middle of the tile at `x`. */
  drawGoal(ctx: Ctx, x: number, floor: number, clock: number): void {
    const step = Math.floor(clock / 14) % CROWN_FLAG_STEPS
    ctx.drawImage(this.picture(`goal-${step}`, () => canvasOf(goalMask(step))), x + TILE / 2 - GOAL_W / 2, floor - GOAL_H)
  }

  /**
   * A plate placed by its cell (`SimRules.plates`): the wire along the ceiling to its gate, the rods, the gold-framed
   * pad (the ghost's glass lit when he holds it) and, free, the outline of the ghost that waits under it.
   */
  drawPlate(ctx: Ctx, field: SwitchField, sw: EchoSwitch, lit: boolean): void {
    const P = CROWN_INKS
    for (const door of field.doors) {
      if (switchOf(field, door) !== sw) continue
      const x = door.x + door.w / 2
      const from = Math.min(sw.x + sw.w / 2, x)
      const to = Math.max(sw.x + sw.w / 2, x)
      ctx.globalAlpha = lit ? 1 : 0.7
      ctx.fillStyle = P.o
      ctx.fillRect(from, sw.y - TILE - 5, to - from + 3, 6)
      ctx.fillRect(x - 3, sw.y - TILE - 5, 6, door.y - sw.y + TILE + 5)
      ctx.fillStyle = lit ? P.R : P.G
      ctx.fillRect(from, sw.y - TILE - 3, to - from + 1, 2)
      ctx.fillRect(x - 1, sw.y - TILE - 3, 2, door.y - sw.y + TILE + 3)
      ctx.globalAlpha = 1
    }
    for (const rod of [sw.x + 8, sw.x + sw.w - 12]) {
      ctx.fillStyle = P.o
      ctx.fillRect(rod, sw.y - TILE, 4, TILE)
      ctx.fillStyle = lit ? P.G : P.g
      ctx.fillRect(rod + 1, sw.y - TILE, 1, TILE)
    }
    const img = this.picture(`plate-${lit}-${sw.w}`, () => canvasOf(plateMask(lit, sw.w)))
    ctx.drawImage(img, sw.x, sw.y - 1)
    if (lit) return
    const left = sw.x + sw.w / 2 - WAITING_GHOST[0]!.length / 2
    const top = sw.y + PLATE_HANG_PX + 3
    ctx.fillStyle = P.R
    ctx.globalAlpha = 0.85
    WAITING_GHOST.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) if (row[x] === 'o') ctx.fillRect(left + x, top + y, 1, 1)
    })
    for (let x = 0; x < PLANK_W; x += 6) ctx.fillRect(sw.x + sw.w / 2 - PLANK_W / 2 + x, top + WAITING_GHOST.length, 4, 2)
    ctx.globalAlpha = 1
  }

  /** A moving container, `cols` tiles wide and `rows` tall, its top on `deck`: the chest and the sling above it. */
  drawContainer(ctx: Ctx, x: number, deck: number, cols: number, rows: number, finish: 'timber' | 'teal'): void {
    const img = this.picture(`container-${cols}-${rows}-${finish}`, () => canvasOf(containerMask(cols, rows, finish)))
    ctx.drawImage(img, x, deck - SLING_H)
  }

  /** A ghost lamp, its post's middle at `x`, its foot on `floor`. `clock` 0 holds it still. */
  drawLamp(ctx: Ctx, x: number, floor: number, look: LampLook, clock: number): void {
    const left = Math.round(x) - LAMP_W / 2
    const top = floor - LAMP_H
    const [gx, gy] = [left + LAMP_GLASS.x + 0.5, top + LAMP_GLASS.y + 0.5]
    // The glass is white for a moment when he goes, and when he is back.
    const flash = (look.kind === 'taken' && look.t < 0.2) || (look.kind === 'coming' && look.t > 0.86)
    const lit = look.kind === 'lit'
    if (lit || flash) {
      const rim = this.picture('rim', () => {
        const size = Math.ceil(LAMP_GLASS.r) * 2 + 1
        const disc = Array.from({ length: size }, (_, j) => Array.from({ length: size }, (_, i) => Math.hypot(i - size / 2 + 0.5, j - size / 2 + 0.5) <= LAMP_GLASS.r))
        return paintRim(rimAround(disc))
      })
      ctx.globalAlpha = lit ? 0.62 + 0.1 * Math.sin(clock / 28) : 0.8
      ctx.drawImage(rim, Math.round(gx - rim.width / 2), Math.round(gy - rim.height / 2))
      ctx.globalAlpha = 1
    }
    const bob = lit && Math.sin(clock / 24) > 0.4 ? 1 : 0
    const show = flash ? 'flash' : lit ? 'lit' : 'dark'
    ctx.drawImage(this.picture(`lamp-${show}-${bob}`, () => canvasOf(lampMask(show, bob))), left, top)
    if (look.kind === 'recall') {
      // He is out at work: his outline breathes in the dark glass, a touch calls him back.
      const outline = this.picture('recall', () => canvasOf(RECALL))
      ctx.globalAlpha = clock === 0 ? 0.8 : 0.75 + 0.25 * Math.sin((clock / 90) * Math.PI * 2)
      ctx.drawImage(outline, left + 6, top + 13)
      ctx.globalAlpha = 1
    }
    if (look.kind !== 'taken' && look.kind !== 'coming') return
    // On his way he is his own small face from the signs, and a tail of sparks behind him.
    const [ax, ay, bx, by] = look.kind === 'taken' ? [gx, gy, look.x, look.y] : [look.x, look.y, gx, gy]
    const spot = (t: number): readonly [number, number] => {
      const u = t * t * (3 - 2 * t)
      return [ax + (bx - ax) * u, ay + (by - ay) * u - Math.sin(u * Math.PI) * 14]
    }
    if (flash && look.kind === 'coming') return
    for (let i = 5; i >= 1; i--) {
      const t = look.t - i * 0.07
      if (t < 0) continue
      const [sx, sy] = spot(t)
      dot(ctx, sx, sy, 3 - i * 0.4, CROWN_INKS.E)
      dot(ctx, sx, sy, 2 - i * 0.3, i > 2 ? CROWN_INKS.e : CROWN_INKS.R)
    }
    const [hx, hy] = spot(Math.min(1, look.t))
    const wisp = this.picture('wisp', () => canvasOf(FACE))
    ctx.drawImage(wisp, Math.round(hx - FACE[0].length / 2), Math.round(hy - FACE.length / 2))
  }
}

function dot(ctx: Ctx, x: number, y: number, r: number, ink: string): void {
  if (r <= 0) return
  ctx.fillStyle = ink
  const [cx, cy] = [Math.round(x), Math.round(y)]
  const reach = Math.ceil(r)
  for (let j = -reach; j <= reach; j++) {
    const half = Math.floor(Math.sqrt(Math.max(0, (r + 0.3) ** 2 - j * j)))
    if (Math.abs(j) <= r + 0.3) ctx.fillRect(cx - half, cy + j, half * 2 + 1, 1)
  }
}
