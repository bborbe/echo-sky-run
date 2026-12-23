// What 3-4's picture and its sound both go by, read off the simulation and never read back by it: when a lift is about
// to crush, how long the two bats are still away, how far Pip is past the cathedral's door, and when the moving wall has
// gone over his ghost.
import type { Echo } from '../echo/echo.ts'
import { GLOW_BAT_DIVE_SPEED, GLOW_BAT_RECOVER_F, GLOW_BAT_RETURN_SPEED, type Enemy } from '../game/enemies.ts'
import { PISTON_HALF_F } from '../game/props.ts'
import type { MovingWall } from '../game/walls.ts'
import { TILE } from '../physics/constants.ts'
import type { CathedralArt } from './art-kit.ts'

/**
 * A lift kills under its deck on the way down only. Its alarm begins this many frames into its cycle, 34 before it turns:
 * a Super Pip in the middle of its foot has to set off by frame 65 and a Small one by frame 80, and this leaves either
 * of them 0.6 s to see it.
 */
export const LIFT_WARN_FROM_F = 26
export type LiftSays = 'calm' | 'warn' | 'falls'
export function liftSays(t: number): LiftSays {
  return t >= PISTON_HALF_F ? 'falls' : t >= LIFT_WARN_FROM_F ? 'warn' : 'calm'
}

/**
 * How far to the left of its place a diving bat has to be for the way under it to be free: from here on a jump gets
 * through from anywhere right under the window. Six frames earlier it does not from the furthest such place.
 */
export const BATS_CLEAR_PX = 32

/** The bats' window from here on, in frames before the first of them is home: they are on their way. */
export const BATS_WARN_F = 74
/** Too late from here on. The sign is a little early: a jump still gets through for 1 to 8 frames more, depending on where he stands. */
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

/** True when no bat is in the way of a jump any more: every one of the window is dead, down, or far enough off in its dive. */
export function windowClear(window: CathedralArt['batWindow'], enemies: readonly Enemy[]): boolean {
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i]
    if (!hangsIn(window, e) || e.batState === 'recover' || e.batState === 'return') continue
    if (e.batState !== 'dive' || e.baseX - e.x < BATS_CLEAR_PX) return false
  }
  return true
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

/** True while the wall is left of the ghost, clear of it: a warp now brings Pip out past the wall. */
export function wallPassed(wall: MovingWall, echo: Echo): boolean {
  return wall.x + wall.w <= echo.x
}
