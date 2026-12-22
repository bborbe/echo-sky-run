// A moving wall: a solid wall that sweeps along a horizontal track and back, on a fixed cycle.
//
// World 3's Prism Keeper crosses the arena behind a sweeping crystal wall, and 3-4 teaches that same
// moving wall first. No existing obstacle is a horizontally sweeping wall (a piston is vertical, a
// timed door stands still), so this is the smallest addition that works: a level writes a run of
// `M` cells in one row and the wall (16 px wide, 96 px tall — taller than the 85 px apex of a held
// sprint jump, so it is never jumped over) sweeps from the run's right end to its left end and back.
//
// Pure and DOM-free: the wall's position is a function of the frame, so the fixed step stays
// deterministic and two runs of the same input see the same wall.

import { TILE } from '../physics/constants.ts'
import { MOVING_WALL, tileAt, type TileMap } from '../physics/tilemap.ts'

/** The wall is one tile wide and eight tiles tall (128 px): from the floor it reaches a map-top
 * ceiling, so neither a jump from a higher ledge nor one from an Echo step clears it. */
export const MOVING_WALL_W = 16
export const MOVING_WALL_H = 128
/** One sweep right → left → right: 5 s, so the wall moves about 1.3 px/f over a ten-tile track. */
export const MOVING_WALL_PERIOD_F = 300

export interface MovingWall {
  /** The leftmost left edge, at the run's first cell. */
  readonly minX: number
  /** The rightmost left edge, at the run's last cell. */
  readonly maxX: number
  readonly y: number
  readonly w: number
  readonly h: number
  readonly phase: number
  /** The left edge this frame. */
  x: number
  /** The left edge last frame, for the push a sweeping wall gives the player. */
  prevX: number
  /** The collision box of this frame, reused so the per-frame path allocates nothing. */
  readonly box: { x: number; y: number; w: number; h: number }
}

/**
 * Read the level's moving-wall tracks: each run of `M` cells in a row is one track, and the wall
 * spans six tiles up from the run's row (feet-anchored like a door: the run's row is the wall's
 * bottom cell). Called once at level load.
 */
export function createWalls(map: TileMap): MovingWall[] {
  const walls: MovingWall[] = []
  for (let row = 0; row < map.rows; row++) {
    let col = 0
    while (col < map.cols) {
      if (tileAt(map, col, row) !== MOVING_WALL) {
        col += 1
        continue
      }
      let end = col
      while (end + 1 < map.cols && tileAt(map, end + 1, row) === MOVING_WALL) end += 1
      const y = (row + 1) * TILE - MOVING_WALL_H
      const startX = movingWallXAt(col * TILE, end * TILE, 0)
      walls.push({
        minX: col * TILE,
        maxX: end * TILE,
        y,
        w: MOVING_WALL_W,
        h: MOVING_WALL_H,
        phase: 0,
        x: startX,
        prevX: startX,
        box: { x: startX, y, w: MOVING_WALL_W, h: MOVING_WALL_H },
      })
      col = end + 1
    }
  }
  return walls
}

/** The sweep: starts at the right end, sweeps left to the left end in the first half, then back. */
function movingWallXAt(minX: number, maxX: number, frame: number, phase = 0): number {
  const range = maxX - minX
  if (range <= 0) return minX
  const t = (((frame + phase) % MOVING_WALL_PERIOD_F) + MOVING_WALL_PERIOD_F) % MOVING_WALL_PERIOD_F
  const c = t / MOVING_WALL_PERIOD_F
  const pos = c < 0.5 ? 1 - 2 * c : 2 * c - 1
  return minX + range * pos
}

/** The wall's left edge at `frame`. */
export function movingWallX(wall: MovingWall, frame: number): number {
  return movingWallXAt(wall.minX, wall.maxX, frame, wall.phase)
}
