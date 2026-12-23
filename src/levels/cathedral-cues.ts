// What 3-4's picture and its sound both go by, read off the simulation and never read back by it: how long the two
// bats are still away, how far Pip is past the cathedral's door, and when the moving wall has gone over his ghost.
import type { Echo } from '../echo/echo.ts'
import { GLOW_BAT_DIVE_SPEED, GLOW_BAT_RECOVER_F, GLOW_BAT_RETURN_SPEED, type Enemy } from '../game/enemies.ts'
import type { MovingWall } from '../game/walls.ts'
import { TILE } from '../physics/constants.ts'
import type { CathedralArt } from './art-kit.ts'

/** The bats' window from here on, in frames before the first of them is home: they are on their way. */
export const BATS_WARN_F = 74
/** From here on nobody who still stands under the window gets through it any more. */
export const BATS_LATE_F = 33

/** True for a bat whose home is in the window. */
export function hangsIn(window: CathedralArt['batWindow'], e: Enemy): boolean {
  const row = Math.round(e.baseY / TILE)
  return e.kind === 'glow-bat' && !e.dead && Math.round(e.baseX / TILE) === window.col && row >= window.fromRow && row <= window.toRow
}

/** Frames until a bat hangs in its place again, by the speeds of the rule; 0 while it is there. */
export function batHomeF(e: Enemy): number {
  const cx = e.x + e.w / 2
  const cy = e.y + e.h / 2
  const homeX = e.baseX + e.w / 2
  const homeY = e.baseY + e.h / 2
  if (e.batState === 'dive') {
    return (
      Math.hypot(e.batTargetX - cx, e.batTargetY - cy) / GLOW_BAT_DIVE_SPEED + GLOW_BAT_RECOVER_F + Math.hypot(e.batTargetX - homeX, e.batTargetY - homeY) / GLOW_BAT_RETURN_SPEED
    )
  }
  if (e.batState !== 'recover' && e.batState !== 'return') return 0
  return (e.batState === 'recover' ? GLOW_BAT_RECOVER_F - e.batTimer : 0) + Math.hypot(cx - homeX, cy - homeY) / GLOW_BAT_RETURN_SPEED
}

/** Frames until the first bat of the window is back: 0 while one hangs there, Infinity when there is none left. */
export function windowFreeF(window: CathedralArt['batWindow'], enemies: readonly Enemy[]): number {
  let least = Infinity
  for (let i = 0; i < enemies.length; i++) if (hangsIn(window, enemies[i])) least = Math.min(least, batHomeF(enemies[i]))
  return least
}

/** How far Pip is past the door, in px: negative before it. */
export function pastDoor(spec: CathedralArt['sunDoor'], playerX: number): number {
  return playerX - (spec.col + 1) * TILE
}
/** The shutters come together behind Pip over this stretch: open where he could still turn back into them. */
export const FOLLOW_FROM_PX = 20
export const FOLLOW_TO_PX = 58
/** How far the shutters have come out after Pip, 0 to 1. They run back when he does. */
export function shutterFollow(past: number): number {
  return Math.max(0, Math.min(1, (past - FOLLOW_FROM_PX) / (FOLLOW_TO_PX - FOLLOW_FROM_PX)))
}

/** True while the wall stands over the ghost. */
export function wallOver(wall: MovingWall, echo: Echo): boolean {
  return wall.x < echo.x + echo.w && wall.x + wall.w > echo.x && echo.y > wall.y && echo.y < wall.y + wall.h
}
