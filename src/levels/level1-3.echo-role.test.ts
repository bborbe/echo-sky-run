/**
 * The Echo's role on 1-3: it GATES the first lift. Operator decision 2026-12-04, reversing the
 * 2026-12-02 "foothold, not a gate" wording.
 *
 * The landing is six tiles above the takeoff step — past a jump's four — so the only way up is a
 * mid-air Echo: jump, place it over the gap, land on it, jump again. A miss costs a retry, never a
 * life: the gap has a catch floor four tiles down and a return step back to the takeoff.
 *
 * The producer is the real `stepSim`, driven by scripted key presses the way a player presses them —
 * not the reachability solver, which cannot model the windmill on this level.
 */

import { describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { runAutopilot } from '../toolkit/autopilot.ts'
import { LEVEL_1_3_ECHO_X, LEVEL_1_3_FIRST_LIFT as LIFT, LEVEL_ROWS } from './level1-3.level.ts'
import { LEVEL_1_3_PROFILE } from './level1-3.route.ts'

/** The lift on its own: enemies and props stripped, so only the geometry is under test. */
const MAP = parseLevel(LEVEL_ROWS.map((row) => row.replace(/[gtbwrm]/g, '.')))

const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

const STEP_TOP = LIFT.takeoffRow * TILE
const LANDING_TOP = LIFT.landingRow * TILE
const CATCH_TOP = LIFT.catchRow * TILE
/** Pip's x with his right side flush to the takeoff step's edge. */
const STEP_EDGE_X = LIFT.gapFirstCol * TILE - 12

/** Pip standing on the takeoff step at `x`. */
function onStep(x: number): SimState {
  const sim = createSim(MAP)
  sim.player.x = x
  sim.player.y = STEP_TOP - sim.player.h
  sim.player.vx = 0
  sim.player.vy = 0
  for (let i = 0; i < 5; i++) stepSim(sim, IDLE)
  return sim
}

function feet(sim: SimState): number {
  return sim.player.y + sim.player.h
}

function onLanding(sim: SimState): boolean {
  return sim.player.grounded && feet(sim) === LANDING_TOP && sim.player.x >= LIFT.landingCol * TILE - 12
}

/**
 * One attempt: jump from the step, press the Echo `echoFrame` frames later (null: never), jump again
 * off the Echo, steer right. `runUp` holds right from the first frame; otherwise Pip jumps straight
 * up and steers right only once he stands on the Echo.
 */
function attempt(x: number, echoFrame: number | null, runUp: boolean, sprint = false): SimState {
  const sim = onStep(x)
  let stoodOnEcho = false
  for (let frame = 0; frame < 240 && !onLanding(sim); frame++) {
    const echo = sim.field.echoes[0]
    const onEcho = sim.player.grounded && echo !== undefined && feet(sim) === echo.y
    if (onEcho) stoodOnEcho = true
    stepSim(sim, {
      ...IDLE,
      right: runUp || stoodOnEcho,
      sprint,
      jump: true,
      jumpPressed: frame === 0 || onEcho,
      echoPressed: frame === echoFrame,
    })
  }
  return sim
}

describe('level 1-3 — the Echo gates the first lift', () => {
  it('cannot reach the landing with the Echo key never pressed, walking or sprinting, and nobody dies trying', () => {
    for (let x = LIFT.takeoffCol * TILE; x <= STEP_EDGE_X; x += 4) {
      for (const sprint of [false, true]) {
        const sim = attempt(x, null, true, sprint)
        expect(onLanding(sim)).toBe(false)
        expect(sim.deaths).toBe(0)
        expect(feet(sim)).toBe(CATCH_TOP)
      }
    }
    const bot = runAutopilot(LEVEL_1_3_PROFILE, { sprint: false, echoAtX: null })
    expect(bot.won).toBe(false)
    expect(bot.deaths).toBe(0)
  })

  it('reaches the landing with one Echo, jumping straight up at the step edge: a window of 28 frames', () => {
    const clears: number[] = []
    for (let frame = 2; frame <= 60; frame += 2) {
      if (onLanding(attempt(STEP_EDGE_X, frame, false))) clears.push(frame)
    }
    // Measured: presses 10 to 38 frames after takeoff clear — 0.47 s. Earlier the Echo sits too low
    // for the second jump; later Pip has fallen below it.
    expect(clears[0]).toBe(10)
    expect(clears[clears.length - 1]).toBe(38)
    expect(clears).toHaveLength(15)
  })

  it('reaches the landing with one Echo on a running jump from anywhere on the step', () => {
    for (let x = LIFT.takeoffCol * TILE; x <= STEP_EDGE_X; x += 4) {
      const clears: number[] = []
      for (let frame = 2; frame <= 60; frame += 2) {
        if (onLanding(attempt(x, frame, true))) clears.push(frame)
      }
      // Measured: at least four consecutive presses clear from every x, starting 22 frames in.
      expect(clears.length).toBeGreaterThanOrEqual(4)
      expect(clears[0]).toBe(22)
    }
  })

  it('costs a miss one more try: Pip lands on the catch floor and climbs back to the step', () => {
    const sim = onStep(STEP_EDGE_X)
    for (let frame = 0; frame < 200; frame++) stepSim(sim, { ...IDLE, right: true })
    expect(feet(sim)).toBe(CATCH_TOP)
    expect(sim.deaths).toBe(0)

    let back = false
    for (let frame = 0; frame < 400 && !back; frame++) {
      stepSim(sim, { ...IDLE, left: true, jump: true, jumpPressed: sim.player.grounded })
      back = sim.player.grounded && feet(sim) === STEP_TOP
    }
    expect(back).toBe(true)
    expect(sim.deaths).toBe(0)
  })

  it('is cleared by the autopilot at the pinned placement, sprinting and not', () => {
    for (const sprint of [false, true]) {
      const run = runAutopilot(LEVEL_1_3_PROFILE, { sprint })
      expect(run.won).toBe(true)
      expect(run.deaths).toBe(0)
      expect(run.echoPlacementsX).toEqual([LEVEL_1_3_ECHO_X])
    }
  })
})
