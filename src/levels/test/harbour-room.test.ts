import { describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimState } from '../../game/sim.ts'
import { PLAYER_W, TILE } from '../../physics/constants.ts'
import { isOneWay, isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { resolveLevel } from '../resolve.ts'
import { LEVEL_META, LEVEL_ROWS } from './test-harbour.level.ts'

const MAP = parseLevel(LEVEL_ROWS)
const DOCK_ROW = 11

interface Run {
  readonly reached: boolean
  readonly deaths: number
  /** Every row Pip stood on, as the row of the tile under his feet. */
  readonly stood: ReadonlySet<number>
}

/**
 * Hold right through the real step and jump at a wall, at the edge of a dock and in front of an enemy:
 * a first-time player's run, with no Echo.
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
      const ahead = tileAt(MAP, Math.floor((p.x + PLAYER_W + 6) / TILE), row)
      const enemy = sim.enemies.enemies.some((e) => e.x > p.x && e.x - p.x < 34 && Math.abs(e.y + e.h - feet) < 4)
      press = p.x === lastX || enemy || (!isSolid(ahead) && !isOneWay(ahead))
    }
    if (press) held = 20
    lastX = p.x
    stepSim(sim, { left: false, right: true, jump: held-- > 0, jumpPressed: press, sprint: false, echoPressed: false })
  }
  return { reached: false, deaths, stood }
}

describe('the Brasswater Harbour room', () => {
  it('loads from its debug id with the art kit on', () => {
    expect(resolveLevel('test-harbour')).toEqual({ kind: 'test', id: 'test-harbour', rows: LEVEL_ROWS })
    expect(LEVEL_META.artKit.name).toBe('brasswater-harbour')
  })

  it('is about three screens wide and one tall', () => {
    expect(LEVEL_ROWS).toHaveLength(14)
    expect(LEVEL_ROWS[0].length).toBeGreaterThanOrEqual(70)
    expect(LEVEL_ROWS[0].length).toBeLessThanOrEqual(80)
  })

  it('has open water under every dock', () => {
    for (let row = DOCK_ROW + 1; row < MAP.rows; row++) expect(LEVEL_ROWS[row]).toMatch(/^\.+$/)
  })

  it('never lays more than eight flat empty tiles in a row', () => {
    // The walking line, column by column: a step, a gap, or anything standing on it breaks the run.
    const top = (col: number): number => Array.from({ length: MAP.rows }, (_, r) => r).find((r) => isSolid(tileAt(MAP, col, r)) && tileAt(MAP, col, r) !== '?') ?? -1
    let flat = 0
    let longest = 0
    for (let col = 0; col < MAP.cols; col++) {
      const row = top(col)
      const bare = row > 0 && LEVEL_ROWS.slice(0, row).every((r) => r[col] === '.' || r[col] === 'S')
      flat = bare && (flat === 0 || top(col - 1) === row) ? flat + 1 : bare ? 1 : 0
      longest = Math.max(longest, flat)
    }
    expect(longest).toBeLessThanOrEqual(8)
  })

  it('can be walked and jumped from the spawn to the goal', () => {
    const result = run()
    expect(result.reached).toBe(true)
    expect(result.deaths).toBe(0)
    // Docks, quays, and up on the pallets: the run stands on each of the three heights.
    for (const row of [DOCK_ROW, 9, 6]) expect(result.stood.has(row), `row ${row}`).toBe(true)
  })
})
