// The sprint jump's measured envelope, through the real `stepPlayer`: how far it carries Pip on
// flat ground, how high it lifts his feet, and how wide a cell-to-cell gap it clears to a floor at
// a given height. The Echo-free reachability (`src/game/room-restart.ts`) reads these instead of
// copying tuning constants, so a physics retune moves the envelope with it.
//
// The gap width is measured the way the reachability compares two foothold cells: from the left
// edge of the take-off cell to the body's right edge at the first landing frame. It includes the
// body overhang off the take-off cell and the best coyote jump inside `COYOTE_F` frames of walking
// off it, because a player standing still on the lip can take that jump too.
//
// Pure and DOM-free, like the rest of `src/physics/`. Measured once and cached: the measurement is
// a few dozen fixed steps, not a per-frame cost.

import { COYOTE_F, METER_MAX, PLAYER_H, PLAYER_W, SPRINT_MAX, TILE } from './constants.ts'
import { createPlayer, stepPlayer, type PlayerInput, type PlayerState } from './player.ts'
import { parseLevel } from './tilemap.ts'

/** A wide, flat floor for measuring a jump: one empty row above one solid row. */
const FLAT_COLS = 400
const MEASURE_FRAMES = 600

/** The ledge the gap-width jump walks off: solid cols 0..LEDGE_COLS, open after. */
const LEDGE_COLS = 24
const LEDGE_MAP = parseLevel([
  '.'.repeat(FLAT_COLS),
  '#'.repeat(LEDGE_COLS + 1) + '.'.repeat(FLAT_COLS - LEDGE_COLS - 1),
])
const LEDGE_TOP = TILE
const LEDGE_CELL_X = LEDGE_COLS * TILE

const RIGHT_SPRINT: PlayerInput = { left: false, right: true, jump: false, jumpPressed: false, sprint: true }
const JUMP_RIGHT_SPRINT: PlayerInput = { left: false, right: true, jump: true, jumpPressed: true, sprint: true }
const HOLD_RIGHT_SPRINT: PlayerInput = { left: false, right: true, jump: true, jumpPressed: false, sprint: true }

export interface JumpEnvelope {
  /** Horizontal distance in px a held sprint jump carries Pip on flat ground. */
  readonly reachPx: number
  /** Height in px the feet rise above the take-off surface. */
  readonly apexPx: number
}

let cached: JumpEnvelope | null = null

/** The measured sprint-jump envelope: reach and apex, through `stepPlayer` on flat ground. */
export function jumpEnvelope(): JumpEnvelope {
  if (cached !== null) return cached
  const map = parseLevel(['.'.repeat(FLAT_COLS), '#'.repeat(FLAT_COLS)])
  const player = createPlayer(TILE, TILE - PLAYER_H)
  player.vx = SPRINT_MAX
  player.meter = METER_MAX
  player.grounded = true
  const startX = player.x
  const floorY = player.y + player.h
  let reach = 0
  let apex = 0
  for (let frame = 0; frame < MEASURE_FRAMES; frame++) {
    stepPlayer(player, JUMP_RIGHT_SPRINT, map)
    reach = Math.max(reach, player.x - startX)
    apex = Math.max(apex, floorY - (player.y + player.h))
    if (frame > 0 && player.grounded) break
  }
  cached = { reachPx: reach, apexPx: apex }
  return cached
}

const dxCache = new Map<number, number>()

/**
 * The widest cell-to-cell gap (left edge of the take-off cell to left edge of the landing cell)
 * that a full-meter sprint jump clears when the landing floor is `dh` px higher than the take-off
 * floor (0 = flat, negative = lower). Includes the take-off body overhang and the best coyote jump.
 * `-1` when the landing floor is above the jump's apex.
 */
export function jumpDxMax(dh: number): number {
  const key = Math.round(dh * 100) / 100
  const hit = dxCache.get(key)
  if (hit !== undefined) return hit
  const result = dh > jumpEnvelope().apexPx ? -1 : measureDxMax(key)
  dxCache.set(key, result)
  return result
}

function measureDxMax(dh: number): number {
  // Walk off the ledge at full sprint; the player object is left on the first airborne frame.
  const p = createPlayer((LEDGE_COLS - 2) * TILE, LEDGE_TOP - PLAYER_H)
  p.vx = SPRINT_MAX
  p.meter = METER_MAX
  p.grounded = true
  let guard = 0
  while (p.grounded && guard++ < 120) stepPlayer(p, RIGHT_SPRINT, LEDGE_MAP)
  let best = -1
  for (let k = 0; k <= COYOTE_F; k++) {
    const q: PlayerState = { ...p }
    for (let i = 0; i < k; i++) stepPlayer(q, RIGHT_SPRINT, LEDGE_MAP)
    stepPlayer(q, JUMP_RIGHT_SPRINT, LEDGE_MAP)
    if (q.vy >= 0) continue // the coyote window ran out: no jump
    for (let frame = 0; frame < 240; frame++) {
      const height = LEDGE_TOP - (q.y + q.h)
      if (q.vy >= 0 && height <= dh) {
        best = Math.max(best, q.x + PLAYER_W - LEDGE_CELL_X)
        break
      }
      stepPlayer(q, HOLD_RIGHT_SPRINT, LEDGE_MAP)
    }
  }
  return best
}
