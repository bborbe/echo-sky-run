/**
 * The Echo's role on 1-3: it gates the main path three times, each a new direction — the first lift
 * (up), the bridge (across) and the summit rise (up and across).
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
import { METER_MAX, RUN_MAX, SPRINT_MAX, TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { runAutopilot } from '../toolkit/autopilot.ts'
import {
  LEVEL_1_3_BRIDGE as BRIDGE,
  LEVEL_1_3_ECHO_PLACEMENTS,
  LEVEL_1_3_FIRST_LIFT as LIFT,
  LEVEL_1_3_SUMMIT_RISE as RISE,
  LEVEL_ROWS,
} from './level1-3.level.ts'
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

  it('is cleared by the autopilot at the pinned placements, sprinting and not', () => {
    for (const sprint of [false, true]) {
      const run = runAutopilot(LEVEL_1_3_PROFILE, { sprint })
      expect(run.won).toBe(true)
      expect(run.deaths).toBe(0)
      expect(run.echoPlacementsX).toEqual(sprint ? LEVEL_1_3_ECHO_PLACEMENTS.sprint : LEVEL_1_3_ECHO_PLACEMENTS.noSprint)
    }
  })
})

/** One of the two horizontal Echo beats: where Pip takes off, and the floor he must reach. */
interface Crossing {
  readonly takeoffCol: number
  readonly row: number
  readonly farCol: number
  readonly farRow: number
  readonly catchRow: number
}

const CROSSINGS: readonly (readonly [string, Crossing])[] = [
  ['the bridge', { takeoffCol: BRIDGE.takeoffCol, row: BRIDGE.row, farCol: BRIDGE.farCol, farRow: BRIDGE.farRow, catchRow: BRIDGE.catchRow }],
  ['the summit rise', { takeoffCol: RISE.takeoffCol, row: RISE.row, farCol: RISE.farCol, farRow: RISE.farRow, catchRow: RISE.catchRow }],
]

/**
 * Pip at full speed 60 px short of the lip, holding right; jump pressed on `jumpFrame` — so the sweep
 * over jump frames covers every takeoff, coyote time included — and the Echo pressed `echoDelay`
 * frames after it (null: never). Jumps again off the Echo. True when he stands on the far floor.
 */
function crosses(c: Crossing, sprint: boolean, jumpFrame: number, echoDelay: number | null): boolean {
  const sim = createSim(MAP)
  sim.player.x = (c.takeoffCol + 1) * TILE - 12 - 60
  sim.player.y = c.row * TILE - sim.player.h
  sim.player.vx = sprint ? SPRINT_MAX : RUN_MAX
  sim.player.meter = sprint ? METER_MAX : 0
  sim.player.grounded = true
  for (let frame = 0; frame < 260; frame++) {
    const echo = sim.field.echoes[0]
    const onEcho = frame > jumpFrame && sim.player.grounded && echo !== undefined && feet(sim) === echo.y
    stepSim(sim, {
      ...IDLE,
      right: true,
      sprint,
      jump: frame >= jumpFrame,
      jumpPressed: frame === jumpFrame || onEcho,
      echoPressed: echoDelay !== null && frame === jumpFrame + echoDelay,
    })
    const p = sim.player
    if (p.grounded && feet(sim) === c.farRow * TILE && p.x + 12 > c.farCol * TILE) return true
  }
  return false
}

describe('level 1-3 — the Echo gates the bridge and the summit rise', () => {
  for (const [name, c] of CROSSINGS) {
    it(`${name}: no takeoff frame clears it without the Echo, walking or sprinting`, () => {
      for (const sprint of [false, true]) {
        for (let jumpFrame = 0; jumpFrame <= 40; jumpFrame++) {
          expect(crosses(c, sprint, jumpFrame, null), `sprint=${sprint} jumpFrame=${jumpFrame}`).toBe(false)
        }
      }
    })

    it(`${name}: a running jump clears it with one Echo across a wide press window`, () => {
      // Pip starts 72 px short of the lip's edge at RUN_MAX, so frame 30 is a takeoff at the lip.
      // Measured: the bridge clears on presses 30-50 frames after the jump (eleven two-frame steps,
      // a third of a second), the summit rise on a wider window.
      const lipFrame = 30
      const clears: number[] = []
      for (let delay = 2; delay <= 60; delay += 2) if (crosses(c, false, lipFrame, delay)) clears.push(delay)
      expect(clears.length).toBeGreaterThanOrEqual(11)
    })

    it(`${name}: a miss lands on the catch floor alive and climbs back to the takeoff`, () => {
      const sim = createSim(MAP)
      sim.player.x = c.takeoffCol * TILE
      sim.player.y = c.row * TILE - sim.player.h
      for (let i = 0; i < 5; i++) stepSim(sim, IDLE)
      for (let frame = 0; frame < 120; frame++) stepSim(sim, { ...IDLE, right: true })
      expect(feet(sim)).toBe(c.catchRow * TILE)
      expect(sim.deaths).toBe(0)

      let back = false
      for (let frame = 0; frame < 600 && !back; frame++) {
        stepSim(sim, { ...IDLE, left: true, jump: true, jumpPressed: sim.player.grounded })
        back = sim.player.grounded && feet(sim) === c.row * TILE
      }
      expect(back).toBe(true)
      expect(sim.deaths).toBe(0)
    })
  }
})
