/**
 * The reachability solver on a level whose rules turn world 3's warp on.
 *
 * On such a level the Echo key is also the warp: held for `WARP_HOLD_F` frames it returns Pip to the
 * newest live Echo and consumes it, and a refused warp does nothing. The solver has to try that — place
 * an Echo, move on, hold the key, including holds that start in mid-air and warps after a plate was
 * pressed — or it calls a spot unreachable that a player reaches by warping. A found completion is
 * still replayed through the real `stepSim`, so `reachable` stays a proof.
 *
 * The maps here are small on purpose: the exact search (the only engine allowed to say `unreachable`)
 * must be able to exhaust them within the test's time, and the capped runs must say they were capped.
 */

import { describe, expect, it } from 'vitest'
import { placeEcho, WARP_HOLD_F } from '../echo/echo.ts'
import { createSim, stepSim, type SimInput } from '../game/sim.ts'
import { flagRules } from '../levels/level-rules.ts'
import { LEVEL_META as BAT_META, LEVEL_ROWS as BAT_ROWS } from '../levels/test/test-glow-bat.level.ts'
import { LEVEL_META as SLIME_META, LEVEL_ROWS as SLIME_ROWS } from '../levels/test/test-mirror-slime.level.ts'
import { LEVEL_META as WARP_META, LEVEL_ROWS as WARP_ROWS } from '../levels/test/test-warp.level.ts'
import { PLAYER_H, PLAYER_W } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { solve, stateKey, type ReachResult } from './reachability.ts'

const GOAL = { kind: 'goal' } as const

/**
 * A small warp-only room, the shape of `test-mirror-slime` on 27×11 tiles: a plate in a roofed niche,
 * a Mirror-Slime perched out of reach, an open stretch to place an Echo, and a gated corridor to the
 * goal. Pip places the Echo right of the niche, walks back onto the plate and holds the Echo key: he
 * warps to the Echo, the slime leaps onto the plate, the gate opens and he walks through.
 */
const SMALL_WARP = [
  '#...............###########',
  '#...............###########',
  '#...............###########',
  '#...............###########',
  '#...............###########',
  '#....M..........###########',
  '#....#..........###########',
  '#.........................#',
  '#........###..............#',
  '#.S.......s........D...F..#',
  '###########################',
] as const

/** One-tile cell with the goal walled off: nothing to stand on, no room to place an Echo or warp. */
const SEALED = ['#####', '#S#F#', '#####'] as const

/** A permanently closed door (`D`, no plate) between Pip and the goal. */
const CLOSED_DOOR = ['#######', '#.....#', '#S.D.F#', '#######'] as const

const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

/**
 * The completion as the game's own key stream: `echoPressed` only on the first held frame of a hold
 * (`echoHeldF: 1` after a release), and `echoHeldF` counting up one frame at a time, zero when up.
 */
function expectRealKeyStream(inputs: readonly SimInput[]): void {
  let previous = 0
  for (const input of inputs) {
    const held = input.echoHeldF ?? 0
    if (input.echoPressed) {
      expect(previous).toBe(0)
      expect(held).toBe(1)
    } else if (held > 0) {
      expect(held).toBe(Math.min(previous + 1, WARP_HOLD_F))
    } else {
      expect(held).toBe(0)
    }
    previous = held
  }
}

/** What the completion does with the Echo key: warps, full holds, and presses made in mid-air. */
function holdReport(rows: readonly string[], inputs: readonly SimInput[], rules: Record<string, unknown>) {
  const sim = createSim(parseLevel(rows), undefined, rules)
  let warps = 0
  let airborneHolds = 0
  let airbornePresses = 0
  let fullHolds = 0
  let previous = 0
  let holdStartedAirborne = false
  for (const input of inputs) {
    const held = input.echoHeldF ?? 0
    if (input.echoPressed && held === 1) {
      holdStartedAirborne = !sim.player.grounded
      if (holdStartedAirborne) airbornePresses += 1
    }
    const before = sim.field.echoes.length
    stepSim(sim, input)
    if (held >= WARP_HOLD_F && previous < WARP_HOLD_F) {
      fullHolds += 1
      if (holdStartedAirborne) airborneHolds += 1
      if (!sim.warpRefused && sim.field.echoes.length < before) warps += 1
    }
    previous = held
  }
  return { sim, warps, airborneHolds, airbornePresses, fullHolds }
}

describe('the solver warps on a level whose rules turn the warp on', () => {
  it('finds the warp-only small room with the warp on, and the completion replays to the goal', () => {
    const result = solve({ rows: SMALL_WARP, target: GOAL, echo: true, strip: false, rules: { warp: true } })
    expect(result.verdict).toBe('reachable')
    expect(result.inputs).not.toBeNull()
    const inputs = result.inputs ?? []
    expectRealKeyStream(inputs)
    // A real full hold, a real warp, and a press in mid-air (the Echo placed right of the niche).
    const report = holdReport(SMALL_WARP, inputs, { warp: true })
    expect(report.fullHolds).toBeGreaterThan(0)
    expect(report.warps).toBeGreaterThan(0)
    expect(report.airbornePresses).toBeGreaterThan(0)
    // The warp happened before the goal, and the slime it lured onto the plate is what opened the gate.
    expect(report.sim.goalReached).toBe(true)
    expect(report.sim.switches.doors.some((d) => d.open)).toBe(true)
  })

  it('cannot finish that room with the warp off, and a capped search says so instead of unreachable', () => {
    const result = solve({
      rows: SMALL_WARP,
      target: GOAL,
      echo: true,
      strip: false,
      caps: { maxStates: 500 },
      rules: {},
    })
    expect(result.verdict).toBe('inconclusive')
    expect(result.cap).toBe('states')
    expect(result.reason).toContain('states cap')
    expect(result.inputs).toBeNull()
  })

  it('never calls a capped search on a warp map unreachable: it names the cap instead', () => {
    // The full exhaustion of this map runs in the slow tier (`reachability.slow.test.ts`); here the
    // point is the capped contract on a warp level — a limit hit is reported as a limit.
    const result = solve({
      rows: SEALED,
      target: GOAL,
      echo: true,
      strip: true,
      caps: { maxStates: 1000 },
      rules: { warp: true },
    })
    expect(result.verdict).toBe('inconclusive')
    expect(result.cap).toBe('states')
    expect(result.reason).toContain('states cap')
    expect(result.inputs).toBeNull()
  })

  it('a closed door refuses the warp, and the solver never calls the closed-door room reachable', () => {
    // Drive the real path: walk up to the closed door, jump, press the Echo key so the 32 px Echo
    // box overlaps the door's box, release, land, then hold the key for the warp threshold.
    const sim = createSim(parseLevel(CLOSED_DOOR), undefined, { warp: true })
    for (let i = 0; i < 30; i++) stepSim(sim, { ...IDLE, right: true })
    stepSim(sim, { ...IDLE, right: true, jump: true, jumpPressed: true })
    stepSim(sim, { ...IDLE, right: true, jump: true, echoPressed: true, echoHeldF: 1 })
    expect(sim.field.echoes).toHaveLength(1)
    const echo = sim.field.echoes[0]
    const door = sim.switches.doors[0]
    // The Echo really does overlap the closed door, which is what makes the warp refused.
    expect(echo.x + echo.w).toBeGreaterThan(door.x)
    expect(echo.x).toBeLessThan(door.x + door.w)
    for (let i = 0; i < 60; i++) stepSim(sim, IDLE)
    const before = { x: sim.player.x, y: sim.player.y }
    for (let i = 1; i <= WARP_HOLD_F; i++) stepSim(sim, { ...IDLE, echoHeldF: i })
    expect(sim.warpRefused).toBe(true)
    expect(sim.field.echoes).toHaveLength(1)
    expect(sim.player.x).toBe(before.x)
    expect(sim.player.y).toBe(before.y)

    // The solver, capped: it does not claim reachable and it does not claim unreachable either.
    const result = solve({
      rows: CLOSED_DOOR,
      target: GOAL,
      echo: true,
      strip: true,
      caps: { maxStates: 120 },
      rules: { warp: true },
    })
    expect(result.verdict).toBe('inconclusive')
    expect(result.cap).toBe('states')
    expect(result.reason).toContain('states cap')
  })

  it('the state key carries the hold progress and the warp latch on a warp level only', () => {
    const warpMap = parseLevel(['..........', 'S........F', '##########'])
    const withWarp = createSim(warpMap, undefined, { warp: true })
    const plain = createSim(warpMap, undefined, {})
    expect(stateKey(withWarp, true, 0)).not.toBe(stateKey(withWarp, true, 3))
    expect(stateKey(withWarp, true, WARP_HOLD_F)).not.toBe(stateKey(withWarp, true, 0))
    // Same hold, one with the latch fired and one without, are two states.
    withWarp.warpFired = true
    expect(stateKey(withWarp, true, WARP_HOLD_F)).not.toBe(stateKey(createSim(warpMap, undefined, { warp: true }), true, WARP_HOLD_F))
    // A live Echo is already in the key, and the warp level's key differs from the plain level's.
    expect(stateKey(createSim(warpMap, undefined, { warp: true }), true, 0)).not.toBe(stateKey(plain, true, 0))
    // The same sim without the rule keeps the key it always had, whatever the held count.
    expect(stateKey(plain, true, 0)).toBe(stateKey(plain, true, 7))
  })

  it('the existing warp rooms are solvable with the room’s own rules', () => {
    for (const [name, rows, meta] of [
      ['test-warp', WARP_ROWS, WARP_META],
      ['test-glow-bat', BAT_ROWS, BAT_META],
    ] as const) {
      const rules = flagRules(meta)
      const result: ReachResult = solve({ rows, target: GOAL, echo: true, strip: false, rules })
      expect(result.verdict, name).toBe('reachable')
      expectRealKeyStream(result.inputs ?? [])
      const report = holdReport(rows, result.inputs ?? [], rules)
      expect(report.sim.goalReached, name).toBe(true)
      expect(report.fullHolds, name).toBeGreaterThan(0)
      // At least one hold starts in mid-air (the press is airborne), which the solver must try.
      expect(report.airborneHolds, name).toBeGreaterThan(0)
    }
  })

  it('test-mirror-slime needs its warp: reachable with the room’s rules, capped without them', () => {
    const withWarp = solve({ rows: SLIME_ROWS, target: GOAL, echo: true, strip: false, rules: flagRules(SLIME_META) })
    expect(withWarp.verdict).toBe('reachable')
    const report = holdReport(SLIME_ROWS, withWarp.inputs ?? [], flagRules(SLIME_META))
    expect(report.sim.goalReached).toBe(true)
    expect(report.warps).toBeGreaterThan(0)

    const without = solve({
      rows: SLIME_ROWS,
      target: GOAL,
      echo: true,
      strip: false,
      caps: { maxStates: 150 },
      rules: {},
    })
    expect(without.verdict).toBe('inconclusive')
    expect(without.cap).toBe('states')
    expect(without.reason).toContain('states cap')
  })

  it('keys a Glow-Bat on its diagonal dive without throwing', () => {
    const sim = createSim(parseLevel(BAT_ROWS), undefined, { warp: true })
    // An Echo in the watch bat's range draws its dive; step until it is flying diagonally.
    expect(placeEcho(sim.field, { x: 144, y: 40, w: PLAYER_W, h: PLAYER_H }, sim.map)).toBe(true)
    let diving = false
    for (let i = 0; i < 200 && !diving; i++) {
      stepSim(sim, IDLE)
      diving = sim.enemies.enemies.some((e) => e.kind === 'glow-bat' && e.batState === 'dive' && e.vx !== 0)
    }
    expect(diving).toBe(true)
    expect(() => stateKey(sim)).not.toThrow()
  })

  it('keys a Mirror-Slime on its leap arc without throwing', () => {
    const sim = createSim(parseLevel(SLIME_ROWS), undefined, { warp: true })
    // Place an Echo near the plate, stand by the plate, warp: the plate slime locks the plate and leaps.
    expect(placeEcho(sim.field, { x: 540, y: 100, w: PLAYER_W, h: PLAYER_H }, sim.map)).toBe(true)
    sim.player.x = 548
    sim.player.y = 162
    for (let i = 1; i <= WARP_HOLD_F; i++) stepSim(sim, { ...IDLE, echoHeldF: i })
    let leaping = false
    for (let i = 0; i < 80 && !leaping; i++) {
      stepSim(sim, IDLE)
      leaping = sim.enemies.enemies.some((e) => e.kind === 'mirror-slime' && e.slimeState === 'leap' && e.slimeTimer > 2)
    }
    expect(leaping).toBe(true)
    expect(() => stateKey(sim)).not.toThrow()
  })
})
