/**
 * B-2 "The Sleeping Fountain"'s fast route: the expert's line, measured through the real `stepSim`.
 *
 * It is another run than the designer route the medal base is read from: the run key is held wherever it
 * can be held — the straight runs, the brake-to-rest moves and step 7's fall — and the Dream-Eater is
 * stomped on the first pass (frame 2008, against 2060 on the designer route). It clears the populated
 * room with no death, claims the same six flags and crosses the same five gates in order, and earns the
 * author medal.
 */

import { describe, expect, it } from 'vitest'
import { medalFor } from '../../game/medals.ts'
import { createSim, stepSim } from '../../game/sim.ts'
import { PLAYER_W, TILE } from '../../physics/constants.ts'
import { isSolid, parseLevel, tileAt, type TileMap } from '../../physics/tilemap.ts'
import { logicalViewWidth } from '../../render/camera.ts'
import { TOOLKIT_VIEWPORT } from '../../toolkit/autopilot.ts'
import { blindJumps, unseenFalls } from '../../toolkit/blind-jump.ts'
import { LEVEL_ROWS } from './test-b-2.level.ts'
import {
  createTestB2FastRouteDriver,
  dropLandsSafely,
  runTestB2FastRoute,
  runTestB2Route,
  TEST_B_2_FAST_FRAMES,
  TEST_B_2_PROFILE,
  testB2FastRouteInputs,
  testB2WalkOffDrops,
} from './test-b-2.route.ts'
import { TEST_B_2_AUTOPILOT_FRAMES, TEST_B_2_MEDAL_TIMES } from './test-b-2.times.ts'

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

describe('B-2 fast route', () => {
  it('clears on the populated room with no death, on fourteen Echo casts, in the stored time', () => {
    const run = runTestB2FastRoute()
    expect([run.won, run.died, run.deaths, run.echoPlacementsX.length, run.frames]).toEqual([true, false, 0, 14, TEST_B_2_FAST_FRAMES])
  })

  it('claims its six flags in order, crosses its five gates in order and stomps the eater at frame 2008', () => {
    const inputs = testB2FastRouteInputs()
    const sim = createSim(MAP, undefined, TEST_B_2_PROFILE.rules)
    const eater = sim.enemies.enemies.find((e) => e.kind === 'dream-eater')!
    const checkpoints: number[] = []
    const crossings: string[] = []
    const seen = new Set<number>()
    let stompFrame = -1
    for (let f = 0; f < inputs.length; f++) {
      stepSim(sim, inputs[f]!)
      if (stompFrame < 0 && eater.dead) stompFrame = f + 1
      for (const cp of sim.checkpoints) {
        if (sim.respawn.x === cp.x && sim.respawn.y === cp.y && !checkpoints.includes(Math.round(cp.x / TILE))) {
          checkpoints.push(Math.round(cp.x / TILE))
        }
      }
      for (const door of sim.switches.doors) {
        const col = Math.round(door.x / TILE)
        if (!seen.has(col) && door.open && sim.player.x + PLAYER_W > door.x && sim.player.x < door.x + door.w) {
          seen.add(col)
          crossings.push(`${col}@${f + 1}`)
        }
      }
    }
    expect(checkpoints).toEqual([29, 56, 85, 117, 147, 178])
    expect(crossings).toEqual(['21@211', '76@867', '107@1422', '143@1873', '172@2425'])
    expect(stompFrame).toBe(2008)
  })

  it('is a run of its own, faster than the designer route', () => {
    const fast = runTestB2FastRoute()
    const careful = runTestB2Route()
    expect(careful.frames).toBe(TEST_B_2_AUTOPILOT_FRAMES)
    expect(fast.won).toBe(true)
    expect(fast.frames).toBeLessThan(careful.frames)
    // Measured: 2620 f against 2668 f, 1.8 % shorter — the designer route is already tight on the Echo drifts.
    expect(fast.frames / careful.frames).toBeLessThanOrEqual(0.985)
    // The run key is held where it can be held.
    const inputs = testB2FastRouteInputs()
    expect(inputs).toHaveLength(TEST_B_2_FAST_FRAMES)
    expect(inputs.filter((input) => input.sprint).length).toBeGreaterThan(600)
  })

  it('wins and is fast enough to earn the author medal, so the route and the medal table agree', () => {
    const run = runTestB2FastRoute()
    expect(run.won).toBe(true)
    expect(run.frames).toBeLessThanOrEqual(TEST_B_2_MEDAL_TIMES.author)
    expect(medalFor(run.frames, TEST_B_2_MEDAL_TIMES)).toBe('author')
  })

  it('keeps Pip inside the world and out of solid tiles on every frame (static tiles only)', () => {
    const sim = createSim(MAP, undefined, TEST_B_2_PROFILE.rules)
    const driver = createTestB2FastRouteDriver()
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
    expect({ won: sim.goalReached, deaths: sim.deaths, frames }).toEqual({ won: true, deaths: 0, frames: TEST_B_2_FAST_FRAMES })
  })

  it('adds no blind landing and no unseen fall with the room’s camera looks (E), and its walk-off drops are named apart', () => {
    const takeoffs = runTestB2FastRoute().takeoffs
    // A visibility check over an empty list passes vacuously: the route must have completed landings.
    const landed = takeoffs.filter((takeoff) => takeoff.landingFrame !== null)
    expect(landed.length).toBeGreaterThan(0)
    expect(landed.length).toBe(takeoffs.length)
    expect(blindJumps(takeoffs, VIEW_W)).toEqual([])
    expect(unseenFalls(takeoffs, 224, MAP.rows * TILE)).toEqual([])
    // The walk-off drops are not jump take-offs: three of the 17 fall unseen (frames 243, 1457, 2455),
    // and frame 2455 lands on step 7's ghost in the pit (the falls sign's move) — on an Echo, not a hazard.
    const drops = testB2WalkOffDrops(true)
    expect(drops.length).toBe(17)
    expect(unseenFalls(drops.map((drop) => drop.takeoff), 224, MAP.rows * TILE).map((fall) => fall.frame)).toEqual([243, 1457, 2455])
    expect(blindJumps(drops.map((drop) => drop.takeoff), VIEW_W).map((jump) => jump.frame)).toEqual([2455])
    for (const drop of drops) expect(dropLandsSafely(drop), `drop at frame ${drop.takeoff.frame}`).toBe(true)
  })
})
