import { describe, expect, it } from 'vitest'
import { ECHO_H, ECHO_W } from '../echo/echo.ts'
import { NO_INPUT } from '../physics/player.ts'
import { parseLevel, type TileMap } from '../physics/tilemap.ts'
import { NO_ASSISTS } from './assists.ts'
import { FLOW_PIP_FLOAT_PX_F, FLOW_PIP_PUSH_PX_F, findForceZones, momentumForceKinds } from './forces.ts'
import { createSim, stepSim, type SimInput, type SimState } from './sim.ts'

const IDLE: SimInput = { ...NO_INPUT, echoPressed: false }

const COLS = 28
/** The water row and the surface level (the water's top y). */
const WATER_ROW = 1
const SURFACE_Y = WATER_ROW * 16
const WATER_LEFT = 4
const WATER_RIGHT = 20
/** The wall at the end of the stream: cols 21..24 reach the surface row, so an Echo on the surface stops. */
const WALL_COL = 21
const WALL_X = WALL_COL * 16

/**
 * A stream flowing right, one tile deep, its surface level with the banks. The left bank is cols 0..3
 * (top at the water's level); the right end is a wall (cols 21..24) from the surface up, so an Echo
 * floating on the surface comes to rest against it; the goal sits on the bank behind the wall.
 */
function streamRoom(): TileMap {
  const row0 = Array.from({ length: COLS }, () => '.')
  row0[1] = 'S'
  for (let c = WALL_COL; c <= WALL_COL + 3; c++) row0[c] = '#'
  row0[COLS - 2] = 'F'
  const row1 = Array.from({ length: COLS }, (_, c) => (c >= WATER_LEFT && c <= WATER_RIGHT ? '}' : '#'))
  const row2 = Array.from({ length: COLS }, () => '#')
  return parseLevel([row0.join(''), row1.join(''), row2.join('')])
}

const ROOM = streamRoom()

/** Walk right from the spawn until Pip is in the water (or past `untilX`), then place an Echo at his feet and ride it. */
function startRiding(sim: SimState, untilX = WATER_LEFT * 16 + 24): { echo: NonNullable<SimState['field']['echoes'][number]> } {
  const p = sim.player
  for (let f = 0; f < 400 && (p.x < untilX || !inWater(sim)); f++) stepSim(sim, { ...IDLE, right: true })
  for (let f = 0; f < 4; f++) stepSim(sim, IDLE)
  stepSim(sim, { ...IDLE, echoPressed: true })
  // A frame or two for the Echo to float to the surface and take him up with it.
  for (let f = 0; f < 20; f++) stepSim(sim, IDLE)
  const echo = sim.field.echoes[0]
  if (echo === undefined) throw new Error('no Echo was placed')
  return { echo }
}

/** True while Pip's box overlaps a flowing-water tile. */
function inWater(sim: SimState): boolean {
  return sim.forceZones.some(
    (z) =>
      z.kind === 'flowing-water' &&
      sim.player.x + 12 > z.x &&
      sim.player.x < z.x + z.w &&
      sim.player.y + sim.player.h > z.y &&
      sim.player.y < z.y + z.h,
  )
}

/**
 * Every frame until the Echo fades: Pip's feet stay on its top and he moves by exactly the Echo's
 * move — the offset between them never changes, so the current never pushes him a second time.
 */
function assertRides(sim: SimState, echo: NonNullable<SimState['field']['echoes'][number]>, offset: number): void {
  const p = sim.player
  expect(p.y + p.h, 'feet on top').toBeCloseTo(echo.y, 6)
  expect(p.grounded, 'grounded on the Echo').toBe(true)
  expect(p.onPlatform, 'on the Echo platform').toBe(true)
  // He is carried by the Echo's own move, never pushed a second time by the current.
  expect(p.x - echo.x, 'riding offset').toBeCloseTo(offset, 6)
}

describe('Pip riding an Echo down the stream', () => {
  it('rides it for its whole life, feet on top every frame', () => {
    const sim = createSim(ROOM, NO_ASSISTS)
    const { echo } = startRiding(sim)
    // It floats to the surface and rests there, its underside touching the water.
    expect(Math.abs(echo.y + ECHO_H - SURFACE_Y)).toBeLessThanOrEqual(0.5)
    const life = echo.life
    const offset = sim.player.x - echo.x
    let frames = 0
    while (sim.field.echoes.length > 0) {
      assertRides(sim, echo, offset)
      const before = echo.x
      stepSim(sim, IDLE)
      frames += 1
      if (sim.field.echoes.length > 0) {
        // It drifts with the current at 1 px/f until it meets the wall, then rests there.
        const want = Math.min(before + 1, WALL_X - ECHO_W)
        expect(echo.x, `frame ${frames}`).toBeCloseTo(want, 6)
      }
      expect(frames).toBeLessThan(400)
    }
    expect(frames).toBe(life)
  })

  it('at the end of the stream both rest without jitter', () => {
    const sim = createSim(ROOM, NO_ASSISTS)
    const { echo } = startRiding(sim)
    const p = sim.player
    // Ride until the Echo reaches the wall.
    for (let f = 0; f < 300 && echo.x < WALL_X - ECHO_W - 0.001; f++) stepSim(sim, IDLE)
    expect(echo.x).toBeCloseTo(WALL_X - ECHO_W, 6)
    expect(Math.abs(echo.y + ECHO_H - SURFACE_Y)).toBeLessThanOrEqual(0.5)
    // It stays exactly still against the wall, with Pip's feet on it, until it fades.
    const restX = echo.x
    const restY = echo.y
    const restPipX = p.x
    for (let f = 0; f < 30 && sim.field.echoes.length > 0; f++) {
      stepSim(sim, IDLE)
      expect(echo.x).toBe(restX)
      expect(echo.y).toBe(restY)
      expect(p.x).toBe(restPipX)
      expect(p.y + p.h).toBe(echo.y)
    }
    expect(sim.field.echoes.length).toBeGreaterThan(0)
  })
})

/** Over the Echo's whole width, Pip's feet are never below its top while he is over it. */
function assertNoFallThrough(sim: SimState, echo: { x: number; y: number; w: number; h: number }): void {
  const p = sim.player
  if (p.x + 12 > echo.x + 0.01 && p.x < echo.x + echo.w - 0.01) {
    expect(p.y + p.h, 'feet never below the Echo top').toBeLessThanOrEqual(echo.y + 0.01)
  }
}

/** Jump on the Echo at frame `at`, hold the jump key for `hold` frames, and watch the landing. */
function jumpAt(sim: SimState, echo: NonNullable<SimState['field']['echoes'][number]>, at: number, hold: number): void {
  for (let f = 0; f < at; f++) stepSim(sim, IDLE)
  let landed = false
  for (let f = 0; f < 120; f++) {
    stepSim(sim, { ...IDLE, jump: f < hold, jumpPressed: f === 0 })
    assertNoFallThrough(sim, echo)
    if (sim.field.echoes.length === 0) break
    if (f > 0 && sim.player.grounded) {
      landed = true
      if (sim.player.onPlatform) {
        // Landed on the Echo: its top is his floor.
        expect(sim.player.y + sim.player.h).toBeCloseTo(echo.y, 6)
      }
      break
    }
  }
  expect(landed, `jump at ${at} held ${hold}`).toBe(true)
}

describe('Pip hopping on and jumping from an Echo in the stream', () => {
  it('hops on it at every timing, landing back on it and never falling through', () => {
    for (let at = 0; at < 30; at++) {
      const sim = createSim(ROOM, NO_ASSISTS)
      const { echo } = startRiding(sim)
      jumpAt(sim, echo, at, 2)
      expect(sim.player.onPlatform, `hop at ${at}`).toBe(true)
      expect(sim.player.y + sim.player.h).toBeCloseTo(echo.y, 6)
    }
  })

  it('jumps from it at every timing, never falling through it', () => {
    for (let at = 0; at < 30; at++) {
      const sim = createSim(ROOM, NO_ASSISTS)
      const { echo } = startRiding(sim)
      const p = sim.player
      for (let f = 0; f < at; f++) stepSim(sim, IDLE)
      // A full jump leaves the drifting Echo behind: he falls back into the water beside it.
      for (let f = 0; f < 90; f++) {
        stepSim(sim, { ...IDLE, jump: f < 40, jumpPressed: f === 0 })
        assertNoFallThrough(sim, echo)
      }
      expect(p.onPlatform, `jump at ${at}`).toBe(false)
      expect(p.grounded, `jump at ${at}`).toBe(false)
      // He came down into the water, not through the Echo.
      expect(p.y + p.h).toBeGreaterThan(echo.y)
    }
  })

  it('a full jump from the Echo at rest at the end of the stream lands back on it at every timing', () => {
    for (let at = 0; at < 30; at++) {
      const sim = createSim(ROOM, NO_ASSISTS)
      // Place the Echo close to the wall, so it still has most of its life when it comes to rest.
      const { echo } = startRiding(sim, WALL_X - ECHO_W - 60)
      for (let f = 0; f < 300 && echo.x < WALL_X - ECHO_W - 0.001; f++) stepSim(sim, IDLE)
      expect(echo.life).toBeGreaterThan(100)
      jumpAt(sim, echo, at, 40)
      expect(sim.player.onPlatform, `jump at ${at}`).toBe(true)
      expect(sim.player.y + sim.player.h).toBeCloseTo(echo.y, 6)
    }
  })

  it('lands on it from the air at every timing, no fall through', () => {
    for (let drop = 4; drop <= 60; drop += 2) {
      const sim = createSim(ROOM, NO_ASSISTS)
      const { echo } = startRiding(sim)
      // Lift Pip above the drifting Echo, and let him fall onto it.
      sim.player.x = echo.x + 10
      sim.player.y = echo.y - sim.player.h - drop
      sim.player.vx = 0
      sim.player.vy = 0
      sim.player.grounded = false
      sim.player.onPlatform = false
      let landed = false
      for (let f = 0; f < 60; f++) {
        stepSim(sim, IDLE)
        assertNoFallThrough(sim, echo)
        if (sim.player.grounded && sim.player.onPlatform) {
          landed = true
          break
        }
      }
      expect(landed, `drop ${drop}`).toBe(true)
      expect(sim.player.y + sim.player.h).toBeCloseTo(echo.y, 6)
    }
  })
})

/**
 * The stream one row lower, with a low bridge at row 0 (cols 12..14): its underside clips the top
 * 2 px of a riding Pip's head and passes clear above the Echo.
 */
function bridgeRoom(): TileMap {
  const row0 = Array.from({ length: COLS }, () => '.')
  for (let c = 12; c <= 14; c++) row0[c] = '#'
  for (let c = WALL_COL; c <= WALL_COL + 3; c++) row0[c] = '#'
  const row1 = Array.from({ length: COLS }, () => '.')
  row1[1] = 'S'
  row1[COLS - 2] = 'F'
  const row2 = Array.from({ length: COLS }, (_, c) => (c >= WATER_LEFT && c <= WATER_RIGHT ? '}' : '#'))
  const row3 = Array.from({ length: COLS }, () => '#')
  return parseLevel([row0.join(''), row1.join(''), row2.join(''), row3.join('')])
}

describe('two level Echoes in the stream', () => {
  it('hand Pip one drift on the jump frame, not two', () => {
    const sim = createSim(ROOM, NO_ASSISTS)
    const p = sim.player
    // Two static Echoes overlapping at the surface, both under his feet.
    for (const x of [100, 104]) {
      sim.field.echoes.push({ x, y: SURFACE_Y - ECHO_H, prevX: x, prevY: SURFACE_Y - ECHO_H, w: ECHO_W, h: ECHO_H, life: 240 })
    }
    p.x = 104
    p.y = SURFACE_Y - ECHO_H - p.h
    p.vx = 0
    p.vy = 0
    p.grounded = false
    stepSim(sim, IDLE)
    expect(p.grounded).toBe(true)
    expect(p.onPlatform).toBe(true)
    stepSim(sim, { ...IDLE, jump: true, jumpPressed: true })
    // One Echo's drift (1 px/f), not both (2).
    expect(p.vx).toBeCloseTo(1, 6)
  })
})

/** A stream two tiles deep (rows 2 and 3), for the frames while an Echo is still under the surface. */
function deepRoom(): TileMap {
  const COLS = 28
  const row0 = Array.from({ length: COLS }, () => '.')
  row0[1] = 'S'
  row0[COLS - 2] = 'F'
  const row1 = Array.from({ length: COLS }, () => '.')
  const row2 = Array.from({ length: COLS }, (_, c) => (c >= 4 && c <= 24 ? '}' : '.'))
  const row3 = Array.from({ length: COLS }, (_, c) => (c >= 4 && c <= 24 ? '}' : '.'))
  const floor = Array.from({ length: COLS }, () => '#')
  return parseLevel([row0.join(''), row1.join(''), row2.join(''), row3.join(''), floor.join('')])
}

describe('a jump from an Echo still floating up in the stream', () => {
  it('takes the drift also when still water touches it on the left', () => {
    // Row 3 holds still water at col 4 and flowing water from col 5 on; the Echo placed at Pip's
    // feet overlaps both, with the still water first in the map's order.
    const COLS = 28
    const row0 = Array.from({ length: COLS }, () => '.')
    row0[1] = 'S'
    row0[COLS - 2] = 'F'
    const row1 = Array.from({ length: COLS }, () => '.')
    const row2 = Array.from({ length: COLS }, (_, c) => (c >= 4 && c <= 24 ? '}' : '.'))
    const row3: string[] = Array.from({ length: COLS }, (_, c) => (c >= 4 && c <= 24 ? '}' : '.'))
    row3[4] = '~'
    const floor = Array.from({ length: COLS }, () => '#')
    const room = parseLevel([row0.join(''), row1.join(''), row2.join(''), row3.join(''), floor.join('')])
    const sim = createSim(room, NO_ASSISTS)
    const p = sim.player
    p.x = 74
    p.y = 40
    p.vx = 0
    p.vy = 0
    p.grounded = false
    stepSim(sim, { ...IDLE, echoPressed: true })
    const echo = sim.field.echoes[0]
    expect(echo).toBeDefined()
    expect(echo.y + echo.h).toBeGreaterThan(32 + 1)
    expect(p.grounded).toBe(true)
    expect(p.y + p.h).toBeCloseTo(echo.y, 6)
    stepSim(sim, { ...IDLE, jump: true, jumpPressed: true })
    expect(p.vx).toBeCloseTo(1, 6)
  })

  it('takes the current drift along, as from one lying on the surface', () => {
    const sim = createSim(deepRoom(), NO_ASSISTS)
    const p = sim.player
    p.x = 6 * 16
    p.y = 40
    p.vx = 0
    p.vy = 0
    p.grounded = false
    stepSim(sim, { ...IDLE, echoPressed: true })
    const echo = sim.field.echoes[0]
    expect(echo).toBeDefined()
    // The Echo is still under the surface, floating up.
    expect(echo.y + echo.h).toBeGreaterThan(32 + 1)
    expect(p.grounded).toBe(true)
    expect(p.y + p.h).toBeCloseTo(echo.y, 6)
    stepSim(sim, { ...IDLE, jump: true, jumpPressed: true })
    // One Echo's drift (1 px/f), as on the surface.
    expect(p.vx).toBeCloseTo(1, 6)
  })
})

describe('still water beside flowing water and a carried Pip', () => {
  it('still water does not float or push a Pip whom flowing water already carried', () => {
    const COLS = 28
    const row0 = Array.from({ length: COLS }, () => '.')
    row0[1] = 'S'
    row0[COLS - 2] = 'F'
    const row1 = Array.from({ length: COLS }, () => '.')
    const row2: string[] = Array.from({ length: COLS }, (_, c) => (c >= 4 && c <= 24 ? '}' : '.'))
    row2[4] = '~'
    const row3 = Array.from({ length: COLS }, (_, c) => (c >= 4 && c <= 24 ? '}' : '.'))
    const floor = Array.from({ length: COLS }, () => '#')
    const room = parseLevel([row0.join(''), row1.join(''), row2.join(''), row3.join(''), floor.join('')])
    const sim = createSim(room, NO_ASSISTS)
    const p = sim.player
    // His box straddles the still water (col 4) and the flowing water (col 5 on), in the water.
    p.x = 74
    p.y = 40
    p.vx = 0
    p.vy = 0
    p.grounded = false
    stepSim(sim, { ...IDLE, echoPressed: true })
    const echo = sim.field.echoes[0]
    expect(echo).toBeDefined()
    const offset = p.x - echo.x
    for (let f = 0; f < 10; f++) {
      expect(p.y + p.h, `frame ${f} feet on top`).toBeCloseTo(echo.y, 6)
      expect(p.x - echo.x, `frame ${f} offset`).toBeCloseTo(offset, 6)
      stepSim(sim, IDLE)
    }
  })
})

describe('momentumForceKinds with flowing water', () => {
  it('names flowing water for a momentum Echo in or on the stream, and nothing outside it', () => {
    const stream = parseLevel([
      '................',
      'S}}}}}}}}}}}}}}F',
      '}}}}}}}}}}}}}}}}',
      '}}}}}}}}}}}}}}}}',
      '################',
    ])
    const zones = findForceZones(stream)
    const echo = (y: number) => ({ x: 32, y, w: ECHO_W, h: ECHO_H, life: 240, vx: 0 })
    expect(momentumForceKinds(echo(40), zones), 'in the water').toBeGreaterThan(0)
    expect(momentumForceKinds(echo(16 - ECHO_H), zones), 'on the surface').toBeGreaterThan(0)
    expect(momentumForceKinds(echo(16 - ECHO_H - 40), zones), 'above the water').toBe(0)
  })
})

describe('an Echo that carries Pip in the water', () => {
  it('moves him once, by its own float and drift, not a second time by the water', () => {
    // A stream two tiles deep, so an Echo placed at his feet is still in the water for a while.
    const deep = parseLevel([
      '............................',
      '.S........................F.',
      '....}}}}}}}}}}}}}}}}}}}}....',
      '....}}}}}}}}}}}}}}}}}}}}....',
      '############################',
    ])
    const sim = createSim(deep, NO_ASSISTS)
    const p = sim.player
    // Pip in the water with no speed of his own, then an Echo placed at his feet by the real input.
    p.x = 6 * 16
    p.y = 40
    p.vx = 0
    p.vy = 0
    p.grounded = false
    stepSim(sim, { ...IDLE, echoPressed: true })
    const echo = sim.field.echoes[0]
    expect(echo).toBeDefined()
    const offset = p.x - echo.x
    let framesInWater = 0
    for (let f = 0; f < 40; f++) {
      const inWater = echo.y + echo.h > 32 + 0.01
      if (inWater) framesInWater += 1
      expect(p.y + p.h, `frame ${f} feet on top`).toBeCloseTo(echo.y, 6)
      expect(p.x - echo.x, `frame ${f} offset`).toBeCloseTo(offset, 6)
      stepSim(sim, IDLE)
    }
    // The Echo was still under the surface (overlapping the water) for many frames, and Pip rode it
    // exactly: the current neither pushed nor floated him a second time.
    expect(framesInWater).toBeGreaterThan(10)
  })
})

describe('a low bridge stops Pip and then the Echo', () => {
  it('Pip walks into the bridge and both stop under its edge', () => {
    const BRIDGE = bridgeRoom()
    const sim = createSim(BRIDGE, NO_ASSISTS)
    // Walk into the water and place the Echo there.
    const p = sim.player
    const inWater = (): boolean =>
      sim.forceZones.some(
        (z) => z.kind === 'flowing-water' && p.x + 12 > z.x && p.x < z.x + z.w && p.y + p.h > z.y && p.y < z.y + z.h,
      )
    for (let f = 0; f < 200 && (p.x < WATER_LEFT * 16 + 24 || !inWater()); f++) stepSim(sim, { ...IDLE, right: true })
    for (let f = 0; f < 4; f++) stepSim(sim, IDLE)
    stepSim(sim, { ...IDLE, echoPressed: true })
    for (let f = 0; f < 20; f++) stepSim(sim, IDLE)
    const echo = sim.field.echoes[0]
    expect(echo).toBeDefined()
    const offset = p.x - echo.x
    const bridgeX = 12 * 16
    let stoppedAt = -1
    for (let f = 0; f < 300; f++) {
      const before = p.x
      stepSim(sim, IDLE)
      // Never squeezed: his right edge never passes the bridge's left face.
      expect(p.x + 12).toBeLessThanOrEqual(bridgeX + 0.001)
      if (stoppedAt < 0 && p.x === before && f > 2) stoppedAt = f
      if (stoppedAt >= 0) {
        // The Echo stopped with him, its feet on its top.
        expect(p.x - echo.x).toBeCloseTo(offset, 6)
        expect(p.y + p.h).toBeCloseTo(echo.y, 6)
        expect(sim.field.echoes.length).toBeGreaterThan(0)
        if (f > stoppedAt + 10) break
      }
    }
    expect(stoppedAt).toBeGreaterThan(0)
    expect(p.x + 12).toBeCloseTo(bridgeX, 6)
    expect(echo.x).toBeCloseTo(bridgeX - 12 - offset, 6)
  })
})

/** The same stream with an open bank at the right end: its top is level with the water, nothing above it. */
function bankRoom(): TileMap {
  const row0 = Array.from({ length: COLS }, () => '.')
  row0[1] = 'S'
  row0[COLS - 2] = 'F'
  const row1 = Array.from({ length: COLS }, (_, c) => (c >= WATER_LEFT && c <= WATER_RIGHT ? '}' : '#'))
  const row2 = Array.from({ length: COLS }, () => '#')
  return parseLevel([row0.join(''), row1.join(''), row2.join('')])
}

describe('Pip alone in the stream', () => {
  /** Put Pip in the water, as small or as super, at (x, y), and step with no input. */
  function inWaterAt(tier: 'small' | 'super', x: number, y: number, map: TileMap = ROOM): SimState {
    const sim = createSim(map, NO_ASSISTS)
    sim.power = tier
    sim.player.h = tier === 'super' ? 26 : 14
    sim.player.x = x
    sim.player.y = y
    sim.player.vx = 0
    sim.player.vy = 0
    sim.player.grounded = false
    return sim
  }

  it.each([
    ['small', 14],
    ['super', 26],
  ] as const)('floats up and is pushed with the current, %s', (tier, h) => {
    const startX = 6 * 16
    const startY = 32 - h
    const sim = inWaterAt(tier, startX, startY)
    for (let f = 0; f < 10; f++) stepSim(sim, IDLE)
    expect(sim.player.x).toBeCloseTo(startX + 10 * FLOW_PIP_PUSH_PX_F, 6)
    expect(sim.player.y).toBeCloseTo(startY - 10 * FLOW_PIP_FLOAT_PX_F, 6)
  })

  it('still and flowing water side by side: the float counts once a frame, the current still pushes him', () => {
    const mixed = parseLevel(['............................', '.S~}}}}}}}}}}}}}}}}}}}}}}}}}F', '############################'])
    const sim = createSim(mixed, NO_ASSISTS)
    const p = sim.player
    // His box straddles the still water (col 2) and the flowing water (col 3 on).
    p.x = 3 * 16 - 6
    p.y = 32 - 14
    p.vx = 0
    p.vy = 0
    p.grounded = false
    stepSim(sim, IDLE)
    expect(p.y).toBeCloseTo(32 - 14 - 0.5, 6)
    expect(p.x).toBeCloseTo(3 * 16 - 6 + 0.5, 6)
  })

  it.each([
    ['small', 14],
    ['super', 26],
  ] as const)('gets out at the bank, %s', (tier, h) => {
    // In the water, a little short of the right bank (col 21).
    const startX = WALL_COL * 16 - 12 - 24
    const sim = inWaterAt(tier, startX, 32 - h, bankRoom())
    // The current pushes him to the bank.
    let atBank = false
    for (let f = 0; f < 120; f++) {
      stepSim(sim, IDLE)
      if (sim.player.x + 12 >= WALL_COL * 16 - 0.001) {
        atBank = true
        break
      }
    }
    expect(atBank).toBe(true)
    // And he walks out onto the bank, standing on its top at the water's level.
    let out = false
    for (let f = 0; f < 90; f++) {
      stepSim(sim, { ...IDLE, right: true })
      if (sim.player.grounded && sim.player.x >= WALL_COL * 16) {
        out = true
        break
      }
    }
    expect(out).toBe(true)
    expect(sim.player.y + sim.player.h).toBe(SURFACE_Y)
  })
})
