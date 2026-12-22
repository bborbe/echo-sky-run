/**
 * Whether the guarded way is free: the one condition behind everything that tells the player to go. The
 * chevrons, the trail that turns round (`src/render/art/hatch.ts`) and the sound (`src/audio/events.ts`)
 * all ask it, so none of them can say "go" while another does not. Pure: it reads the simulation, never
 * writes it.
 */
import type { Echo } from '../echo/echo.ts'
import { chaserTarget, type Enemy } from '../game/enemies.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import type { PlayerState } from '../physics/player.ts'
import type { GuardedWay } from './art-kit.ts'

/** Frames of life an Echo must have left for the way to count as clear: time to climb through. */
const WAY_LIFE_F = 45
/** How far from the Echo the bot may be to count as held by it, in tiles. */
const HOLD_TILES = 2.5
/**
 * How far short of `clear` the bot itself may be, in tiles. It never rests: it steps to and fro over the
 * middle of what it is after, 0.08 tiles at a time. So the limit is measured at what stands still, and the
 * bot gets more room than its steps need.
 */
const SWAY_TILES = 0.3
/** A bot farther off than this guards something else. */
const POST_TILES = 12

/** Of Pip, only where he is and whether he stands. The bot aims at the middle of his box, which is reused: this runs every step. */
type Pip = Pick<PlayerState, 'x' | 'y' | 'h' | 'vx'>
const PIP_BOX = { x: 0, y: 0, w: PLAYER_W, h: 0 }

/** The Chaser-Bot nearest to the hatch, or null when none is left. */
function guardOf(at: number, enemies: readonly Enemy[]): Enemy | null {
  let guard: Enemy | null = null
  let near = Infinity
  for (const e of enemies) {
    if (e.kind !== 'chaser-bot') continue
    const d = Math.abs(e.x + e.w / 2 - at)
    if (d >= near) continue
    guard = e
    near = d
  }
  return guard
}

/**
 * The Echo that holds the guard away from the hatch, and will for a moment yet, or null. The Echo must be at
 * least `clear` tiles from the hatch, and the bot all but that. Where the bot is after Pip and he stands
 * still, he must be that far as well. While he runs back the bot may turn after him for a moment; that
 * alone does not take the sign from him.
 */
export function wayHolder(way: GuardedWay, enemies: readonly Enemy[], echoes: readonly Echo[], player: Pip): Echo | null {
  const at = way.col * TILE
  const guard = guardOf(at, enemies)
  if (guard === null) return null
  const x = guard.x + guard.w / 2
  const off = Math.abs(x - at)
  if (off < (way.clear - SWAY_TILES) * TILE || off > POST_TILES * TILE) return null
  if (player.vx === 0 && Math.abs(player.x + PLAYER_W / 2 - at) < way.clear * TILE) {
    PIP_BOX.x = player.x
    PIP_BOX.y = player.y
    PIP_BOX.h = player.h
    if (chaserTarget(guard, PIP_BOX, echoes) === PIP_BOX) return null
  }
  for (const echo of echoes) {
    const middle = echo.x + echo.w / 2
    if (echo.life >= WAY_LIFE_F && Math.abs(middle - x) < HOLD_TILES * TILE && Math.abs(middle - at) >= way.clear * TILE) return echo
  }
  return null
}

/** True while the way up is free: an Echo holds the guard off, or there is no Chaser-Bot left. */
export function wayIsClear(way: GuardedWay, enemies: readonly Enemy[], echoes: readonly Echo[], player: Pip): boolean {
  return wayHolder(way, enemies, echoes, player) !== null || guardOf(way.col * TILE, enemies) === null
}
