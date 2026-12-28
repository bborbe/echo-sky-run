/**
 * Level 4-2's fast route: the expert's line, measured through the real `stepSim`.
 *
 * It is another run than the careful route the medal base is read from: it holds the run key throughout and
 * goes into the water at the first moment that leads through. So "it earns the author medal" can fail when either changes.
 */

import { describe, expect, it } from 'vitest'
import { TOOLKIT_VIEWPORT } from '../toolkit/autopilot.ts'
import { createSim, stepSim, type SimInput } from '../game/sim.ts'
import { MEDAL_FACTOR } from '../game/medals.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { GOAL, findTile, isSolid, parseLevel, tileAt, type TileMap } from '../physics/tilemap.ts'
import { logicalViewWidth } from '../render/camera.ts'
import { blindJumps } from '../toolkit/blind-jump.ts'
import { FLAG_COLS, LEVEL_4_2_ROWS, LEVEL_4_2_SECTION_BOUNDS } from './level4-2.level.ts'
import { LEVEL_4_2_FAST_FRAMES, LEVEL_4_2_FAST_ROUTE, LEVEL_4_2_PROFILE, runLevel42FastRoute, runLevel42Route } from './level4-2.route.ts'
import { LEVEL_4_2_AUTOPILOT_FRAMES, LEVEL_4_2_MEDAL_TIMES } from './level4-2.times.ts'
import { createRouteDriver } from './scripted-route.ts'

const MAP = parseLevel(LEVEL_4_2_ROWS)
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

/** A box inside the world's bounds, its top too: over that he would be out of the picture. */
function inWorld(map: TileMap, box: { x: number; y: number; w: number; h: number }): boolean {
  return box.x >= 0 && box.y >= 0 && box.x + box.w <= map.cols * TILE && box.y + box.h <= map.rows * TILE
}

describe('level 4-2 fast route', () => {
  it('clears on the populated level with no death and no hit, on five Echoes', () => {
    const record: SimInput[] = []
    const run = runLevel42FastRoute({ record })

    expect(run.won).toBe(true)
    expect(run.died).toBe(false)
    expect(run.deaths).toBe(0)
    // Counted by the key: the run counts a longer list, and the pit's Echo goes on the frame the last one comes.
    expect(record.filter((input) => input.echoPressed)).toHaveLength(5)
    expect(run.frames).toBe(LEVEL_4_2_FAST_FRAMES)
  })

  it('is a run of its own, faster than the careful one', () => {
    const fast = runLevel42FastRoute()
    const careful = runLevel42Route()
    // Measured: 1830 f against 2138 f, 14 % less. Both wait on the same clocks, and the streams carry both at one speed.
    expect(careful.frames).toBe(LEVEL_4_2_AUTOPILOT_FRAMES)
    expect(fast.frames / careful.frames).toBeLessThanOrEqual(0.9)
    expect(fast.frames / careful.frames).toBeGreaterThanOrEqual(0.6)
    expect(LEVEL_4_2_FAST_ROUTE.every((move) => move.sprint === true)).toBe(true)
  })

  it('is fast enough to earn the author medal, so the route and the medal table agree', () => {
    expect(runLevel42FastRoute().frames).toBeLessThanOrEqual(LEVEL_4_2_MEDAL_TIMES.author)
    // The thresholds stay as stored: silver is the 2164-frame base times the factor, not today's faster route.
    expect(LEVEL_4_2_MEDAL_TIMES.silver).toBe(Math.round(2164 * MEDAL_FACTOR))
  })

  it('holds the collision invariants on every frame', () => {
    const sim = createSim(MAP, undefined, LEVEL_4_2_PROFILE.rules)
    const driver = createRouteDriver(LEVEL_4_2_FAST_ROUTE)
    let frames = 0
    let hits = 0

    for (let frame = 0; frame < 4000; frame++) {
      stepSim(sim, driver.input(sim))
      const box = { x: sim.player.x, y: sim.player.y, w: PLAYER_W, h: sim.player.h }
      expect(inWorld(MAP, box)).toBe(true)
      expect(overlapsSolid(MAP, box)).toBe(false)
      if (sim.invuln > 0) hits += 1
      frames += 1
      if (sim.goalReached || sim.deaths > 0) break
    }

    expect(sim.goalReached).toBe(true)
    expect(sim.deaths).toBe(0)
    expect(hits).toBe(0)
    expect(frames).toBe(LEVEL_4_2_FAST_FRAMES)
  })

  it('adds no blind landing', () => {
    expect(blindJumps(runLevel42FastRoute().takeoffs, VIEW_W)).toEqual([])
  })

  it('pins the sections and the flags: behind the first stream, at the first eel, at the pit, at the last flag, and the goal', () => {
    expect(LEVEL_4_2_SECTION_BOUNDS.map((x) => x / TILE)).toEqual([41, 81, 121, 141])
    expect(FLAG_COLS).toEqual([42, 81, 121, 141])
    expect(findTile(MAP, GOAL)).toEqual({ x: 163 * TILE, y: 17 * TILE })
  })
})
