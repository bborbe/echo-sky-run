import { describe, expect, it } from 'vitest'
import { ECHO_H, ECHO_LIFE_F, ECHO_W } from '../echo/echo.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { NO_ASSISTS } from './assists.ts'
import {
  FLOW_ECHO_ACCEL_PX_F2,
  FLOW_ECHO_DRIFT_PX_F,
  FLOW_ECHO_FLOAT_PX_F,
  FLOW_PIP_FLOAT_PX_F,
  FLOW_PIP_PUSH_PX_F,
  warpLanding,
} from './forces.ts'
import { createSim, stepSim, type SimInput } from './sim.ts'
import { switchPressed } from './switches.ts'

const STILL: SimInput = {
  left: false,
  right: false,
  jump: false,
  jumpPressed: false,
  sprint: false,
  echoPressed: false,
}

/** A deep stream flowing right: the Echo stays in the water for the whole measurement. */
const RIGHT_WATER = parseLevel([
  '................',
  'S}}}}}}}}}}}}}}F',
  '}}}}}}}}}}}}}}}}',
  '}}}}}}}}}}}}}}}}',
  '################',
])
/** The same stream flowing left. */
const LEFT_WATER = parseLevel([
  '................',
  'S{{{{{{{{{{{{{{F',
  '{{{{{{{{{{{{{{{{',
  '{{{{{{{{{{{{{{{{',
  '################',
])
/** Still and flowing water side by side: the float must count once a frame, the current still moves it. */
const MIXED = parseLevel(['................', 'S~}}}}}}}}}}}}}}F', '################'])

/** A sim with one live Echo injected into the field the step reads. */
function simWithEcho(map: ReturnType<typeof parseLevel>, echo: { x: number; y: number; vx?: number }, momentum = false) {
  const sim = createSim(map, NO_ASSISTS, momentum ? { momentumEcho: true } : {})
  sim.field.echoes.push({ x: echo.x, y: echo.y, prevX: echo.x, prevY: echo.y, w: ECHO_W, h: ECHO_H, life: ECHO_LIFE_F, vx: echo.vx })
  return sim
}

function run(sim: ReturnType<typeof createSim>, frames: number): void {
  for (let i = 0; i < frames; i++) stepSim(sim, STILL)
}

const N = 10

/** The spec's flowing-water numbers, written out: the engine constants must equal them. */
describe('flowing water numbers against the spec', () => {
  it('holds the spec numbers', () => {
    expect([FLOW_PIP_FLOAT_PX_F, FLOW_PIP_PUSH_PX_F, FLOW_ECHO_FLOAT_PX_F, FLOW_ECHO_DRIFT_PX_F, FLOW_ECHO_ACCEL_PX_F2]).toEqual([
      0.5, 0.5, 0.5, 1, 0.09375,
    ])
  })
})

describe('flowing water numbers: an Echo without speed', () => {
  it('in the water flowing right: floats up at the spec speed and drifts right with the current', () => {
    const sim = simWithEcho(RIGHT_WATER, { x: 32, y: 40 })
    run(sim, N)
    expect(sim.field.echoes[0].x).toBeCloseTo(32 + N * 1, 6)
    expect(sim.field.echoes[0].y).toBeCloseTo(40 - N * 0.5, 6)
  })

  it('in the water flowing left: drifts left with the current', () => {
    const sim = simWithEcho(LEFT_WATER, { x: 96, y: 40 })
    run(sim, N)
    expect(sim.field.echoes[0].x).toBeCloseTo(96 - N * 1, 6)
    expect(sim.field.echoes[0].y).toBeCloseTo(40 - N * 0.5, 6)
  })

  it('on the surface flowing right: drifts right, and the float does not lift it off the water', () => {
    const sim = simWithEcho(RIGHT_WATER, { x: 32, y: 16 - ECHO_H })
    run(sim, N)
    expect(sim.field.echoes[0].x).toBeCloseTo(32 + N * 1, 6)
    expect(sim.field.echoes[0].y).toBe(16 - ECHO_H)
  })

  it('on the surface flowing left: drifts left', () => {
    const sim = simWithEcho(LEFT_WATER, { x: 96, y: 16 - ECHO_H })
    run(sim, N)
    expect(sim.field.echoes[0].x).toBeCloseTo(96 - N * 1, 6)
    expect(sim.field.echoes[0].y).toBe(16 - ECHO_H)
  })

  it('as a warp destination: the landing moves with the drifting Echo, in the water and on the surface', () => {
    const deep = simWithEcho(RIGHT_WATER, { x: 32, y: 40 })
    run(deep, N)
    expect(warpLanding(deep.field.echoes[0])).toEqual({
      x: 32 + N * 1,
      y: 40 - N * 0.5,
    })
    const surface = simWithEcho(LEFT_WATER, { x: 96, y: 16 - ECHO_H })
    run(surface, N)
    expect(warpLanding(surface.field.echoes[0])).toEqual({ x: 96 - N * 1, y: 16 - ECHO_H })
  })

  it('still and flowing water side by side: the float counts once a frame, the current still moves it', () => {
    // The Echo spans the still water (col 1) and the flowing water (col 2 on).
    const sim = simWithEcho(MIXED, { x: 16, y: 20 })
    run(sim, 1)
    expect(sim.field.echoes[0].y).toBeCloseTo(20 - 0.5, 6)
    expect(sim.field.echoes[0].x).toBeCloseTo(16 + 1, 6)
  })
})

describe('flowing water numbers: an Echo with its own speed', () => {
  it('in the water: floats up at the spec speed and gains the spec acceleration', () => {
    const sim = simWithEcho(RIGHT_WATER, { x: 32, y: 40, vx: 0 }, true)
    run(sim, 4)
    expect(sim.field.echoes[0].vx).toBeCloseTo(4 * 0.09375, 6)
    expect(sim.field.echoes[0].y).toBeCloseTo(40 - 4 * 0.5, 6)
  })

  it('on the surface flowing right: gains the acceleration, does not float', () => {
    const sim = simWithEcho(RIGHT_WATER, { x: 32, y: 16 - ECHO_H, vx: 0 }, true)
    run(sim, 4)
    expect(sim.field.echoes[0].vx).toBeCloseTo(4 * 0.09375, 6)
    expect(sim.field.echoes[0].y).toBe(16 - ECHO_H)
  })

  it('on the surface flowing left: accelerates left', () => {
    const sim = simWithEcho(LEFT_WATER, { x: 96, y: 16 - ECHO_H, vx: 0 }, true)
    run(sim, 4)
    expect(sim.field.echoes[0].vx).toBeCloseTo(-4 * 0.09375, 6)
  })

  it('as a warp destination: the landing moves with the accelerated Echo', () => {
    const sim = simWithEcho(RIGHT_WATER, { x: 32, y: 16 - ECHO_H, vx: 0 }, true)
    run(sim, 4)
    // Each frame adds 0.09375 and then moves by the new speed: 0.09375 * (1 + 2 + 3 + 4).
    const moved = 32 + 0.09375 * 10
    expect(warpLanding(sim.field.echoes[0])).toEqual({ x: moved, y: 16 - ECHO_H })
  })
})

/** A stream whose right-flowing water meets left-flowing water: `}` cols 2..7, `{` cols 8..14. */
const OPPOSITE = parseLevel(['................', '.S}}}}}}{{{{{{{F', '################'])
/** Flowing water then still water in one row: `}` cols 2..7, `~` cols 8..14. */
const FLOW_THEN_STILL = parseLevel(['................', '.S}}}}}}~~~~~~~F', '################'])
/** Still water then flowing water in one row: `~` col 2, `}` cols 3..14. */
const STILL_THEN_FLOW = parseLevel(['................', '.S~}}}}}}}}}}}}F', '################'])

describe('opposite currents cancel out', () => {
  it('an Echo touching a right and a left current lies still, and still floats up', () => {
    // The Echo straddles the boundary at x = 128: it touches both currents.
    const sim = simWithEcho(OPPOSITE, { x: 112, y: 20 })
    for (let f = 0; f < 10; f++) {
      stepSim(sim, STILL)
      expect(sim.field.echoes[0].x, `frame ${f}`).toBe(112)
    }
    // The float stays: it rose 0.5 a frame while in the water.
    expect(sim.field.echoes[0].y).toBeCloseTo(20 - 10 * 0.5, 6)
  })

  it('on the surface between the two currents: lies still, no shake', () => {
    const sim = simWithEcho(OPPOSITE, { x: 112, y: 16 - ECHO_H })
    for (let f = 0; f < 30; f++) {
      stepSim(sim, STILL)
      expect(sim.field.echoes[0].x, `frame ${f}`).toBe(112)
      expect(sim.field.echoes[0].y, `frame ${f}`).toBe(16 - ECHO_H)
    }
  })

  it('a momentum Echo between the two currents gains no speed', () => {
    const sim = simWithEcho(OPPOSITE, { x: 112, y: 16 - ECHO_H, vx: 0 }, true)
    run(sim, 10)
    expect(sim.field.echoes[0].vx).toBe(0)
    expect(sim.field.echoes[0].x).toBe(112)
  })

  it('Pip between the two currents is not pushed, and still floats up', () => {
    const sim = createSim(OPPOSITE, NO_ASSISTS)
    const p = sim.player
    p.x = 122
    p.y = 18
    p.vx = 0
    p.vy = 0
    p.grounded = false
    for (let f = 0; f < 10; f++) {
      stepSim(sim, STILL)
      expect(p.x, `frame ${f}`).toBe(122)
    }
    expect(p.y).toBeCloseTo(18 - 10 * 0.5, 6)
  })

  it('Pip floating alone at the surface where the currents meet lies still, no tremble', () => {
    // His box dips 0.25 px into the water at the boundary: the float lifts him out of one current,
    // so the opposite pair must be found before the float.
    const sim = createSim(OPPOSITE, NO_ASSISTS)
    const p = sim.player
    p.x = 122
    p.y = 16 - p.h + 0.25
    p.vx = 0
    p.vy = 0
    p.grounded = false
    for (let f = 0; f < 30; f++) {
      stepSim(sim, STILL)
      expect(p.x, `frame ${f}`).toBe(122)
    }
  })

  it('Pip floating alone at the surface where the currents part does not drift off', () => {
    // Left-flowing water on the left, right-flowing on the right: the currents point away.
    const parting = parseLevel(['................', '.S{{{{{{}}}}}}}F', '################'])
    const sim = createSim(parting, NO_ASSISTS)
    const p = sim.player
    p.x = 122
    p.y = 16 - p.h + 0.25
    p.vx = 0
    p.vy = 0
    p.grounded = false
    for (let f = 0; f < 30; f++) {
      stepSim(sim, STILL)
      expect(p.x, `frame ${f}`).toBe(122)
    }
  })
})

describe('the float counts once beside still water, in either order', () => {
  it('flowing water then still water: the still water does not float the Echo a second time', () => {
    const sim = simWithEcho(FLOW_THEN_STILL, { x: 112, y: 20 })
    run(sim, 1)
    expect(sim.field.echoes[0].y).toBeCloseTo(20 - 0.5, 6)
    expect(sim.field.echoes[0].x).toBeCloseTo(112 + 1, 6)
  })

  it('still water then flowing water: the flowing water does not float the Echo a second time', () => {
    const sim = simWithEcho(STILL_THEN_FLOW, { x: 32, y: 20 })
    run(sim, 1)
    expect(sim.field.echoes[0].y).toBeCloseTo(20 - 0.5, 6)
    expect(sim.field.echoes[0].x).toBeCloseTo(32 + 1, 6)
  })
})

/** A stream flowing right, solid banks: cols 2..15 the water, a wall at col 16 reaching the surface row. */
const SWITCH_ROOM = parseLevel([
  '...............s#...',
  '.S}}}}}}}}}}}}}}#D#F',
  '####################',
])
const SWITCH_COL = 15
const SWITCH_ROW = 0

describe('flowing water against a shut door', () => {
  it('a closed door stops a drifting Echo at its face', () => {
    // A stream ending at a closed Echo door (no switch presses it).
    const map = parseLevel([
      '...............F',
      '.S}}}}}}}}}}}D..',
      '################',
    ])
    const sim = createSim(map)
    expect(sim.switches.doors).toHaveLength(1)
    expect(sim.switches.doors[0].open).toBe(false)
    const door = sim.switches.doors[0]
    sim.field.echoes.push({ x: 32, y: 16 - ECHO_H, prevX: 32, prevY: 16 - ECHO_H, w: ECHO_W, h: ECHO_H, life: ECHO_LIFE_F })
    for (let f = 0; f < 200; f++) stepSim(sim, STILL)
    // It rests with its right edge on the door's left face, still alive and still on the surface.
    expect(sim.field.echoes).toHaveLength(1)
    expect(sim.field.echoes[0].x + ECHO_W).toBeCloseTo(door.x, 6)
    expect(sim.field.echoes[0].y).toBe(16 - ECHO_H)
  })
})

describe('an Echo drifting onto an Echo switch at the end of the stream', () => {
  it('drifts from upstream, presses the switch, holds the door open until it fades', () => {
    const sim = createSim(SWITCH_ROOM)
    expect(sim.switches.switches).toHaveLength(1)
    expect(sim.switches.doors).toHaveLength(1)
    const door = sim.switches.doors[0]
    const sw = sim.switches.switches[0]
    expect(sw.x).toBe(SWITCH_COL * 16)
    expect(sw.y).toBe(SWITCH_ROW * 16)
    // An Echo left upstream on the surface.
    sim.field.echoes.push({ x: 32, y: 16 - ECHO_H, prevX: 32, prevY: 16 - ECHO_H, w: ECHO_W, h: ECHO_H, life: ECHO_LIFE_F })
    const echo = sim.field.echoes[0]
    expect(door.open).toBe(false)

    let pressedAt = -1
    let fadedAt = -1
    for (let f = 1; f <= 400; f++) {
      stepSim(sim, STILL)
      const live = sim.field.echoes.length > 0
      const pressed = switchPressed(sw, { x: sim.player.x, y: sim.player.y, w: 12, h: sim.player.h }, sim.field.echoes)
      if (pressedAt < 0 && pressed) pressedAt = f
      if (pressedAt >= 0) {
        // While the Echo rests on the switch the door is open; the frame it is gone the door shuts.
        expect(door.open, `frame ${f}`).toBe(live)
      }
      if (!live && fadedAt < 0) {
        fadedAt = f
        break
      }
    }
    expect(pressedAt).toBeGreaterThan(0)
    expect(fadedAt).toBeGreaterThan(pressedAt)
    expect(door.open).toBe(false)
    // The Echo reached the bank and stayed there: its right edge rests on the bank's left face.
    expect(echo.x + ECHO_W).toBe(16 * 16)
  })
})
