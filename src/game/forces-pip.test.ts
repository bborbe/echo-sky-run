import { describe, expect, it } from 'vitest'
import { parseLevel } from '../physics/tilemap.ts'
import { createSim, stepSim, type SimInput } from './sim.ts'
import {
  applyForcesToPip,
  CONVEYOR_PIP_SPEED_PX_F,
  findForceZones,
  SAW_CUT_F,
  WATER_PIP_FLOAT_PX_F,
  WIND_PIP_PX_F,
} from './forces.ts'

const STILL: SimInput = {
  left: false,
  right: false,
  jump: false,
  jumpPressed: false,
  sprint: false,
  echoPressed: false,
}

/** A two-row flooded shaft: the player box straddles both water rows. */
const WATER_SHAFT = parseLevel([
  '................',
  'S~~~~~~~~~~~~~~F',
  '~~~~~~~~~~~~~~~~',
  '################',
])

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
    // The displacement is the whole float: vy is zeroed so the next step's own move cannot add to it.
    expect(p.vy).toBe(0)
    expect(result.inWater).toBe(true)
  })

  it('floats a two-row flooded shaft at exactly the spec speed through the real step', () => {
    const sim = createSim(WATER_SHAFT)
    sim.player.x = 32
    sim.player.y = 24
    sim.player.vy = 0
    sim.player.grounded = false
    const before = sim.player.y
    for (let i = 0; i < 10; i++) stepSim(sim, STILL)
    expect(before - sim.player.y).toBeCloseTo(10 * WATER_PIP_FLOAT_PX_F, 6)
  })

  it('applies a stacked zone of one kind once per frame', () => {
    const zones = findForceZones(WATER_SHAFT)
    expect(zones.filter((z) => z.kind === 'water').length).toBe(2)
    const p = pip(32, 24)
    applyForcesToPip(p, zones, WATER_SHAFT, 1)
    expect(p.y).toBeCloseTo(24 - WATER_PIP_FLOAT_PX_F, 6)

    const windy = parseLevel(['AAAAAAAA', 'AAAAAAAA', '########'])
    const w = pip(32, 10)
    applyForcesToPip(w, findForceZones(windy), windy, 1)
    expect(w.x).toBeCloseTo(32 + WIND_PIP_PX_F, 6)
  })

  it('cannot push him through a dynamic solid', () => {
    const solid = [{ x: 44, y: 0, w: 16, h: 64 }]
    const blocked = pip(32, 16)
    applyForcesToPip(blocked, findForceZones(WIND_LEVEL), BARE, 1, solid)
    expect(blocked.x).toBeCloseTo(32, 6)
    const free = pip(32, 16)
    applyForcesToPip(free, findForceZones(WIND_LEVEL), BARE, 1)
    expect(free.x).toBeCloseTo(32 + WIND_PIP_PX_F, 6)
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
