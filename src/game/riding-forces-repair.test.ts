// The repair probes for the riding rule of the updraft and the fan: an Echo that moves under Pip
// never drops him, however he gets onto it or jumps from it. Each sweep covers every timing (press
// frames, heights, hold times, ceiling clearances) rather than one lucky frame, and compares against
// the same room without the force where the rule says the two must agree.

import { describe, expect, it } from 'vitest'
import { ECHO_H, ECHO_LIFE_F, ECHO_W } from '../echo/echo.ts'
import { ACCEL, GRAVITY_HELD, JUMP_V, PLATFORM_FRICTION, RUN_MAX } from '../physics/constants.ts'
import { NO_INPUT } from '../physics/player.ts'
import { parseLevel, type TileMap } from '../physics/tilemap.ts'
import { UPDRAFT_PIP_PX_F, fanDirection } from './forces.ts'
import { createSim, stepSim, type SimInput, type SimState } from './sim.ts'

const IDLE: SimInput = { ...NO_INPUT, echoPressed: false }

function step(sim: SimState, input: Partial<SimInput> = {}): void {
  stepSim(sim, { ...IDLE, ...input })
}

/** A tall open updraft column: floor at row 22, spawn and goal on it, '^' every row above. */
const UPDRAFT_MAP = parseLevel([
  '................',
  ...Array.from({ length: 20 }, () => '.^^^^^^^^^^^^^^.'),
  '.S^^^^^^^^^^^^^F',
  '################',
])

/** The same shaft without the updraft, for the comparison. */
const PLAIN_MAP = parseLevel([
  '................',
  ...Array.from({ length: 20 }, () => '................'),
  '.S.............F',
  '################',
])

/** A wide open fan room: 'E' rows above a floor, spawn and goal on the floor. */
const FAN_MAP = parseLevel([
  '....................................',
  ...Array.from({ length: 10 }, () => '.EEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEE.'),
  '.S................................F.',
  '####################################',
])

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

/** True while Pip stands on `echo`: grounded on a platform with his feet on its top. */
function onEcho(sim: SimState, echo: { y: number }): boolean {
  return sim.player.grounded && sim.player.onPlatform && Math.abs(sim.player.y + sim.player.h - echo.y) <= 1e-6
}

// ---------------------------------------------------------------------------------------------------
// 1. A rising Echo passes through the feet of a Pip who is not yet standing on it.
// ---------------------------------------------------------------------------------------------------

/** Jump (held `hold` frames), press Echo on `press`, and report whether he lands on it. */
function echoPlacedDuringJump(map: TileMap, hold: number, press: number): { placed: boolean; landed: boolean } {
  const sim = createSim(map)
  settle(sim)
  let placed = false
  for (let f = 0; f < 240; f++) {
    step(sim, { jump: f < hold, jumpPressed: f === 0, echoPressed: f === press })
    const echo = sim.field.echoes[0]
    if (echo !== undefined) placed = true
    if (echo !== undefined && onEcho(sim, echo)) return { placed, landed: true }
    if (f > press && sim.player.grounded && !sim.player.onPlatform) break
    if (f > press && sim.field.echoes.length === 0) break
  }
  return { placed, landed: false }
}

/** Drop Pip from `feet` onto an Echo `drop` px below, at falling speed `vy`; report whether he lands. */
function fallOntoEcho(map: TileMap, drop: number, vy: number): boolean {
  const sim = createSim(map)
  const h = sim.player.h
  const feet = 120
  sim.player.x = 64
  sim.player.y = feet - h
  sim.player.vx = 0
  sim.player.vy = vy
  sim.player.grounded = false
  sim.player.coyote = 0
  sim.field.echoes.push({ x: 54, y: feet + drop, prevX: 54, prevY: feet + drop, w: ECHO_W, h: ECHO_H, life: ECHO_LIFE_F })
  const echo = sim.field.echoes[0]
  for (let f = 0; f < 200; f++) {
    step(sim)
    if (onEcho(sim, echo)) return true
    if (sim.player.grounded && !sim.player.onPlatform) return false
  }
  return false
}

/** Hop on the ridden Echo with jump held `hold` frames; report landing and any fall-through. */
function hopOnRiddenEcho(hold: number): { landed: boolean; fellThrough: boolean } {
  const sim = createSim(UPDRAFT_MAP)
  const echo = rideUpdraftEcho(sim)!
  let fellThrough = false
  for (let f = 0; f < 200; f++) {
    step(sim, { jump: f < hold, jumpPressed: f === 0 })
    if (sim.player.y + sim.player.h > echo.y + 1e-6) fellThrough = true
    if (f >= 1 && onEcho(sim, echo)) return { landed: true, fellThrough }
  }
  return { landed: false, fellThrough }
}

describe('1. an Echo placed during a jump — every hold time and press frame', () => {
  it('lands in the updraft whenever it lands without the wind', () => {
    let cases = 0
    let plainLanded = 0
    let windLanded = 0
    const misses: string[] = []
    const plainMisses: string[] = []
    for (let hold = 1; hold <= 30; hold++) {
      for (let press = 0; press <= 46; press++) {
        const plain = echoPlacedDuringJump(PLAIN_MAP, hold, press)
        if (!plain.placed) continue
        cases += 1
        if (plain.landed) plainLanded += 1
        else plainMisses.push(`hold ${hold} press ${press}`)
        const wind = echoPlacedDuringJump(UPDRAFT_MAP, hold, press)
        if (wind.landed) windLanded += 1
        if (plain.landed && !wind.landed) misses.push(`hold ${hold} press ${press}`)
      }
    }
    expect(cases).toBeGreaterThan(200)
    expect(plainMisses, `without the wind: ${plainLanded}/${cases} land; miss: ${plainMisses.join(', ')}`).toEqual([])
    expect(windLanded, `updraft: ${windLanded}/${cases} land; miss: ${misses.join(', ')}`).toBe(plainLanded)
    expect(misses).toEqual([])
  })
})

describe('1. falling onto a rising Echo — every height 0 to 60 px', () => {
  it('lands at every drop and falling speed, as it does without the wind', () => {
    let cases = 0
    let windLanded = 0
    let plainLanded = 0
    const misses: string[] = []
    for (let drop = 0; drop <= 60; drop++) {
      for (const vy of [0, 1, 2, 4]) {
        cases += 1
        const plain = fallOntoEcho(PLAIN_MAP, drop, vy)
        if (plain) plainLanded += 1
        const wind = fallOntoEcho(UPDRAFT_MAP, drop, vy)
        if (wind) windLanded += 1
        if (plain && !wind) misses.push(`drop ${drop} vy ${vy}`)
      }
    }
    expect(plainLanded).toBe(cases)
    expect(windLanded, `updraft: ${windLanded}/${cases} land; miss: ${misses.join(', ')}`).toBe(cases)
    expect(misses).toEqual([])
  })
})

describe('1. hopping on the ridden Echo — every hold time 1 to 30 frames', () => {
  it('lands back on the Echo every time and never falls through', () => {
    const falls: number[] = []
    const misses: string[] = []
    for (let hold = 1; hold <= 30; hold++) {
      const result = hopOnRiddenEcho(hold)
      if (result.fellThrough) falls.push(hold)
      if (!result.landed) misses.push(`hold ${hold}`)
    }
    expect(misses, `never landed: ${misses.join(', ')}`).toEqual([])
    expect(falls, `fell through at holds: ${falls.join(', ')}`).toEqual([])
  })
})

// ---------------------------------------------------------------------------------------------------
// 2. A jump while a ceiling holds him and the Echo drops him — every clearance 0 to 30 px.
// ---------------------------------------------------------------------------------------------------

/** Ceiling underside at 15*16 = 240; spawn on the floor at row 21. */
const CEILING_MAP = parseLevel([
  '................',
  ...Array.from({ length: 13 }, () => '.^^^^^^^^^^^^^^.'),
  '.##############.',
  ...Array.from({ length: 6 }, () => '.^^^^^^^^^^^^^^.'),
  '.S^^^^^^^^^^^^^F',
  '################',
])
const CEILING_UNDERSIDE = 15 * 16

/**
 * Stand on an updraft Echo under the ceiling, ride it up until the head is `clearance` px below the
 * ceiling, jump (held `hold` frames), and report whether he lands back on the Echo and never falls
 * through it.
 */
function ceilingJump(h: number, clearance: number, hold: number): { landed: boolean; fellThrough: boolean } {
  const sim = createSim(CEILING_MAP)
  settle(sim)
  if (h > 14) {
    sim.power = 'super'
    sim.player.h = h
    sim.player.y -= h - 14
  }
  const echo = rideUpdraftEcho(sim)!
  // The ride's height has a fixed fractional phase; jump on the first frame whose head clearance is
  // at or below `clearance` — for 0 that is the flush stop at the ceiling, for 1..30 the ride frames.
  for (let f = 0; f < 120 && sim.player.y - CEILING_UNDERSIDE > clearance + 1e-6; f++) step(sim)
  expect(sim.player.y - CEILING_UNDERSIDE, `clearance ${clearance} h ${h} reached`).toBeLessThanOrEqual(clearance + 1e-6)
  let fellThrough = false
  for (let f = 0; f < 120; f++) {
    step(sim, { jump: f < hold, jumpPressed: f === 0 })
    if (sim.player.y + sim.player.h > echo.y + 1e-6) fellThrough = true
    if (onEcho(sim, echo)) return { landed: true, fellThrough }
    if (sim.player.grounded && !sim.player.onPlatform) break
    if (sim.field.echoes.length === 0) break
  }
  return { landed: false, fellThrough }
}

describe('2. a jump under a ceiling — every clearance 0 to 30 px, small and big Pip', () => {
  for (const [name, h] of [['small', 14], ['super', 26]] as const) {
    it(`${name} Pip, full jump: lands on the Echo at every clearance`, () => {
      const misses: string[] = []
      const falls: string[] = []
      for (let clearance = 0; clearance <= 30; clearance++) {
        const result = ceilingJump(h, clearance, 200)
        if (!result.landed) misses.push(`${clearance}`)
        if (result.fellThrough) falls.push(`${clearance}`)
      }
      expect(misses, `${name} never landed at clearances: ${misses.join(', ')}`).toEqual([])
      expect(falls, `${name} fell through at clearances: ${falls.join(', ')}`).toEqual([])
    })

    it(`${name} Pip, short jump: lands on the Echo at every clearance`, () => {
      const misses: string[] = []
      const falls: string[] = []
      for (let clearance = 0; clearance <= 30; clearance++) {
        const result = ceilingJump(h, clearance, 1)
        if (!result.landed) misses.push(`${clearance}`)
        if (result.fellThrough) falls.push(`${clearance}`)
      }
      expect(misses, `${name} never landed at clearances: ${misses.join(', ')}`).toEqual([])
      expect(falls, `${name} fell through at clearances: ${falls.join(', ')}`).toEqual([])
    })
  }
})

// ---------------------------------------------------------------------------------------------------
// 3. A jump from an Echo with its own speed in an updraft keeps its speed, as without the wind.
// ---------------------------------------------------------------------------------------------------

describe('3. a jump from a momentum Echo in an updraft', () => {
  /** Ride a momentum Echo in the room, stop on it, jump, and return his vx and the Echo's. */
  function jumpFromMomentumEcho(map: TileMap, right: boolean): { vx: number; echoVx: number } {
    const sim = createSim(map, undefined, { momentumEcho: true })
    settle(sim)
    for (let f = 0; f < 24; f++) step(sim, { right: true })
    step(sim, { right: true, jump: true, jumpPressed: true })
    step(sim, { right: true, jump: true, echoPressed: true })
    for (let f = 0; f < 4; f++) step(sim, { right: true, jump: true })
    for (let f = 0; f < 120; f++) {
      if (sim.player.grounded && sim.player.onPlatform && sim.field.echoes.length > 0) break
      step(sim, { right: true })
    }
    const echo = sim.field.echoes[0]
    expect(sim.player.grounded && sim.player.onPlatform, 'landed on the Echo').toBe(true)
    expect(echo.vx ?? 0, 'Echo has its own speed').toBeGreaterThan(1)
    for (let f = 0; f < 10; f++) step(sim)
    expect(sim.player.vx, 'stopped on the Echo').toBeCloseTo(0, 6)
    step(sim, { jump: true, jumpPressed: true, right })
    return { vx: sim.player.vx, echoVx: echo.vx ?? 0 }
  }

  it('gives the same vx with and without the updraft, with no key and with right held', () => {
    for (const right of [false, true]) {
      const plain = jumpFromMomentumEcho(PLAIN_MAP, right)
      const wind = jumpFromMomentumEcho(UPDRAFT_MAP, right)
      expect(wind.vx, `right ${right}`).toBeCloseTo(plain.vx, 6)
      const expected = right ? Math.min(plain.echoVx + ACCEL, RUN_MAX) : plain.echoVx - PLATFORM_FRICTION
      expect(plain.vx, `right ${right} plain`).toBeCloseTo(expected, 6)
    }
  })
})

// ---------------------------------------------------------------------------------------------------
// 4. A jump pressed shortly before landing: it is a real jump on its jump frame.
// ---------------------------------------------------------------------------------------------------

describe('4. a jump pressed 1, 3 and 5 frames before landing', () => {
  /**
   * Ride the Echo, hop, find the landing frame, then hop again with the jump pressed `before` frames
   * before landing and held through the jump frame; check that frame's own result.
   */
  function bufferedJump(
    make: () => { sim: SimState; echo: { x: number; y: number } },
    before: number,
  ): { jumpFrame: number; vx: number; dx: number; dy: number; vy: number } {
    // Dry run: the landing frame relative to the hop start.
    const dry = make()
    settleHopStart(dry.sim, dry.echo)
    const hopStart = dry.sim.frames
    const landing = hopToLanding(dry.sim, dry.echo)
    const hopFrames = landing - hopStart

    const run = make()
    settleHopStart(run.sim, run.echo)
    // Wait on the Echo until the jump frame blows to the right, so the fan drift is measurable.
    while (fanDirection(run.sim.frames + hopFrames + 1, 1) !== 1) step(run.sim)
    const start = run.sim.frames
    const pressAt = start + hopFrames - before
    const jumpFrame = start + hopFrames + 1
    let beforeX = 0
    let beforeY = 0
    for (let f = 0; f < hopFrames + 4; f++) {
      if (run.sim.frames + 1 === jumpFrame) {
        beforeX = run.sim.player.x
        beforeY = run.sim.player.y
      }
      const frame = run.sim.frames + 1
      const hopFrame = frame - start
      step(run.sim, {
        jump: hopFrame <= 8 || frame >= pressAt,
        jumpPressed: hopFrame === 1 || frame === pressAt,
      })
      if (frame === jumpFrame) {
        return {
          jumpFrame,
          vx: run.sim.player.vx,
          dx: run.sim.player.x - beforeX,
          dy: run.sim.player.y - beforeY,
          vy: run.sim.player.vy,
        }
      }
    }
    throw new Error('jump frame not reached')
  }

  /** The state after the ride, ready to hop: standing on the Echo. */
  function settleHopStart(sim: SimState, echo: { y: number }): void {
    for (let f = 0; f < 4; f++) step(sim)
    expect(onEcho(sim, echo), 'standing on the Echo before the hop').toBe(true)
  }

  /** Hop with jump held 8 frames and return the sim frame at which he lands on the Echo. */
  function hopToLanding(sim: SimState, echo: { y: number }): number {
    for (let f = 0; f < 200; f++) {
      step(sim, { jump: f < 8, jumpPressed: f === 0 })
      if (f >= 1 && onEcho(sim, echo)) return sim.frames
    }
    throw new Error('never landed after the hop')
  }

  it('on a fan Echo: takes the fan drift and is not carried on its jump frame', () => {
    for (const before of [1, 3, 5]) {
      const r = bufferedJump(
        () => {
          const sim = createSim(FAN_MAP)
          const echo = rideFanEcho(sim)!
          return { sim, echo }
        },
        before,
      )
      expect(fanDirection(r.jumpFrame, 1), `before ${before}`).toBe(1)
      expect(r.vx, `before ${before} vx`).toBeCloseTo(1, 6)
      // Not carried by the Echo: only the fan's own push on an airborne Pip moves him.
      expect(r.dx, `before ${before} carried`).toBeCloseTo(0.25, 6)
    }
  })

  it('in an updraft: is an ordinary jump on its jump frame, not carried', () => {
    for (const before of [1, 3, 5]) {
      const r = bufferedJump(
        () => {
          const sim = createSim(UPDRAFT_MAP)
          const echo = rideUpdraftEcho(sim)!
          return { sim, echo }
        },
        before,
      )
      expect(r.vy, `before ${before} vy`).toBeCloseTo(-(JUMP_V - GRAVITY_HELD), 6)
      // Not carried by the Echo: only the updraft's own lift on an airborne Pip adds to his jump.
      expect(r.dy, `before ${before} dy`).toBeCloseTo(r.vy - UPDRAFT_PIP_PX_F, 6)
    }
  })
})

// ---------------------------------------------------------------------------------------------------
// 5. An Echo where an updraft and a fan lie side by side blends from the frame's own start.
// ---------------------------------------------------------------------------------------------------

describe('5. an Echo in an updraft and a fan at once', () => {
  const sideBySide = (upper: string, lower: string): TileMap =>
    parseLevel(['................', `.${upper.repeat(14)}.`, `.${lower.repeat(14)}.`, '.S.............F', '################'])

  for (const [name, map] of [
    ['fan above updraft', sideBySide('E', '^')],
    ['updraft above fan', sideBySide('^', 'E')],
  ] as const) {
    it(`${name}: previous position is the frame's start, not the first move's end`, () => {
      const sim = createSim(map)
      // The Echo's 4 px box straddles the boundary of the two zone rows.
      sim.field.echoes.push({ x: 40, y: 30, prevX: 40, prevY: 30, w: ECHO_W, h: ECHO_H, life: ECHO_LIFE_F })
      const echo = sim.field.echoes[0]
      expect(fanDirection(sim.frames + 1, 1)).toBe(1)
      step(sim)
      expect(echo.x).toBeCloseTo(41, 6)
      expect(echo.y).toBeCloseTo(29, 6)
      expect(echo.prevX).toBeCloseTo(40, 6)
      expect(echo.prevY).toBeCloseTo(30, 6)
    })
  }
})

// ---------------------------------------------------------------------------------------------------
// 8. Warp and jump pressed in the same frame on a fan Echo: he arrives with vx 0, as without the fan.
// ---------------------------------------------------------------------------------------------------

describe('8. warp and jump pressed in the same frame on a fan Echo', () => {
  /** Ride the Echo, wait until the warp frame blows, hold the Echo key to the warp, jump on that frame. */
  function warpWithJump(map: TileMap, fan: boolean): number {
    const sim = createSim(map, undefined, { warp: true })
    const echo = fan ? rideFanEcho(sim)! : (() => {
      settle(sim)
      step(sim, { jump: true, jumpPressed: true })
      step(sim, { jump: true, echoPressed: true })
      for (let f = 0; f < 4; f++) step(sim, { jump: true })
      for (let f = 0; f < 120; f++) {
        if (sim.player.grounded && sim.player.onPlatform && sim.field.echoes.length > 0) return sim.field.echoes[0]
        step(sim)
      }
      throw new Error('never landed on the plain Echo')
    })()
    // Hold the Echo key for WARP_HOLD_F frames: the warp fires on the last of them.
    const hold = 12
    while (fan && fanDirection(sim.frames + hold, 1) === 0) step(sim)
    for (let i = 1; i <= hold; i++) {
      step(sim, { jump: true, jumpPressed: i === hold, echoHeldF: i })
    }
    expect(sim.warpFired, 'warped').toBe(true)
    expect(sim.warpRefused, 'warp accepted').toBe(false)
    expect(echo).toBeDefined()
    return sim.player.vx
  }

  it('arrives with vx 0, the same as without the fan', () => {
    const fanVx = warpWithJump(FAN_MAP, true)
    const plainVx = warpWithJump(PLAIN_MAP, false)
    expect(fanVx).toBe(0)
    expect(fanVx).toBe(plainVx)
  })
})
