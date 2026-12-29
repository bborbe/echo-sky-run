/**
 * B-4 "The Thirteenth Hour"'s fast route: the expert's line, measured through the real `stepSim`.
 *
 * It is the paper's own route with the 30-frame pause kept only in steps 1a and 1b (where the dash search
 * and the blades need it) and none at the waits of steps 2–5: 2196 f (36.6 s), 7.6 % shorter than the
 * designer run (2376 f). It clears the populated room with no death, claims the same five flags, places
 * the same four Echoes (three of them warped back to), and earns the author medal.
 */

import { describe, expect, it } from 'vitest'
import { medalFor } from '../../game/medals.ts'
import { createSim, stepSim } from '../../game/sim.ts'
import { PLAYER_W, TILE } from '../../physics/constants.ts'
import { isSolid, parseLevel, tileAt, type TileMap } from '../../physics/tilemap.ts'
import { logicalViewWidth } from '../../render/camera.ts'
import { TOOLKIT_VIEWPORT } from '../../toolkit/autopilot.ts'
import { blindJumps, unseenFalls } from '../../toolkit/blind-jump.ts'
import { LEVEL_ROWS } from './test-b-4.level.ts'
import {
  createTestB4FastRouteDriver,
  dropLandsSafely,
  runTestB4FastRoute,
  runTestB4Route,
  TEST_B_4_FAST_FRAMES,
  TEST_B_4_PROFILE,
  testB4FastRouteInputs,
  testB4WalkOffDrops,
} from './test-b-4.route.ts'
import { TEST_B_4_AUTOPILOT_FRAMES, TEST_B_4_MEDAL_TIMES } from './test-b-4.times.ts'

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

describe('B-4 fast route', () => {
  it('clears on the room’s own rows with no death, on four Echoes, in the stored time', () => {
    const run = runTestB4FastRoute()
    expect([run.won, run.died, run.deaths, run.echoPlacementsX.length, run.echoesPlaced, run.frames]).toEqual([true, false, 0, 7, 4, TEST_B_4_FAST_FRAMES])
  })

  it('claims its five flags in order, and places its Echoes and warps at the stored frames', () => {
    const inputs = testB4FastRouteInputs()
    const sim = createSim(MAP, undefined, TEST_B_4_PROFILE.rules)
    const checkpoints: number[] = []
    const warps: string[] = []
    const placed: string[] = []
    let prevEchoes = 0
    for (let f = 0; f < inputs.length; f++) {
      stepSim(sim, inputs[f]!)
      for (const cp of sim.checkpoints) {
        if (sim.respawn.x === cp.x && sim.respawn.y === cp.y && !checkpoints.includes(Math.round(cp.x / TILE))) {
          checkpoints.push(Math.round(cp.x / TILE))
        }
      }
      if (sim.warpFired) warps.push(`${f + 1}@${(sim.player.x / TILE).toFixed(1)}`)
      if (sim.field.echoes.length > prevEchoes) placed.push(`${f + 1}@${(sim.field.echoes.at(-1)!.x / TILE).toFixed(1)}`)
      prevEchoes = sim.field.echoes.length
    }
    expect(checkpoints).toEqual([43, 68, 85, 105, 134])
    expect(placed).toEqual(['800@73.6', '1138@91.5', '1425@110.6', '1960@139.6'])
    expect(warps).toEqual(['891@79.8', '1626@123.8', '2146@146.8'])
  })

  it('is a run of its own, faster than the designer route', () => {
    const fast = runTestB4FastRoute()
    const careful = runTestB4Route()
    expect(careful.frames).toBe(TEST_B_4_AUTOPILOT_FRAMES)
    expect(fast.won).toBe(true)
    expect(fast.frames).toBeLessThan(careful.frames)
    // Measured: 2196 f against 2376 f, 7.6 % shorter.
    expect(fast.frames / careful.frames).toBeLessThanOrEqual(0.93)
    const inputs = testB4FastRouteInputs()
    expect(inputs).toHaveLength(TEST_B_4_FAST_FRAMES)
    expect(inputs.filter((input) => input.jumpPressed).length).toBe(20)
  })

  it('wins and is fast enough to earn the author medal, so the route and the medal table agree', () => {
    const run = runTestB4FastRoute()
    expect(run.won).toBe(true)
    expect(run.frames).toBeLessThanOrEqual(TEST_B_4_MEDAL_TIMES.author)
    expect(medalFor(run.frames, TEST_B_4_MEDAL_TIMES)).toBe('author')
  })

  it('keeps Pip inside the world and out of solid tiles on every frame (static tiles only)', () => {
    const sim = createSim(MAP, undefined, TEST_B_4_PROFILE.rules)
    const driver = createTestB4FastRouteDriver()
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
    expect({ won: sim.goalReached, deaths: sim.deaths, frames }).toEqual({ won: true, deaths: 0, frames: TEST_B_4_FAST_FRAMES })
  })

  it('adds no blind landing and no unseen fall with the room’s camera looks (E), and its walk-off drops are named apart', () => {
    const takeoffs = runTestB4FastRoute().takeoffs
    // A visibility check over an empty list passes vacuously: the route must have completed landings.
    const landed = takeoffs.filter((takeoff) => takeoff.landingFrame !== null)
    expect(landed.length).toBeGreaterThan(0)
    expect(takeoffs.slice(0, -1).every((takeoff) => takeoff.landingFrame !== null)).toBe(true)
    expect(blindJumps(takeoffs, VIEW_W)).toEqual([])
    expect(unseenFalls(takeoffs, 224, MAP.rows * TILE)).toEqual([])
    // The walk-off drops are not jump take-offs: two of the 16 fall unseen (frames 405, 1274), both on floor.
    const drops = testB4WalkOffDrops(true)
    expect(drops.length).toBe(16)
    expect(unseenFalls(drops.map((drop) => drop.takeoff), 224, MAP.rows * TILE).map((fall) => fall.frame)).toEqual([405, 1274])
    expect(blindJumps(drops.map((drop) => drop.takeoff), VIEW_W)).toEqual([])
    for (const drop of drops) expect(dropLandsSafely(drop), `drop at frame ${drop.takeoff.frame}`).toBe(true)
  }, 20_000)
})
