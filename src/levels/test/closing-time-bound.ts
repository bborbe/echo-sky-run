// A lower bound on the way on foot from a switch of `test-closing-time` to its door: the proof that a
// step cannot be passed without the warp. Pip is given far more than the game gives him, so a real run
// can only be slower:
//
//   - no gravity sideways, and 3 px/f (the sprint speed) at all times;
//   - 88 px of rise from anything he stands on (the sprint jump reaches 85), and endless drift in the air
//     with it unspent;
//   - a ghost as a step wherever an Echo box is free of rock: the one the air charge allows, and one left
//     earlier that happens to be just there;
//   - the smallest Pip, and every other door shut (none of the routes leads through one).
//
//   - his coyote frames: after a step off an edge he may still jump until he is as deep under it as he can fall in
//     that time, 24 px at full fall speed. (He can have that speed at once: a landing with his feet exactly on the
//     floor's height does not take it away.)
//
// A switch touched in mid-air with nothing under Pip, deeper than that under every floor beside it, leaves him no rise
// and the one ghost: the air charge comes back on rock alone, and no earlier ghost can be above him that he could rise
// to. Less deep, he gets a full jump there. That is how 3-4's last door falls; 3-2's switch hangs seven rows down.
//
// The search is a shortest path over positions 4 px apart.
import { COYOTE_F, MAX_FALL, SPRINT_MAX, TILE } from '../../physics/constants.ts'
import { CLOSING, FLOOR_ROW, LEVEL_ROWS } from './test-closing-time.level.ts'

export interface Bound {
  /** Fewest frames from the switch to the door, or Infinity when there is no way at all. */
  readonly frames: number
  /** The highest Pip's feet get, as a y in pixels. */
  readonly highestFeet: number
}

export interface BoundQuery {
  readonly door: { readonly col: number; readonly row: number }
  readonly switch: { readonly col: number; readonly row: number }
  /** The switch is touched in mid-air over nothing. A floor he may have just left still counts, by the coyote frames. */
  readonly midAir?: boolean
}

const S = 4
const W = 12
const H = 14
/**
 * Time in 48ths of a frame: 4 px sideways at 3 px/f. Moving up or down costs nothing, so the bound stays a
 * lower bound however Pip rises or falls. Two things it still does not grant: the 4 px ceiling-corner nudge
 * (1.3 frames each) and the 4 px grid at the start (up to 1.3 frames); the 14.7 spare frames of step 2 cover
 * the grid and about ten nudges, so the conclusion holds.
 */
const SIDE = 64
const UP = 0
const DOWN = 0
const RISE = 88 / S
/** How deep under an edge he still jumps, in steps of `S`, and how far beside it. */
const COYOTE_DROP = Math.ceil((COYOTE_F * MAX_FALL) / S)
const COYOTE_SIDE = Math.ceil((COYOTE_F * SPRINT_MAX) / S)
const GHOSTS = 2
const DOORS = [
  { col: CLOSING.door1, row: FLOOR_ROW - 1 },
  { col: CLOSING.door2, row: FLOOR_ROW - 1 },
  { col: CLOSING.door5, row: FLOOR_ROW - 1 },
]

export function footBound(query: BoundQuery, rows: readonly string[] = LEVEL_ROWS, doors: readonly { readonly col: number; readonly row: number }[] = DOORS): Bound {
  const cols = rows[0].length
  const rock = (c: number, r: number): boolean => c < 0 || r < 0 || c >= cols || rows[r]?.[c] === '#'
  const others = doors.filter((d) => d.col !== query.door.col)
  const free = (x: number, y: number, w: number, h: number): boolean => {
    if (y + h > rows.length * TILE) return false
    for (let c = Math.floor(x / TILE); c <= Math.floor((x + w - 0.001) / TILE); c++) {
      for (let r = Math.floor(y / TILE); r <= Math.floor((y + h - 0.001) / TILE); r++) if (rock(c, r)) return false
    }
    return true
  }
  const nx = (cols * TILE) / S - 3
  const ny = (rows.length * TILE) / S - 4
  const px = (i: number): number => i * S
  const py = (j: number): number => j * S + 2
  const open = new Uint8Array(nx * ny)
  const floor = new Uint8Array(nx * ny)
  const ghostRoom = new Uint8Array(nx * ny)
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const x = px(i)
      const y = py(j)
      const k = j * nx + i
      const inDoor = others.some(
        (d) => x + W > d.col * TILE && x < (d.col + 1) * TILE && y + H > (d.row - 2) * TILE && y < (d.row + 1) * TILE,
      )
      if (inDoor || !free(x, y, W, H)) continue
      open[k] = 1
      const feet = y + H
      if (feet % TILE === 0) {
        for (let c = Math.floor(x / TILE); c <= Math.floor((x + W - 0.001) / TILE); c++) {
          if (rock(c, feet / TILE) || rows[feet / TILE]?.[c] === '=') floor[k] = 1
        }
      }
      ghostRoom[k] = free(x - 10, feet, 32, 4) ? 1 : 0
    }
  }

  // A state: where he is, the rise left, the ghosts used since rock, and how far he has dropped.
  const NB = RISE + 1
  const NG = GHOSTS + 1
  const ND = COYOTE_DROP + 2
  const dist = new Int32Array(nx * ny * NB * NG * ND).fill(1 << 30)
  const state = (k: number, rise: number, used: number, drop: number): number => ((k * NB + rise) * NG + used) * ND + drop
  const buckets: number[][] = []
  const push = (s: number, d: number): void => {
    if (d >= dist[s]) return
    dist[s] = d
    ;(buckets[d] ??= []).push(s)
  }

  /** True where a floor he may have left within his coyote frames is close above. */
  const leftFloor = (i: number, j: number): boolean => {
    for (let up = 0; up <= COYOTE_DROP; up++) {
      for (let side = -COYOTE_SIDE; side <= COYOTE_SIDE; side++) if (j >= up && i + side >= 0 && i + side < nx && floor[(j - up) * nx + i + side]) return true
    }
    return false
  }
  const sw = { x: query.switch.col * TILE, y: query.switch.row * TILE }
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i
      const on = px(i) + W > sw.x && px(i) < sw.x + TILE && py(j) + H > sw.y && py(j) < sw.y + TILE
      if (!open[k] || !on) continue
      if (query.midAir !== true || leftFloor(i, j)) push(state(k, RISE, 0, query.midAir === true ? COYOTE_DROP : 0), 0)
      else push(state(k, 0, GHOSTS - 1, ND - 1), 0)
    }
  }

  const door = { x: query.door.col * TILE, y: (query.door.row - 2) * TILE }
  let highestFeet = Number.POSITIVE_INFINITY
  for (let d = 0; d < buckets.length; d++) {
    for (let q = 0; q < (buckets[d]?.length ?? 0); q++) {
      const s = buckets[d][q]
      if (dist[s] !== d) continue
      const drop = s % ND
      const used = Math.floor(s / ND) % NG
      const rise = Math.floor(s / ND / NG) % NB
      const k = Math.floor(s / ND / NG / NB)
      const i = k % nx
      const j = Math.floor(k / nx)
      const x = px(i)
      const y = py(j)
      highestFeet = Math.min(highestFeet, y + H)
      if (x + W > door.x && x < door.x + TILE && y + H > door.y && y < door.y + 3 * TILE) return { frames: d / 48, highestFeet }
      if (floor[k]) push(state(k, RISE, 0, 0), d)
      else if (ghostRoom[k] && used < GHOSTS) push(state(k, RISE, used + 1, 0), d)
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          const ii = i + dx
          const jj = j + dy
          if ((dx === 0 && dy === 0) || ii < 0 || jj < 0 || ii >= nx || jj >= ny || !open[jj * nx + ii]) continue
          let nextRise = rise
          let nextDrop = drop
          if (dy < 0) {
            if (rise === 0) continue
            nextRise = rise - 1
            nextDrop = ND - 1
          } else if (dy > 0) {
            // The drop of his coyote frames keeps the jump; after that it is gone.
            if (drop < COYOTE_DROP) nextDrop = drop + 1
            else {
              nextRise = 0
              nextDrop = ND - 1
            }
          }
          const cost = Math.max(dx !== 0 ? SIDE : 0, dy < 0 ? UP : dy > 0 ? DOWN : 0)
          push(state(jj * nx + ii, nextRise, used, nextDrop), d + cost)
        }
      }
    }
  }
  return { frames: Number.POSITIVE_INFINITY, highestFeet }
}
