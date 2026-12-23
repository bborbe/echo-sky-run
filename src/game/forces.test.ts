import { describe, expect, it } from 'vitest'
import { ECHO_H, ECHO_LIFE_F, ECHO_W } from '../echo/echo.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { NO_ASSISTS } from './assists.ts'
import { createSim, stepSim, type SimInput } from './sim.ts'
import {
  CONVEYOR_ECHO_ACCEL_PX_F2,
  CONVEYOR_ECHO_SPEED_PX_F,
  FAN_ECHO_ACCEL_PX_F2,
  FAN_ECHO_DRIFT_PX_F,
  UPDRAFT_ECHO_RISE_PX_F,
  WATER_ECHO_FLOAT_PX_F,
  WIND_ECHO_ACCEL_PX_F2,
  WIND_ECHO_DRIFT_PX_F,
  warpLanding,
  sawState,
  findForceZones,
} from './forces.ts'

const STILL: SimInput = {
  left: false,
  right: false,
  jump: false,
  jumpPressed: false,
  sprint: false,
  echoPressed: false,
}

/**
 * One force zone on row 1, a floor below it, and a spawn and goal. The tests inject a live Echo into
 * the sim's own list, so the forces run through `stepSim` exactly as they do in a level.
 */
const WIND_LEVEL = parseLevel(['................', 'SAAAAAAAAAAAAAAF', '################'])
const WATER_LEVEL = parseLevel(['................', 'S~~~~~~~~~~~~~~F', '################'])
const CONVEYOR_LEVEL = parseLevel(['................', 'S..............F', '>>>>>>>>>>>>>>>>'])
const SAW_LEVEL = parseLevel(['................', 'S.zzz..........F', '################'])
const UPDRAFT_LEVEL = parseLevel(['................', 'S^^^^^^^^^^^^^^F', '################'])
const FAN_LEVEL = parseLevel(['................', 'SEEEEEEEEEEEEEEF', '################'])

/** A sim with one live Echo injected into the field the step reads. */
function simWithEcho(
  map: ReturnType<typeof parseLevel>,
  echo: { x: number; y: number; vx?: number },
  momentum = false,
) {
  const sim = createSim(map, NO_ASSISTS, momentum ? { momentumEcho: true } : {})
  sim.field.echoes.push({ x: echo.x, y: echo.y, w: ECHO_W, h: ECHO_H, life: ECHO_LIFE_F, vx: echo.vx })
  return sim
}

function run(sim: ReturnType<typeof createSim>, frames: number): void {
  for (let i = 0; i < frames; i++) stepSim(sim, STILL)
}

/**
 * The matrix: one case per force × Echo state — eighteen in all. The three states are the ones the
 * worlds teach: a static Echo (world 1), a momentum Echo (world 2) and a warp-destination Echo
 * (world 3, whose warp input is that task's; here the Echo's post-force position is the destination).
 *
 * The count is asserted below, so a deleted case is a load-time failure rather than a quietly smaller
 * suite — vitest passes a run with a test simply removed.
 */
interface Case {
  readonly name: string
  readonly check: () => void
}

const CASES: readonly Case[] = [
  {
    name: 'wind / static: drifts at the spec drift',
    check: () => {
      const sim = simWithEcho(WIND_LEVEL, { x: 32, y: 16 })
      run(sim, 10)
      expect(sim.field.echoes[0].x).toBeCloseTo(32 + 10 * WIND_ECHO_DRIFT_PX_F, 6)
    },
  },
  {
    name: 'wind / momentum: accelerates instead of displacing',
    check: () => {
      const sim = simWithEcho(WIND_LEVEL, { x: 32, y: 16, vx: 0 }, true)
      run(sim, 4)
      expect(sim.field.echoes[0].vx).toBeCloseTo(4 * WIND_ECHO_ACCEL_PX_F2, 6)
    },
  },
  {
    name: 'wind / warp-destination: moves with the static Echo',
    check: () => {
      const sim = simWithEcho(WIND_LEVEL, { x: 32, y: 16 })
      run(sim, 10)
      expect(warpLanding(sim.field.echoes[0])).toEqual({ x: 32 + 10 * WIND_ECHO_DRIFT_PX_F, y: 16 })
    },
  },
  {
    name: 'updraft / static: rises at the spec speed',
    check: () => {
      const sim = simWithEcho(UPDRAFT_LEVEL, { x: 32, y: 16 })
      run(sim, 4)
      expect(sim.field.echoes[0].y).toBeCloseTo(16 - 4 * UPDRAFT_ECHO_RISE_PX_F, 6)
    },
  },
  {
    name: 'updraft / momentum: rises at the same speed and keeps its own speed',
    check: () => {
      const sim = simWithEcho(UPDRAFT_LEVEL, { x: 32, y: 16, vx: 0 }, true)
      run(sim, 4)
      expect(sim.field.echoes[0].y).toBeCloseTo(16 - 4 * UPDRAFT_ECHO_RISE_PX_F, 6)
      expect(sim.field.echoes[0].vx).toBe(0)
    },
  },
  {
    name: 'updraft / warp-destination: moves with the rising Echo',
    check: () => {
      const sim = simWithEcho(UPDRAFT_LEVEL, { x: 32, y: 16 })
      run(sim, 4)
      expect(warpLanding(sim.field.echoes[0])).toEqual({ x: 32, y: 16 - 4 * UPDRAFT_ECHO_RISE_PX_F })
    },
  },
  {
    name: 'fan / static: drifts at the spec speed',
    check: () => {
      const sim = simWithEcho(FAN_LEVEL, { x: 32, y: 16 })
      run(sim, 4)
      expect(sim.field.echoes[0].x).toBeCloseTo(32 + 4 * FAN_ECHO_DRIFT_PX_F, 6)
    },
  },
  {
    name: 'fan / momentum: accelerates instead of displacing',
    check: () => {
      const sim = simWithEcho(FAN_LEVEL, { x: 32, y: 16, vx: 0 }, true)
      run(sim, 4)
      expect(sim.field.echoes[0].vx).toBeCloseTo(4 * FAN_ECHO_ACCEL_PX_F2, 6)
    },
  },
  {
    name: 'fan / warp-destination: moves with the drifted Echo',
    check: () => {
      const sim = simWithEcho(FAN_LEVEL, { x: 32, y: 16 })
      run(sim, 4)
      expect(warpLanding(sim.field.echoes[0])).toEqual({ x: 32 + 4 * FAN_ECHO_DRIFT_PX_F, y: 16 })
    },
  },
  {
    name: 'water / static: floats at the spec speed',
    check: () => {
      const sim = simWithEcho(WATER_LEVEL, { x: 32, y: 16 })
      run(sim, 4)
      expect(sim.field.echoes[0].y).toBeCloseTo(16 - 4 * WATER_ECHO_FLOAT_PX_F, 6)
    },
  },
  {
    name: 'water / momentum: floats at the same speed',
    check: () => {
      const sim = simWithEcho(WATER_LEVEL, { x: 32, y: 16, vx: 0 }, true)
      run(sim, 4)
      expect(sim.field.echoes[0].y).toBeCloseTo(16 - 4 * WATER_ECHO_FLOAT_PX_F, 6)
    },
  },
  {
    name: 'water / warp-destination: moves with the floated Echo',
    check: () => {
      const sim = simWithEcho(WATER_LEVEL, { x: 32, y: 16 })
      run(sim, 4)
      expect(warpLanding(sim.field.echoes[0])).toEqual({ x: 32, y: 16 - 4 * WATER_ECHO_FLOAT_PX_F })
    },
  },
  {
    name: 'conveyor / static: carried while standing on it',
    check: () => {
      // The belt is the solid floor row; an Echo on its top touches it and never overlaps it.
      const sim = simWithEcho(CONVEYOR_LEVEL, { x: 32, y: 28 })
      run(sim, 10)
      expect(sim.field.echoes[0].x).toBeCloseTo(32 + 10 * CONVEYOR_ECHO_SPEED_PX_F, 6)
    },
  },
  {
    name: 'conveyor / momentum: accelerates while standing on it',
    check: () => {
      const sim = simWithEcho(CONVEYOR_LEVEL, { x: 32, y: 28, vx: 0 }, true)
      run(sim, 4)
      expect(sim.field.echoes[0].vx).toBeCloseTo(4 * CONVEYOR_ECHO_ACCEL_PX_F2, 6)
    },
  },
  {
    name: 'conveyor / warp-destination: moves with the carried Echo',
    check: () => {
      const sim = simWithEcho(CONVEYOR_LEVEL, { x: 32, y: 28 })
      run(sim, 10)
      expect(warpLanding(sim.field.echoes[0])).toEqual({ x: 32 + 10 * CONVEYOR_ECHO_SPEED_PX_F, y: 28 })
    },
  },
  {
    name: 'saw blade / static: destroyed',
    check: () => {
      const sim = simWithEcho(SAW_LEVEL, { x: 32, y: 16 })
      run(sim, 1)
      expect(sim.field.echoes).toHaveLength(0)
    },
  },
  {
    name: 'saw blade / momentum: destroyed',
    check: () => {
      const sim = simWithEcho(SAW_LEVEL, { x: 32, y: 16, vx: 0 }, true)
      run(sim, 1)
      expect(sim.field.echoes).toHaveLength(0)
    },
  },
  {
    name: 'saw blade / warp-destination: no destination left',
    check: () => {
      const sim = simWithEcho(SAW_LEVEL, { x: 32, y: 16 })
      run(sim, 1)
      // The Echo the warp would target is gone from the field the warp reads.
      expect(sim.field.echoes.some((e) => e.x === 32)).toBe(false)
    },
  },
]

if (CASES.length !== 18) {
  throw new Error(`the force × Echo matrix must hold 18 cases, has ${CASES.length}`)
}

describe('forces on a live Echo — one case per force × state', () => {
  it.each(CASES)('$name', ({ check }) => check())
})

describe('the saw’s clock', () => {
  it('is out for 45 frames, in for 90 and in its warning for 45, and hurts only while it is out', () => {
    const states = Array.from({ length: 180 }, (_, f) => sawState(f))
    expect([states.indexOf('in'), states.indexOf('warning'), states.lastIndexOf('out')]).toEqual([45, 135, 44])
    expect(states.filter((state) => state === 'in')).toHaveLength(90)
    expect([sawState(180), sawState(-1), sawState(0, 45)]).toEqual(['out', 'warning', 'in'])
    // Through the real step: an Echo in the blade lives on every frame the clock calls harmless.
    for (let f = 0; f < 180; f += 1) {
      const sim = simWithEcho(SAW_LEVEL, { x: 32, y: 16 })
      sim.frames = f
      stepSim(sim, STILL)
      expect(sim.field.echoes.length === 0, `frame ${sim.frames}`).toBe(sawState(sim.frames) === 'out')
    }
  })
})

describe('the saw’s round blade', () => {
  /** Three tiles long and two high: from x 64 to 112 and y 32 to 64, on a floor. */
  const ROWS = ['...........', 'S.........F', '....zzz....', '....zzz....', '###########']
  const still = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

  /** Whether a real step on a cutting frame cuts an Echo whose top left corner is here. */
  const cutsEcho = (x: number, y: number): boolean => {
    const sim = simWithEcho(parseLevel(ROWS), { x, y })
    stepSim(sim, still)
    return sim.field.echoes.length === 0
  }
  /** Whether it hits Pip there. */
  const hitsPip = (x: number, y: number): boolean => {
    const sim = createSim(parseLevel(ROWS))
    sim.power = 'super'
    sim.player.x = x
    sim.player.y = y
    sim.player.vy = 0
    stepSim(sim, still)
    return sim.forceHit
  }

  it('is one zone for all its cells', () => {
    expect(findForceZones(parseLevel(ROWS)).map((z) => [z.kind, z.x, z.y, z.w, z.h])).toEqual([['saw-blade', 64, 32, 48, 32]])
  })

  it('leaves the empty corners of its cells alone and cuts at its top and its sides, Echo and Pip alike', () => {
    // An Echo is 32 by 4: into the left and the right upper corner of the cells, over the middle, and low at the side.
    expect([cutsEcho(36, 34), cutsEcho(108, 34)]).toEqual([false, false])
    expect([cutsEcho(72, 34), cutsEcho(36, 54), cutsEcho(108, 54)]).toEqual([true, true, true])
    // Pip is 12 wide: the same corners from above, then its top and its side.
    expect([hitsPip(56, 20), hitsPip(108, 20)]).toEqual([false, false])
    expect([hitsPip(82, 24), hitsPip(56, 46), hitsPip(108, 46)]).toEqual([true, true, true])
  })
})
