import { describe, expect, it } from 'vitest'
import { ECHO_H, ECHO_LIFE_F, ECHO_W } from '../echo/echo.ts'
import { PLATFORM_FRICTION } from '../physics/constants.ts'
import { NO_INPUT } from '../physics/player.ts'
import { parseLevel } from '../physics/tilemap.ts'
import {
  FAN_BLOW_F,
  FAN_PERIOD_F,
  FAN_STILL_F,
  UPDRAFT_ECHO_RISE_PX_F,
  UPDRAFT_PIP_PX_F,
  fanDirection,
} from './forces.ts'
import { createSim, stepSim, type SimInput, type SimState } from './sim.ts'

const IDLE: SimInput = { ...NO_INPUT, echoPressed: false }

function step(sim: SimState, input: Partial<SimInput> = {}): void {
  stepSim(sim, { ...IDLE, ...input })
}

/** A tall open updraft column: floor at row 22, spawn and goal on it, '^' every row above. */
const UPDRAFT_ROWS = [
  '................',
  ...Array.from({ length: 20 }, () => '.^^^^^^^^^^^^^^.'),
  '.S^^^^^^^^^^^^^F',
  '################',
]
const UPDRAFT_MAP = parseLevel(UPDRAFT_ROWS)

/** The same shaft without the updraft, for the jump-gain comparison. */
const PLAIN_ROWS = [
  '................',
  ...Array.from({ length: 20 }, () => '................'),
  '.S.............F',
  '################',
]
const PLAIN_MAP = parseLevel(PLAIN_ROWS)

/** A wide open fan room: 'E' rows above a floor, spawn and goal on the floor. */
const FAN_ROWS = [
  '....................................',
  ...Array.from({ length: 10 }, () => '.EEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEE.'),
  '.S................................F.',
  '####################################',
]
const FAN_MAP = parseLevel(FAN_ROWS)

/** Let Pip settle on the floor, so a jump press is accepted. */
function settle(sim: SimState): void {
  for (let f = 0; f < 10 && !sim.player.grounded; f++) step(sim)
}

/** Jump from the spawn, place an Echo while rising, and land on it in the updraft. */
function rideUpdraftEcho(sim: SimState): ReturnType<SimState['field']['echoes']['at']> {
  settle(sim)
  step(sim, { jump: true, jumpPressed: true })
  step(sim, { jump: true, echoPressed: true })
  for (let f = 0; f < 4; f++) step(sim, { jump: true })
  for (let f = 0; f < 120; f++) {
    if (sim.player.grounded && sim.player.onPlatform && sim.field.echoes.length > 0) return sim.field.echoes[0]
    step(sim)
  }
  throw new Error(`never landed on the Echo: x=${sim.player.x} y=${sim.player.y} frame=${sim.frames}`)
}

/** Jump from the floor, place an Echo at the apex (fan y never changes), and land on it. */
function rideFanEcho(sim: SimState): ReturnType<SimState['field']['echoes']['at']> {
  settle(sim)
  step(sim, { jump: true, jumpPressed: true })
  for (let f = 0; f < 80 && sim.player.vy < 0; f++) step(sim, { jump: true })
  step(sim, { echoPressed: true })
  for (let f = 0; f < 20; f++) {
    if (sim.player.grounded && sim.player.onPlatform && sim.field.echoes.length > 0) return sim.field.echoes[0]
    step(sim)
  }
  throw new Error(`never landed on the fan Echo: x=${sim.player.x} y=${sim.player.y} frame=${sim.frames}`)
}

describe('updraft numbers', () => {
  it('raises an Echo 180 px in 180 frames, at the spec 1 px/f', () => {
    const sim = createSim(UPDRAFT_MAP)
    sim.field.echoes.push({ x: 80, y: 336, prevX: 80, prevY: 336, w: ECHO_W, h: ECHO_H, life: ECHO_LIFE_F })
    for (let f = 0; f < 180; f++) step(sim)
    expect(sim.field.echoes[0].y).toBeCloseTo(336 - 180 * UPDRAFT_ECHO_RISE_PX_F, 6)
  })

  it('lifts an airborne Pip by 0.25 px/f but never lifts a waiting one off the ground', () => {
    const sim = createSim(UPDRAFT_MAP)
    settle(sim)
    const ground = sim.player.y
    for (let f = 0; f < 120; f++) step(sim)
    expect(sim.player.y).toBe(ground)
    expect(sim.player.grounded).toBe(true)
  })

  it('adds only a few pixels to a jump, against the same jump in plain air', () => {
    const jumpHeight = (map: typeof UPDRAFT_MAP): number => {
      const sim = createSim(map)
      settle(sim)
      const start = sim.player.y
      let top = start
      step(sim, { jump: true, jumpPressed: true })
      for (let f = 0; f < 60; f++) {
        step(sim, { jump: true })
        top = Math.min(top, sim.player.y)
      }
      return start - top
    }
    const plain = jumpHeight(PLAIN_MAP)
    const lifted = jumpHeight(UPDRAFT_MAP)
    // The updraft is a displacement, not a float: the jump gains 6.6875 px (plain 64.1875,
    // lifted 70.875) — a handful of pixels only.
    expect(lifted - plain).toBeCloseTo(6.6875, 4)
  })
})

describe('the fan clock', () => {
  it('blows 90 frames one way, 30 still, 90 the other way, 30 still — E and its mirror e', () => {
    expect([FAN_PERIOD_F, FAN_BLOW_F, FAN_STILL_F]).toEqual([240, 90, 30])
    const right: number[] = []
    const left: number[] = []
    for (let frame = 0; frame < FAN_PERIOD_F; frame++) {
      right.push(fanDirection(frame, 1))
      left.push(fanDirection(frame, -1))
    }
    expect(right.slice(0, 90).every((d) => d === 1)).toBe(true)
    expect(right.slice(90, 120).every((d) => d === 0)).toBe(true)
    expect(right.slice(120, 210).every((d) => d === -1)).toBe(true)
    expect(right.slice(210, 240).every((d) => d === 0)).toBe(true)
    expect(left).toEqual(right.map((d) => (d === 0 ? 0 : -d)))
  })

  it('drifts a static Echo out and back over one cycle', () => {
    const sim = createSim(FAN_MAP)
    sim.field.echoes.push({ x: 32, y: 16, prevX: 32, prevY: 16, w: ECHO_W, h: ECHO_H, life: 1000 })
    for (let f = 0; f < FAN_PERIOD_F; f++) step(sim)
    expect(sim.field.echoes[0].x).toBeCloseTo(32, 6)
  })
})

describe('Pip on a rising Echo', () => {
  it('stays on top every frame for 180 frames', () => {
    const sim = createSim(UPDRAFT_MAP)
    const echo = rideUpdraftEcho(sim)!
    const startY = echo.y
    for (let f = 0; f < 180; f++) {
      step(sim)
      expect(echo.y, `frame ${f}`).toBeCloseTo(startY - (f + 1) * UPDRAFT_ECHO_RISE_PX_F, 6)
      expect(sim.player.y + sim.player.h, `frame ${f} feet`).toBeCloseTo(echo.y, 6)
    }
  })
})

describe('Pip on a fan-driven Echo', () => {
  it('rides out with the air, hangs still in the still time and rides back', () => {
    const sim = createSim(FAN_MAP)
    const echo = rideFanEcho(sim)!
    const startX = echo.x
    let maxX = startX
    let minX = startX
    let right = 0
    let left = 0
    for (let f = 0; f < 170; f++) {
      step(sim)
      expect(sim.player.y + sim.player.h, `frame ${f} feet`).toBeCloseTo(echo.y, 6)
      expect(echo.x - (echo.prevX ?? echo.x), `frame ${f} dx`).toBeLessThanOrEqual(1.000001)
      if (echo.x > maxX) maxX = echo.x
      if (echo.x < minX) minX = echo.x
      if (echo.x > (echo.prevX ?? echo.x)) right += 1
      if (echo.x < (echo.prevX ?? echo.x)) left += 1
    }
    expect(maxX).toBeGreaterThan(startX)
    expect(minX).toBeLessThan(startX)
    expect(right).toBeGreaterThan(0)
    expect(left).toBeGreaterThan(0)
  })

  it('blows the other way for the e tile', () => {
    const map = parseLevel(FAN_ROWS.map((r) => r.replaceAll('E', 'e')))
    const sim = createSim(map)
    sim.field.echoes.push({ x: 80, y: 16, prevX: 80, prevY: 16, w: ECHO_W, h: ECHO_H, life: ECHO_LIFE_F })
    for (let f = 0; f < 4; f++) step(sim)
    expect(sim.field.echoes[0].x).toBeCloseTo(76, 6)
  })
})

const CEILING_ROWS = [
  '................',
  ...Array.from({ length: 9 }, () => '.^^^^^^^^^^^^^^.'),
  '.########.......',
  ...Array.from({ length: 10 }, () => '.^^^^^^^^^^^^^^.'),
  '.S^^^^^^^^^^^^^F',
  '################',
]
const CEILING_MAP = parseLevel(CEILING_ROWS)

const DOOR_ROWS = [
  '................',
  ...Array.from({ length: 9 }, () => '.^^^^^^^^^^^^^^.'),
  '.T^^^^^^^^^^^^^^.',
  ...Array.from({ length: 10 }, () => '.^^^^^^^^^^^^^^.'),
  '.S^^^^^^^^^^^^^F',
  '################',
]
const DOOR_MAP = parseLevel(DOOR_ROWS)

/** A fan room with a tall wall to the right of the spawn. */
const FAN_WALL_ROWS = [
  '........................',
  ...Array.from({ length: 10 }, (_, i) => (i >= 6 ? '.EEEE#EEEEEEEEEEEEEEEEEE.' : '.EEEEEEEEEEEEEEEEEEEEEE.')),
  '.S....................F.',
  '########################',
]
const FAN_WALL_MAP = parseLevel(FAN_WALL_ROWS)

describe('a ceiling, a wall and a shut door stop both', () => {
  it('under a ceiling the pair stops and Pip can still walk and jump', () => {
    const sim = createSim(CEILING_MAP)
    const echo = rideUpdraftEcho(sim)!
    // The ceiling underside is row 11's top edge.
    const underside = 11 * 16
    let steady = 0
    for (let f = 0; f < 220 && steady < 3; f++) {
      const before = echo.y
      step(sim)
      steady = echo.y === before ? steady + 1 : 0
    }
    expect(steady).toBeGreaterThanOrEqual(3)
    expect(sim.player.y).toBeCloseTo(underside, 6)
    expect(sim.player.y + sim.player.h).toBeCloseTo(echo.y, 6)
    const stoppedY = echo.y
    const stoppedX = sim.player.x
    // Walking still moves him on the Echo, and a jump is accepted (it meets the ceiling, no squeeze).
    for (let f = 0; f < 3; f++) step(sim, { right: true })
    expect(sim.player.x).toBeGreaterThan(stoppedX)
    step(sim, { jump: true, jumpPressed: true })
    expect(sim.player.hitCeiling).toBe(true)
    expect(sim.player.y).toBeGreaterThanOrEqual(underside - 0.001)
    // The ceiling leaves him no room above: the Echo stops at his feet instead of rising through
    // them, and he lands back on it and never drops through.
    let landed = false
    for (let f = 0; f < 60 && !landed; f++) {
      step(sim, { jump: f < 2 })
      expect(sim.player.y + sim.player.h, `frame ${f} feet`).toBeLessThanOrEqual(echo.y + 1e-6)
      landed = sim.player.grounded && sim.player.onPlatform
    }
    expect(landed).toBe(true)
    expect(sim.player.y + sim.player.h).toBeCloseTo(echo.y, 6)
    expect(echo.y).toBeCloseTo(stoppedY, 6)
  })

  it('beside a wall the Echo stops with him and he is not pushed into it', () => {
    const sim = createSim(FAN_WALL_MAP)
    const echo = rideFanEcho(sim)!
    const offset = sim.player.x - echo.x
    const wallX = 5 * 16
    for (let f = 0; f < 40; f++) step(sim)
    expect(echo.x + echo.w).toBeCloseTo(wallX, 6)
    expect(sim.player.x - echo.x).toBeCloseTo(offset, 6)
    expect(sim.player.y + sim.player.h).toBeCloseTo(echo.y, 6)
    expect(sim.player.x + 12).toBeLessThanOrEqual(wallX)
  })

  it('under a shut timed door both stop and stay until the door opens', () => {
    const sim = createSim(DOOR_MAP)
    const echo = rideUpdraftEcho(sim)!
    const door = sim.timedDoors[0]
    let stopped = -1
    for (let f = 0; f < 230 && stopped < 0; f++) {
      const before = echo.y
      step(sim)
      if (f > 70 && echo.y === before) stopped = sim.frames
    }
    expect(stopped).toBeGreaterThan(60)
    expect(stopped).toBeLessThan(230)
    // The door's underside is where Pip's head stopped, and the Echo stopped with him.
    expect(sim.player.y).toBeCloseTo(door.y + door.h, 6)
    expect(sim.player.y + sim.player.h).toBeCloseTo(echo.y, 6)
    expect(echo.y).toBeCloseTo(door.y + door.h + sim.player.h, 6)
  })

  it('stops a big and a small Pip at the ceiling, each with the Echo under his feet', () => {
    for (const size of ['small', 'super'] as const) {
      const sim = createSim(CEILING_MAP)
      settle(sim)
      if (size === 'super') {
        sim.power = 'super'
        sim.player.h = 26
        sim.player.y -= 26 - 14
      }
      const echo = rideUpdraftEcho(sim)!
      let steady = 0
      for (let f = 0; f < 220 && steady < 3; f++) {
        const before = echo.y
        step(sim)
        steady = echo.y === before ? steady + 1 : 0
      }
      const underside = 11 * 16
      expect(sim.player.y, size).toBeCloseTo(underside, 6)
      expect(echo.y, size).toBeCloseTo(underside + sim.player.h, 6)
      expect(sim.player.y + sim.player.h, size).toBeCloseTo(echo.y, 6)
    }
  })
})

describe('stacked and doubled Echoes', () => {
  it('two Echoes above each other rise together and Pip rides the one he stands on', () => {
    const sim = createSim(UPDRAFT_MAP)
    const upper = rideUpdraftEcho(sim)!
    sim.field.echoes.push({
      x: upper.x,
      y: upper.y + 24,
      prevX: upper.x,
      prevY: upper.y + 24,
      w: ECHO_W,
      h: ECHO_H,
      life: ECHO_LIFE_F,
    })
    const lower = sim.field.echoes[1]
    const gap = lower.y - upper.y
    for (let f = 0; f < 20; f++) step(sim)
    expect(lower.y - upper.y).toBeCloseTo(gap, 6)
    expect(sim.player.y + sim.player.h).toBeCloseTo(upper.y, 6)
  })

  it('two Echoes level under his feet are one floor: only one carries him', () => {
    const sim = createSim(UPDRAFT_MAP)
    const first = rideUpdraftEcho(sim)!
    sim.field.echoes.push({
      x: first.x + 16,
      y: first.y,
      prevX: first.x + 16,
      prevY: first.y,
      w: ECHO_W,
      h: ECHO_H,
      life: ECHO_LIFE_F,
    })
    const second = sim.field.echoes[1]
    const startY = sim.player.y
    for (let f = 0; f < 10; f++) step(sim)
    expect(first.y).toBeCloseTo(second.y, 6)
    expect(startY - sim.player.y).toBeCloseTo(10, 6)
    expect(sim.player.y + sim.player.h).toBeCloseTo(first.y, 6)
  })

  it('two Echoes level under his feet on a fan move him once, not twice', () => {
    const sim = createSim(FAN_MAP)
    const first = rideFanEcho(sim)!
    sim.field.echoes.push({
      x: first.x + 16,
      y: first.y,
      prevX: first.x + 16,
      prevY: first.y,
      w: ECHO_W,
      h: ECHO_H,
      life: ECHO_LIFE_F,
    })
    const second = sim.field.echoes[1]
    expect(fanDirection(sim.frames + 1, 1)).toBe(1)
    const startX = sim.player.x
    for (let f = 0; f < 10; f++) step(sim)
    expect(first.x).toBeCloseTo(second.x - 16, 6)
    expect(sim.player.x - startX).toBeCloseTo(10, 6)
  })

  it('two momentum Echoes level under his feet in a fan move him once, not twice', () => {
    const sim = createSim(FAN_MAP, undefined, { momentumEcho: true })
    settle(sim)
    for (let f = 0; f < 25; f++) step(sim, { right: true })
    step(sim, { right: true, jump: true, jumpPressed: true })
    step(sim, { right: true, jump: true, echoPressed: true })
    for (let f = 0; f < 3; f++) step(sim, { right: true, jump: true })
    for (let f = 0; f < 120; f++) {
      if (sim.player.grounded && sim.player.onPlatform && sim.field.echoes.length > 0) break
      step(sim, { right: true })
    }
    const first = sim.field.echoes[0]
    expect(first.vx ?? 0, 'the first Echo has its own speed').toBeGreaterThan(1)
    sim.field.echoes.push({
      x: first.x + 16,
      y: first.y,
      prevX: first.x + 16,
      prevY: first.y,
      w: ECHO_W,
      h: ECHO_H,
      life: ECHO_LIFE_F,
      vx: first.vx,
    })
    const second = sim.field.echoes[1]
    // Let his own landing speed clear (the Echo's grip stops him in a frame or two), so the move
    // measured below is the Echoes' carry alone.
    for (let f = 0; f < 4 && sim.player.vx !== 0; f++) step(sim)
    expect(sim.player.vx).toBe(0)
    const startX = sim.player.x
    const startFirst = first.x
    for (let f = 0; f < 10; f++) step(sim)
    const moved = first.x - startFirst
    expect(moved).toBeGreaterThan(1)
    expect(second.x - first.x).toBeCloseTo(16, 6)
    expect(sim.player.x - startX, 'carried by one Echo, not both').toBeCloseTo(moved, 6)
  })
})

describe('an Echo with its own speed in an updraft', () => {
  it('moves up by the force and sideways by its speed, each carrying him once', () => {
    const sim = createSim(UPDRAFT_MAP, undefined, { momentumEcho: true })
    settle(sim)
    for (let f = 0; f < 6; f++) step(sim, { right: true })
    step(sim, { right: true, jump: true, jumpPressed: true })
    step(sim, { right: true, jump: true, echoPressed: true })
    for (let f = 0; f < 4; f++) step(sim, { right: true, jump: true })
    for (let f = 0; f < 120; f++) {
      if (sim.player.grounded && sim.player.onPlatform && sim.field.echoes.length > 0) break
      step(sim)
    }
    const echo = sim.field.echoes[0]
    expect(echo.vx ?? 0).toBeGreaterThan(0)
    const beforeX = sim.player.x
    const beforeY = sim.player.y
    const echoX = echo.x
    const echoY = echo.y
    step(sim)
    expect(echo.y).toBeCloseTo(echoY - 1, 6)
    expect(echo.x - echoX).toBeCloseTo(echo.vx ?? 0, 6)
    expect(beforeY - sim.player.y).toBeCloseTo(1, 6)
    expect(sim.player.x - beforeX).toBeCloseTo(echo.vx ?? 0, 6)
    expect(sim.player.y + sim.player.h).toBeCloseTo(echo.y, 6)
  })
})

describe('the jump frame', () => {
  it('is an ordinary jump from a rising Echo: not carried, no extra speed', () => {
    const plain = createSim(PLAIN_MAP)
    settle(plain)
    step(plain, { jump: true, jumpPressed: true })
    const plainVy = plain.player.vy

    const sim = createSim(UPDRAFT_MAP)
    const echo = rideUpdraftEcho(sim)!
    const beforeY = sim.player.y
    const echoY = echo.y
    step(sim, { jump: true, jumpPressed: true })
    expect(sim.player.vy).toBe(plainVy)
    expect(sim.player.y).toBeLessThan(beforeY - 4)
    // Not carried: his jump frame moves him by his own speed plus the updraft's 0.25 px/f on an
    // airborne Pip, and not one pixel more from the Echo's rise.
    expect(sim.player.y).toBeCloseTo(beforeY + sim.player.vy - UPDRAFT_PIP_PX_F, 6)
    expect(echo.y).toBeCloseTo(echoY - 1, 6)
    expect(sim.player.y + sim.player.h).toBeLessThan(echo.y)
  })

  it('takes the fan drift when slower than it, and keeps his own speed when faster', () => {
    const sim = createSim(FAN_MAP)
    const echo = rideFanEcho(sim)!
    // Fan is blowing right here; a standing Pip is slower than 1 px/f and takes the drift.
    expect(fanDirection(sim.frames + 1, 1)).toBe(1)
    const beforeX = sim.player.x
    step(sim, { jump: true, jumpPressed: true })
    expect(sim.player.vx).toBeCloseTo(1, 6)
    // Not carried by the Echo: only the fan's own push on an airborne Pip moves him sideways.
    expect(sim.player.x - beforeX).toBeCloseTo(0.25, 6)
    expect(echo.y).toBeCloseTo(sim.player.y + sim.player.h - sim.player.vy, 0)

    const fast = createSim(FAN_MAP)
    const fastEcho = rideFanEcho(fast)!
    for (let f = 0; f < 20; f++) step(fast, { right: true })
    expect(fast.player.vx).toBeGreaterThan(1)
    const speed = fast.player.vx
    step(fast, { right: true, jump: true, jumpPressed: true })
    // A faster Pip keeps his own speed — not the fan's 1 px/f drift.
    expect(fast.player.vx).toBeCloseTo(speed, 6)
    expect(fastEcho).toBeDefined()
  })
})

const SMALL_H = 14
const PALLET_COL = 3

/** A stationary pallet deck (it waits 1000 frames at its start) on row `row`. */
function stillPallet(row: number) {
  return { look: 'pallet' as const, col: PALLET_COL, row, cols: 4, rows: 1, path: { axis: 'x' as const, tiles: 1, speed: 1, holdF: 1000 } }
}

describe('Pip on cargo and an Echo at his deck', () => {
  it('belongs to the cargo: a level Echo neither moves him nor is stopped by him', () => {
    const pallet = stillPallet(12)
    const sim = createSim(UPDRAFT_MAP, undefined, { cargo: [pallet] })
    const deck = sim.cargo.cargo[0]
    sim.player.x = deck.x + 16
    sim.player.y = deck.y - SMALL_H
    for (let f = 0; f < 5; f++) step(sim)
    expect(sim.cargoRiding).toBe(0)
    const groundY = sim.player.y
    sim.field.echoes.push({
      x: sim.player.x - 10,
      y: sim.player.y + sim.player.h,
      prevX: sim.player.x - 10,
      prevY: sim.player.y + sim.player.h,
      w: ECHO_W,
      h: ECHO_H,
      life: ECHO_LIFE_F,
    })
    const echo = sim.field.echoes[0]
    const startEchoY = echo.y
    for (let f = 0; f < 10; f++) {
      step(sim)
      expect(sim.player.y, `frame ${f}`).toBeCloseTo(groundY, 6)
      expect(sim.player.y + sim.player.h, `frame ${f} feet`).toBeCloseTo(deck.y, 6)
      expect(sim.cargoRiding, `frame ${f} cargo`).toBe(0)
      expect(echo.y, `frame ${f} echo`).toBeCloseTo(startEchoY - (f + 1), 6)
    }
  })

  it('belongs to the cargo: a fan-driven Echo level with his deck does not move him or get stopped', () => {
    const sim = createSim(FAN_MAP, undefined, { cargo: [stillPallet(8)] })
    const deck = sim.cargo.cargo[0]
    sim.player.x = deck.x + 16
    sim.player.y = deck.y - SMALL_H
    for (let f = 0; f < 5; f++) step(sim)
    expect(sim.cargoRiding).toBe(0)
    const groundX = sim.player.x
    sim.field.echoes.push({
      x: sim.player.x - 10,
      y: deck.y,
      prevX: sim.player.x - 10,
      prevY: deck.y,
      w: ECHO_W,
      h: ECHO_H,
      life: ECHO_LIFE_F,
    })
    const echo = sim.field.echoes[0]
    const startEchoX = echo.x
    expect(fanDirection(sim.frames + 1, 1)).toBe(1)
    let prevX = groundX
    for (let f = 0; f < 10; f++) {
      step(sim)
      // The fan's own 0.25 px/f push, and none of the Echo's 1 px/f carry.
      expect(sim.player.x - prevX, `frame ${f} pip`).toBeCloseTo(0.25, 6)
      prevX = sim.player.x
      expect(sim.cargoRiding, `frame ${f} cargo`).toBe(0)
      expect(echo.x, `frame ${f} echo`).toBeCloseTo(startEchoX + (f + 1), 6)
    }
  })

  it('rising under a container over his head stops both', () => {
    const container = {
      look: 'container' as const,
      col: 1,
      row: 8,
      cols: 4,
      rows: 2,
      solid: true,
      path: { axis: 'y' as const, tiles: 1, speed: 1, holdF: 1000 },
    }
    const sim = createSim(UPDRAFT_MAP, undefined, { cargo: [container] })
    const box = sim.cargo.cargo[0]
    const echo = rideUpdraftEcho(sim)!
    let steady = 0
    for (let f = 0; f < 220 && steady < 3; f++) {
      const before = echo.y
      step(sim)
      steady = echo.y === before ? steady + 1 : 0
    }
    expect(steady).toBeGreaterThanOrEqual(3)
    expect(sim.player.y).toBeCloseTo(box.y + box.h, 6)
    expect(echo.y).toBeCloseTo(box.y + box.h + SMALL_H, 6)
    expect(sim.player.y + sim.player.h).toBeCloseTo(echo.y, 6)
  })
})

describe('walking and jumping from a rising Echo onto a deck', () => {
  /** The echo height constant C (echo.y + frame) and the landing frame of the updraft ride. */
  function rideFrame(): { C: number; L: number } {
    const dry = createSim(UPDRAFT_MAP)
    const echo = rideUpdraftEcho(dry)!
    return { C: echo.y + dry.frames, L: dry.frames }
  }

  function gapToDeck(sim: SimState): number {
    return sim.cargo.cargo[0].y - (sim.player.y + sim.player.h)
  }

  function checkRide(sim: SimState): void {
    const deck = sim.cargo.cargo[0]
    expect(sim.cargoRiding).toBe(0)
    for (let f = 0; f < 5; f++) {
      step(sim)
      expect(sim.player.y + sim.player.h).toBeCloseTo(deck.y, 6)
    }
  }

  for (const mode of ['walk', 'jump'] as const) {
    it(`${mode}ing onto a deck that stands still`, () => {
      const { C, L } = rideFrame()
      const F = L + 30
      const palletTop = 16 * Math.ceil((C - F) / 16)
      const sim = createSim(UPDRAFT_MAP, undefined, { cargo: [stillPallet(palletTop / 16)] })
      const echo = rideUpdraftEcho(sim)!
      const deck = sim.cargo.cargo[0]
      expect(deck.y).toBe(palletTop)
      // Wait until the rising Echo is above the deck by a few pixels.
      for (let f = 0; f < 60 && !(gapToDeck(sim) > 0 && gapToDeck(sim) <= 14); f++) step(sim)
      expect(gapToDeck(sim)).toBeGreaterThan(0)
      if (mode === 'walk') {
        for (let f = 0; f < 60 && sim.cargoRiding < 0; f++) step(sim, { right: true })
      } else {
        step(sim, { right: true, jump: true, jumpPressed: true })
        for (let f = 0; f < 60 && sim.cargoRiding < 0; f++) step(sim, { right: true })
      }
      expect(echo.y).toBeLessThan(deck.y)
      checkRide(sim)
    })

    it(`${mode}ing onto a deck that rises`, () => {
      const { C } = rideFrame()
      const H = 20
      const D0 = 16 * Math.ceil((C - H) / 16)
      const spec = { look: 'pallet' as const, col: PALLET_COL, row: D0 / 16, cols: 4, rows: 1, path: { axis: 'y' as const, tiles: -8, speed: 1, holdF: H } }
      const sim = createSim(UPDRAFT_MAP, undefined, { cargo: [spec] })
      const echo = rideUpdraftEcho(sim)!
      const deck = sim.cargo.cargo[0]
      for (let f = 0; f < 80 && !(sim.frames > H && gapToDeck(sim) > 0 && gapToDeck(sim) <= 14); f++) step(sim)
      expect(gapToDeck(sim)).toBeGreaterThan(0)
      if (mode === 'walk') {
        for (let f = 0; f < 60 && sim.cargoRiding < 0; f++) step(sim, { right: true })
      } else {
        step(sim, { right: true, jump: true, jumpPressed: true })
        for (let f = 0; f < 60 && sim.cargoRiding < 0; f++) step(sim, { right: true })
      }
      expect(echo.y).toBeLessThan(deck.y)
      checkRide(sim)
    })

    it(`${mode}ing onto a deck that sinks`, () => {
      const { C, L } = rideFrame()
      const H = 20
      const F = L + 25
      const D0 = 16 * Math.round((C + H - 2 * F + 4) / 16)
      const spec = { look: 'pallet' as const, col: PALLET_COL, row: D0 / 16, cols: 4, rows: 1, path: { axis: 'y' as const, tiles: 8, speed: 1, holdF: H } }
      const sim = createSim(UPDRAFT_MAP, undefined, { cargo: [spec] })
      const echo = rideUpdraftEcho(sim)!
      const deck = sim.cargo.cargo[0]
      for (let f = 0; f < 100 && !(sim.frames > H && gapToDeck(sim) > 0 && gapToDeck(sim) <= 10); f++) step(sim)
      expect(gapToDeck(sim)).toBeGreaterThan(0)
      if (mode === 'walk') {
        for (let f = 0; f < 60 && sim.cargoRiding < 0; f++) step(sim, { right: true })
      } else {
        step(sim, { right: true, jump: true, jumpPressed: true })
        for (let f = 0; f < 60 && sim.cargoRiding < 0; f++) step(sim, { right: true })
      }
      expect(echo.y).toBeLessThan(deck.y)
      checkRide(sim)
    })
  }
})

/** A plain room with one wall tile above the Echo's row: it blocks Pip's body, not the Echo. */
const SLIDE_WALL_ROWS = [
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '........#.......',
  '.S.............F',
  '################',
]
const SLIDE_WALL_MAP = parseLevel(SLIDE_WALL_ROWS)

describe('the force stops only the distance it adds', () => {
  it('an Echo with its own speed slides on under a Pip held by a wall', () => {
    const sim = createSim(SLIDE_WALL_MAP, undefined, { momentumEcho: true })
    settle(sim)
    for (let f = 0; f < 8; f++) step(sim, { right: true })
    step(sim, { right: true, jump: true, jumpPressed: true })
    step(sim, { jump: true, echoPressed: true })
    for (let f = 0; f < 3; f++) step(sim, { jump: true })
    for (let f = 0; f < 120; f++) {
      if (sim.player.grounded && sim.player.onPlatform && sim.field.echoes.length > 0) break
      step(sim)
    }
    const echo = sim.field.echoes[0]
    expect(echo.vx ?? 0).toBeGreaterThan(0)
    const wallX = 8 * 16
    let held = -1
    for (let f = 0; f < 120 && held < 0; f++) {
      step(sim)
      if (sim.player.x + 12 >= wallX - 0.01) held = f
    }
    expect(held).toBeGreaterThanOrEqual(0)
    const stoppedPipX = sim.player.x
    const beforeEchoX = echo.x
    for (let f = 0; f < 5; f++) step(sim)
    expect(sim.player.x).toBeLessThanOrEqual(stoppedPipX + 0.01)
    expect(echo.x).toBeGreaterThan(beforeEchoX + 1)
  })

  it('a ceiling over him in an updraft stops only the way up', () => {
    const sim = createSim(CEILING_MAP, undefined, { momentumEcho: true })
    settle(sim)
    for (let f = 0; f < 3; f++) step(sim, { right: true })
    step(sim, { right: true, jump: true, jumpPressed: true })
    step(sim, { jump: true, echoPressed: true })
    for (let f = 0; f < 3; f++) step(sim, { jump: true })
    for (let f = 0; f < 120; f++) {
      if (sim.player.grounded && sim.player.onPlatform && sim.field.echoes.length > 0) break
      step(sim)
    }
    const echo = sim.field.echoes[0]
    expect(echo.vx ?? 0).toBeGreaterThan(0)
    let steady = 0
    for (let f = 0; f < 220 && steady < 3; f++) {
      const before = echo.y
      step(sim)
      steady = echo.y === before ? steady + 1 : 0
    }
    const stopY = echo.y
    const stopX = echo.x
    const pipY = sim.player.y
    for (let f = 0; f < 5; f++) step(sim)
    expect(echo.y).toBeCloseTo(stopY, 6)
    expect(sim.player.y).toBeCloseTo(pipY, 6)
    expect(echo.x).toBeGreaterThan(stopX + 0.5)
    expect(sim.player.x).toBeGreaterThan(stopX)
  })
})

describe('a momentum Echo keeps today’s jump rule', () => {
  it('takes its own speed, not the static fan drift', () => {
    const sim = createSim(FAN_MAP, undefined, { momentumEcho: true })
    settle(sim)
    for (let f = 0; f < 25; f++) step(sim, { right: true })
    step(sim, { right: true, jump: true, jumpPressed: true })
    step(sim, { right: true, jump: true, echoPressed: true })
    for (let f = 0; f < 3; f++) step(sim, { right: true, jump: true })
    for (let f = 0; f < 120; f++) {
      if (sim.player.grounded && sim.player.onPlatform && sim.field.echoes.length > 0) break
      step(sim, { right: true })
    }
    const echo = sim.field.echoes[0]
    expect(echo.vx ?? 0).toBeGreaterThan(1)
    // Stop on the Echo: the grip clears his own speed, so only the Echo's own speed can carry him
    // into the jump. Without the rule his vx stays 0.
    for (let f = 0; f < 10; f++) step(sim)
    expect(sim.player.vx).toBeCloseTo(0, 6)
    step(sim, { jump: true, jumpPressed: true })
    expect(sim.player.vx).toBeCloseTo((echo.vx ?? 0) - PLATFORM_FRICTION, 6)
    expect(sim.player.vx).toBeGreaterThan(0.5)
  })
})

const NET_ROWS = [
  '..........',
  '.....R....',
  '.....R....',
  '.....R....',
  '..S.^R..F.',
  '##########',
]
const NET_MAP = parseLevel(NET_ROWS)

describe('a Pip climbing a net', () => {
  it('does not stand on an Echo and is never carried by it', () => {
    const sim = createSim(NET_MAP)
    settle(sim)
    for (let f = 0; f < 120 && sim.player.x + 12 <= 5 * 16 + 2; f++) step(sim, { right: true })
    for (let f = 0; f < 60 && !sim.player.climb; f++) step(sim, { up: true })
    expect(sim.player.climb).toBe(true)
    for (let f = 0; f < 60 && !(sim.player.y + sim.player.h >= 70 && sim.player.y + sim.player.h <= 76); f++) step(sim, { up: true })
    const feet = sim.player.y + sim.player.h
    expect(feet).toBeGreaterThanOrEqual(70)
    expect(feet).toBeLessThanOrEqual(76)
    sim.field.echoes.push({
      x: sim.player.x - 10,
      y: feet,
      prevX: sim.player.x - 10,
      prevY: feet,
      w: ECHO_W,
      h: ECHO_H,
      life: ECHO_LIFE_F,
    })
    const echo = sim.field.echoes[0]
    const startY = sim.player.y
    const startEchoY = echo.y
    for (let f = 0; f < 5; f++) step(sim, { up: false })
    expect(echo.y).toBeCloseTo(startEchoY - 5, 6)
    expect(sim.player.y).toBeCloseTo(startY, 6)
  })
})

describe('the force’s sideways carry joins boardCargo', () => {
  it('walking from a fan-driven Echo onto a deck adds its drift to his speed', () => {
    const sim = createSim(FAN_MAP, undefined, { cargo: [stillPallet(8)] })
    const deck = sim.cargo.cargo[0]
    sim.player.x = 32
    sim.player.y = deck.y - SMALL_H - 0.5
    sim.player.vy = 0
    sim.player.grounded = false
    sim.field.echoes.push({ x: 22, y: deck.y, prevX: 22, prevY: deck.y, w: ECHO_W, h: ECHO_H, life: ECHO_LIFE_F })
    for (let f = 0; f < 10 && !(sim.player.grounded && sim.player.onPlatform); f++) step(sim)
    expect(sim.player.grounded).toBe(true)
    expect(fanDirection(sim.frames + 1, 1)).toBe(1)
    let boarded = false
    for (let f = 0; f < 20 && !boarded; f++) {
      step(sim, { right: true })
      if (sim.cargoRiding === 0) boarded = true
    }
    expect(boarded).toBe(true)
    // One right step's acceleration plus the Echo's 1 px/f sideways carry.
    expect(sim.player.vx).toBeGreaterThan(1)
  })
})
