// The sprint jump's measured envelope, through the real `stepPlayer`: how far it carries Pip on
// flat ground and how high it lifts his feet. The Echo-free reachability (`src/game/room-restart.ts`)
// reads these instead of copying tuning constants, so a physics retune moves the envelope with it.
//
// Pure and DOM-free, like the rest of `src/physics/`. Measured once and cached: the measurement is a
// few dozen fixed steps, not a per-frame cost.

import { METER_MAX, PLAYER_H, SPRINT_MAX, TILE } from './constants.ts'
import { createPlayer, stepPlayer } from './player.ts'
import { parseLevel } from './tilemap.ts'

/** A wide, flat floor for measuring a jump: one empty row above one solid row. */
const FLAT_COLS = 400
const MEASURE_FRAMES = 600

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
    stepPlayer(player, { left: false, right: true, jump: true, jumpPressed: frame === 0, sprint: true }, map)
    reach = Math.max(reach, player.x - startX)
    apex = Math.max(apex, floorY - (player.y + player.h))
    if (frame > 0 && player.grounded) break
  }
  cached = { reachPx: reach, apexPx: apex }
  return cached
}
