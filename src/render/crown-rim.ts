// The rim of night the Echo wears before the Crown's light sky: its strengths, and the pictures of it round a shape
// and round a ghost on his platform and ring. The machines paint the rim round the lamp's glass with it too, so it
// lives apart from the painter.

import { ECHO_PLATFORM, RING_SIZE } from './art/fx.ts'
import { CLEAR, type Mask } from './art/mask.ts'
import { CROWN_PAINT as P } from './art/palette.ts'

/** The rim's strength by its distance in px from the picture it goes round. */
export const RIM: readonly number[] = [0.86, 0.8, 0.66, 0.5, 0.36, 0.24, 0.15, 0.08, 0.04]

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
