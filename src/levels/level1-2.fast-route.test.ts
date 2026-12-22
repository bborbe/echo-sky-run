/**
 * Level 1-2's scripted route, measured through the real `stepSim`.
 *
 * The route must clear the populated level with no death, hold the collision invariants on every frame,
 * add no blind landing, and beat the recorded casual run (`RUN` in `level1-2.test.ts`, 1707 f) while
 * earning the author medal.
 */

import { describe, expect, it } from 'vitest'
import { TOOLKIT_VIEWPORT } from '../toolkit/autopilot.ts'
import { createSim, stepSim } from '../game/sim.ts'
import { MEDAL_FACTOR } from '../game/medals.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { isSolid, parseLevel, tileAt, type TileMap } from '../physics/tilemap.ts'
import { logicalViewWidth } from '../render/camera.ts'
import { blindJumps } from '../toolkit/blind-jump.ts'
import { LEVEL_1_2_ROWS } from './level1-2.level.ts'
import { LEVEL_1_2_AUTOPILOT_FRAMES, LEVEL_1_2_CASUAL_FRAMES, LEVEL_1_2_MEDAL_TIMES } from './level1-2.times.ts'
import { createLevel12RouteDriver, level12RouteInputs, runLevel12Route } from './level1-2.route.ts'

const MAP = parseLevel(LEVEL_1_2_ROWS)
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

describe('level 1-2 fast route', () => {
  it('clears on the populated level with no deaths and four Echoes', () => {
    const run = runLevel12Route()

    expect(run.won).toBe(true)
    expect(run.died).toBe(false)
    expect(run.deaths).toBe(0)
    expect(run.echoesPlaced).toBe(4)
    expect(run.frames).toBe(LEVEL_1_2_AUTOPILOT_FRAMES)
  })

  it('clears faster than the recorded casual run, without a sprint', () => {
    expect(runLevel12Route().frames).toBeLessThan(LEVEL_1_2_CASUAL_FRAMES)
    expect(level12RouteInputs().some((input) => input.sprint)).toBe(false)
  })

  it('is fast enough to earn the author medal, so the route and the medal table agree', () => {
    expect(runLevel12Route().frames).toBeLessThanOrEqual(LEVEL_1_2_MEDAL_TIMES.author)
    expect(LEVEL_1_2_MEDAL_TIMES.silver).toBe(Math.round(LEVEL_1_2_AUTOPILOT_FRAMES * MEDAL_FACTOR))
  })

  it('holds the collision invariants on every frame', () => {
    const sim = createSim(MAP)
    const driver = createLevel12RouteDriver()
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
    expect(frames).toBe(LEVEL_1_2_AUTOPILOT_FRAMES)
  })

  it('adds no blind landing', () => {
    expect(blindJumps(runLevel12Route().takeoffs, VIEW_W)).toEqual([])
  })
})
