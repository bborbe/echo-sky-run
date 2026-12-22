/**
 * Level 1-1's scripted route, measured through the real `stepSim`.
 *
 * First Flight turns round at the mill, so its route is the level's own waypoint plan rather than
 * the general rightward autopilot. The route must clear the populated level with no death, hold the
 * collision invariants on every frame, add no blind landing, and beat the recorded casual run
 * (`RUN` in `level1-1.test.ts`, 1598 f) while earning the author medal.
 */

import { describe, expect, it } from 'vitest'
import { TOOLKIT_VIEWPORT } from '../toolkit/autopilot.ts'
import { createSim, stepSim } from '../game/sim.ts'
import { MEDAL_FACTOR } from '../game/medals.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { isSolid, parseLevel, tileAt, type TileMap } from '../physics/tilemap.ts'
import { logicalViewWidth } from '../render/camera.ts'
import { blindJumps } from '../toolkit/blind-jump.ts'
import { LEVEL_1_1_ROWS, LEVEL_1_1_SECTION_BOUNDS } from './level1-1.level.ts'
import {
  LEVEL_1_1_AUTOPILOT_FRAMES,
  LEVEL_1_1_CASUAL_FRAMES,
  LEVEL_1_1_MEDAL_TIMES,
} from './level1-1.times.ts'
import { createLevel11RouteDriver, LEVEL_1_1_FAST_FRAMES, runLevel11FastRoute } from './level1-1.route.ts'

const MAP = parseLevel(LEVEL_1_1_ROWS)
const VIEW_W = logicalViewWidth(TOOLKIT_VIEWPORT.width, TOOLKIT_VIEWPORT.height)

/** A box overlapping a solid tile, with the tile-edge epsilon so a box ending on a boundary is clear. */
function overlapsSolid(map: TileMap, box: { x: number; y: number; w: number; h: number }): boolean {
  const firstCol = Math.floor(box.x / TILE)
  const lastCol = Math.floor((box.x + box.w - 1e-6) / TILE)
  const firstRow = Math.floor(box.y / TILE)
  const lastRow = Math.floor((box.y + box.h - 1e-6) / TILE)
  for (let row = firstRow; row <= lastRow; row++) {
    for (let col = firstCol; col <= lastCol; col++) {
      if (isSolid(tileAt(map, col, row))) return true
    }
  }
  return false
}

/** A box inside the world's bounds. */
function inWorld(map: TileMap, box: { x: number; y: number; w: number; h: number }): boolean {
  return box.x >= 0 && box.x + box.w <= map.cols * TILE && box.y >= 0 && box.y + box.h <= map.rows * TILE
}

describe('level 1-1 fast route', () => {
  it('clears on the populated level with no deaths and three Echoes', () => {
    const run = runLevel11FastRoute()

    expect(run.won).toBe(true)
    expect(run.died).toBe(false)
    expect(run.deaths).toBe(0)
    expect(run.echoesPlaced).toBe(3)
    expect(run.frames).toBe(LEVEL_1_1_FAST_FRAMES)
  })

  it('clears faster than the recorded casual run', () => {
    const run = runLevel11FastRoute()

    // The scripted route (1407 f) is shorter than the recorded First Flight run (1598 f); the old
    // 40–50 % designer-band expectation belonged to the retired layout and is not re-invented.
    expect(run.frames).toBeLessThan(LEVEL_1_1_CASUAL_FRAMES)
    expect(LEVEL_1_1_FAST_FRAMES).toBe(LEVEL_1_1_AUTOPILOT_FRAMES)
  })

  it('is fast enough to earn the author medal, so the route and the medal table agree', () => {
    const run = runLevel11FastRoute()
    expect(run.frames).toBeLessThanOrEqual(LEVEL_1_1_MEDAL_TIMES.author)
  })

  it('holds the collision invariants on every frame', () => {
    const sim = createSim(MAP)
    const driver = createLevel11RouteDriver()
    let frames = 0

    for (let frame = 0; frame < 4000; frame++) {
      stepSim(sim, driver.input(sim))
      const box = { x: sim.player.x, y: sim.player.y, w: PLAYER_W, h: sim.player.h }
      expect(inWorld(MAP, box)).toBe(true)
      expect(overlapsSolid(MAP, box)).toBe(false)
      frames += 1
      if (sim.goalReached || sim.deaths > 0) break
    }

    expect(sim.goalReached).toBe(true)
    expect(sim.deaths).toBe(0)
    expect(frames).toBe(LEVEL_1_1_FAST_FRAMES)
  })

  it('adds no blind landing', () => {
    const route = runLevel11FastRoute()
    expect(blindJumps(route.takeoffs, VIEW_W)).toEqual([])
  })

  it('splits at the level own beats, in order', () => {
    expect(LEVEL_1_1_SECTION_BOUNDS.length).toBe(3)
    expect([...LEVEL_1_1_SECTION_BOUNDS].sort((a, b) => a - b)).toEqual([...LEVEL_1_1_SECTION_BOUNDS])
    expect(tileAt(MAP, 23, 15)).toBe('=')
    expect(LEVEL_1_1_SECTION_BOUNDS[0]).toBe(23 * TILE)
  })

  it('keeps the recorded medal factor the source of the thresholds', () => {
    // MEDAL_FACTOR is the project-wide factor measured from the old 1-1 operator run; the new
    // level's thresholds are `medalTimes(route frames)` with that same factor.
    expect(MEDAL_FACTOR).toBeCloseTo(1020 / 540, 12)
    expect(LEVEL_1_1_MEDAL_TIMES.silver).toBe(Math.round(LEVEL_1_1_AUTOPILOT_FRAMES * MEDAL_FACTOR))
  })
})
