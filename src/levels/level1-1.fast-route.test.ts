/**
 * Level 1-1's fast route, measured through the real `stepSim`.
 *
 * It is a run of its own: a full sprint that takes another way than the walking route the medal times are
 * derived from. It must clear the populated level with no death, hold the collision invariants on every
 * frame, add no blind landing, be 40-50 % faster than the recorded casual run (`RUN` in
 * `level1-1.test.ts`, 1792 f), and earn the author medal.
 */

import { describe, expect, it } from 'vitest'
import { TOOLKIT_VIEWPORT } from '../toolkit/autopilot.ts'
import { createSim, stepSim } from '../game/sim.ts'
import { MEDAL_FACTOR } from '../game/medals.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { CHECKPOINT, GOAL, isSolid, parseLevel, tileAt, type TileMap } from '../physics/tilemap.ts'
import { logicalViewWidth } from '../render/camera.ts'
import { blindJumps } from '../toolkit/blind-jump.ts'
import { LEVEL_1_1_ROWS, LEVEL_1_1_SECTION_BOUNDS, MILL, PIT, ROOF_CHECKPOINT_COL, WELL } from './level1-1.level.ts'
import {
  LEVEL_1_1_AUTOPILOT_FRAMES,
  LEVEL_1_1_CASUAL_FRAMES,
  LEVEL_1_1_MEDAL_TIMES,
} from './level1-1.times.ts'
import { LEVEL_1_1_FAST_FRAMES, level11FastRouteInputs, level11RouteInputs, runLevel11FastRoute, runLevel11Route } from './level1-1.route.ts'

const MAP = parseLevel(LEVEL_1_1_ROWS)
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

describe('level 1-1 fast route', () => {
  it('clears on the populated level with no deaths and two Echoes: the well and the leap through the sails', () => {
    const run = runLevel11FastRoute()

    expect(run.won).toBe(true)
    expect(run.died).toBe(false)
    expect(run.deaths).toBe(0)
    expect(run.echoesPlaced).toBe(2)
    const [well, sails] = run.echoPlacementsX.map((x) => x / TILE)
    expect(well).toBeGreaterThan(WELL.fromCol)
    expect(well).toBeLessThan(WELL.toCol + 1)
    // The leap's Echo is left at the top of the jump off the launch ledge, over the wheel's near side:
    // past the roof's end and before the hub.
    expect(sails).toBeGreaterThan(ROOF_CHECKPOINT_COL)
    expect(sails).toBeLessThan(MILL.col)
    expect(run.frames).toBe(LEVEL_1_1_FAST_FRAMES)
  })

  it('clears 40–50 % below the recorded casual run, and well below the route the medals come from', () => {
    const run = runLevel11FastRoute()
    const ratio = run.frames / LEVEL_1_1_CASUAL_FRAMES

    // 40 % faster is 0.60 of the casual time; 50 % faster is 0.50. Both edges inclusive.
    expect(ratio).toBeGreaterThanOrEqual(0.5)
    expect(ratio).toBeLessThanOrEqual(0.6)
    // The medal base is another run: were the two ever one again, the medal check below would hold by itself
    // for every author time no faster than its own base.
    expect(run.frames).toBeLessThan(0.75 * runLevel11Route().frames)
  })

  it('is fast enough to earn the author medal, so the route and the medal table agree', () => {
    const run = runLevel11FastRoute()
    expect(run.frames).toBeLessThanOrEqual(LEVEL_1_1_MEDAL_TIMES.author)
  })

  it('holds the collision invariants on every frame, on the walking route too', () => {
    for (const [name, inputs, length] of [
      ['walking', level11RouteInputs(), LEVEL_1_1_AUTOPILOT_FRAMES],
      ['fast', level11FastRouteInputs(), LEVEL_1_1_FAST_FRAMES],
    ] as const) {
      const sim = createSim(MAP)
      const bad: string[] = []
      for (const input of inputs) {
        stepSim(sim, input)
        const box = { x: sim.player.x, y: sim.player.y, w: PLAYER_W, h: sim.player.h }
        if (!inWorld(MAP, box) || overlapsSolid(MAP, box)) bad.push(`frame ${sim.frames} at ${box.x},${box.y}`)
      }
      expect(bad, name).toEqual([])
      expect({ won: sim.goalReached, deaths: sim.deaths, frames: sim.frames }, name).toEqual({ won: true, deaths: 0, frames: length })
    }
  })

  it('adds no blind landing', () => {
    const route = runLevel11FastRoute()
    expect(blindJumps(route.takeoffs, VIEW_W)).toEqual([])
  })

  it('splits at the level own beats, in order', () => {
    expect(LEVEL_1_1_SECTION_BOUNDS.length).toBe(3)
    expect([...LEVEL_1_1_SECTION_BOUNDS].sort((a, b) => a - b)).toEqual([...LEVEL_1_1_SECTION_BOUNDS])
    // The plank's near end, the pit's lip, and the valley flag under the mill.
    expect(tileAt(MAP, 23, 15)).toBe('=')
    expect(tileAt(MAP, 22, 15)).toBe('.')
    expect(LEVEL_1_1_SECTION_BOUNDS[0]).toBe(23 * TILE)
    expect(isSolid(tileAt(MAP, 39, 20))).toBe(true)
    expect(isSolid(tileAt(MAP, 40, 20))).toBe(false)
    expect(PIT.fromCol).toBe(40)
    expect(LEVEL_1_1_SECTION_BOUNDS[1]).toBe(40 * TILE)
    expect(tileAt(MAP, 56, 20)).toBe(CHECKPOINT)
    expect(LEVEL_1_1_SECTION_BOUNDS[2]).toBe(56 * TILE)
  })

  it('has its one goal flag on the balcony over the start', () => {
    const flags = LEVEL_1_1_ROWS.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === GOAL ? [[c, r]] : [])))
    expect(flags).toEqual([[3, 13]])
    expect(isSolid(tileAt(MAP, 3, 14))).toBe(true)
  })

  it('keeps the recorded medal factor the source of the thresholds', () => {
    // MEDAL_FACTOR is the project-wide factor measured from the old 1-1 operator run; the new
    // level's thresholds are `medalTimes(route frames)` with that same factor.
    expect(MEDAL_FACTOR).toBeCloseTo(1020 / 540, 12)
    expect(LEVEL_1_1_MEDAL_TIMES.silver).toBe(Math.round(LEVEL_1_1_AUTOPILOT_FRAMES * MEDAL_FACTOR))
  })
})
