// A lower bound on the way on foot from a plate of `test-reflections`, held down by a ghost, to its gate: the proof
// that step 5 cannot be done with the ghost in the slime's place. Pip is given far more than the game gives him, so
// a real run can only be slower:
//
//   - 3 px/f sideways (the sprint speed) at all times, and 5.75 px/f up at the same time;
//   - 88 px of rise from rock (the highest jump reaches 85) and 112 from a one-way slab or the ghost: rising through
//     one, his feet may meet its edge exactly, and then he can jump again up to 6 frames later (108 px measured);
//   - a jump may start up to 20 px past an edge and 8 px under it (6 frames of grace at 3 px/f);
//   - a rise lasts: only over its last 32 px he may drift sideways without using it up;
//   - 56 px of rise off the slime (a stomp bounces him 52);
//   - the smallest Pip, and the ghost on the plate is a step too. It is the only one: one ghost at a time.
//
// The search is a shortest path over positions 4 px apart. Every other gate counts as shut. Step 5's open
// shaft is not for this bound: `reflections-hole.ts` searches it with the game's own step.
import { TILE } from '../../physics/constants.ts'

interface Cell {
  readonly col: number
  readonly row: number
}

export interface BoundQuery {
  readonly plate: Cell
  /** The gate's bottom cell. */
  readonly gate: Cell
  /** The slime's home, as something to bounce off. */
  readonly slime?: Cell
  /** Cells nobody gets up through, by a search of their own: the bound would let him, giving him more than he has. */
  readonly closed?: readonly Cell[]
}

const S = 4
const W = 12
const H = 14
/** Time in 48ths of a frame: 4 px sideways at 3 px/f, up at 5.75 px/f, down at 4 px/f. */
const SIDE = 64
const UP = 33
const DOWN = 48
const ROCK_RISE = 88 / S
const SLAB_RISE = 112 / S
const BOUNCE = 56 / S
/** Over this much rise left he goes up at least 4 px in the time of 4 px sideways. */
const SLOW_RISE = 32 / S
/** The 6 frames of grace, in steps sideways and down. */
const GRACE_SIDE = 5
const GRACE_DOWN = 2

/** Fewest frames from anywhere he can leave a ghost on the plate to the gate, or Infinity when there is no way. */
export function footBound(rows: readonly string[], query: BoundQuery): number {
  const cols = rows[0].length
  const shut: Cell[] = []
  rows.forEach((line, row) => {
    for (let col = 0; col < cols; col++) if (line[col] === 'D' && (col !== query.gate.col || row !== query.gate.row)) shut.push({ col, row })
  })
  const rock = (c: number, r: number): boolean => c < 0 || r < 0 || c >= cols || r >= rows.length || rows[r][c] === '#' || query.closed?.some((cell) => cell.col === c && cell.row === r) === true
  const free = (x: number, y: number, w: number, h: number): boolean => {
    for (let c = Math.floor(x / TILE); c <= Math.floor((x + w - 0.001) / TILE); c++) {
      for (let r = Math.floor(y / TILE); r <= Math.floor((y + h - 0.001) / TILE); r++) if (rock(c, r)) return false
    }
    return !shut.some((d) => x + w > d.col * TILE && x < (d.col + 1) * TILE && y + h > (d.row - 2) * TILE && y < (d.row + 1) * TILE)
  }
  const nx = (cols * TILE) / S - 3
  const ny = (rows.length * TILE) / S - 4
  const px = (i: number): number => i * S
  const py = (j: number): number => j * S + 2
  const open = new Uint8Array(nx * ny)
  /** The rise a jump from here has, 0 where there is nothing to jump from. */
  const spring = new Uint8Array(nx * ny)
  const starts: number[] = []
  const plate = { x: query.plate.col * TILE, y: query.plate.row * TILE }
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const x = px(i)
      const y = py(j)
      const k = j * nx + i
      if (!free(x, y, W, H)) continue
      open[k] = 1
      const feet = y + H
      if (feet % TILE === 0) {
        for (let c = Math.floor(x / TILE); c <= Math.floor((x + W - 0.001) / TILE); c++) {
          if (rock(c, feet / TILE)) spring[k] = Math.max(spring[k], ROCK_RISE)
          else if (rows[feet / TILE][c] === '=') spring[k] = SLAB_RISE
        }
      }
      // A ghost left here touches the plate.
      if (x + 22 > plate.x && x - 10 < plate.x + TILE && feet + 4 > plate.y && feet < plate.y + TILE && free(x - 10, feet, 32, 4)) starts.push(k)
      // The highest ghost that still touches it, as a step.
      if (Math.abs(feet - (plate.y - 4)) < S && x + W > plate.x - 32 && x < plate.x + TILE + 32) spring[k] = SLAB_RISE
      const home = query.slime
      if (home !== undefined && x + W > home.col * TILE && x < (home.col + 1) * TILE && Math.abs(feet - home.row * TILE) <= 8) spring[k] = Math.max(spring[k], BOUNCE)
    }
  }

  // The same with the frames of grace: past an edge, and a little under it.
  const from = new Uint8Array(nx * ny)
  for (let k = 0; k < spring.length; k++) {
    if (spring[k] === 0) continue
    for (let side = -GRACE_SIDE; side <= GRACE_SIDE; side++) {
      for (let down = 0; down <= GRACE_DOWN; down++) {
        const at = k + down * nx + side
        if (open[at] === 1) from[at] = Math.max(from[at], spring[k])
      }
    }
  }

  // A state: where he is, and the rise left.
  const NB = SLAB_RISE + 1
  const dist = new Int32Array(nx * ny * NB).fill(1 << 30)
  const state = (k: number, rise: number): number => k * NB + rise
  const buckets: number[][] = []
  const push = (s: number, d: number): void => {
    if (d >= dist[s]) return
    dist[s] = d
    ;(buckets[d] ??= []).push(s)
  }
  for (const k of starts) push(state(k, SLAB_RISE), 0)

  const gate = { x: query.gate.col * TILE, y: (query.gate.row - 2) * TILE }
  for (let d = 0; d < buckets.length; d++) {
    for (let q = 0; q < (buckets[d]?.length ?? 0); q++) {
      const s = buckets[d][q]
      if (dist[s] !== d) continue
      const rise = s % NB
      const k = Math.floor(s / NB)
      const i = k % nx
      const j = Math.floor(k / nx)
      const x = px(i)
      const y = py(j)
      if (x + W > gate.x && x < gate.x + TILE && y + H > gate.y && y < gate.y + 3 * TILE) return d / 48
      if (from[k] > rise) push(state(k, from[k]), d)
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          const ii = i + dx
          const jj = j + dy
          if ((dx === 0 && dy === 0) || ii < 0 || jj < 0 || ii >= nx || jj >= ny || !open[jj * nx + ii]) continue
          if (dy < 0 && rise === 0) continue
          const spent = dy < 0 || rise > SLOW_RISE ? 1 : 0
          const left = dy > 0 ? 0 : Math.max(0, rise - spent)
          push(state(jj * nx + ii, left), d + Math.max(dx !== 0 ? SIDE : 0, dy < 0 ? UP : dy > 0 ? DOWN : 0))
        }
      }
    }
  }
  return Number.POSITIVE_INFINITY
}
