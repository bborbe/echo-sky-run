// The old wind, water and belts carry a standing Pip on an Echo, by the same rule the updraft and the
// fan follow: exactly the distance the Echo moved, never twice by the same force, and the Echo stops
// where his own way is blocked.

import { describe, expect, it } from 'vitest'
import { ECHO_H, ECHO_LIFE_F, ECHO_W } from '../echo/echo.ts'
import { GRAVITY_HELD, JUMP_V, PLAYER_W } from '../physics/constants.ts'
import { NO_INPUT } from '../physics/player.ts'
import { parseLevel, type TileMap } from '../physics/tilemap.ts'
import type { CargoPath, CargoSpec } from './cargo.ts'
import {
  CONVEYOR_ECHO_ACCEL_PX_F2,
  CONVEYOR_ECHO_SPEED_PX_F,
  CONVEYOR_PIP_SPEED_PX_F,
  WATER_ECHO_FLOAT_PX_F,
  WATER_PIP_FLOAT_PX_F,
  WIND_ECHO_ACCEL_PX_F2,
  WIND_ECHO_DRIFT_PX_F,
  WIND_PIP_PX_F,
  fanDirection,
} from './forces.ts'
import { createSim, stepSim, type SimInput, type SimState } from './sim.ts'

const IDLE: SimInput = { ...NO_INPUT, echoPressed: false }

function step(sim: SimState, input: Partial<SimInput> = {}): void {
  stepSim(sim, { ...IDLE, ...input })
}

function settle(sim: SimState): void {
  for (let f = 0; f < 10 && !sim.player.grounded; f++) step(sim)
}

/** A wide room of one force's tiles above a floor, spawn and goal on the floor near the middle. */
function forceRoom(tile: string, rows: number): TileMap {
  return parseLevel([
    '.'.repeat(80),
    ...Array.from({ length: rows }, () => '.' + tile.repeat(78) + '.'),
    '.'.repeat(36) + 'S' + '.'.repeat(41) + 'F.',
    '#'.repeat(80),
  ])
}

const WIND_RIGHT_MAP = forceRoom('A', 10)
const WIND_LEFT_MAP = forceRoom('B', 10)

/** A wide room with a belt floor: spawn and goal on the belt row above it. */
const BELT_TOP = 12 * 16
const BELT_ROWS = [
  '.'.repeat(80),
  ...Array.from({ length: 10 }, () => '.'.repeat(80)),
  '.'.repeat(36) + 'S' + '.'.repeat(41) + 'F.',
  '>'.repeat(80),
]
const BELT_MAP = parseLevel(BELT_ROWS)

/** True while Pip's feet rest on `echo`'s top, overlapping it horizontally, grounded. */
function standing(sim: SimState, echo: { x: number; y: number; w: number }): boolean {
  return (
    sim.player.grounded &&
    Math.abs(sim.player.y + sim.player.h - echo.y) <= 1e-6 &&
    sim.player.x + PLAYER_W > echo.x &&
    sim.player.x < echo.x + echo.w
  )
}

/** True while Pip stands on `echo` as a platform: grounded on a platform, feet on its top. */
function onEcho(sim: SimState, echo: { x: number; y: number; w: number }): boolean {
  return sim.player.onPlatform && standing(sim, echo)
}

/** Jump from the floor, place an Echo at the apex, and land on it. */
function ridePlacedEcho(sim: SimState, input: Partial<SimInput> = {}): ReturnType<SimState['field']['echoes']['at']> {
  settle(sim)
  step(sim, { jump: true, jumpPressed: true, ...input })
  for (let f = 0; f < 80 && sim.player.vy < 0; f++) step(sim, { jump: true, ...input })
  step(sim, { echoPressed: true, ...input })
  for (let f = 0; f < 120; f++) {
    if (sim.field.echoes[0] !== undefined && onEcho(sim, sim.field.echoes[0])) return sim.field.echoes[0]
    step(sim, input)
  }
  throw new Error(`never landed on the Echo: x=${sim.player.x} y=${sim.player.y} frame=${sim.frames}`)
}

/** A static Echo on the belt, with Pip standing on it, through the real step. */
function rideBeltEcho(sim: SimState): ReturnType<SimState['field']['echoes']['at']> {
  // Sprint-jump from the belt; on the falling frame his feet are 0.375 px above the belt top minus the
  // Echo's height, so the Echo placed there ends within the belt's touch band and sits on it.
  settle(sim)
  step(sim, { jump: true, jumpPressed: true, sprint: true })
  for (let f = 0; f < 60; f++) {
    const feet = sim.player.y + sim.player.h
    if (!sim.player.grounded && feet >= BELT_TOP - 4 - 0.5 && feet <= BELT_TOP - 4 + 0.5) {
      step(sim, { echoPressed: true })
      break
    }
    step(sim, { sprint: true })
  }
  const echo = sim.field.echoes[0]
  expect(echo, 'Echo placed on the belt').toBeDefined()
  for (let f = 0; f < 60; f++) {
    if (onEcho(sim, echo)) return echo
    step(sim)
  }
  throw new Error(`never landed on the belt Echo: x=${sim.player.x} y=${sim.player.y} frame=${sim.frames}`)
}

describe('a static Echo carries a standing Pip in wind, water and on a belt', () => {
  for (const [name, map, sign] of [
    ['wind blowing right', WIND_RIGHT_MAP, 1],
    ['wind blowing left', WIND_LEFT_MAP, -1],
  ] as const) {
    it(`${name}: feet on top every frame and the same distance as the Echo, for its whole life`, () => {
      const sim = createSim(map)
      const echo = ridePlacedEcho(sim)!
      const startX = sim.player.x
      const echoStartX = echo.x
      let frames = 0
      while (sim.field.echoes.includes(echo)) {
        const px = sim.player.x
        const ex = echo.x
        step(sim)
        frames += 1
        expect(onEcho(sim, echo), `frame ${frames}`).toBe(true)
        expect(echo.x - ex, `frame ${frames} echo dx`).toBeCloseTo(sign * WIND_ECHO_DRIFT_PX_F, 6)
        expect(sim.player.x - px, `frame ${frames} pip dx`).toBeCloseTo(sign * WIND_ECHO_DRIFT_PX_F, 6)
      }
      expect(frames).toBeGreaterThan(ECHO_LIFE_F - 20)
      expect(sim.player.x - startX).toBeCloseTo(echo.x - echoStartX, 6)
    })
  }

  it('on a belt: feet on top every frame and the same distance as the Echo, for its whole life', () => {
    const sim = createSim(BELT_MAP)
    const echo = rideBeltEcho(sim)!
    let frames = 0
    while (sim.field.echoes.includes(echo)) {
      const px = sim.player.x
      const ex = echo.x
      step(sim)
      frames += 1
      expect(onEcho(sim, echo), `frame ${frames}`).toBe(true)
      expect(echo.x - ex, `frame ${frames} echo dx`).toBeCloseTo(CONVEYOR_ECHO_SPEED_PX_F, 6)
      expect(sim.player.x - px, `frame ${frames} pip dx`).toBeCloseTo(CONVEYOR_ECHO_SPEED_PX_F, 6)
    }
    expect(frames).toBeGreaterThan(ECHO_LIFE_F - 20)
  })
})

/** A wind room with a tall wall at column 40, spawn at column 36. */
const WIND_WALL_MAP = parseLevel([
  '.'.repeat(40) + '#' + '.'.repeat(7),
  ...Array.from({ length: 10 }, () => '.' + 'A'.repeat(39) + '#' + 'A'.repeat(6) + '.'),
  '.'.repeat(36) + 'S' + '.'.repeat(3) + '#' + '.'.repeat(6) + 'F',
  '#'.repeat(48),
])
const WALL_X = 40 * 16

/** A belt room with a wall tile at column 40 on row 10 only: it stops Pip's body, not the Echo. */
const BELT_WALL_MAP = parseLevel([
  ...Array.from({ length: 10 }, () => '.'.repeat(48)),
  '.'.repeat(40) + '#' + '.'.repeat(7),
  '.'.repeat(36) + 'S' + '.'.repeat(10) + 'F',
  '>'.repeat(48),
])

/** Walk right on the Echo until Pip overhangs its right edge, then stand still. */
function overhangRight(sim: SimState, echo: { x: number; y: number; w: number }): void {
  for (let f = 0; f < 120 && sim.player.x - echo.x < 26; f++) step(sim, { right: true })
  for (let f = 0; f < 30 && sim.player.vx !== 0; f++) step(sim)
  expect(sim.player.x - echo.x, 'Pip overhangs the Echo').toBeGreaterThanOrEqual(26)
  expect(onEcho(sim, echo)).toBe(true)
}

describe('a wall stops Pip, then the Echo stops, too', () => {
  it('in wind: Pip is stopped flush at the wall and the Echo stops with him, short of the wall', () => {
    const sim = createSim(WIND_WALL_MAP)
    const echo = ridePlacedEcho(sim)!
    overhangRight(sim, echo)
    let stopped = false
    for (let f = 0; f < 200 && !stopped; f++) {
      const ex = echo.x
      const px = sim.player.x
      step(sim)
      expect(onEcho(sim, echo), `frame ${f}`).toBe(true)
      expect(sim.player.x - px, `frame ${f} pip dx`).toBeCloseTo(echo.x - ex, 6)
      if (sim.player.x + PLAYER_W >= WALL_X - 1e-6) stopped = true
    }
    expect(stopped, 'Pip reached the wall').toBe(true)
    expect(sim.player.x + PLAYER_W).toBeCloseTo(WALL_X, 6)
    expect(echo.x + echo.w, 'the Echo stopped short of the wall').toBeLessThan(WALL_X - 1)
    const echoX = echo.x
    const pipX = sim.player.x
    for (let f = 0; f < 10; f++) {
      step(sim)
      expect(echo.x, `frame ${f} echo stopped`).toBeCloseTo(echoX, 6)
      expect(sim.player.x, `frame ${f} pip stopped`).toBeCloseTo(pipX, 6)
      expect(onEcho(sim, echo), `frame ${f}`).toBe(true)
    }
  })

  it('on a belt: Pip is stopped flush at the wall and the Echo stops with him, under the wall', () => {
    const sim = createSim(BELT_WALL_MAP)
    const echo = rideBeltEcho(sim)!
    let stopped = false
    for (let f = 0; f < 200 && !stopped; f++) {
      const ex = echo.x
      const px = sim.player.x
      step(sim)
      expect(onEcho(sim, echo), `frame ${f}`).toBe(true)
      expect(sim.player.x - px, `frame ${f} pip dx`).toBeCloseTo(echo.x - ex, 6)
      if (sim.player.x + PLAYER_W >= WALL_X - 1e-6) stopped = true
    }
    expect(stopped, 'Pip reached the wall').toBe(true)
    expect(sim.player.x + PLAYER_W).toBeCloseTo(WALL_X, 6)
    expect(echo.x + echo.w, 'the Echo slid under the wall tile').toBeGreaterThan(WALL_X)
    const echoX = echo.x
    const pipX = sim.player.x
    for (let f = 0; f < 10; f++) {
      step(sim)
      expect(echo.x, `frame ${f} echo stopped`).toBeCloseTo(echoX, 6)
      expect(sim.player.x, `frame ${f} pip stopped`).toBeCloseTo(pipX, 6)
      expect(onEcho(sim, echo), `frame ${f}`).toBe(true)
    }
  })
})

/** Stand Pip on a live Echo injected at `echoY`, centred, through the real step. */
function standOnInjectedEcho(sim: SimState, echoY: number, vx?: number): SimState['field']['echoes'][number] {
  settle(sim)
  const x = sim.player.x
  sim.player.y = echoY - sim.player.h
  sim.player.vx = 0
  sim.player.vy = 0
  sim.field.echoes.push({ x: x - 10, y: echoY, prevX: x - 10, prevY: echoY, w: ECHO_W, h: ECHO_H, life: ECHO_LIFE_F, vx })
  const echo = sim.field.echoes[0]
  for (let f = 0; f < 20 && !standing(sim, echo); f++) step(sim)
  expect(standing(sim, echo), 'standing on the Echo').toBe(true)
  return echo
}

describe('the jump frame on a static Echo in wind, water and on a belt', () => {
  it('on a belt: he is not carried on the jump frame and takes the Echo drift when slower than it', () => {
    const sim = createSim(BELT_MAP)
    const echo = rideBeltEcho(sim)!
    for (let f = 0; f < 10 && sim.player.vx !== 0; f++) step(sim)
    expect(sim.player.vx).toBeCloseTo(0, 6)
    const beforeX = sim.player.x
    const echoX = echo.x
    step(sim, { jump: true, jumpPressed: true })
    // Not carried: the Echo moved its 1 px and Pip only his own jump, none of the Echo's carry.
    expect(echo.x - echoX, 'Echo moves on its own').toBeCloseTo(CONVEYOR_ECHO_SPEED_PX_F, 6)
    expect(sim.player.x - beforeX, 'not carried on the jump frame').toBeCloseTo(0, 6)
    // Slower than the Echo, he takes its drift for the jump.
    expect(sim.player.vx).toBeCloseTo(CONVEYOR_ECHO_SPEED_PX_F, 6)
  })

  it('on a belt: a faster Pip keeps his own speed on the jump frame', () => {
    const sim = createSim(BELT_MAP)
    rideBeltEcho(sim)
    for (let f = 0; f < 20; f++) step(sim, { right: true })
    const speed = sim.player.vx
    expect(speed).toBeGreaterThan(CONVEYOR_ECHO_SPEED_PX_F)
    step(sim, { right: true, jump: true, jumpPressed: true })
    expect(sim.player.vx).toBeGreaterThanOrEqual(speed)
  })
})

/** A room with one row of wind and open sky above it, so a Pip on an Echo in the wind is above it. */
const LOW_WIND_MAP = parseLevel([
  '.'.repeat(40),
  ...Array.from({ length: 9 }, () => '.'.repeat(40)),
  '.' + 'A'.repeat(38) + '.',
  '.'.repeat(18) + 'S' + '.'.repeat(20) + 'F',
  '#'.repeat(40),
])

/** Fan row above wind row (or wind left below), for an Echo that straddles both zones. */
function fanWindMap(lower: string): TileMap {
  return parseLevel([
    '.'.repeat(24),
    '.' + 'E'.repeat(22) + '.',
    '.' + lower.repeat(22) + '.',
    '.'.repeat(24),
    '.'.repeat(24),
    '.'.repeat(24),
    '.S' + '.'.repeat(20) + 'F.',
    '#'.repeat(24),
  ])
}

/** A belt room with a full wall column at col 40. */
const BELT_STOP_WALL_MAP = parseLevel([
  ...Array.from({ length: 11 }, () => '.'.repeat(40) + '#' + '.'.repeat(7)),
  '.'.repeat(36) + 'S' + '.'.repeat(3) + '#' + '.'.repeat(6) + 'F',
  '>'.repeat(48),
])

/** A fan room with a full wall column at col 14. */
const FAN_STOP_WALL_MAP = parseLevel([
  '........................',
  '........................',
  '.EEEEEEEEEEEEE#EEEEEEEE.',
  '........................',
  '........................',
  '........................',
  '.S' + '.'.repeat(20) + 'F.',
  '#'.repeat(24),
])

describe('a ride with only the Echo in the wind, Pip above it', () => {
  it('the Echo carries him: the wind does not reach Pip above the wind row', () => {
    const sim = createSim(LOW_WIND_MAP)
    const echo = standOnInjectedEcho(sim, 160)
    expect(sim.player.y + sim.player.h, 'Pip above the wind row').toBeCloseTo(160, 6)
    for (let f = 0; f < 12; f++) {
      const ex = echo.x
      const px = sim.player.x
      step(sim)
      expect(echo.x - ex, `frame ${f} echo dx`).toBeCloseTo(WIND_ECHO_DRIFT_PX_F, 6)
      expect(sim.player.x - px, `frame ${f} pip dx`).toBeCloseTo(WIND_ECHO_DRIFT_PX_F, 6)
      expect(standing(sim, echo), `frame ${f} feet`).toBe(true)
    }
  })
})

describe('the jump frame takes the distance the Echo really moved', () => {
  it('half in a fan, half in wind: both sideways moves add up', () => {
    for (const [lower, expected] of [['A', 1 + WIND_ECHO_DRIFT_PX_F], ['B', 1 - WIND_ECHO_DRIFT_PX_F]] as const) {
      const sim = createSim(fanWindMap(lower))
      settle(sim)
      while (fanDirection(sim.frames + 1, 1) !== 1) step(sim)
      const x = sim.player.x
      sim.player.y = 30 - sim.player.h
      sim.player.vx = 0
      sim.player.vy = 0
      sim.player.grounded = true
      sim.field.echoes.push({ x: x - 10, y: 30, prevX: x - 10, prevY: 30, w: ECHO_W, h: ECHO_H, life: ECHO_LIFE_F })
      const echo = sim.field.echoes[0]
      const echoX = echo.x
      step(sim, { jump: true, jumpPressed: true })
      expect(echo.x - echoX, `lower ${lower} Echo move`).toBeCloseTo(expected, 6)
      expect(sim.player.vx, `lower ${lower} jump vx`).toBeCloseTo(expected, 6)
    }
  })

  it('on a belt: an Echo held still by a wall gives him no drift', () => {
    const sim = createSim(BELT_STOP_WALL_MAP)
    const echo = rideBeltEcho(sim)!
    for (let f = 0; f < 60 && echo.x + echo.w < 40 * 16 - 1e-6; f++) step(sim)
    expect(echo.x + echo.w, 'Echo flush at the wall').toBeCloseTo(40 * 16, 6)
    const echoX = echo.x
    step(sim, { jump: true, jumpPressed: true })
    expect(echo.x, 'Echo held by the wall').toBeCloseTo(echoX, 6)
    expect(sim.player.vx, 'no drift from a still Echo').toBeCloseTo(0, 6)
  })

  it('on a fan: an Echo held still by a wall gives him no drift', () => {
    const sim = createSim(FAN_STOP_WALL_MAP)
    settle(sim)
    while (fanDirection(sim.frames + 1, 1) !== 1) step(sim)
    sim.player.x = 202
    sim.player.y = 36 - sim.player.h
    sim.player.vx = 0
    sim.player.vy = 0
    sim.player.grounded = true
    sim.field.echoes.push({ x: 14 * 16 - ECHO_W, y: 36, prevX: 14 * 16 - ECHO_W, prevY: 36, w: ECHO_W, h: ECHO_H, life: ECHO_LIFE_F })
    const echo = sim.field.echoes[0]
    expect(echo.x + echo.w, 'Echo flush at the wall').toBeCloseTo(14 * 16, 6)
    step(sim, { jump: true, jumpPressed: true })
    expect(echo.x, 'Echo held by the wall').toBeCloseTo(14 * 16 - ECHO_W, 6)
    expect(sim.player.vx, 'no drift from a still Echo').toBeCloseTo(0, 6)
  })
})

describe('two Echoes level under his feet hand him one drift on the jump frame, not two', () => {
  function twoLevelEchoes(sim: SimState, echoY: number): SimState['field']['echoes'] {
    settle(sim)
    const x = sim.player.x
    sim.player.y = echoY - sim.player.h
    sim.player.vx = 0
    sim.player.vy = 0
    sim.player.grounded = true
    sim.field.echoes.push({ x: x - 10, y: echoY, prevX: x - 10, prevY: echoY, w: ECHO_W, h: ECHO_H, life: ECHO_LIFE_F })
    sim.field.echoes.push({ x: x - 10 + 16, y: echoY, prevX: x - 10 + 16, prevY: echoY, w: ECHO_W, h: ECHO_H, life: ECHO_LIFE_F })
    return sim.field.echoes
  }

  it('fan: 1 px/f, not 2', () => {
    const sim = createSim(forceRoom('E', 10))
    settle(sim)
    while (fanDirection(sim.frames + 1, 1) !== 1) step(sim)
    const echoes = twoLevelEchoes(sim, 125)
    const firstX = echoes[0].x
    const secondX = echoes[1].x
    step(sim, { jump: true, jumpPressed: true })
    expect(echoes[0].x - firstX).toBeCloseTo(1, 6)
    expect(echoes[1].x - secondX).toBeCloseTo(1, 6)
    expect(sim.player.vx, 'one fan drift').toBeCloseTo(1, 6)
  })

  it('belt: 1 px/f, not 2', () => {
    const sim = createSim(BELT_MAP)
    const echoes = twoLevelEchoes(sim, BELT_TOP - ECHO_H)
    const firstX = echoes[0].x
    const secondX = echoes[1].x
    step(sim, { jump: true, jumpPressed: true })
    expect(echoes[0].x - firstX).toBeCloseTo(CONVEYOR_ECHO_SPEED_PX_F, 6)
    expect(echoes[1].x - secondX).toBeCloseTo(CONVEYOR_ECHO_SPEED_PX_F, 6)
    expect(sim.player.vx, 'one belt drift').toBeCloseTo(CONVEYOR_ECHO_SPEED_PX_F, 6)
  })

  it('wind: 0.25 px/f, not 0.5', () => {
    const sim = createSim(WIND_RIGHT_MAP)
    const echoes = twoLevelEchoes(sim, 125)
    step(sim, { jump: true, jumpPressed: true })
    expect(echoes[0].x).toBeDefined()
    expect(sim.player.vx, 'one wind drift').toBeCloseTo(WIND_ECHO_DRIFT_PX_F, 6)
  })
})

describe('a momentum Echo in wind and on a belt', () => {
  it('in wind: its speed accelerates as today and Pip is carried by its speed once', () => {
    const sim = createSim(WIND_RIGHT_MAP, undefined, { momentumEcho: true })
    const echo = standOnInjectedEcho(sim, 125, 1)
    for (let f = 0; f < 12; f++) {
      const ex = echo.x
      const px = sim.player.x
      const vx = echo.vx ?? 0
      step(sim)
      expect(echo.vx ?? 0, `frame ${f} accel`).toBeCloseTo(vx + WIND_ECHO_ACCEL_PX_F2, 6)
      expect(echo.x - ex, `frame ${f} echo dx`).toBeCloseTo(echo.vx ?? 0, 6)
      expect(sim.player.x - px, `frame ${f} carried once`).toBeCloseTo(echo.x - ex, 6)
      expect(onEcho(sim, echo), `frame ${f}`).toBe(true)
    }
  })

  it('on a belt: its speed accelerates as today and Pip is carried by its speed once', () => {
    const sim = createSim(BELT_MAP, undefined, { momentumEcho: true })
    const echo = standOnInjectedEcho(sim, BELT_TOP - ECHO_H, 0)
    for (let f = 0; f < 12; f++) {
      const ex = echo.x
      const px = sim.player.x
      const vx = echo.vx ?? 0
      step(sim)
      expect(echo.vx ?? 0, `frame ${f} accel`).toBeCloseTo(vx + CONVEYOR_ECHO_ACCEL_PX_F2, 6)
      expect(echo.x - ex, `frame ${f} echo dx`).toBeCloseTo(echo.vx ?? 0, 6)
      expect(sim.player.x - px, `frame ${f} carried once`).toBeCloseTo(echo.x - ex, 6)
      expect(onEcho(sim, echo), `frame ${f}`).toBe(true)
    }
  })
})

describe('a Pip moved by a force and an Echo is moved once, not twice', () => {
  it('on an Echo a belt carries: one belt speed, not two', () => {
    const sim = createSim(BELT_MAP)
    const echo = rideBeltEcho(sim)!
    for (let f = 0; f < 10; f++) {
      const ex = echo.x
      const px = sim.player.x
      step(sim)
      expect(echo.x - ex, `frame ${f} echo dx`).toBeCloseTo(CONVEYOR_ECHO_SPEED_PX_F, 6)
      expect(sim.player.x - px, `frame ${f} pip dx`).toBeCloseTo(CONVEYOR_PIP_SPEED_PX_F, 6)
      expect(onEcho(sim, echo), `frame ${f}`).toBe(true)
    }
  })

  it('in wind: wind that pushes him while his Echo carries him moves him once, not twice', () => {
    const sim = createSim(WIND_RIGHT_MAP)
    const echo = ridePlacedEcho(sim)!
    for (let f = 0; f < 10; f++) {
      const px = sim.player.x
      step(sim)
      expect(sim.player.x - px, `frame ${f} pip dx`).toBeCloseTo(WIND_PIP_PX_F, 6)
      expect(onEcho(sim, echo), `frame ${f}`).toBe(true)
    }
  })
})

describe('Pip on a drifting Echo and a solid container', () => {
  const container = (col: number, row: number, path: CargoPath): CargoSpec => ({
    look: 'container',
    col,
    row,
    cols: 3,
    rows: 5,
    solid: true,
    path,
  })

  it('a container that comes down over them never crushes, holds or throws him, and the Echo drifts on', () => {
    const spec = container(35, 1, { axis: 'y', tiles: 6, speed: 4, holdF: 0, farHoldF: 10 })
    const sim = createSim(WIND_RIGHT_MAP, undefined, { cargo: [spec] })
    const echo = ridePlacedEcho(sim)!
    const c = sim.cargo.cargo[0]
    let overlappedPip = 0
    let overlappedEcho = 0
    for (let f = 0; f < 200; f++) {
      const ex = echo.x
      const px = sim.player.x
      step(sim)
      expect(sim.deaths, `frame ${f} deaths`).toBe(0)
      expect(onEcho(sim, echo), `frame ${f} feet`).toBe(true)
      expect(echo.x - ex, `frame ${f} echo dx`).toBeCloseTo(WIND_ECHO_DRIFT_PX_F, 6)
      expect(sim.player.x - px, `frame ${f} pip dx`).toBeCloseTo(WIND_ECHO_DRIFT_PX_F, 6)
      if (sim.player.x + PLAYER_W > c.x && sim.player.x < c.x + c.w && sim.player.y + sim.player.h > c.y && sim.player.y < c.y + c.h) overlappedPip += 1
      if (echo.x + echo.w > c.x && echo.x < c.x + c.w && echo.y + echo.h > c.y && echo.y < c.y + c.h) overlappedEcho += 1
    }
    expect(overlappedPip, 'the container came down over Pip').toBeGreaterThan(10)
    expect(overlappedEcho, 'the container came down over the Echo').toBeGreaterThan(10)
  })

  it('stops the Echo only while Pip’s way is blocked, and the Echo drifts on once the container is up', () => {
    // A hanging container whose bottom lies in Pip's body but above the Echo: it holds Pip, not the Echo.
    const spec = container(37, 2, { axis: 'y', tiles: -3, speed: 4, holdF: 80 })
    const sim = createSim(WIND_RIGHT_MAP, undefined, { cargo: [spec] })
    const echo = standOnInjectedEcho(sim, 125)
    const wallX = 37 * 16
    let heldAt = -1
    let wasHeld = false
    for (let f = 0; f < 200; f++) {
      const ex = echo.x
      const px = sim.player.x
      step(sim)
      expect(standing(sim, echo), `frame ${f} feet`).toBe(true)
      expect(sim.player.x - px, `frame ${f} pip dx`).toBeCloseTo(echo.x - ex, 6)
      const atWall = sim.player.x + PLAYER_W >= wallX - 1e-6
      if (wasHeld && atWall && sim.frames < 70) {
        expect(echo.x - ex, `frame ${f} stopped with him`).toBeCloseTo(0, 6)
        expect(echo.x + echo.w, `frame ${f} Echo under the container`).toBeGreaterThan(wallX)
        heldAt = f
      }
      wasHeld = atWall
    }
    expect(heldAt, 'Pip was held by the container for a while').toBeGreaterThan(10)
    // The container is up now: the Echo drifted on after it.
    const before = echo.x
    for (let f = 0; f < 10; f++) step(sim)
    expect(echo.x - before, 'drifts on once the container is up').toBeGreaterThan(0)
  })

  it('drifts on once Pip is off the Echo, even while the container still holds him', () => {
    const spec = container(38, 2, { axis: 'y', tiles: -1, speed: 4, holdF: 5000 })
    const sim = createSim(WIND_RIGHT_MAP, undefined, { cargo: [spec] })
    const echo = standOnInjectedEcho(sim, 125)
    const wallX = 38 * 16
    let stopped = false
    for (let f = 0; f < 200 && !stopped; f++) {
      step(sim)
      if (sim.player.x + PLAYER_W >= wallX - 1e-6) stopped = true
    }
    expect(stopped, 'Pip held by the container').toBe(true)
    const heldEchoX = echo.x
    step(sim)
    expect(echo.x, 'Echo still stopped with him').toBeCloseTo(heldEchoX, 6)
    // Jump off: the Echo is no longer stopped by him and drifts on under the container.
    step(sim, { jump: true, jumpPressed: true })
    const afterJump = echo.x
    for (let f = 0; f < 10; f++) step(sim, { jump: true })
    expect(echo.x, 'Echo drifts on once he is off').toBeGreaterThan(afterJump)
  })
})

/** A deep flooded shaft: water rows 1..20, spawn and goal on the floor under it. */
const WATER_MAP = parseLevel([
  '................',
  ...Array.from({ length: 20 }, () => '.~~~~~~~~~~~~~~.'),
  '.S~~~~~~~~~~~~~F',
  '################',
])
const WATER_TOP = 16
const WATER_REST_Y = WATER_TOP - ECHO_H

/** A flooded shaft with a solid ceiling row across it at row 4. */
const WATER_CEILING_MAP = parseLevel([
  '................',
  ...Array.from({ length: 3 }, () => '.~~~~~~~~~~~~~~.'),
  '.##############.',
  ...Array.from({ length: 16 }, () => '.~~~~~~~~~~~~~~.'),
  '.S~~~~~~~~~~~~~F',
  '################',
])
const WATER_CEILING_UNDERSIDE = 5 * 16

/** Inject a static Echo at `y` in the water with Pip on it, through the real step. */
function waterEchoAt(y: number, x = 54, px = 64): { sim: SimState; echo: SimState['field']['echoes'][number] } {
  const sim = createSim(WATER_MAP)
  sim.field.echoes.push({ x, y, prevX: x, prevY: y, w: ECHO_W, h: ECHO_H, life: ECHO_LIFE_F })
  sim.player.x = px
  sim.player.y = y - sim.player.h
  sim.player.vx = 0
  sim.player.vy = 0
  const echo = sim.field.echoes[0]
  step(sim)
  return { sim, echo }
}

describe('Pip on a floating Echo in water', () => {
  it('rides a static Echo for its whole life: feet on top every frame and the same distance as the Echo', () => {
    const { sim, echo } = waterEchoAt(300)
    let frames = 0
    while (sim.field.echoes.includes(echo)) {
      const ex = echo.x
      const ey = echo.y
      const px = sim.player.x
      const py = sim.player.y
      step(sim)
      frames += 1
      expect(sim.player.y + sim.player.h, `frame ${frames} feet`).toBeCloseTo(echo.y, 6)
      expect(echo.y - ey, `frame ${frames} echo dy`).toBeCloseTo(-WATER_ECHO_FLOAT_PX_F, 6)
      expect(echo.x - ex, `frame ${frames} echo dx`).toBeCloseTo(0, 6)
      expect(sim.player.y - py, `frame ${frames} pip dy`).toBeCloseTo(echo.y - ey, 6)
      expect(sim.player.x - px, `frame ${frames} pip dx`).toBeCloseTo(0, 6)
    }
    expect(frames).toBeGreaterThan(ECHO_LIFE_F - 20)
    // He rode it, so he rose with it: 0.5 px a frame, not 1 (one rise before the loop too).
    expect(300 - (sim.player.y + sim.player.h)).toBeCloseTo((frames + 1) * WATER_ECHO_FLOAT_PX_F, 6)
  })

  it('at the water’s surface both come to rest without jitter', () => {
    const { sim, echo } = waterEchoAt(40)
    for (let f = 0; f < 120 && echo.y > WATER_REST_Y; f++) step(sim)
    expect(echo.y, 'Echo rests with its bottom at the surface').toBeCloseTo(WATER_REST_Y, 6)
    const echoY = echo.y
    const pipY = sim.player.y
    for (let f = 0; f < 30; f++) {
      step(sim)
      expect(echo.y, `frame ${f} echo y`).toBeCloseTo(echoY, 6)
      expect(sim.player.y, `frame ${f} pip y`).toBeCloseTo(pipY, 6)
      expect(sim.player.y + sim.player.h, `frame ${f} feet`).toBeCloseTo(echo.y, 6)
      expect(onEcho(sim, echo), `frame ${f}`).toBe(true)
    }
  })

  it('under a ceiling both stop and he can walk off', () => {
    const sim = createSim(WATER_CEILING_MAP)
    sim.field.echoes.push({ x: 54, y: 200, prevX: 54, prevY: 200, w: ECHO_W, h: ECHO_H, life: ECHO_LIFE_F })
    sim.player.x = 64
    sim.player.y = 200 - sim.player.h
    sim.player.vx = 0
    sim.player.vy = 0
    const echo = sim.field.echoes[0]
    step(sim)
    let steady = 0
    for (let f = 0; f < 400 && steady < 3; f++) {
      const before = echo.y
      step(sim)
      steady = echo.y === before ? steady + 1 : 0
    }
    expect(steady, 'both stopped under the ceiling').toBeGreaterThanOrEqual(3)
    expect(sim.player.y, 'Pip’s head at the ceiling').toBeCloseTo(WATER_CEILING_UNDERSIDE, 6)
    expect(echo.y, 'Echo under his feet').toBeCloseTo(WATER_CEILING_UNDERSIDE + sim.player.h, 6)
    expect(sim.player.y + sim.player.h).toBeCloseTo(echo.y, 6)
    expect(onEcho(sim, echo)).toBe(true)
    // Walk off to the right: he leaves the Echo, and nothing crushes him into the ceiling.
    const startX = sim.player.x
    for (let f = 0; f < 30; f++) {
      step(sim, { right: true })
      expect(sim.player.y, `frame ${f} below the ceiling`).toBeGreaterThanOrEqual(WATER_CEILING_UNDERSIDE - 1e-6)
    }
    expect(sim.player.x, 'walked off').toBeGreaterThan(startX + 10)
    expect(onEcho(sim, echo), 'no longer on the Echo').toBe(false)
  })
})

describe('landing on, hopping on and jumping from a floating Echo at every timing', () => {
  /** Jump (held `hold` frames), place an Echo on `press`, and report whether he lands on it. */
  function placedDuringJump(hold: number, press: number): { placed: boolean; landed: boolean; fellThrough: boolean } {
    const sim = createSim(WATER_MAP)
    settle(sim)
    let placed = false
    let fellThrough = false
    for (let f = 0; f < 240; f++) {
      step(sim, { jump: f < hold, jumpPressed: f === 0, echoPressed: f === press })
      const echo = sim.field.echoes[0]
      if (echo !== undefined) placed = true
      if (echo !== undefined && placed) {
        if (sim.player.y + sim.player.h > echo.y + 1e-6) fellThrough = true
        if (onEcho(sim, echo)) return { placed, landed: true, fellThrough }
      }
      if (f > press && sim.field.echoes.length === 0) break
    }
    return { placed, landed: false, fellThrough }
  }

  it('lands on a floating Echo whenever it is placed, at every hold time and press frame', () => {
    let cases = 0
    const misses: string[] = []
    const falls: string[] = []
    for (let hold = 1; hold <= 30; hold++) {
      for (let press = 0; press <= 40; press++) {
        const r = placedDuringJump(hold, press)
        if (!r.placed) continue
        cases += 1
        if (!r.landed) misses.push(`hold ${hold} press ${press}`)
        if (r.fellThrough) falls.push(`hold ${hold} press ${press}`)
      }
    }
    expect(cases).toBeGreaterThan(200)
    expect(misses, `never landed: ${misses.slice(0, 10).join(', ')}`).toEqual([])
    expect(falls, `fell through: ${falls.slice(0, 10).join(', ')}`).toEqual([])
  })

  /** Hop on a surface-resting Echo with jump held `hold` frames; report landing and fall-through. */
  function hopOnSurfaceEcho(hold: number): { landed: boolean; fellThrough: boolean } {
    const { sim, echo } = waterEchoAt(WATER_REST_Y)
    expect(onEcho(sim, echo), 'standing on the resting Echo').toBe(true)
    let fellThrough = false
    for (let f = 0; f < 200; f++) {
      step(sim, { jump: f < hold, jumpPressed: f === 0 })
      if (sim.player.y + sim.player.h > echo.y + 1e-6) fellThrough = true
      if (f >= 1 && onEcho(sim, echo)) return { landed: true, fellThrough }
    }
    return { landed: false, fellThrough }
  }

  it('hops on a floating Echo at every hold time, never falling through', () => {
    const misses: string[] = []
    const falls: string[] = []
    for (let hold = 1; hold <= 30; hold++) {
      const r = hopOnSurfaceEcho(hold)
      if (!r.landed) misses.push(`hold ${hold}`)
      if (r.fellThrough) falls.push(`hold ${hold}`)
    }
    expect(misses, `never landed: ${misses.join(', ')}`).toEqual([])
    expect(falls, `fell through: ${falls.join(', ')}`).toEqual([])
  })

  it('jumps from a floating Echo at every timing: not carried on the jump frame and lands back without falling through', () => {
    const misses: string[] = []
    const falls: string[] = []
    for (let wait = 1; wait <= 40; wait++) {
      const { sim, echo } = waterEchoAt(60)
      for (let f = 0; f < wait; f++) step(sim)
      expect(onEcho(sim, echo), `wait ${wait} standing`).toBe(true)
      const beforeY = sim.player.y
      const echoY = echo.y
      step(sim, { jump: true, jumpPressed: true })
      // An ordinary jump in water: his own jump move plus the water's float, with no carry from the Echo.
      expect(sim.player.y - beforeY, `wait ${wait} jump frame`).toBeCloseTo(
        -(JUMP_V - GRAVITY_HELD) - WATER_PIP_FLOAT_PX_F,
        6,
      )
      expect(echo.y - echoY, `wait ${wait} Echo rise`).toBeCloseTo(-WATER_ECHO_FLOAT_PX_F, 6)
      let fellThrough = false
      let landed = false
      for (let f = 0; f < 220; f++) {
        if (sim.player.y + sim.player.h > echo.y + 1e-6) fellThrough = true
        if (onEcho(sim, echo)) {
          landed = true
          break
        }
        step(sim, { jump: true })
      }
      if (!landed) misses.push(`${wait}`)
      if (fellThrough) falls.push(`${wait}`)
    }
    expect(misses, `never landed back: ${misses.join(', ')}`).toEqual([])
    expect(falls, `fell through: ${falls.join(', ')}`).toEqual([])
  })
})


/** Ceiling underside at row 8, then three rows of water left and updraft right under it. */
const WATER_UPDRAFT_ROOF_MAP = parseLevel([
  '.'.repeat(24),
  ...Array.from({ length: 7 }, () => '.'.repeat(24)),
  '#'.repeat(24),
  '.' + '~'.repeat(11) + '^'.repeat(11) + '.',
  '.' + '~'.repeat(11) + '^'.repeat(11) + '.',
  '.' + '~'.repeat(11) + '^'.repeat(11) + '.',
  '.'.repeat(10) + 'S' + '.'.repeat(12) + 'F',
  '#'.repeat(24),
])
const ROOF_UNDERSIDE = 9 * 16

describe('water beside an updraft under a roof: the Echo rises 1.5 px a frame', () => {
  it('a jump at every headroom 0 to 6 px never drops him through the Echo', () => {
    const misses: string[] = []
    const falls: string[] = []
    for (let i = 0; i < 25; i++) {
      const clearance = i * 0.25
      const sim = createSim(WATER_UPDRAFT_ROOF_MAP)
      const pipY = ROOF_UNDERSIDE + clearance
      sim.player.x = 186
      sim.player.y = pipY
      sim.player.vx = 0
      sim.player.vy = 0
      sim.player.grounded = true
      sim.field.echoes.push({
        x: 176,
        y: pipY + sim.player.h,
        prevX: 176,
        prevY: pipY + sim.player.h,
        w: ECHO_W,
        h: ECHO_H,
        life: ECHO_LIFE_F,
      })
      const echo = sim.field.echoes[0]
      let fellThrough = false
      let landed = false
      for (let f = 0; f < 120; f++) {
        step(sim, { jump: f < 60, jumpPressed: f === 0 })
        if (f > 0 && sim.player.y + sim.player.h > echo.y + 1e-6) fellThrough = true
        if (f > 0 && onEcho(sim, echo)) {
          landed = true
          break
        }
      }
      if (!landed) misses.push(String(clearance))
      if (fellThrough) falls.push(String(clearance))
    }
    expect(misses, `never landed: ${misses.join(', ')}`).toEqual([])
    expect(falls, `fell through: ${falls.join(', ')}`).toEqual([])
  })
})
