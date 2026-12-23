// The Crown of Hours' machines on the play layer: which picture each one shows, and what moves on it. The pictures are
// `art/crown-machines.ts`.
//
// The ghost lamp is World 5's own and its rules are not on this branch yet. `drawLamp` takes what they will say: he is
// home, he is out, he has just been taken, or he is on his way home.

import { TILE } from '../physics/constants.ts'
import { isSolid, tileAt, type TileMap } from '../physics/tilemap.ts'
import { CLEAR, type Mask } from './art/mask.ts'
import {
  CROWN_FLAG_H, CROWN_FLAG_STEPS, CROWN_INKS, FACE, GATE, GATE_OPEN, GOAL_H, GOAL_W, LAMP_GLASS, LAMP_H, LAMP_W, SWITCH_H, SWITCH_W, flagMask, goalMask, hatch, lampMask, switchMask,
} from './art/crown-machines.ts'
import { paintRim, rimAround } from './crown-rim.ts'

type Ctx = CanvasRenderingContext2D

/** Frames he takes from the lamp to Pip, and on his way back (the length of the flight the game shows). */
export const TAKE_F = 18
export const COME_F = 24

/** What a lamp shows. `t` runs from 0 to 1; `x` and `y` are where he goes to or comes from. */
export type LampLook =
  | { readonly kind: 'lit' }
  | { readonly kind: 'dark' }
  | { readonly kind: 'taken'; readonly t: number; readonly x: number; readonly y: number }
  | { readonly kind: 'coming'; readonly t: number; readonly x: number; readonly y: number }

/** A door as the simulation keeps it: its box, and whether it is open. */
interface DoorBox {
  readonly x: number
  readonly y: number
  readonly open: boolean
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

/** True when the run of doors lies in a floor: the ground beside it is solid at its top row and open to the air above. */
function inFloor(map: TileMap, y: number, from: number, to: number): boolean {
  const row = Math.round(y / TILE)
  const floor = (col: number): boolean => col >= 0 && col < map.cols && isSolid(tileAt(map, col, row)) && (row === 0 || !isSolid(tileAt(map, col, row - 1)))
  return floor(Math.round(from / TILE) - 1) || floor(Math.round(to / TILE) + 1)
}

/**
 * How many doors make the hatch this one belongs to, or 0 when it is not its first. A door is a gate, or a run of them
 * side by side lying in a floor is one hatch; upright gates side by side stay gates.
 */
export function hatchTiles(map: TileMap, doors: readonly DoorBox[], door: DoorBox): number {
  const { from, to } = doorRun(doors, door)
  const n = Math.round((to - from) / TILE) + 1
  if (n === 1 || !inFloor(map, door.y, from, to)) return 1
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

  /** A gate, or the hatch that several of them side by side in a floor are. Each door's own box and its own state. */
  drawDoor(ctx: Ctx, map: TileMap, doors: readonly DoorBox[], door: DoorBox): void {
    const tiles = hatchTiles(map, doors, door)
    if (tiles === 0) return
    if (tiles === 1) {
      const img = this.picture(`gate-${door.open}`, () => canvasOf(door.open ? GATE_OPEN : GATE))
      ctx.drawImage(img, door.x, door.y)
      return
    }
    const states = Array.from({ length: tiles }, (_, i) => doors.find((d) => d.y === door.y && d.x === door.x + i * TILE)?.open === true)
    const img = this.picture(`hatch-${tiles}-${states.map((open) => (open ? 'o' : 's')).join('')}`, () => canvasOf(hatch(tiles, states)))
    ctx.drawImage(img, door.x, door.y)
  }

  /** A switch in the tile at (x, y): its wheel reaches two px over the tile on every side. */
  drawSwitch(ctx: Ctx, x: number, y: number, pressed: boolean): void {
    ctx.drawImage(this.picture(`switch-${pressed}`, () => canvasOf(switchMask(pressed))), x - (SWITCH_W - TILE) / 2, y - (SWITCH_H - TILE) / 2)
  }

  /** A checkpoint whose tile's left edge is `x` and whose foot stands on `floor`. `clock` 0 holds the cloth still. */
  drawFlag(ctx: Ctx, x: number, floor: number, claimed: boolean, clock: number): void {
    const step = claimed ? Math.floor(clock / 9) % CROWN_FLAG_STEPS : 0
    ctx.drawImage(this.picture(`flag-${claimed}-${step}`, () => canvasOf(flagMask(claimed, step))), x, floor - CROWN_FLAG_H)
  }

  /** The goal, its pole over the middle of the tile at `x`. */
  drawGoal(ctx: Ctx, x: number, floor: number, clock: number): void {
    const step = Math.floor(clock / 14) % CROWN_FLAG_STEPS
    ctx.drawImage(this.picture(`goal-${step}`, () => canvasOf(goalMask(step))), x + TILE / 2 - GOAL_W / 2, floor - GOAL_H)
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
