/**
 * Level 1-2's two routes, measured through the real `stepSim`: the walking route the medal times are derived
 * from, and the fast route, a sprint of its own.
 *
 * Both must clear the populated level with no death, hold the collision invariants on every frame and add no
 * blind landing. The fast one must be 40-50 % faster than the recorded casual run (`RUN` in
 * `level1-2.test.ts`, 1707 f) and earn the author medal.
 */

import { describe, expect, it } from 'vitest'
import { TOOLKIT_VIEWPORT } from '../toolkit/autopilot.ts'
import { createSim, stepSim } from '../game/sim.ts'
import { MEDAL_FACTOR } from '../game/medals.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { CHECKPOINT_AT_HEIGHT, DOOR, GOAL, isSolid, parseLevel, tileAt, type TileMap } from '../physics/tilemap.ts'
import { logicalViewWidth } from '../render/camera.ts'
import { blindJumps } from '../toolkit/blind-jump.ts'
import { GATE, LEVEL_1_2_ROWS, LEVEL_1_2_SECTION_BOUNDS } from './level1-2.level.ts'
import { LEVEL_1_2_AUTOPILOT_FRAMES, LEVEL_1_2_CASUAL_FRAMES, LEVEL_1_2_MEDAL_TIMES } from './level1-2.times.ts'
import { LEVEL_1_2_FAST_FRAMES, level12FastRouteInputs, level12RouteInputs, runLevel12FastRoute, runLevel12Route } from './level1-2.route.ts'

const MAP = parseLevel(LEVEL_1_2_ROWS)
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

describe('level 1-2 walking route', () => {
  it('clears on the populated level with no deaths and four Echoes', () => {
    const run = runLevel12Route()

    expect(run.won).toBe(true)
    expect(run.died).toBe(false)
    expect(run.deaths).toBe(0)
    expect(run.echoesPlaced).toBe(4)
    expect(run.frames).toBe(LEVEL_1_2_AUTOPILOT_FRAMES)
  })

  it('clears faster than the recorded casual run, without a sprint', () => {
    expect(runLevel12Route().frames).toBeLessThan(LEVEL_1_2_CASUAL_FRAMES)
    expect(level12RouteInputs().some((input) => input.sprint)).toBe(false)
  })

  it('is the run the medal times are derived from', () => {
    expect(LEVEL_1_2_MEDAL_TIMES.silver).toBe(Math.round(LEVEL_1_2_AUTOPILOT_FRAMES * MEDAL_FACTOR))
  })

  it('adds no blind landing', () => {
    expect(blindJumps(runLevel12Route().takeoffs, VIEW_W)).toEqual([])
  })
})

describe('level 1-2 fast route', () => {
  it('clears on the populated level with no deaths and an Echo in each of the three gears', () => {
    const run = runLevel12FastRoute()

    expect(run.won).toBe(true)
    expect(run.died).toBe(false)
    expect(run.deaths).toBe(0)
    expect(run.echoesPlaced).toBe(3)
    expect(run.frames).toBe(LEVEL_1_2_FAST_FRAMES)
  })

  it('clears 40–50 % below the recorded casual run, and well below the route the medals come from', () => {
    const run = runLevel12FastRoute()
    const ratio = run.frames / LEVEL_1_2_CASUAL_FRAMES

    // 40 % faster is 0.60 of the casual time; 50 % faster is 0.50. Both edges inclusive.
    expect(ratio).toBeGreaterThanOrEqual(0.5)
    expect(ratio).toBeLessThanOrEqual(0.6)
    // The medal base is another run: were the two ever one again, the medal check below would hold by itself
    // for every author time no faster than its own base.
    expect(run.frames).toBeLessThan(0.75 * runLevel12Route().frames)
  })

  it('is fast enough to earn the author medal, so the route and the medal table agree', () => {
    expect(runLevel12FastRoute().frames).toBeLessThanOrEqual(LEVEL_1_2_MEDAL_TIMES.author)
  })

  it('adds no blind landing', () => {
    expect(blindJumps(runLevel12FastRoute().takeoffs, VIEW_W)).toEqual([])
  })
})

describe('level 1-2 on both routes', () => {
  it('holds the collision invariants on every frame', () => {
    for (const [name, inputs, length] of [
      ['walking', level12RouteInputs(), LEVEL_1_2_AUTOPILOT_FRAMES],
      ['fast', level12FastRouteInputs(), LEVEL_1_2_FAST_FRAMES],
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

  it('splits at the level own beats, in order', () => {
    expect(LEVEL_1_2_SECTION_BOUNDS).toHaveLength(3)
    expect([...LEVEL_1_2_SECTION_BOUNDS].sort((a, b) => a - b)).toEqual([...LEVEL_1_2_SECTION_BOUNDS])
    // The first gate, the far side of the cellar gate, and the floor before the wheel pit.
    expect(tileAt(MAP, 8, GATE.granary.toRow)).toBe(DOOR)
    expect(LEVEL_1_2_SECTION_BOUNDS[0]).toBe(8 * TILE)
    expect(tileAt(MAP, 25, GATE.cellar.toRow)).toBe(DOOR)
    expect(LEVEL_1_2_SECTION_BOUNDS[1]).toBe(26 * TILE)
    // The pen's far steps end here, one column before the loft's flag, three before the pit's open shaft.
    expect(isSolid(tileAt(MAP, 47, 27))).toBe(true)
    expect(isSolid(tileAt(MAP, 48, 27))).toBe(false)
    expect(tileAt(MAP, 49, 13)).toBe(CHECKPOINT_AT_HEIGHT)
    expect(LEVEL_1_2_SECTION_BOUNDS[2]).toBe(48 * TILE)
  })

  it('has its one goal flag in the millrace behind the big sluice', () => {
    const flags = LEVEL_1_2_ROWS.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === GOAL ? [[c, r]] : [])))
    expect(flags).toEqual([[27, 16]])
    expect(isSolid(tileAt(MAP, 27, 17))).toBe(true)
  })
})
