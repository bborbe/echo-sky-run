// What a Crown of Hours level adds to the shared look, drawn on the play layer.
//
// The Echo is pale glass, and here he hangs before a light evening sky. So he wears a rim of night: dark right at his
// edge, his platform's and his timer ring's, and gone a few pixels further out. Inside it his glass lets less of the sky
// through. His own shape and colours are the same as in every other world.

import type { CrownKit, CrownPicture } from '../levels/art-kit.ts'
import { TILE } from '../physics/constants.ts'
import type { TileMap } from '../physics/tilemap.ts'
import { pitsOf, type Pit } from './art/crown.ts'
import { ECHO_PLATFORM, RING_SIZE } from './art/fx.ts'
import { CLEAR, type Mask } from './art/mask.ts'
import { CROWN_PAINT as P } from './art/palette.ts'
import { CrownGuards } from './crown-guards.ts'
import { CrownMachines } from './crown-machines.ts'
import { CrownPendulums, stripBox } from './crown-pendulum.ts'
import { drawShown } from './crown-shown.ts'

type Ctx = CanvasRenderingContext2D

/** The rim's strength by its distance in px from the picture it goes round. */
export const RIM: readonly number[] = [0.86, 0.8, 0.66, 0.5, 0.36, 0.24, 0.15, 0.08, 0.04]
/** How strongly the ghost is laid under himself: he is glass, but the bright sky must not wash him out. */
export const BODY = 0.7
/** What is left of an Echo between two blinks at least: a bright line inside his edge, and his platform. */
export const BLINK = { edge: 0.85, platform: 0.8, body: 0.25 } as const

const REACH = RIM.length
/** Far beyond any squared distance in a grid, and small enough that adding a square keeps it exact. */
const FAR = 1e9

/** The 1D squared distance transform of `f` into `d`: `d[q]` is the least `(q - p)² + f[p]`. */
function distance1d(f: Float64Array, n: number, d: Float64Array, v: Int32Array, z: Float64Array): void {
  let k = 0
  v[0] = 0
  z[0] = -Infinity
  z[1] = Infinity
  for (let q = 1; q < n; q++) {
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k])
    while (s <= z[k]) {
      k--
      s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k])
    }
    k++
    v[k] = q
    z[k] = s
    z[k + 1] = Infinity
  }
  k = 0
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++
    const dx = q - v[k]
    d[q] = dx * dx + f[v[k]]
  }
}

/** The rim round any shape: strengths by pixel, `null` where there is none. The grid is `grow` px larger on every side. */
export function rimAround(shape: readonly (readonly boolean[])[], grow = REACH): readonly (readonly (number | null)[])[] {
  const h = shape.length + grow * 2
  const w = shape[0].length + grow * 2
  // The exact squared distance to the nearest shape pixel, row by row and then column by column.
  const sq = new Float64Array(w * h)
  for (let y = 0; y < h; y++) {
    const row = shape[y - grow]
    for (let x = 0; x < w; x++) sq[y * w + x] = row?.[x - grow] === true ? 0 : FAR
  }
  const n = Math.max(w, h)
  const line = new Float64Array(n)
  const out = new Float64Array(n)
  const v = new Int32Array(n)
  const z = new Float64Array(n + 1)
  for (let y = 0; y < h; y++) {
    const from = y * w
    line.set(sq.subarray(from, from + w))
    distance1d(line, w, out, v, z)
    sq.set(out.subarray(0, w), from)
  }
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) line[y] = sq[y * w + x]
    distance1d(line, h, out, v, z)
    for (let y = 0; y < h; y++) sq[y * w + x] = out[y]
  }
  return Array.from({ length: h }, (_, y) =>
    Array.from({ length: w }, (_, x) => {
      const d = sq[y * w + x]
      return d >= FAR / 2 ? null : (RIM[Math.max(0, Math.round(Math.sqrt(d)) - 1)] ?? null)
    }),
  )
}

/**
 * The rim round a ghost on his platform, his ring over him: strengths by pixel, `null` where there is none. The middle
 * column of the grid is the platform's middle, and its row `foot` is the platform's top.
 */
export function rimOf(ghost: Mask): { readonly rows: readonly (readonly (number | null)[])[]; readonly foot: number } {
  const w = ECHO_PLATFORM[0].length + REACH * 2
  const foot = REACH + RING_SIZE + ghost.length
  const h = foot + ECHO_PLATFORM.length + REACH
  const shape = Array.from({ length: h }, () => Array.from({ length: w }, () => false))
  const put = (mask: Mask, x: number, y: number): void => mask.forEach((row, j) => [...row].forEach((ch, i) => ch !== CLEAR && (shape[y + j][x + i] = true)))
  put(ECHO_PLATFORM, REACH, foot)
  put(ghost, Math.round((w - ghost[0].length) / 2), foot - ghost.length + 1)
  const c = (RING_SIZE - 1) / 2
  const left = Math.round((w - RING_SIZE) / 2)
  for (let j = 0; j < RING_SIZE; j++) for (let i = 0; i < RING_SIZE; i++) if (Math.hypot(i - c, j - c) <= c + 0.4) shape[REACH + j][left + i] = true
  return { rows: rimAround(shape, 0), foot }
}

/** The dusk that fills a pit: nothing at its edge, nearly night at its foot, and darker along both walls. */
const PIT_STOPS: readonly (readonly [number, string])[] = [[0, '00'], [0.25, '3C'], [0.6, '9C'], [1, 'E0']]

export class CrownArt {
  readonly machines = new CrownMachines()
  readonly guards = new CrownGuards()
  readonly pendulums = new CrownPendulums()
  private readonly shown: readonly CrownPicture[]
  private readonly strips: NonNullable<CrownKit['strips']>
  private readonly pits = new WeakMap<TileMap, readonly { readonly pit: Pit; readonly dusk: HTMLCanvasElement }[]>()

  constructor(kit: CrownKit) {
    this.shown = kit.shown ?? []
    this.strips = kit.strips ?? []
  }

  /** The worn stretches of floor, over the floor itself. */
  drawStrips(ctx: Ctx, viewW: number, camX: number, clock: number): void {
    for (const s of this.strips) {
      const { x, w } = stripBox(s.fromCol, s.toCol)
      if (x < camX + viewW + TILE && x + w > camX - TILE) this.pendulums.drawStrip(ctx, x, s.floorRow * TILE, w, clock)
    }
  }

  /** The pictures of the look's test room. */
  drawShown(ctx: Ctx, viewW: number, camX: number, clock: number): void {
    if (this.shown.length > 0) drawShown(ctx, this, this.shown, viewW, camX, clock)
  }

  /** The dusk in the level's pits: whatever the camera shows behind one, it gets dark on the way down. */
  drawPits(ctx: Ctx, map: TileMap, viewW: number, camX: number): void {
    let pits = this.pits.get(map)
    if (pits === undefined) {
      pits = pitsOf(map).map((pit) => ({ pit, dusk: paintDusk(pit) }))
      this.pits.set(map, pits)
    }
    for (const { pit, dusk } of pits) if (pit.x < camX + viewW && pit.x + pit.w > camX) ctx.drawImage(dusk, pit.x, pit.y)
  }

  private readonly rims = new Map<string, { readonly canvas: HTMLCanvasElement; readonly foot: number }>()

  /** The rim of an Echo whose platform's top middle is at (x, y); `key` names the ghost's pose and side. */
  drawRim(ctx: Ctx, key: string, ghost: () => Mask, x: number, y: number): void {
    let rim = this.rims.get(key)
    if (rim === undefined) {
      const { rows, foot } = rimOf(ghost())
      rim = { canvas: paintRim(rows), foot }
      this.rims.set(key, rim)
    }
    ctx.drawImage(rim.canvas, Math.round(x - rim.canvas.width / 2), y - rim.foot)
  }
}

function paintDusk({ w, h }: Pit): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const c = canvas.getContext('2d')
  if (!c) throw new Error('no 2d context')
  const fall = c.createLinearGradient(0, 0, 0, h)
  for (const [stop, alpha] of PIT_STOPS) fall.addColorStop(stop, `${P.pit}${alpha}`)
  c.fillStyle = fall
  c.fillRect(0, 0, w, h)
  // The walls throw a shadow in, wider the deeper it lies.
  const steps = Math.floor(h / 4)
  for (let i = 1; i < steps; i++) {
    const reach = Math.round(Math.min(w / 3, 3 + (i / steps) * 13))
    for (const [from, to] of [[0, reach], [w, w - reach]] as const) {
      const side = c.createLinearGradient(from, 0, to, 0)
      side.addColorStop(0, `${P.pit}80`)
      side.addColorStop(1, `${P.pit}00`)
      c.fillStyle = side
      c.fillRect(Math.min(from, to), i * 4, reach, 4)
    }
  }
  return canvas
}

export function paintRim(rows: readonly (readonly (number | null)[])[]): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = rows[0].length
  canvas.height = rows.length
  const c = canvas.getContext('2d')
  if (!c) throw new Error('no 2d context')
  c.fillStyle = P.night
  rows.forEach((row, y) => row.forEach((alpha, x) => {
    if (alpha === null) return
    c.globalAlpha = alpha
    c.fillRect(x, y, 1, 1)
  }))
  return canvas
}
