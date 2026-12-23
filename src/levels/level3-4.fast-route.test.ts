/**
 * Level 3-4's fast route: the expert's line, the shortest pause the bats let the clear survive and the
 * warp at the last door as soon as the bat's dive is over, measured through the real `stepSim`.
 */
import { describe, expect, it } from 'vitest'
import { createSim, stepSim } from '../game/sim.ts'
import { MEDAL_FACTOR } from '../game/medals.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { GOAL, findTile, isSolid, parseLevel, tileAt, type TileMap } from '../physics/tilemap.ts'
import { LEVEL_3_4_ROWS } from './level3-4.level.ts'
import { LEVEL_3_4_FAST_FRAMES, LEVEL_3_4_PROFILE, createLevel34FastRouteDriver, runLevel34FastRoute, runLevel34Route } from './level3-4.route.ts'
import { LEVEL_3_4_AUTOPILOT_FRAMES, LEVEL_3_4_MEDAL_TIMES } from './level3-4.times.ts'

const MAP = parseLevel(LEVEL_3_4_ROWS)

function overlapsSolid(map: TileMap, box: { x: number; y: number; w: number; h: number }): boolean {
  const firstCol = Math.floor(box.x / TILE)
  const lastCol = Math.floor((box.x + box.w - 1e-6) / TILE)
  const firstRow = Math.floor(box.y / TILE)
  const lastRow = Math.floor((box.y + box.h - 1e-6) / TILE)
  for (let row = firstRow; row <= lastRow; row++) {
    for (let col = firstCol; col <= lastCol; col++) if (isSolid(tileAt(map, col, row))) return true
  }
  return false
}

function inWorld(map: TileMap, box: { x: number; y: number; w: number; h: number }): boolean {
  return box.x >= 0 && box.y >= 0 && box.x + box.w <= map.cols * TILE && box.y + box.h <= map.rows * TILE
}

describe('level 3-4 fast route', () => {
  it('clears on the populated level with no death and no hit, on three Echoes', () => {
    const run = runLevel34FastRoute()
    expect([run.won, run.died, run.deaths, run.echoesPlaced, run.frames]).toEqual([true, false, 0, 3, LEVEL_3_4_FAST_FRAMES])
  })

  it('is a run of its own, faster than the careful one', () => {
    const fast = runLevel34FastRoute()
    const careful = runLevel34Route()
    expect(careful.frames).toBe(LEVEL_3_4_AUTOPILOT_FRAMES)
    expect(fast.frames).toBeLessThan(careful.frames)
  })

  it('is fast enough to earn the author medal, so the route and the medal table agree', () => {
    expect(runLevel34FastRoute().frames).toBeLessThanOrEqual(LEVEL_3_4_MEDAL_TIMES.author)
    expect(LEVEL_3_4_MEDAL_TIMES.silver).toBe(Math.round(LEVEL_3_4_AUTOPILOT_FRAMES * MEDAL_FACTOR))
  })

  it('holds the collision invariants on every frame', () => {
    const sim = createSim(MAP, undefined, LEVEL_3_4_PROFILE.rules)
    const driver = createLevel34FastRouteDriver()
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
    expect(frames).toBe(LEVEL_3_4_FAST_FRAMES)
  })

  it('pins the flags: the goal at the end of the nave past the last door', () => {
    expect(findTile(MAP, GOAL)).toEqual({ x: 82 * TILE, y: 28 * TILE })
  })
})
