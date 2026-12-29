/**
 * B-3 "The Clockmaker's Yard"'s fast route: the expert's line, measured through the real `stepSim`.
 *
 * It is the designer route with the run key held on the straight runs of steps 1, 2, 3 and 6 and — the
 * big saving — step 4 without the Dream-Eater stomp wait: it climbs the hump, waits for the eater to be
 * far to the right, steps off the hump onto the floor and runs to the cast spot before it comes back.
 * It clears the populated room with no death in 1761 f (29.4 s), 16.9 % shorter than the designer run
 * (2120 f), claims the same five flags, places the same eight Echoes, and earns the author medal.
 */

import { describe, expect, it } from 'vitest'
import { medalFor } from '../../game/medals.ts'
import { createSim, stepSim } from '../../game/sim.ts'
import { PLAYER_W, TILE } from '../../physics/constants.ts'
import { isSolid, parseLevel, tileAt, type TileMap } from '../../physics/tilemap.ts'
import { logicalViewWidth } from '../../render/camera.ts'
import { TOOLKIT_VIEWPORT } from '../../toolkit/autopilot.ts'
import { blindJumps, unseenFalls } from '../../toolkit/blind-jump.ts'
import { LEVEL_ROWS } from './test-b-3.level.ts'
import {
  createTestB3FastRouteDriver,
  dropLandsSafely,
  runTestB3FastRoute,
  runTestB3Route,
  TEST_B_3_FAST_FRAMES,
  TEST_B_3_PROFILE,
  testB3FastRouteInputs,
  testB3WalkOffDrops,
} from './test-b-3.route.ts'
import { TEST_B_3_AUTOPILOT_FRAMES, TEST_B_3_MEDAL_TIMES } from './test-b-3.times.ts'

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

describe('B-3 fast route', () => {
  it('clears on the room’s own rows with no death, on eight Echoes, in the stored time', () => {
    const run = runTestB3FastRoute()
    expect([run.won, run.died, run.deaths, run.echoPlacementsX.length, run.frames]).toEqual([true, false, 0, 8, TEST_B_3_FAST_FRAMES])
  })

  it('claims its five flags in order, and places its Echoes at the stored frames', () => {
    const inputs = testB3FastRouteInputs()
    const sim = createSim(MAP, undefined, TEST_B_3_PROFILE.rules)
    const checkpoints: number[] = []
    const placed: string[] = []
    for (let f = 0; f < inputs.length; f++) {
      stepSim(sim, inputs[f]!)
      for (const cp of sim.checkpoints) {
        if (sim.respawn.x === cp.x && sim.respawn.y === cp.y && !checkpoints.includes(Math.round(cp.x / TILE))) {
          checkpoints.push(Math.round(cp.x / TILE))
        }
      }
      if (sim.echoPlacedThisStep) placed.push(`${f + 1}@${(sim.field.echoes.at(-1)!.x / TILE).toFixed(1)}`)
    }
    expect(checkpoints).toEqual([28, 55, 81, 107, 128])
    expect(placed).toEqual(['81@7.6', '427@36.0', '681@62.4', '790@65.0', '1146@91.1', '1364@116.4', '1482@111.6', '1681@134.3'])
  })

  it('is a run of its own, faster than the designer route', () => {
    const fast = runTestB3FastRoute()
    const careful = runTestB3Route()
    expect(careful.frames).toBe(TEST_B_3_AUTOPILOT_FRAMES)
    expect(fast.won).toBe(true)
    expect(fast.frames).toBeLessThan(careful.frames)
    // Measured: 1761 f against 2120 f, 16.9 % shorter (the step-4 stomp wait skipped).
    expect(fast.frames / careful.frames).toBeLessThanOrEqual(0.85)
    const inputs = testB3FastRouteInputs()
    expect(inputs).toHaveLength(TEST_B_3_FAST_FRAMES)
    expect(inputs.filter((input) => input.jumpPressed).length).toBe(16)
    expect(inputs.filter((input) => input.echoPressed).length).toBe(8)
    expect(inputs.filter((input) => input.sprint).length).toBeGreaterThan(0)
  })

  it('wins and is fast enough to earn the author medal, so the route and the medal table agree', () => {
    const run = runTestB3FastRoute()
    expect(run.won).toBe(true)
    expect(run.frames).toBeLessThanOrEqual(TEST_B_3_MEDAL_TIMES.author)
    expect(medalFor(run.frames, TEST_B_3_MEDAL_TIMES)).toBe('author')
  })

  it('keeps Pip inside the world and out of solid tiles on every frame (static tiles only)', () => {
    const sim = createSim(MAP, undefined, TEST_B_3_PROFILE.rules)
    const driver = createTestB3FastRouteDriver()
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
    expect({ won: sim.goalReached, deaths: sim.deaths, frames }).toEqual({ won: true, deaths: 0, frames: TEST_B_3_FAST_FRAMES })
  })

  it('adds no blind landing and no unseen fall with the room’s camera looks (E), and its walk-off drops are named apart', () => {
    const takeoffs = runTestB3FastRoute().takeoffs
    const landed = takeoffs.filter((takeoff) => takeoff.landingFrame !== null)
    expect(landed.length).toBeGreaterThan(0)
    expect(takeoffs.slice(0, -1).every((takeoff) => takeoff.landingFrame !== null)).toBe(true)
    expect(blindJumps(takeoffs, VIEW_W)).toEqual([])
    expect(unseenFalls(takeoffs, 224, MAP.rows * TILE)).toEqual([])
    // The walk-off drops are not jump take-offs: 7 on the fast line (one more than the designer route's
    // 6 — the step off the hump in step 4), one falls unseen (frame 708, the step-3 drop into the trough),
    // and every one lands on the room's own floor.
    const drops = testB3WalkOffDrops(true)
    expect(drops.length).toBe(7)
    expect(unseenFalls(drops.map((drop) => drop.takeoff), 224, MAP.rows * TILE).map((fall) => fall.frame)).toEqual([708])
    expect(blindJumps(drops.map((drop) => drop.takeoff), VIEW_W)).toEqual([])
    for (const drop of drops) expect(dropLandsSafely(drop), `drop at frame ${drop.takeoff.frame}`).toBe(true)
  }, 20_000)
})
