/**
 * Level 2-3's fast route: the expert's line, measured through the real `stepSim`.
 *
 * It is another run than the careful route the medal base is read from: it holds the run key wherever it does
 * not have to stop and turn, leaps from the container instead of riding it to its end, and jumps for the gulls
 * out of the run. So "it earns the author medal" can fail when either changes.
 */

import { describe, expect, it } from 'vitest'
import { TOOLKIT_VIEWPORT } from '../toolkit/autopilot.ts'
import { createSim, stepSim } from '../game/sim.ts'
import { MEDAL_FACTOR } from '../game/medals.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { GOAL, findTile, isSolid, parseLevel, tileAt, type TileMap } from '../physics/tilemap.ts'
import { logicalViewWidth } from '../render/camera.ts'
import { blindJumps } from '../toolkit/blind-jump.ts'
import { FLAG_COLS, LEVEL_2_3_ROWS, LEVEL_2_3_SECTION_BOUNDS } from './level2-3.level.ts'
import { LEVEL_2_3_FAST_FRAMES, LEVEL_2_3_FAST_ROUTE, LEVEL_2_3_PROFILE, runLevel23FastRoute, runLevel23Route } from './level2-3.route.ts'
import { LEVEL_2_3_AUTOPILOT_FRAMES, LEVEL_2_3_MEDAL_TIMES } from './level2-3.times.ts'
import { createRouteDriver } from './scripted-route.ts'

const MAP = parseLevel(LEVEL_2_3_ROWS)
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

describe('level 2-3 fast route', () => {
  it('clears on the populated level with no death and no hit, on three Echoes', () => {
    const run = runLevel23FastRoute()

    expect(run.won).toBe(true)
    expect(run.died).toBe(false)
    expect(run.deaths).toBe(0)
    expect(run.echoesPlaced).toBe(3)
    expect(run.frames).toBe(LEVEL_2_3_FAST_FRAMES)
  })

  it('is a run of its own, faster than the careful one', () => {
    const fast = runLevel23FastRoute()
    const careful = runLevel23Route()
    // Measured: 2095 f against 3036 f, 31 % less: most of it is waiting the careful one does for the cargo.
    expect(careful.frames).toBe(LEVEL_2_3_AUTOPILOT_FRAMES)
    expect(fast.frames / careful.frames).toBeLessThanOrEqual(0.8)
    expect(fast.frames / careful.frames).toBeGreaterThanOrEqual(0.6)
    // All three Echoes are slow ones, and the run key is held on most of the other moves.
    const echoes = LEVEL_2_3_FAST_ROUTE.filter((move) => move.echo === true)
    expect(echoes.map((move) => move.sprint === true)).toEqual([false, false, false])
    expect(LEVEL_2_3_FAST_ROUTE.filter((move) => move.sprint === true).length).toBeGreaterThan(LEVEL_2_3_FAST_ROUTE.length / 2)
  })

  it('is fast enough to earn the author medal, so the route and the medal table agree', () => {
    expect(runLevel23FastRoute().frames).toBeLessThanOrEqual(LEVEL_2_3_MEDAL_TIMES.author)
    expect(LEVEL_2_3_MEDAL_TIMES.silver).toBe(Math.round(LEVEL_2_3_AUTOPILOT_FRAMES * MEDAL_FACTOR))
  })

  it('holds the collision invariants on every frame', () => {
    const sim = createSim(MAP, undefined, LEVEL_2_3_PROFILE.rules)
    const driver = createRouteDriver(LEVEL_2_3_FAST_ROUTE)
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
    expect(frames).toBe(LEVEL_2_3_FAST_FRAMES)
  })

  it('adds no blind landing', () => {
    expect(blindJumps(runLevel23FastRoute().takeoffs, VIEW_W)).toEqual([])
  })

  it('pins the sections and the flags: past the hatch, past the lift, at the last flag, and the goal', () => {
    expect(LEVEL_2_3_SECTION_BOUNDS.map((x) => x / TILE)).toEqual([63, 94, 123])
    expect(FLAG_COLS).toEqual([16, 45, 63, 94, 123])
    expect(findTile(MAP, GOAL)).toEqual({ x: 169 * TILE, y: 11 * TILE })
  })
})
