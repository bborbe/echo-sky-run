/**
 * Whether the guarded way is free: the one condition behind everything that tells the player to go. The
 * chevrons, the trail that turns round (`src/render/art/hatch.ts`) and the sound (`src/audio/events.ts`)
 * all ask it, so none of them can say "go" while another does not. Pure: it reads the simulation, never
 * writes it.
 */
import type { Echo } from '../echo/echo.ts'
import type { Enemy } from '../game/enemies.ts'
import { TILE } from '../physics/constants.ts'
import type { GuardedWay } from './art-kit.ts'

/** Frames of life an Echo must have left for the way to count as clear: time to climb through. */
const WAY_LIFE_F = 45

/** True while an Echo holds a Chaser-Bot at least `clear` tiles from the hatch, and will for a moment yet. */
export function wayIsClear(way: GuardedWay, enemies: readonly Enemy[], echoes: readonly Echo[]): boolean {
  const at = way.col * TILE
  let guard: number | null = null
  for (const e of enemies) {
    if (e.kind !== 'chaser-bot') continue
    const x = e.x + e.w / 2
    if (guard === null || Math.abs(x - at) < Math.abs(guard - at)) guard = x
  }
  if (guard === null) return true
  if (Math.abs(guard - at) < way.clear * TILE) return false
  for (const echo of echoes) {
    if (echo.life >= WAY_LIFE_F && Math.abs(echo.x + echo.w / 2 - guard) < 2.5 * TILE) return true
  }
  return false
}
