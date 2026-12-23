import { describe, expect, it } from 'vitest'
import { ECHO_H, ECHO_LIFE_F, ECHO_W } from '../../echo/echo.ts'
import { findForceZones } from '../../game/forces.ts'
import { createSim, stepSim, type SimInput } from '../../game/sim.ts'
import { NO_ASSISTS } from '../../game/assists.ts'
import { NO_INPUT } from '../../physics/player.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { resolveLevel } from '../resolve.ts'
import { LEVEL_META, LEVEL_ROWS } from './test-current.level.ts'

const IDLE: SimInput = { ...NO_INPUT, echoPressed: false }
const MAP = parseLevel(LEVEL_ROWS)

describe('the test-current room', () => {
  it('resolves from its debug id, with the three streams, the eel, the switch and the door', () => {
    const resolution = resolveLevel('test-current')
    expect(resolution.kind).toBe('test')
    if (resolution.kind === 'unknown') throw new Error('test-current did not resolve')
    expect(resolution.id).toBe('test-current')
    expect(LEVEL_META.id).toBe('test-current')
    expect(resolution.rows).toEqual(LEVEL_ROWS)
    const cells = LEVEL_ROWS.join('')
    expect(cells.split('Z').length - 1).toBe(1)
    expect(cells.split('s').length - 1).toBe(1)
    expect(cells.split('D').length - 1).toBe(1)
    expect(cells.includes('}')).toBe(true)
    expect(cells.includes('{')).toBe(true)
    const zones = findForceZones(MAP)
    expect(zones.filter((z) => z.kind === 'spark-eel')).toHaveLength(1)
    expect(zones.some((z) => z.kind === 'flowing-water' && z.dir === -1)).toBe(true)
  })

  it('an Echo left in the first stream drifts to the switch at the wall and opens the door', () => {
    const sim = createSim(MAP, NO_ASSISTS)
    const sw = sim.switches.switches[0]
    const door = sim.switches.doors[0]
    // On the surface of stream 1 (row 10), upstream.
    sim.field.echoes.push({ x: 7 * 16, y: 10 * 16 - ECHO_H, prevX: 7 * 16, prevY: 10 * 16 - ECHO_H, w: ECHO_W, h: ECHO_H, life: ECHO_LIFE_F })
    const echo = sim.field.echoes[0]
    // Drift until it comes to rest against the wall.
    for (let f = 0; f < 300; f++) {
      const before = echo.x
      stepSim(sim, IDLE)
      if (echo.x === before && f > 2) break
    }
    // It rests on the switch, against the wall, and the door is open.
    expect(echo.x + ECHO_W).toBe(23 * 16)
    expect(echo.x).toBeLessThanOrEqual(sw.x + sw.w)
    expect(echo.x + echo.w).toBeGreaterThanOrEqual(sw.x)
    expect(door.open).toBe(true)
    // It holds the door open until it fades, and the door shuts the frame it is gone.
    for (let f = 0; f < 300 && sim.field.echoes.length > 0; f++) {
      stepSim(sim, IDLE)
      if (sim.field.echoes.length > 0) expect(door.open).toBe(true)
    }
    expect(sim.field.echoes).toHaveLength(0)
    expect(door.open).toBe(false)
  })

  it('an Echo in the left stream stops at the pier', () => {
    const sim = createSim(MAP, NO_ASSISTS)
    // On the surface of the right part of stream 3 (cols 54..60).
    sim.field.echoes.push({ x: 57 * 16, y: 10 * 16 - ECHO_H, prevX: 57 * 16, prevY: 10 * 16 - ECHO_H, w: ECHO_W, h: ECHO_H, life: ECHO_LIFE_F })
    const echo = sim.field.echoes[0]
    for (let f = 0; f < 100; f++) stepSim(sim, IDLE)
    // The pier (cols 52..53) stops it: its left edge rests on the pier's right face.
    expect(echo.x).toBe(54 * 16)
  })
})
