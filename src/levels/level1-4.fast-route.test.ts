/**
 * Level 1-4's fast route: the expert's line, measured through the real `stepSim`.
 *
 * It is another run than the careful route the medal base is read from: it sprints, passes both presses in one
 * dash, and leaves two of its three Echoes at a run. So "it earns the author medal" can fail when either changes.
 */

import { describe, expect, it } from 'vitest'
import { TOOLKIT_VIEWPORT } from '../toolkit/autopilot.ts'
import { createSim, stepSim } from '../game/sim.ts'
import { MEDAL_FACTOR } from '../game/medals.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { GOAL, findTile, isSolid, parseLevel, tileAt, type TileMap } from '../physics/tilemap.ts'
import { logicalViewWidth } from '../render/camera.ts'
import { blindJumps } from '../toolkit/blind-jump.ts'
import { FLAG, LEVEL_1_4_ROWS, LEVEL_1_4_SECTION_BOUNDS } from './level1-4.level.ts'
import { LEVEL_1_4_FAST_FRAMES, LEVEL_1_4_FAST_ROUTE, runLevel14FastRoute, runLevel14Route } from './level1-4.route.ts'
import { LEVEL_1_4_AUTOPILOT_FRAMES, LEVEL_1_4_CASUAL_FRAMES, LEVEL_1_4_MEDAL_TIMES } from './level1-4.times.ts'
import { createRouteDriver } from './scripted-route.ts'

const MAP = parseLevel(LEVEL_1_4_ROWS)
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

describe('level 1-4 fast route', () => {
  it('clears on the populated level with no death and no hit, on three Echoes', () => {
    const run = runLevel14FastRoute()

    expect(run.won).toBe(true)
    expect(run.died).toBe(false)
    expect(run.deaths).toBe(0)
    expect(run.echoesPlaced).toBe(3)
    expect(run.frames).toBe(LEVEL_1_4_FAST_FRAMES)
  })

  it('is a run of its own, a good deal faster than the careful one and than the recorded casual run', () => {
    const fast = runLevel14FastRoute()
    const careful = runLevel14Route()
    // Measured: 1017 f against 1453 f, 30 % less, and 40 % less than the casual 1690 f. The pistons set the pace
    // of both: an expert gains whole turns of theirs, two seconds each.
    expect(careful.frames).toBe(LEVEL_1_4_AUTOPILOT_FRAMES)
    expect(fast.frames / careful.frames).toBeLessThanOrEqual(0.75)
    expect(fast.frames / careful.frames).toBeGreaterThanOrEqual(0.65)
    expect(fast.frames / LEVEL_1_4_CASUAL_FRAMES).toBeLessThanOrEqual(0.65)
    expect(LEVEL_1_4_FAST_ROUTE.every((move) => move.sprint === true)).toBe(true)
  })

  it('is fast enough to earn the author medal, so the route and the medal table agree', () => {
    expect(runLevel14FastRoute().frames).toBeLessThanOrEqual(LEVEL_1_4_MEDAL_TIMES.author)
    expect(LEVEL_1_4_MEDAL_TIMES.silver).toBe(Math.round(LEVEL_1_4_AUTOPILOT_FRAMES * MEDAL_FACTOR))
    // And the author time is no gift: the recorded casual run misses it.
    expect(LEVEL_1_4_CASUAL_FRAMES).toBeGreaterThan(LEVEL_1_4_MEDAL_TIMES.author)
  })

  it('holds the collision invariants on every frame', () => {
    const sim = createSim(MAP)
    const driver = createRouteDriver(LEVEL_1_4_FAST_ROUTE)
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
    expect(frames).toBe(LEVEL_1_4_FAST_FRAMES)
  })

  it('adds no blind landing', () => {
    expect(blindJumps(runLevel14FastRoute().takeoffs, VIEW_W)).toEqual([])
  })

  it('pins the sections and the flags: the mill’s door, the block over the first lift, the gate, and the bell', () => {
    expect(LEVEL_1_4_SECTION_BOUNDS.map((x) => x / TILE)).toEqual([34, 54, 59])
    expect(FLAG).toEqual({
      field: { col: 16, row: 34 },
      hall: { col: 37, row: 36 },
      press: { col: 53, row: 25 },
      terrace: { col: 60, row: 11 },
    })
    expect(findTile(MAP, GOAL)).toEqual({ x: 74 * TILE, y: 7 * TILE })
  })
})
