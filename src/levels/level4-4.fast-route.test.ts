/**
 * Level 4-4's fast route: the expert's line, measured through the real `stepSim`.
 *
 * It is another run than the careful route the medal base is read from: it holds the run key through every walk and
 * jump, and takes the first frame of each clock's safe window that it arrives in. So "it earns the author medal" can
 * fail when either changes.
 */

import { describe, expect, it } from 'vitest'
import { TOOLKIT_VIEWPORT } from '../toolkit/autopilot.ts'
import { createSim, stepSim, type SimInput } from '../game/sim.ts'
import { MEDAL_FACTOR } from '../game/medals.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { GOAL, findTile, isSolid, parseLevel, tileAt, type TileMap } from '../physics/tilemap.ts'
import { logicalViewWidth } from '../render/camera.ts'
import { blindJumps } from '../toolkit/blind-jump.ts'
import { FLAG_COLS, LEVEL_4_4_ROWS, LEVEL_4_4_SECTION_BOUNDS } from './level4-4.level.ts'
import { LEVEL_4_4_FAST_FRAMES, LEVEL_4_4_PROFILE, createLevel44FastRouteDriver, runLevel44FastRoute, runLevel44Route } from './level4-4.route.ts'
import { LEVEL_4_4_AUTOPILOT_FRAMES, LEVEL_4_4_MEDAL_TIMES } from './level4-4.times.ts'

const MAP = parseLevel(LEVEL_4_4_ROWS)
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

describe('level 4-4 fast route', () => {
  it('clears on the populated level with no death and no hit, on five Echoes', () => {
    const record: SimInput[] = []
    const run = runLevel44FastRoute({ record })

    expect(run.won).toBe(true)
    expect(run.died).toBe(false)
    expect(run.deaths).toBe(0)
    expect(record.filter((input) => input.echoPressed)).toHaveLength(5)
    expect(run.frames).toBe(LEVEL_4_4_FAST_FRAMES)
  })

  it('is a run of its own, faster than the careful one, and really runs', () => {
    const fast = runLevel44FastRoute()
    const careful = runLevel44Route()
    // Measured: 2308 f against 2602 f, 11 % less. Both wait on the same clocks; the fast line runs and takes the first safe frame.
    expect(careful.frames).toBe(LEVEL_4_4_AUTOPILOT_FRAMES)
    expect(fast.frames / careful.frames).toBeLessThanOrEqual(0.9)
    expect(fast.frames / careful.frames).toBeGreaterThanOrEqual(0.6)
    const record: SimInput[] = []
    runLevel44FastRoute({ record })
    // He runs where he walks: the careful route holds the run key on none of its frames.
    expect(record.filter((input) => input.sprint).length).toBeGreaterThan(900)
  })

  it('is fast enough to earn the author medal, so the route and the medal table agree', () => {
    expect(runLevel44FastRoute().frames).toBeLessThanOrEqual(LEVEL_4_4_MEDAL_TIMES.author)
    expect(LEVEL_4_4_MEDAL_TIMES.silver).toBe(Math.round(LEVEL_4_4_AUTOPILOT_FRAMES * MEDAL_FACTOR))
  })

  it('holds the collision invariants on every frame', () => {
    const sim = createSim(MAP, undefined, LEVEL_4_4_PROFILE.rules)
    const driver = createLevel44FastRouteDriver()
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
    expect(frames).toBe(LEVEL_4_4_FAST_FRAMES)
  })

  it('adds no blind landing', () => {
    expect(blindJumps(runLevel44FastRoute().takeoffs, VIEW_W)).toEqual([])
  })

  it('pins the sections and the flags: before the saw’s shaft, on the saw’s ledge, behind the stream’s wall, before the eel, in the hall and on the rim, and the goal', () => {
    expect(LEVEL_4_4_SECTION_BOUNDS.map((x) => x / TILE)).toEqual([29, 43, 59, 83, 91, 113])
    expect(FLAG_COLS).toEqual([29, 43, 59, 83, 91, 113])
    expect(findTile(MAP, GOAL)).toEqual({ x: 133 * TILE, y: 14 * TILE })
  })
})
