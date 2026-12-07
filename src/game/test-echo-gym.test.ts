import { describe, expect, it } from 'vitest'
import { SoundWatcher } from '../audio/events.ts'
import type { SoundEvent } from '../audio/recipes.ts'
import { ECHO_LIFE_F } from '../echo/echo.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { ECHO_GYM_COLS, LEVEL_ROWS } from '../levels/test/test-echo-gym.level.ts'
import { NO_ASSISTS, type Assists } from './assists.ts'
import { pistonBox, type Prop } from './props.ts'
import { createSim, stepSim, type SimInput, type SimState } from './sim.ts'

// The Echo gym's own tests: one per interaction the room shows, each driven through the real `stepSim`
// seam — never an Echo function in isolation. The room is `test-echo-gym.level.ts` and its stations are
// documented there; the columns below are that file's.
//
// Station 2 is a KNOWN GAP, not a fix: the world-2 momentum Echo ([[A Placed Echo Keeps Pip's
// Horizontal Speed and Carries a Standing Pip]]) is unshipped, so its test pins today's non-carry and
// is labelled as such. Every other station pins behaviour that must stay green.

const STILL: SimInput = {
  left: false,
  right: false,
  jump: false,
  jumpPressed: false,
  sprint: false,
  echoPressed: false,
}
const RIGHT: SimInput = { ...STILL, right: true }
const PRESS: SimInput = { ...STILL, echoPressed: true }

const GYM = parseLevel(LEVEL_ROWS)
/** The floor's top surface: row 10. */
const FLOOR_TOP = 10 * TILE

/** Put Pip on the walkway floor of `col`, at rest. */
function onFloor(sim: SimState, col: number): void {
  sim.player.x = col * TILE + (TILE - PLAYER_W) / 2
  sim.player.y = FLOOR_TOP - sim.player.h
  sim.player.vx = 0
  sim.player.vy = 0
  sim.player.grounded = true
}

/** Put Pip in mid-air with his feet at `feetY`, at rest — so the next step's Echo lands exactly there. */
function atFeet(sim: SimState, x: number, feetY: number): void {
  sim.player.x = x
  sim.player.y = feetY - sim.player.h
  sim.player.vx = 0
  sim.player.vy = 0
  sim.player.grounded = false
}

/** Stand Pip on an Echo's one-way top, centred and at rest. */
function standOnEcho(sim: SimState): void {
  const echo = sim.field.echoes[0]
  sim.player.x = echo.x + (echo.w - PLAYER_W) / 2
  sim.player.y = echo.y - sim.player.h
  sim.player.vx = 0
  sim.player.vy = 0
  sim.player.grounded = true
}

function stepN(sim: SimState, n: number, input: SimInput = STILL): void {
  for (let i = 0; i < n; i++) stepSim(sim, input)
}

/** Drive `steps` fixed steps through the watcher, the way `advance()` in main.ts does. */
function play(sim: SimState, steps: number, script: (i: number, s: SimState) => SimInput): SoundEvent[][] {
  const watcher = new SoundWatcher()
  const heard: SoundEvent[][] = []
  for (let i = 0; i < steps; i++) {
    const input = script(i, sim)
    watcher.before(sim, input)
    stepSim(sim, input)
    heard.push([...watcher.after(sim, input)])
  }
  return heard
}

const count = (heard: SoundEvent[][], e: SoundEvent): number =>
  heard.flat().filter((x) => x === e).length

/** The gym's piston, by kind — the room places exactly one. */
function thePiston(sim: SimState): Prop {
  const prop = sim.props.props.find((p) => p.kind === 'piston')
  if (prop === undefined) throw new Error('the Echo gym has no piston')
  return prop
}

describe('1 — place an Echo in mid-air and land on it', () => {
  it('catches a falling Pip on the Echo top at a deterministic landing frame', () => {
    const sim = createSim(GYM)
    onFloor(sim, ECHO_GYM_COLS.station1)
    stepN(sim, 2) // settle onto the floor

    let placedY = -1
    let landI = -1
    for (let i = 0; i < 120; i++) {
      stepSim(sim, { ...STILL, jump: i < 10, jumpPressed: i === 0, echoPressed: i === 8 })
      if (i === 8) placedY = sim.field.echoes[0].y
      if (sim.player.onPlatform && sim.player.grounded) {
        landI = i
        break
      }
    }

    // A landing that never happened cannot fire the assertions below, so it is asserted first.
    expect(landI, 'the Echo must catch Pip — otherwise this test cannot fire').toBeGreaterThanOrEqual(0)
    expect(placedY).toBeGreaterThan(0)
    expect(landI).toBe(LANDING_FRAME_1)
    expect(sim.player.y + sim.player.h).toBeCloseTo(placedY, 6)
    expect(sim.deaths).toBe(0)
  })
})

describe('2 — ride an Echo platform while moving (known gap: not carried)', () => {
  // The momentum Echo is world 2's, unshipped: `src/echo/echo.ts` stores no velocity and the sim
  // carries nothing standing on an Echo. This test pins today's non-carry so the gap is visible
  // rather than silently green; wiring the carry is [[A Placed Echo Keeps Pip's Horizontal Speed and
  // Carries a Standing Pip]]'s decision, not this gym's.
  it('leaves the Echo where it was placed — today a standing Pip is not carried', () => {
    const sim = createSim(GYM)
    atFeet(sim, ECHO_GYM_COLS.station2 * TILE + 2, 120)
    stepSim(sim, PRESS)
    expect(sim.field.echoes).toHaveLength(1)
    const placedX = sim.field.echoes[0].x
    const placedY = sim.field.echoes[0].y

    standOnEcho(sim)
    stepN(sim, 60, RIGHT)

    // The platform is static: it never inherits Pip's speed (the world-2 rule does not exist yet).
    expect(sim.field.echoes[0].x).toBe(placedX)
    expect(sim.field.echoes[0].y).toBe(placedY)
    // He leaves it under his own input rather than being carried with it.
    expect(sim.player.x).toBeGreaterThan(placedX)
    expect(sim.deaths).toBe(0)
  })
})

describe('3 — the Echo expires under a standing Pip', () => {
  it('removes the platform on the exact frame and drops him from where he stood, with no snap-back', () => {
    const sim = createSim(GYM)
    atFeet(sim, ECHO_GYM_COLS.station3 * TILE + 2, 120)
    stepSim(sim, PRESS)
    expect(sim.field.echoes).toHaveLength(1)

    standOnEcho(sim)
    const standX = sim.player.x

    // One frame already elapsed on the placement step, so 238 more reaches the last live frame. The
    // literal is the point: it is not recomputed from the constant the engine uses, so perturbing
    // ECHO_LIFE_F 240 → 239 turns this red.
    stepN(sim, 238)
    expect(sim.field.echoes).toHaveLength(1)
    stepSim(sim, STILL)
    expect(sim.field.echoes).toHaveLength(0)

    // No snap-back: he is still where he stood. One more step proves he is unsupported now.
    expect(sim.player.x).toBeCloseTo(standX, 6)
    stepSim(sim, STILL)
    expect(sim.player.onPlatform).toBe(false)

    stepN(sim, 60)
    expect(sim.player.y + sim.player.h).toBeCloseTo(FLOOR_TOP, 6)
    expect(sim.deaths).toBe(0)
  })
})

describe('4 — the one-Echo cap', () => {
  it('refuses a second Echo while the first is alive, and cues the refusal', () => {
    // The cap is an opt-in rule (`SimRules.oneEcho`), so the gym is the one place that turns it on.
    const sim = createSim(GYM, NO_ASSISTS, { oneEcho: true })
    atFeet(sim, ECHO_GYM_COLS.station4 * TILE + 2, 120)
    stepSim(sim, PRESS)
    expect(sim.field.echoes).toHaveLength(1)

    // The charge is 1 after standing on solid ground — the state the game produces. Refilling it by
    // hand isolates the cap from the charge, which is the rule this station pins.
    sim.field.airCharges = 1
    atFeet(sim, ECHO_GYM_COLS.station4 * TILE + 2, 100)

    const watcher = new SoundWatcher()
    watcher.before(sim, PRESS)
    stepSim(sim, PRESS)
    const heard = watcher.after(sim, PRESS)

    expect(sim.field.echoes).toHaveLength(1)
    expect(sim.field.airCharges).toBe(1)
    expect(heard).toContain('echo-refuse')
    expect(heard).not.toContain('echo-place')
  })
})

describe('5 — an Echo placed above a piston stops the rod', () => {
  it('stops the head at the Echo underside instead of the full 48 px stroke', () => {
    const sim = createSim(GYM)
    const piston = thePiston(sim)
    // An Echo spanning the rod's columns, its underside inside the stroke.
    atFeet(sim, piston.x + 16 - PLAYER_W / 2, 80)
    stepSim(sim, PRESS)
    expect(sim.field.echoes).toHaveLength(1)
    const echo = sim.field.echoes[0]
    const travel = piston.y - (echo.y + echo.h)
    expect(travel).toBe(44)

    // One step after placement the stop is recomputed from the live Echo.
    stepSim(sim, STILL)
    expect(piston.stop).toBe(travel)

    let highest = Number.POSITIVE_INFINITY
    for (let i = 0; i < 60; i++) {
      stepSim(sim, STILL)
      highest = Math.min(highest, pistonBox(piston, sim.frames).y)
    }
    expect(highest).toBeCloseTo(echo.y + echo.h, 6)
  })
})

describe('6 — an Echo holds a switch', () => {
  it('keeps the switch pressed for the Echo life, and the door open with it', () => {
    const sim = createSim(GYM)
    const sw = sim.switches.switches.find((s) => s.x === ECHO_GYM_COLS.switchA * TILE)
    const door = sim.switches.doors.find((d) => d.x === ECHO_GYM_COLS.doorA * TILE)
    if (sw === undefined || door === undefined) throw new Error('station 6 has no switch/door pair')

    // Feet inside the switch cell, so the Echo's 4 px top overlaps it.
    atFeet(sim, sw.x + 8 - PLAYER_W / 2, sw.y + 8)
    stepSim(sim, PRESS)
    expect(sim.field.echoes).toHaveLength(1)
    // Move Pip off the plate, so only the Echo holds it for the rest of its life.
    onFloor(sim, ECHO_GYM_COLS.switchA - 3)
    expect(door.open).toBe(true)

    // Count the frames the Echo holds the door open, up to the step that expires it.
    let frames = 0
    let openFrames = 0
    while (sim.field.echoes.length > 0) {
      stepSim(sim, STILL)
      frames += 1
      if (door.open) openFrames += 1
    }
    expect(door.open).toBe(false)
    // The press window is the Echo's remaining life, measured as literal frame counts.
    expect(frames).toBe(239)
    expect(openFrames).toBe(238)
  })
})

describe('7 — an Echo holds an Echo door open', () => {
  it('follows the Echo life and fires the door cue on both transitions', () => {
    const sim = createSim(GYM)
    const sw = sim.switches.switches.find((s) => s.x === ECHO_GYM_COLS.switchB * TILE)
    const door = sim.switches.doors.find((d) => d.x === ECHO_GYM_COLS.doorB * TILE)
    if (sw === undefined || door === undefined) throw new Error('station 7 has no switch/door pair')

    atFeet(sim, sw.x + 8 - PLAYER_W / 2, sw.y + 8)
    const watcher = new SoundWatcher()
    const heard: SoundEvent[][] = []
    watcher.before(sim, PRESS)
    stepSim(sim, PRESS)
    heard.push([...watcher.after(sim, PRESS)])
    expect(door.open).toBe(true)

    // Off the plate: only the Echo holds it now.
    onFloor(sim, ECHO_GYM_COLS.switchB - 3)
    let frames = 0
    while (sim.field.echoes.length > 0) {
      watcher.before(sim, STILL)
      stepSim(sim, STILL)
      heard.push([...watcher.after(sim, STILL)])
      frames += 1
    }

    expect(door.open).toBe(false)
    expect(frames).toBe(239)
    expect(count(heard, 'echo-door')).toBe(2) // one on the open, one on the close
    expect(count(heard, 'echo-place')).toBe(1)
  })
})

describe('8 — every Echo sound fires on the right event', () => {
  it('pairs place, expire and refuse with the events that actually happen', () => {
    const sim = createSim(GYM)
    // Place mid-air, then wait out the life, then refuse a grounded placement.
    atFeet(sim, ECHO_GYM_COLS.station8 * TILE + 2, 120)
    const heard = play(sim, ECHO_LIFE_F + 10, (i) => {
      if (i === 0) return PRESS
      if (i === ECHO_LIFE_F) return PRESS // on the floor by now: a grounded refusal
      return STILL
    })

    expect(count(heard, 'echo-place')).toBe(1)
    expect(count(heard, 'echo-refuse')).toBe(1)
    expect(count(heard, 'echo-expire')).toBe(1)
    expect(heard[0]).toContain('echo-place')
    expect(heard[0]).not.toContain('echo-refuse')
  })
})

describe('9 — the assist lifetime, 360 frames end to end', () => {
  it('lives the literal 360 frames and cues the placement as a placement', () => {
    const assists: Assists = { ...NO_ASSISTS, longEcho: true }
    const sim = createSim(GYM, assists)
    atFeet(sim, ECHO_GYM_COLS.station9 * TILE + 2, 120)

    const watcher = new SoundWatcher()
    watcher.before(sim, PRESS)
    stepSim(sim, PRESS)
    const placed = watcher.after(sim, PRESS)
    const echo = sim.field.echoes[0]
    expect(echo).toBeDefined()
    expect(echo.life).toBe(359) // 360 placed, one frame aged by the placement step
    expect(echo.maxLife).toBe(360)

    // The bug this station exists for: an accepted placement must not play the refusal cue.
    expect(placed).toContain('echo-place')
    expect(placed).not.toContain('echo-refuse')

    // 358 more frames reach the last live frame (one already elapsed on the placement step); the
    // literal, not ECHO_LIFE_ASSIST_F − 2, so perturbing 360 → 359 turns this red.
    for (let i = 0; i < 358; i++) stepSim(sim, STILL)
    expect(sim.field.echoes).toHaveLength(1)
    stepSim(sim, STILL)
    expect(sim.field.echoes).toHaveLength(0)
    expect(count(play(sim, 1, () => STILL), 'echo-expire')).toBe(0) // already gone: no second cue
  })
})

/** The literal landing frame station 1 pins — measured on the green run, not derived from a constant. */
const LANDING_FRAME_1 = 27
