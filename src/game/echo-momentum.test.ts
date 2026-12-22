import { describe, expect, it } from 'vitest'
import { NO_INPUT } from '../physics/player.ts'
import { RUN_MAX, SPRINT_MAX } from '../physics/constants.ts'
import { parseLevel, WIND_RIGHT } from '../physics/tilemap.ts'
import { NO_ASSISTS } from './assists.ts'
import { createSim, stepSim, type SimInput, type SimState } from './sim.ts'

// The world 2 momentum Echo, driven through the real step function — no hand-set velocity, no
// hand-set `grounded` (AGENTS.md: tests drive the real path). Four properties, one test each:
// entry speed, persistence, the wall stop, and the carry.
//
// The rule is opt-in per level (`SimRules.momentumEcho`), so every test here turns it on explicitly
// and world 1 keeps the static Echo.

const MOMENTUM = { momentumEcho: true }
const IDLE: SimInput = { ...NO_INPUT, echoPressed: false }

/** A wide, tall, open sky over a floor: nothing for a moving Echo to hit. */
function flatMap(): readonly string[] {
  const rows: string[] = []
  for (let r = 0; r < 12; r++) rows.push('.'.repeat(40))
  rows.push('S' + '.'.repeat(38) + 'F')
  rows.push('#'.repeat(40))
  return rows
}

/** The same map with a one-tile wall from row 3 down to the floor — a sprint-speed Echo meets it. */
function wallMap(wallCol: number): readonly string[] {
  const rows: string[] = []
  for (let r = 0; r < 3; r++) rows.push('.'.repeat(40))
  for (let r = 3; r < 12; r++) rows.push('.'.repeat(wallCol) + '#' + '.'.repeat(39 - wallCol))
  rows.push('S' + '.'.repeat(wallCol - 1) + '#' + '.'.repeat(38 - wallCol) + 'F')
  rows.push('#'.repeat(40))
  return rows
}

function step(sim: SimState, input: Partial<SimInput>): void {
  stepSim(sim, { ...IDLE, ...input })
}

/** Hold right (and sprint) until Pip's horizontal speed reaches `speed`. */
function runTo(sim: SimState, speed: number, sprint: boolean): void {
  for (let i = 0; i < 300 && sim.player.vx < speed; i++) step(sim, { right: true, sprint })
}

/**
 * Jump, then place the Echo one frame later, while still holding the run key. Returns the horizontal
 * speed the Echo captured — the value Pip had on the placement frame.
 */
function placeMidAir(sim: SimState, sprint: boolean): number {
  step(sim, { right: true, sprint, jump: true, jumpPressed: true })
  const vx = sim.player.vx
  step(sim, { right: true, sprint, echoPressed: true })
  return vx
}

describe('the momentum Echo keeps Pip’s placement speed', () => {
  const cases: readonly (readonly [string, number, boolean])[] = [
    ['walk', 1.25, false],
    ['run', RUN_MAX, false],
    ['sprint', SPRINT_MAX, true],
  ]

  for (const [label, speed, sprint] of cases) {
    it(`moves ${label}-speed for its whole life, not at walk speed`, () => {
      const sim = createSim(parseLevel(flatMap()), undefined, MOMENTUM)
      runTo(sim, speed, sprint)
      const vx = placeMidAir(sim, sprint)
      // The case really is the speed it claims to be, so a clamp to walk speed cannot pass.
      expect(Math.abs(vx)).toBeGreaterThan(label === 'walk' ? 1 : 2)

      const echo = sim.field.echoes[0]
      const x0 = echo.x
      for (let i = 0; i < 60; i++) step(sim, {})
      expect(Math.abs(echo.x - x0 - vx * 60)).toBeLessThanOrEqual(1)
    })
  }

  it('keeps a speed above a sprint, which a ride in the wind gives him', () => {
    // Open sky with wind from column 20 on. He rides a sprinting Echo into it, jumps off and places another.
    const rows = Array.from({ length: 11 }, (_, r) => '.'.repeat(20) + (r < 2 ? '.' : WIND_RIGHT).repeat(180))
    rows.push('S' + '.'.repeat(198) + 'F', '#'.repeat(30) + '.'.repeat(170))
    const sim = createSim(parseLevel(rows), { ...NO_ASSISTS, recharge: true }, { ...MOMENTUM, echoBudget: 2 })
    const run = { right: true, sprint: true }
    for (let f = 0; f < 400 && sim.player.x < 400; f++) step(sim, run)
    step(sim, { ...run, jump: true, jumpPressed: true })
    for (let f = 0; f < 12; f++) step(sim, { ...run, jump: true })
    step(sim, { echoPressed: true })
    for (let f = 0; f < 40 && !sim.player.onPlatform; f++) step(sim, {})
    for (let f = 0; f < 25; f++) step(sim, {})
    step(sim, { jump: true, jumpPressed: true })
    const vx = sim.player.vx
    expect(vx).toBeGreaterThan(SPRINT_MAX + 1)
    step(sim, { jump: true, echoPressed: true })
    expect(sim.field.echoes).toHaveLength(2)
    expect(sim.field.echoes[1].vx).toBeGreaterThan(SPRINT_MAX + 1)
  })

  it('leaves a stationary placement where it was placed', () => {
    const sim = createSim(parseLevel(flatMap()), undefined, MOMENTUM)
    // Let him land first: a jump only fires from the ground or inside the coyote window.
    for (let i = 0; i < 5; i++) step(sim, {})
    step(sim, { jump: true, jumpPressed: true })
    step(sim, { echoPressed: true })
    const echo = sim.field.echoes[0]
    const x0 = echo.x
    for (let i = 0; i < 60; i++) step(sim, {})
    expect(echo.x).toBeCloseTo(x0, 5)
  })
})

describe('the momentum Echo stops at a wall', () => {
  it('zeroes its speed and never passes the wall’s near edge', () => {
    const wallCol = 20
    const sim = createSim(parseLevel(wallMap(wallCol)), undefined, MOMENTUM)
    runTo(sim, SPRINT_MAX, true)
    placeMidAir(sim, true)

    const echo = sim.field.echoes[0]
    const wallNear = wallCol * 16
    for (let i = 0; i < 120; i++) {
      step(sim, {})
      expect(echo.x + echo.w).toBeLessThanOrEqual(wallNear + 1)
    }
    expect(echo.vx ?? 0).toBe(0)
    expect(echo.x + echo.w).toBeCloseTo(wallNear, 0)
  })
})

describe('the momentum Echo carries a standing Pip', () => {
  it('keeps a constant local offset, and re-attaches after a jump', () => {
    const sim = createSim(parseLevel(flatMap()), undefined, MOMENTUM)
    runTo(sim, RUN_MAX, false)
    placeMidAir(sim, false)
    const echo = sim.field.echoes[0]

    // Keep pace with the Echo until he lands on it.
    let landed = -1
    for (let i = 0; i < 120; i++) {
      step(sim, { right: true })
      if (sim.player.onPlatform && sim.player.vy >= 0) {
        landed = i
        break
      }
    }
    expect(landed).toBeGreaterThanOrEqual(0)

    // Release the run key: the Echo grips, so he settles to a constant local offset.
    for (let i = 0; i < 3; i++) step(sim, {})
    const offset = sim.player.x - echo.x
    for (let i = 0; i < 30; i++) {
      step(sim, {})
      expect(Math.abs(sim.player.x - echo.x - offset)).toBeLessThanOrEqual(1)
    }

    // Jump, holding the run key so his air speed matches the Echo's, and land back on it.
    step(sim, { right: true, jump: true, jumpPressed: true })
    let landedAgain = -1
    for (let i = 0; i < 120; i++) {
      step(sim, { right: true })
      if (sim.player.onPlatform && sim.player.vy >= 0) {
        landedAgain = i
        break
      }
    }
    expect(landedAgain).toBeGreaterThan(0)
    expect(Math.abs(sim.player.x - echo.x - offset)).toBeLessThanOrEqual(1)
  })
})

describe('with the rule off', () => {
  it('places the static Echo world 1 plays', () => {
    const sim = createSim(parseLevel(flatMap()))
    runTo(sim, RUN_MAX, false)
    placeMidAir(sim, false)
    const echo = sim.field.echoes[0]
    const x0 = echo.x
    for (let i = 0; i < 60; i++) step(sim, {})
    expect(echo.x).toBeCloseTo(x0, 5)
    expect(echo.vx).toBeUndefined()
  })
})
