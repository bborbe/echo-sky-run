import { describe, expect, it } from 'vitest'
import { parseLevel } from '../physics/tilemap.ts'
import { createSim, stepSim } from './sim.ts'
import {
  applyForcesToPip,
  CONVEYOR_PIP_SPEED_PX_F,
  findForceZones,
  SAW_CUT_F,
  WATER_PIP_FLOAT_PX_F,
  WIND_PIP_PX_F,
} from './forces.ts'

const WIND_LEVEL = parseLevel(['................', 'SAAAAAAAAAAAAAAF', '################'])
const WATER_LEVEL = parseLevel(['................', 'S~~~~~~~~~~~~~~F', '################'])
const CONVEYOR_LEVEL = parseLevel(['................', 'S..............F', '>>>>>>>>>>>>>>>>'])
const SAW_LEVEL = parseLevel(['................', 'SzzzzzzzzzzzzzzF', '################'])
/** A saw under the spawn, so the falling Pip reaches it. */
const SAW_DROP_LEVEL = parseLevel(['S..............F', 'zzzzzzzzzzzzzzzz', '################'])
/** No force at all, so a move through it is the force pass's own doing. */
const BARE = parseLevel(['................', '................', '################'])

function pip(x: number, y: number, grounded = false) {
  return { x, y, vx: 0, vy: 0, h: 14, grounded }
}

describe('forces on Pip', () => {
  it('wind pushes him along the wind at the spec speed', () => {
    const p = pip(32, 16)
    applyForcesToPip(p, findForceZones(WIND_LEVEL), BARE, 1)
    expect(p.x).toBeCloseTo(32 + WIND_PIP_PX_F, 6)
  })

  it('water floats him up and reports it, so the caller suspends gravity', () => {
    const p = pip(32, 16)
    const result = applyForcesToPip(p, findForceZones(WATER_LEVEL), BARE, 1)
    expect(p.y).toBeCloseTo(16 - WATER_PIP_FLOAT_PX_F, 6)
    expect(p.vy).toBe(-WATER_PIP_FLOAT_PX_F)
    expect(result.inWater).toBe(true)
  })

  it('a conveyor carries him while he stands on it', () => {
    const p = pip(32, 18, true)
    applyForcesToPip(p, findForceZones(CONVEYOR_LEVEL), BARE, 1)
    expect(p.x).toBeCloseTo(32 + CONVEYOR_PIP_SPEED_PX_F, 6)
  })

  it('a saw blade hits him only inside its cutting window', () => {
    const zones = findForceZones(SAW_LEVEL)
    expect(applyForcesToPip(pip(32, 16), zones, BARE, 1).hit).toBe(true)
    expect(applyForcesToPip(pip(32, 16), zones, BARE, SAW_CUT_F + 1).hit).toBe(false)
  })

  it('a saw blade kills a Small Pip through the real step', () => {
    const sim = createSim(SAW_DROP_LEVEL)
    for (let i = 0; i < 10; i++) stepSim(sim, {
      left: false,
      right: false,
      jump: false,
      jumpPressed: false,
      sprint: false,
      echoPressed: false,
    })
    expect(sim.deaths).toBeGreaterThanOrEqual(1)
  })
})
