import { describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimState } from '../../game/sim.ts'
import { PLAYER_W, TILE } from '../../physics/constants.ts'
import { isOneWay, isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { resolveLevel } from '../resolve.ts'
import { PRISM_ROOM_ROWS } from './prism-room.ts'
import * as A from './test-prism-a.level.ts'
import * as B from './test-prism-b.level.ts'

const MAP = parseLevel(PRISM_ROOM_ROWS)

interface Run {
  readonly reached: boolean
  readonly deaths: number
  /** Every row Pip stood on, as the row of the tile under his feet. */
  readonly stood: ReadonlySet<number>
}

/**
 * Hold right through the real step and jump at a wall, at the edge of a drop and in front of an enemy: a
 * first-time player's run, with no Echo. A step down onto ground in reach is walked, not jumped.
 */
function run(): Run {
  const sim: SimState = createSim(MAP)
  const stood = new Set<number>()
  let deaths = 0
  let lastX = -1
  let held = 0
  for (let f = 0; f < 60 * 60; f++) {
    const p = sim.player
    if (sim.goalReached) return { reached: true, deaths, stood }
    if (p.x < lastX - 4 * TILE) deaths++
    const feet = p.y + p.h
    let press = false
    if (p.grounded) {
      const row = Math.floor((feet + 1) / TILE)
      stood.add(row)
      const col = Math.floor((p.x + PLAYER_W + 6) / TILE)
      const footing = Array.from({ length: MAP.rows - row }, (_, i) => tileAt(MAP, col, row + i)).some((ch) => isSolid(ch) || isOneWay(ch))
      const enemy = sim.enemies.enemies.some((e) => e.x > p.x && e.x - p.x < 34 && Math.abs(e.y + e.h - feet) < 4)
      press = p.x === lastX || enemy || !footing
    }
    if (press) held = 20
    lastX = p.x
    stepSim(sim, { left: false, right: true, jump: held-- > 0, jumpPressed: press, sprint: false, echoPressed: false })
  }
  return { reached: false, deaths, stood }
}

describe('the two Prism Hollow rooms', () => {
  it('load from their debug ids, each with its own look, on one and the same room', () => {
    expect(resolveLevel('test-prism-a')).toEqual({ kind: 'test', id: 'test-prism-a', rows: PRISM_ROOM_ROWS })
    expect(resolveLevel('test-prism-b')).toEqual({ kind: 'test', id: 'test-prism-b', rows: PRISM_ROOM_ROWS })
    expect(A.LEVEL_META.artKit.name).toBe('prism-hollow-a')
    expect(B.LEVEL_META.artKit.name).toBe('prism-hollow-b')
  })

  it('is about three screens wide and one tall', () => {
    expect(PRISM_ROOM_ROWS).toHaveLength(14)
    expect(PRISM_ROOM_ROWS[0].length).toBeGreaterThanOrEqual(70)
    expect(PRISM_ROOM_ROWS[0].length).toBeLessThanOrEqual(80)
  })

  it('never lays more than eight flat empty tiles in a row', () => {
    // The walking line, column by column, below the overhangs: a step, a gap, or anything on it breaks it.
    const ground = (col: number): number => {
      let row = MAP.rows
      while (isSolid(tileAt(MAP, col, row - 1)) && row > 0) row--
      return row
    }
    let flat = 0
    let longest = 0
    for (let col = 0; col < MAP.cols; col++) {
      const row = ground(col)
      const bare = row < MAP.rows && PRISM_ROOM_ROWS.slice(0, row).every((r) => '.#S'.includes(r[col]))
      flat = !bare ? 0 : flat > 0 && ground(col - 1) === row ? flat + 1 : 1
      longest = Math.max(longest, flat)
    }
    expect(longest).toBeLessThanOrEqual(8)
  })

  it('can be walked and jumped from the spawn to the goal', () => {
    const result = run()
    expect(result.reached).toBe(true)
    expect(result.deaths).toBe(0)
    // High ledge, hollow floor, a slab on its chains, the island and the goal's terrace.
    for (const row of [8, 12, 6, 9, 7]) expect(result.stood.has(row), `row ${row}`).toBe(true)
  })
})
