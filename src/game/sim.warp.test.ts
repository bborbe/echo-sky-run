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
})
