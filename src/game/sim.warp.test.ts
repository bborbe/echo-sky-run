import { describe, expect, it } from 'vitest'
import { NO_INPUT } from '../physics/player.ts'
import { PLAYER_H, PLAYER_W } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { ECHO_W, placeEcho } from '../echo/echo.ts'
import { createSim, stepSim, type SimInput, type SimState } from './sim.ts'

// World 3's warp, driven through the real step function: the hold threshold, the arrival, the
// refusal, and the opt-in that keeps worlds 1 and 2 exactly as they were recorded.

const IDLE: SimInput = { ...NO_INPUT, echoPressed: false }

/** Open sky over a floor, spawn at the left, goal far right. */
const MAP = parseLevel([
  '........................................',
  '........................................',
  '........................................',
  '........................................',
  'S.....................................F.',
  '########################################',
])

/** A live Echo at (x, y), placed through the real placement path. */
function seedEcho(sim: SimState, x: number, y: number): void {
  expect(placeEcho(sim.field, { x, y, w: PLAYER_W, h: PLAYER_H }, sim.map)).toBe(true)
}

/** Hold the Echo key for `frames` steps, one held-frame per step. */
function holdEchoKey(sim: SimState, frames: number): void {
  for (let i = 1; i <= frames; i++) stepSim(sim, { ...IDLE, echoHeldF: i })
}

/** Let the key up for a frame, which re-arms the hold. */
function releaseEchoKey(sim: SimState): void {
  stepSim(sim, { ...IDLE, echoHeldF: 0 })
}

/** Settle Pip on the floor so the warp is not measured against a falling body. */
function settle(sim: SimState): void {
  for (let i = 0; i < 30; i++) stepSim(sim, IDLE)
}

describe('warp in the sim', () => {
  it('zero-velocity-arrival: Pip lands on the Echo box at rest, not with the speed he had', () => {
    const sim = createSim(MAP, undefined, { warp: true })
    seedEcho(sim, 200, 20)
    settle(sim)

    const before = sim.player.y
    const echo = sim.field.echoes[0]
    const arrivalX = echo.x + (ECHO_W - PLAYER_W) / 2
    const arrivalY = echo.y - PLAYER_H
    holdEchoKey(sim, 12)

    expect(sim.warpRefused).toBe(false)
    expect(sim.field.echoes).toHaveLength(0)
    // Arrived at the Echo's top edge, horizontally at rest. The frame's own step then integrates
    // gravity into the arrival, so the y is allowed a few px of fall rather than being pinned.
    expect(sim.player.x).toBe(arrivalX)
    expect(sim.player.vx).toBe(0)
    expect(sim.player.y).toBeLessThan(before)
    expect(Math.abs(sim.player.y - arrivalY)).toBeLessThanOrEqual(4)
  })

  it('one hold is one warp: a second threshold frame does not re-warp', () => {
    const sim = createSim(MAP, undefined, { warp: true })
    seedEcho(sim, 200, 20)
    settle(sim)

    holdEchoKey(sim, 12)
    const arrivedX = sim.player.x
    releaseEchoKey(sim)
    holdEchoKey(sim, 12)

    // Nothing left to warp to, so the second hold refuses and Pip stays where he arrived.
    expect(sim.field.echoes).toHaveLength(0)
    expect(sim.warpRefused).toBe(true)
    expect(sim.player.x).toBe(arrivedX)
  })

  it('no-echo-refusal: a hold with nothing alive refuses and moves nobody', () => {
    const sim = createSim(MAP, undefined, { warp: true })
    settle(sim)

    const before = { x: sim.player.x, y: sim.player.y }
    holdEchoKey(sim, 12)

    expect(sim.warpRefused).toBe(true)
    expect(sim.player.x).toBe(before.x)
    expect(sim.player.y).toBe(before.y)
  })

  it('the warp is opt-in: without the rule the same hold does nothing', () => {
    const sim = createSim(MAP)
    seedEcho(sim, 200, 20)
    settle(sim)

    const before = { x: sim.player.x, y: sim.player.y }
    holdEchoKey(sim, 12)

    expect(sim.warpRefused).toBe(false)
    expect(sim.field.echoes).toHaveLength(1)
    expect(sim.player.x).toBe(before.x)
    expect(sim.player.y).toBe(before.y)
  })

  it('warp-to-a-momentum-Echo: the carry is not applied, and the arrival matches the static case', () => {
    // World 2's Echo moves at the speed it was placed with. A warp must consume it and leave Pip at
    // rest anyway — the carry is the Echo's, never his — so the only difference between the two runs
    // is where the Echo itself had travelled to.
    const moving = createSim(MAP, undefined, { warp: true, momentumEcho: true })
    expect(
      placeEcho(moving.field, { x: 200, y: 20, w: PLAYER_W, h: PLAYER_H }, moving.map, undefined, false, 2.25),
    ).toBe(true)
    for (let i = 1; i <= 11; i++) stepSim(moving, { ...IDLE, echoHeldF: i })
    const movedTo = moving.field.echoes[0]
    const arrivalX = movedTo.x + (ECHO_W - PLAYER_W) / 2
    stepSim(moving, { ...IDLE, echoHeldF: 12 })

    const still = createSim(MAP, undefined, { warp: true })
    seedEcho(still, 200, 20)
    for (let i = 1; i <= 11; i++) stepSim(still, { ...IDLE, echoHeldF: i })
    const staticX = still.field.echoes[0].x + (ECHO_W - PLAYER_W) / 2
    stepSim(still, { ...IDLE, echoHeldF: 12 })

    // Consumed, not refused, and at rest on arrival — no carry, exactly as on a static Echo.
    expect(moving.field.echoes).toHaveLength(0)
    expect(moving.warpRefused).toBe(false)
    expect(moving.player.vx).toBe(0)
    expect(moving.player.vx).toBe(still.player.vx)
    // The momentum Echo really did travel, so the two arrivals cannot be the same point by luck.
    expect(Math.abs(moving.player.x - arrivalX)).toBeLessThanOrEqual(1)
    expect(Math.abs(arrivalX - staticX)).toBeGreaterThan(1)
  })
})
