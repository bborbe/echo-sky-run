/**
 * The reachability solver on a level whose rules turn world 3's warp on.
 *
 * On such a level the Echo key is also the warp: a press that places an Echo never warps, however
 * long it is held; only a new press held for `WARP_HOLD_F` frames does (a press that can place
 * nothing counts as a new press). The solver has to try that — place an Echo, move on, press and
 * hold the key, including a hold that starts in mid-air and a warp after a plate was pressed — or it
 * calls a spot unreachable that a player reaches by warping. A found completion is still replayed
 * through the real `stepSim`, so `reachable` stays a proof.
 *
 * The maps here are small on purpose: the exact search (the only engine allowed to say `unreachable`)
 * must be able to exhaust them within the test's time, and the capped runs must say they were capped.
 */

import { describe, expect, it } from 'vitest'
import { placeEcho, WARP_HOLD_F } from '../echo/echo.ts'
import { timedDoorOpen } from '../game/timed-door.ts'
import { createSim, stepSim, type SimInput } from '../game/sim.ts'
import { flagRules } from '../levels/level-rules.ts'
import { LEVEL_META as BAT_META, LEVEL_ROWS as BAT_ROWS } from '../levels/test/test-glow-bat.level.ts'
import { LEVEL_META as SLIME_META, LEVEL_ROWS as SLIME_ROWS } from '../levels/test/test-mirror-slime.level.ts'
import { LEVEL_META as WARP_META, LEVEL_ROWS as WARP_ROWS } from '../levels/test/test-warp.level.ts'
import { PLAYER_H, PLAYER_W } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { cloneSim, solve, stateKey, type ReachResult } from './reachability.ts'

const GOAL = { kind: 'goal' } as const

/**
 * A small warp-only room, the shape of a World 3 slime beat on 32×14 tiles: a plate in a roofed
 * niche, a Mirror-Slime on its ledge, a niche's side to place an Echo, and a gated corridor to the
 * goal. Pip places the Echo right of the niche, walks back onto the plate and presses and holds the
 * Echo key: he warps to the Echo, the slime leaps onto the plate, the gate opens and he walks
 * through.
 */
const SMALL_WARP = [
  '#....................#########.#',
  '#....................#########.#',
  '#....................#########.#',
  '#....................#########.#',
  '#....................#########.#',
  '#....................#########.#',
  '#....................#########.#',
  '#........M...........#########.#',
  '#.......####..........##.##....#',
  '#.............###.....##.##....#',
  '#..S...........s........D...F..#',
  '################################',
  '################################',
  '################################',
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
    // A real full hold, a real warp, and a press in mid-air (the Echo placed beside the niche).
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

  it('does not call the same warp room reachable when its gate is walled off', () => {
    // The same room made impossible: the gate column becomes a solid wall floor to ceiling.
    const walled = SMALL_WARP.map((row, y) => (y >= 8 && y <= 10 ? row.slice(0, 24) + '#' + row.slice(25) : row))
    const result = solve({
      rows: walled,
      target: GOAL,
      echo: true,
      strip: false,
      caps: { maxStates: 500 },
      rules: { warp: true },
    })
    expect(result.verdict).toBe('inconclusive')
    expect(result.cap).toBe('states')
    expect(result.reason).toContain('states cap')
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

  it('a press that places an Echo never warps; a new press that can place nothing does', () => {
    // The room's real rule: jump, press C (an Echo is placed), keep the key down past the threshold.
    const sim = createSim(parseLevel(CLOSED_DOOR), undefined, { warp: true })
    for (let i = 0; i < 60; i++) stepSim(sim, { ...IDLE, right: true })
    stepSim(sim, { ...IDLE, jump: true, jumpPressed: true })
    for (let i = 1; i <= 30; i++) stepSim(sim, { ...IDLE, jump: i < 10, echoPressed: i === 1, echoHeldF: i })
    expect(sim.field.echoes).toHaveLength(1)
    expect(sim.warpFired).toBe(false)
    expect(sim.warpRefused).toBe(false)
    // Release, land, then press again: on the floor the press places nothing, so it is a warp hold.
    for (let i = 0; i < 40; i++) stepSim(sim, IDLE)
    for (let i = 1; i <= WARP_HOLD_F; i++) stepSim(sim, { ...IDLE, echoPressed: i === 1, echoHeldF: i })
    expect(sim.warpFired).toBe(true)
    expect(sim.field.echoes).toHaveLength(0)
  })

  it('a closed door in the arrival spot refuses the warp, and the solver never calls the closed-door room reachable', () => {
    // Drive the real path on a room with a timed door (`T`): walk up, jump and press C so the Echo box
    // and the arrival box above it sit in the door's column, land, then hold C for the threshold.
    const rows = ['................', 'S...T..........F', '################']
    const map = parseLevel(rows)
    const hold = (sim: ReturnType<typeof createSim>): void => {
      for (let i = 1; i <= WARP_HOLD_F; i++) stepSim(sim, { ...IDLE, echoPressed: i === 1, echoHeldF: i })
    }
    const setUp = () => {
      const sim = createSim(map, undefined, { warp: true })
      for (let i = 0; i < 80 && sim.player.x < 56; i++) stepSim(sim, { ...IDLE, right: true })
      stepSim(sim, { ...IDLE, right: true, jump: true, jumpPressed: true })
      stepSim(sim, { ...IDLE, right: true, jump: true, echoPressed: true, echoHeldF: 1 })
      expect(sim.field.echoes).toHaveLength(1)
      const echo = sim.field.echoes[0]
      const door = sim.timedDoors[0]
      // The Echo box, and Pip's arrival box above it, really do overlap the door's box.
      expect(echo.x + echo.w).toBeGreaterThan(door.x)
      expect(echo.x).toBeLessThan(door.x + door.w)
      expect(sim.player.x + PLAYER_W).toBeGreaterThan(door.x)
      for (let i = 0; i < 60; i++) stepSim(sim, IDLE)
      return sim
    }
    // Wait until the door is shut (or open) on the next frame, then hold.
    const waitFor = (sim: ReturnType<typeof createSim>, open: boolean): void => {
      for (let i = 0; i < 300; i++) {
        if (timedDoorOpen(sim.timedDoors[0], sim.frames + 1) === open) return
        stepSim(sim, IDLE)
      }
      throw new Error('the timed door never reached the wanted state')
    }

    const shut = setUp()
    waitFor(shut, false)
    const before = { x: shut.player.x, y: shut.player.y }
    hold(shut)
    expect(shut.warpRefused).toBe(true)
    expect(shut.field.echoes).toHaveLength(1)
    expect(shut.player.x).toBe(before.x)
    expect(shut.player.y).toBe(before.y)

    // Positive control: with the door open the same hold warps.
    const open = setUp()
    waitFor(open, true)
    hold(open)
    expect(open.warpRefused).toBe(false)
    expect(open.field.echoes).toHaveLength(0)

    // The solver, capped on a closed-door room: it claims neither reachable nor unreachable.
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

  it('the state key carries the hold, the latch, the placed press and the latch doors on a warp level only', () => {
    const warpMap = parseLevel(['..........', 'S........F', '##########'])
    const withWarp = createSim(warpMap, undefined, { warp: true })
    const plain = createSim(warpMap, undefined, {})
    expect(stateKey(withWarp, true, 0)).not.toBe(stateKey(withWarp, true, 3))
    expect(stateKey(withWarp, true, WARP_HOLD_F)).not.toBe(stateKey(withWarp, true, 0))
    // Same hold, one with the latch fired and one without, are two states.
    withWarp.warpFired = true
    expect(stateKey(withWarp, true, WARP_HOLD_F)).not.toBe(stateKey(createSim(warpMap, undefined, { warp: true }), true, WARP_HOLD_F))
    // Same hold, one whose press placed an Echo (this hold can never warp) and one whose press did not.
    const placing = createSim(warpMap, undefined, { warp: true })
    placing.placingHold = true
    expect(stateKey(placing, true, 4)).not.toBe(stateKey(createSim(warpMap, undefined, { warp: true }), true, 4))
    // A live Echo is already in the key, and the warp level's key differs from the plain level's.
    expect(stateKey(createSim(warpMap, undefined, { warp: true }), true, 0)).not.toBe(stateKey(plain, true, 0))
    // The same sim without the rule keeps the key it always had, whatever the held count.
    expect(stateKey(plain, true, 0)).toBe(stateKey(plain, true, 7))

    // A latched door (`d`) carries its latch, which decides whether it stays open when the switch is
    // released.
    const latchRows = ['##########', '#........#', '#S..s.d..F#'.slice(0, 10), '##########']
    const latchA = createSim(parseLevel(latchRows), undefined, { warp: true })
    const latchB = cloneSim(latchA)
    latchB.switches.doors[0].latched = true
    expect(stateKey(latchB)).not.toBe(stateKey(latchA))
  })

  it('the state key and cloneSim carry the glow wells, the switch-timed door, the moving wall and the Echo limit', () => {
    // A glow well: the Relic Coin on the floor, a gate box beside it.
    const wellRows = ['##########', '#........#', '#S.c....F#'.slice(0, 10), '##########']
    const wellRules = { warp: true, wells: [{ coin: { col: 3, row: 2 }, gate: { col: 5, row: 1 } }] } as const
    const wellMap = parseLevel(wellRows)
    const wellSim = createSim(wellMap, undefined, wellRules)
    const wellClone = cloneSim(wellSim)
    // The clone's coin is its own: walking over it in the clone does not collect it in the original.
    for (let i = 0; i < 80; i++) stepSim(wellClone, { ...IDLE, right: true })
    expect(wellClone.relicCoins.collected).toBe(1)
    expect(wellSim.relicCoins.collected).toBe(0)
    expect(wellClone.wells[0]!.coin.collected).toBe(true)
    expect(wellSim.wells[0]!.coin.collected).toBe(false)
    expect(stateKey(wellClone)).not.toBe(stateKey(wellSim))
    // Two states that differ only in the light's timer are two states.
    const lightA = cloneSim(wellSim)
    const lightB = cloneSim(wellSim)
    lightA.wells[0]!.sinceF = 10
    lightB.wells[0]!.sinceF = 11
    expect(stateKey(lightA)).not.toBe(stateKey(lightB))

    // A switch-started timed door (`K`): touching its switch starts it.
    const kRows = ['##########', '#........#', '#S.s..K..F'.slice(0, 10), '##########']
    const kSim = createSim(parseLevel(kRows), undefined, { warp: true })
    const kBefore = stateKey(kSim)
    for (let i = 0; i < 60 && kSim.timedDoors[0]!.openUntil < 0; i++) stepSim(kSim, { ...IDLE, right: true })
    expect(kSim.timedDoors[0]!.openUntil).toBeGreaterThanOrEqual(0)
    expect(stateKey(kSim)).not.toBe(kBefore)

    // A moving wall (`j`): its position is a function of the frame, which the key carries.
    const wallRows = ['##########', '#........#', '#S..jjj..F'.slice(0, 10), '##########']
    const wallSim = createSim(parseLevel(wallRows), undefined, { warp: true })
    const wallLater = cloneSim(wallSim)
    wallLater.frames = 1
    expect(stateKey(wallLater)).not.toBe(stateKey(wallSim))

    // An Echo limit: the Echoes left in the room are state.
    const limitSim = createSim(parseLevel(['..........', 'S........F', '##########']), undefined, { warp: true, echoLimit: 2 })
    const limitLess = cloneSim(limitSim)
    limitLess.echoesLeft = 1
    expect(stateKey(limitLess)).not.toBe(stateKey(limitSim))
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
      // At least one press is made in mid-air, which the solver must try.
      expect(report.airbornePresses, name).toBeGreaterThan(0)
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
    for (let i = 1; i <= WARP_HOLD_F; i++) stepSim(sim, { ...IDLE, echoPressed: i === 1, echoHeldF: i })
    let leaping = false
    for (let i = 0; i < 80 && !leaping; i++) {
      stepSim(sim, IDLE)
      leaping = sim.enemies.enemies.some((e) => e.kind === 'mirror-slime' && e.slimeState === 'leap' && e.slimeTimer > 2)
    }
    expect(leaping).toBe(true)
    expect(() => stateKey(sim)).not.toThrow()
  })
})
