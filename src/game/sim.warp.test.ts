import { describe, expect, it } from 'vitest'
import { NO_INPUT } from '../physics/player.ts'
import { GRAVITY_FALL, MAX_FALL, PLAYER_H, PLAYER_W } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { ECHO_W, EchoHold, WARP_HOLD_F, placeEcho } from '../echo/echo.ts'
import { createSim, respawnPlayer, stepSim, type SimInput, type SimState } from './sim.ts'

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

    const echo = sim.field.echoes[0]
    const arrivalX = echo.x + (ECHO_W - PLAYER_W) / 2
    // The arrival box uses the player's own height, which is the small tier's 14 — not PLAYER_H's 16.
    const arrivalY = echo.y - sim.player.h
    for (let i = 1; i <= WARP_HOLD_F - 1; i++) stepSim(sim, { ...IDLE, echoHeldF: i })
    // Start the warp from a fall at full speed. Settled on the floor first, his vertical velocity
    // would be 0 before the warp, so a build that carried it would read exactly like a correct one.
    sim.player.vy = MAX_FALL
    sim.player.grounded = false
    stepSim(sim, { ...IDLE, echoHeldF: WARP_HOLD_F })

    expect(sim.warpRefused).toBe(false)
    expect(sim.field.echoes).toHaveLength(0)
    expect(sim.player.x).toBe(arrivalX)
    expect(sim.player.vx).toBe(0)
    // The arrival frame begins at velocity 0 and the normal physics step then applies to it, so the
    // frame ends one gravity step in — a carried velocity would read MAX_FALL here.
    expect(sim.player.vy).toBe(GRAVITY_FALL)
    expect(Math.abs(sim.player.y - arrivalY)).toBeLessThanOrEqual(GRAVITY_FALL)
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

describe('the press that leaves a ghost never warps', () => {
  /** Jump and leave a ghost with a press that stays down for `frames` steps, then report where Pip is. */
  function placeAndHold(sim: SimState, frames: number): void {
    settle(sim)
    for (let i = 0; i < 12; i++) stepSim(sim, { ...IDLE, right: true, jump: true, jumpPressed: i === 0 })
    for (let i = 1; i <= frames; i++) stepSim(sim, { ...IDLE, right: true, echoPressed: i === 1, echoHeldF: i })
  }
  const warping = (rules = {}): SimState => createSim(MAP, undefined, { warp: true, ...rules })

  it('held for 60 frames, it keeps the ghost and moves nobody', () => {
    const sim = warping()
    const free = createSim(MAP)
    placeAndHold(sim, 60)
    placeAndHold(free, 60)
    expect(sim.field.echoes).toHaveLength(1)
    expect(sim.warpFired).toBe(false)
    expect(sim.warpRefused).toBe(false)
    // The same presses in a room without the warp put Pip in the same place.
    expect(sim.player).toEqual(free.player)
  })

  it('let go, pressed again and held for the threshold, it warps on that frame and not before', () => {
    const sim = warping()
    placeAndHold(sim, 60)
    const ghost = { ...sim.field.echoes[0] }
    releaseEchoKey(sim)
    for (let i = 1; i < WARP_HOLD_F; i++) stepSim(sim, { ...IDLE, echoPressed: i === 1, echoHeldF: i })
    expect(sim.field.echoes).toHaveLength(1)
    stepSim(sim, { ...IDLE, echoHeldF: WARP_HOLD_F })
    expect(sim.field.echoes).toHaveLength(0)
    expect(sim.player.x).toBe(ghost.x + (ECHO_W - PLAYER_W) / 2)
  })

  it('a new press counts even when the release fell between two steps', () => {
    const sim = warping({ oneEcho: true })
    placeAndHold(sim, 30)
    for (let i = 1; i <= WARP_HOLD_F; i++) stepSim(sim, { ...IDLE, echoPressed: i === 1, echoHeldF: i })
    expect(sim.field.echoes).toHaveLength(0)
  })

  it('a press that could place nothing still warps: on the ground, and in the air under the one-ghost rule', () => {
    for (const air of [false, true]) {
      const sim = warping({ oneEcho: true })
      seedEcho(sim, 200, 20)
      settle(sim)
      if (air) for (let i = 0; i < 8; i++) stepSim(sim, { ...IDLE, jump: true, jumpPressed: i === 0 })
      expect(sim.player.grounded).toBe(!air)
      for (let i = 1; i <= WARP_HOLD_F; i++) stepSim(sim, { ...IDLE, jump: air, echoPressed: i === 1, echoHeldF: i })
      expect(sim.warpRefused, `air ${air}`).toBe(false)
      expect(sim.field.echoes, `air ${air}`).toHaveLength(0)
    }
  })

  it('stays spent through a death while the key is down, and the next press works', () => {
    const sim = warping()
    placeAndHold(sim, 6)
    respawnPlayer(sim)
    for (let i = 7; i <= 60; i++) stepSim(sim, { ...IDLE, echoHeldF: i })
    expect(sim.warpFired).toBe(false)
    expect(sim.warpRefused).toBe(false)
    releaseEchoKey(sim)
    seedEcho(sim, 200, 20)
    for (let i = 1; i <= WARP_HOLD_F; i++) stepSim(sim, { ...IDLE, echoPressed: i === 1, echoHeldF: i })
    expect(sim.field.echoes).toHaveLength(0)
  })
})

describe('counting the hold', () => {
  it('starts at 1 on a press, counts steps and is 0 once the key is up', () => {
    const hold = new EchoHold()
    expect(hold.frames(false, false, 5)).toBe(0)
    expect([10, 11, 12].map((now) => hold.frames(true, now === 10, now))).toEqual([1, 2, 3])
    expect(hold.frames(false, false, 13)).toBe(0)
    expect(hold.frames(true, true, 14)).toBe(1)
  })

  it('restarts on a new press whose release was never seen', () => {
    const hold = new EchoHold()
    for (let now = 0; now < 30; now++) hold.frames(true, now === 0, now)
    expect(hold.frames(true, true, 30)).toBe(1)
  })

  it('after a level reset a key still down counts for nothing, never below zero, until it is pressed again', () => {
    const hold = new EchoHold()
    hold.frames(true, true, 500)
    hold.reset()
    for (let now = 0; now < 40; now++) expect(hold.frames(true, false, now)).toBe(0)
    expect(hold.frames(true, true, 40)).toBe(1)
  })
})
