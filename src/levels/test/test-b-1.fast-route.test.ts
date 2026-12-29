/**
 * B-1 "The Bell Stair"'s fast route: the expert's line, measured through the real `stepSim`.
 *
 * It is another run than the designer route the medal base is read from: the run key is held wherever it
 * can be held, the first safe frame is taken at each window, and step 1b's Dream-Eater is stomped on the
 * first pass. It clears the populated room with no death and earns the author medal.
 */

import { describe, expect, it } from 'vitest'
import { createSim, stepSim } from '../../game/sim.ts'
import { PLAYER_W, TILE } from '../../physics/constants.ts'
import { isSolid, parseLevel, tileAt, type TileMap } from '../../physics/tilemap.ts'
import { logicalViewWidth } from '../../render/camera.ts'
import { TOOLKIT_VIEWPORT } from '../../toolkit/autopilot.ts'
import { blindJumps } from '../../toolkit/blind-jump.ts'
import { LEVEL_ROWS } from './test-b-1.level.ts'
import {
  createTestB1FastRouteDriver,
  runTestB1FastRoute,
  runTestB1Route,
  TEST_B_1_FAST_FRAMES,
  TEST_B_1_PROFILE,
  testB1FastRouteInputs,
} from './test-b-1.route.ts'
import { TEST_B_1_AUTOPILOT_FRAMES, TEST_B_1_MEDAL_TIMES } from './test-b-1.times.ts'

const MAP = parseLevel(LEVEL_ROWS)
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

describe('B-1 fast route', () => {
  it('clears on the populated room with no death, on ten Echoes, in the stored time', () => {
    const run = runTestB1FastRoute()
    expect([run.won, run.died, run.deaths, run.echoesPlaced, run.frames]).toEqual([true, false, 0, 10, TEST_B_1_FAST_FRAMES])
  })

  it('is a run of its own, faster than the designer route', () => {
    const fast = runTestB1FastRoute()
    const careful = runTestB1Route()
    expect(careful.frames).toBe(TEST_B_1_AUTOPILOT_FRAMES)
    expect(fast.frames).toBeLessThan(careful.frames)
    // Measured: 2342 f against 2587 f, 9.5 % shorter.
    expect(fast.frames / careful.frames).toBeLessThanOrEqual(0.91)
    // The run key is held where it can be held.
    const inputs = testB1FastRouteInputs()
    expect(inputs).toHaveLength(TEST_B_1_FAST_FRAMES)
    expect(inputs.filter((input) => input.sprint).length).toBeGreaterThan(600)
  })

  it('is fast enough to earn the author medal, so the route and the medal table agree', () => {
    expect(runTestB1FastRoute().frames).toBeLessThanOrEqual(TEST_B_1_MEDAL_TIMES.author)
  })

  it('holds the collision invariants on every frame', () => {
    const sim = createSim(MAP, undefined, TEST_B_1_PROFILE.rules)
    const driver = createTestB1FastRouteDriver()
    let frames = 0
    const bad: string[] = []
    for (let frame = 0; frame < 4000 && !sim.goalReached && sim.deaths === 0; frame++) {
      stepSim(sim, driver.input(sim))
      frames = frame + 1
      const box = { x: sim.player.x, y: sim.player.y, w: PLAYER_W, h: sim.player.h }
      if (box.x < 0 || box.x + box.w > MAP.cols * TILE || box.y < 0 || box.y + box.h > MAP.rows * TILE || overlapsSolid(MAP, box)) {
        bad.push(`frame ${sim.frames} at ${box.x},${box.y}`)
      }
    }
    expect(bad).toEqual([])
    expect({ won: sim.goalReached, deaths: sim.deaths, frames }).toEqual({ won: true, deaths: 0, frames: TEST_B_1_FAST_FRAMES })
  })

  it('adds no blind landing', () => {
    expect(blindJumps(runTestB1FastRoute().takeoffs, VIEW_W)).toEqual([])
  })
})
