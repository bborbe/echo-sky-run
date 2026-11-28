/**
 * The observation vector: the fixed-length numeric view of `SimState` a learned policy reads.
 *
 * It is built from state the game already exposes — Pip's kinematics, the power tier, the Echo
 * field, the live enemies, and a small egocentric tile grid ahead of his leading edge — so the
 * policy never sees pixels and never touches the DOM. Pure and deterministic, like the simulation
 * it reads: the same state always produces the same vector.
 *
 * The vector is written into a caller-supplied `Float64Array` so the hot training loop allocates
 * nothing per step. `OBSERVATION_SIZE` is the one place the length is stated; every feature block
 * below advances the same cursor, so a block added without bumping the constant trips the build.
 */

import type { SimState } from '../game/sim.ts'
import { MAX_FALL, METER_MAX, PLAYER_W, SMALL_H, SPRINT_MAX, SUPER_H, TILE } from '../physics/constants.ts'
import { isSolid, tileAt } from '../physics/tilemap.ts'

/** Tiles ahead of Pip's leading edge the grid samples. */
export const AHEAD_COLS = 4
/** Rows the grid samples around Pip's feet row: -2..+2. */
export const GRID_ROWS = 5
/** The egocentric solid/empty grid, one value per (row, col). */
export const GRID_SIZE = AHEAD_COLS * GRID_ROWS
/** Scalar features before the grid: kinematics, goal, Echo, enemies, terrain probes. */
export const SCALAR_SIZE = 19
/** The full observation length. */
export const OBSERVATION_SIZE = SCALAR_SIZE + GRID_SIZE

const clamp = (n: number, lo: number, hi: number): number => (n < lo ? lo : n > hi ? hi : n)

/**
 * Fill `out` with the observation for `sim`. The caller owns the buffer and its lifetime; the
 * function only writes indices `0 .. OBSERVATION_SIZE-1`.
 */
export function buildObservation(sim: SimState, out: Float64Array = new Float64Array(OBSERVATION_SIZE)): Float64Array {
  const p = sim.player
  const map = sim.map
  const worldW = map.cols * TILE
  const worldH = map.rows * TILE
  let i = 0

  // --- Pip's own state, normalised to roughly [-1, 1] or [0, 1]
  out[i++] = worldW > 0 ? p.x / worldW : 0
  out[i++] = worldH > 0 ? p.y / worldH : 0
  out[i++] = p.vx / SPRINT_MAX
  out[i++] = p.vy / MAX_FALL
  out[i++] = p.grounded ? 1 : 0
  out[i++] = p.onPlatform ? 1 : 0
  out[i++] = p.meter / METER_MAX
  out[i++] = (p.h - SMALL_H) / (SUPER_H - SMALL_H)

  // --- the goal, relative to Pip
  out[i++] = worldW > 0 ? (sim.goal.x - p.x) / worldW : 0
  out[i++] = worldH > 0 ? (sim.goal.y - p.y) / worldH : 0

  // --- the Echo field
  out[i++] = sim.field.airCharges
  out[i++] = Math.min(sim.field.echoes.length, 3) / 3
  let echoDx = 0
  let echoDy = 0
  let echoBest = Number.POSITIVE_INFINITY
  for (const e of sim.field.echoes) {
    const dx = e.x - p.x
    if (Math.abs(dx) < echoBest) {
      echoBest = Math.abs(dx)
      echoDx = dx
      echoDy = e.y - p.y
    }
  }
  out[i++] = clamp(echoDx / 200, -1, 1)
  out[i++] = clamp(echoDy / 100, -1, 1)

  // --- the nearest live enemy, and whether one is close enough ahead to walk into
  let enemyDx = 0
  let enemyDy = 0
  let enemyBest = Number.POSITIVE_INFINITY
  let enemyAhead = 0
  for (const enemy of sim.enemies.enemies) {
    if (enemy.dead || enemy.mode === 'carried') continue
    const dx = enemy.x - p.x
    if (dx > 0 && dx < 40) enemyAhead = 1
    if (Math.abs(dx) < enemyBest) {
      enemyBest = Math.abs(dx)
      enemyDx = dx
      enemyDy = enemy.y - p.y
    }
  }
  out[i++] = clamp(enemyDx / 200, -1, 1)
  out[i++] = clamp(enemyDy / 100, -1, 1)
  out[i++] = enemyAhead

  // --- terrain probes: the floor falling away, and a wall rising, just ahead
  const feetRow = Math.floor((p.y + p.h) / TILE)
  const leadCol = Math.floor((p.x + PLAYER_W) / TILE)
  out[i++] = isSolid(tileAt(map, leadCol, feetRow)) ? 0 : 1
  const bodyRow = Math.floor((p.y + p.h - 1) / TILE)
  let wall = 0
  for (let col = leadCol; col <= leadCol + 1; col++) {
    if (isSolid(tileAt(map, col, bodyRow))) {
      wall = 1
      break
    }
  }
  out[i++] = wall

  // --- the egocentric tile grid: solid ahead of Pip, row by row from two above his feet to two below
  for (let dr = -2; dr <= 2; dr++) {
    const row = feetRow + dr
    for (let dc = 0; dc < AHEAD_COLS; dc++) {
      out[i++] = isSolid(tileAt(map, leadCol + dc, row)) ? 1 : 0
    }
  }

  return out
}
