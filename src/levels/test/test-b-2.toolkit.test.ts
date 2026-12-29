/**
 * The level toolkit, applied to B-2 "The Sleeping Fountain" as the live test room `test-b-2`. Same checks
 * as every level, driven by the room's own designer route (`test-b-2.route.ts`), because the general
 * rightward autopilot cannot ride the Echo Goggles' two lamps through the stream and the five gates.
 *
 *   A. the route clears the *populated* room, with no deaths (the autopilot run inside `make test`)
 *   C. the no-Echo proof is B-2's own slow searches — not repeated here: `test-b-2-no-echo-step-
 *      {1..7}.slow.test.ts` (one per step, zero clears), the controls in `test-b-2-no-echo.slow.test.ts`
 *      and step 6's water-back search in `test-b-2-step6-back.slow.test.ts`.
 *   D. every respawn gap is ≤ 45 s on the guide's estimated walking-time base, a respawn returns control
 *      within 18 frames, and the route is 30 to 90 s on that base
 *   E. no jump on either route lands outside the view it was made from, with the room's own camera
 *      looks, and every long fall shows five tiles below the landing; a planted off-screen landing is
 *      flagged (positive control). The walk-off drops (footing lost without a jump press) are checked
 *      apart: 18 on the designer route, 17 on the fast line, three unseen falls each, none on a hazard
 *   H. the critical path clears with every jump press up to 3 frames late (uniform late-press jitter),
 *      with a safe spot every ≤ 20 s on the guide's proxy
 *   K. random input from the real flags and the last landing finds no sampled soft-lock, solid overlap
 *      or crash
 *   M. the shortest Echo life the route still clears with leaves at least a fifth of 360 f, and step 4's
 *      gear-92 Echo has 67 f of life left when Pip is clear of gate 107
 *
 * Check M's route reading (`echoTimingMargin`) counts the gear Echoes to the goal because they are still
 * holding their switches when they expire — their job is done at the gate, long before. The shortest-life
 * measurement and the direct gear-92 assertion below are the readings that hold for a switch-holder, as
 * on B-1 and 5-4.
 */

import { describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { medalFor } from '../../game/medals.ts'
import { PLAYER_W, TILE } from '../../physics/constants.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { logicalViewWidth } from '../../render/camera.ts'
import { TOOLKIT_VIEWPORT, type Takeoff } from '../../toolkit/autopilot.ts'
import { blindJumps, unseenFalls } from '../../toolkit/blind-jump.ts'
import { checkpointReport } from '../../toolkit/checkpoints.ts'
import { fuzzLevel } from '../../toolkit/fuzz.ts'
import { jitterClear, safeSpotReport } from '../../toolkit/jitter.ts'
import { ECHO_MARGIN_FLOOR } from '../../toolkit/level-check.ts'
import { profileMap } from '../../toolkit/level.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import { LEVEL_ROWS } from './test-b-2.level.ts'
import {
  createTestB2RouteDriver,
  dropLandsSafely,
  runTestB2FastRoute,
  runTestB2Route,
  TEST_B_2_PROFILE,
  testB2RouteInputs,
  testB2WalkOffDrops,
} from './test-b-2.route.ts'
import { TEST_B_2_SPEC } from './test-b-2.spec.ts'
import { TEST_B_2_AUTOPILOT_FRAMES, TEST_B_2_MEDAL_TIMES } from './test-b-2.times.ts'

const MAP = profileMap(TEST_B_2_PROFILE)
const VIEW_W = logicalViewWidth(TOOLKIT_VIEWPORT.width, TOOLKIT_VIEWPORT.height)
// The room's configured Echo life; -1 when the room configures none, so the assertion below fails loudly.
const LIFE = TEST_B_2_PROFILE.rules.echoLifeF ?? -1

interface Trace {
  readonly checkpoints: readonly number[]
  readonly crossings: readonly string[]
  readonly stompFrame: number
}

/** Replay a route's inputs and record the flags claimed, the gates crossed and the eater's stomp frame. */
function trace(inputs: readonly SimInput[]): Trace {
  const sim = createSim(parseLevel(LEVEL_ROWS), undefined, TEST_B_2_PROFILE.rules)
  const eater = sim.enemies.enemies.find((e) => e.kind === 'dream-eater')!
  const checkpoints: number[] = []
  const crossings: string[] = []
  const seen = new Set<number>()
  let stompFrame = -1
  for (let f = 0; f < inputs.length; f++) {
    stepSim(sim, inputs[f]!)
    if (stompFrame < 0 && eater.dead) stompFrame = f + 1
    for (const cp of sim.checkpoints) {
      if (sim.respawn.x === cp.x && sim.respawn.y === cp.y && !checkpoints.includes(Math.round(cp.x / TILE))) {
        checkpoints.push(Math.round(cp.x / TILE))
      }
    }
    for (const door of sim.switches.doors) {
      const col = Math.round(door.x / TILE)
      if (!seen.has(col) && door.open && sim.player.x + PLAYER_W > door.x && sim.player.x < door.x + door.w) {
        seen.add(col)
        crossings.push(`${col}@${f + 1}`)
      }
    }
  }
  return { checkpoints, crossings, stompFrame }
}

/** The real starting states for the fuzz: each flag claimed by playing the route, and the last landing. */
function realEntries(): { readonly entries: readonly (() => SimState)[]; readonly cols: readonly number[] } {
  const sim = createSim(parseLevel(LEVEL_ROWS), undefined, TEST_B_2_PROFILE.rules)
  const driver = createTestB2RouteDriver()
  const entries: (() => SimState)[] = []
  const cols: number[] = []
  const claimed = new Set<number>()
  let landing: SimState | null = null
  for (let f = 0; f < 4000 && !sim.goalReached && sim.deaths === 0; f++) {
    stepSim(sim, driver.input(sim))
    for (const cp of sim.checkpoints) {
      if (sim.respawn.x === cp.x && sim.respawn.y === cp.y && !claimed.has(cp.x)) {
        claimed.add(cp.x)
        const snapshot = cloneSim(sim)
        entries.push(() => cloneSim(snapshot))
        cols.push(Math.round(cp.x / TILE))
      }
    }
    if (landing === null && sim.player.grounded && !sim.player.onPlatform && sim.player.x >= 200 * TILE) {
      landing = cloneSim(sim)
    }
  }
  expect(landing, 'the route reaches the last landing').not.toBeNull()
  entries.push(() => cloneSim(landing!))
  cols.push(Math.floor(landing!.player.x / TILE))
  return { entries, cols }
}

describe('B-2 passes the level toolkit', () => {
  it('is a 213 × 24 map, as the spec declares', () => {
    expect(LEVEL_ROWS).toHaveLength(24)
    for (const row of LEVEL_ROWS) expect(row).toHaveLength(213)
    expect(TEST_B_2_SPEC.structure).toEqual({ cols: 213, rows: 24 })
  })

  it('is cleared by the designer route on the populated room, with no deaths', () => {
    const run = runTestB2Route()
    expect([run.won, run.died, run.deaths, run.echoPlacementsX.length, run.frames]).toEqual([true, false, 0, 14, TEST_B_2_AUTOPILOT_FRAMES])
  })

  it('claims its six flags in order, crosses its five gates in order and stomps the eater at frame 2060', () => {
    const t = trace(testB2RouteInputs())
    expect(t.checkpoints).toEqual([29, 56, 85, 117, 147, 178])
    expect(t.crossings).toEqual(['21@211', '76@885', '107@1472', '143@1926', '172@2465'])
    expect(t.stompFrame).toBe(2060)
  })

  it('is cleared by the fast route on the populated room too, with no deaths', () => {
    const run = runTestB2FastRoute()
    expect([run.won, run.died, run.deaths, run.echoPlacementsX.length]).toEqual([true, false, 0, 14])
  })

  it('keeps both checks on both routes with the room’s camera looks (E), and reports the walk-off drops apart', () => {
    const careful = runTestB2Route()
    const fast = runTestB2FastRoute()
    // A visibility check over an empty list passes vacuously: both routes must have completed landings.
    for (const [name, run] of [['careful', careful], ['fast', fast]] as const) {
      const landed = run.takeoffs.filter((takeoff) => takeoff.landingFrame !== null)
      expect(landed.length, `${name}: completed jump landings`).toBeGreaterThan(0)
      expect(landed.length, `${name}: every jump take-off landed`).toBe(run.takeoffs.length)
    }
    expect(careful.takeoffs.length).toBeGreaterThanOrEqual(16)
    expect(blindJumps(careful.takeoffs, VIEW_W)).toEqual([])
    expect(unseenFalls(careful.takeoffs, 224, MAP.rows * TILE)).toEqual([])
    expect(blindJumps(fast.takeoffs, VIEW_W)).toEqual([])
    expect(unseenFalls(fast.takeoffs, 224, MAP.rows * TILE)).toEqual([])
    // Walk-off drops (footing lost without a jump press) are not jump take-offs: they are collected
    // with the same camera looks and checked apart, never mixed into the jump lists above.
    const carefulDrops = testB2WalkOffDrops(false)
    const fastDrops = testB2WalkOffDrops(true)
    expect(carefulDrops.length).toBe(18)
    expect(fastDrops.length).toBe(17)
    expect(unseenFalls(carefulDrops.map((drop) => drop.takeoff), 224, MAP.rows * TILE).map((fall) => fall.frame)).toEqual([251, 1512, 2498])
    expect(unseenFalls(fastDrops.map((drop) => drop.takeoff), 224, MAP.rows * TILE).map((fall) => fall.frame)).toEqual([243, 1457, 2455])
    expect(blindJumps(carefulDrops.map((drop) => drop.takeoff), VIEW_W)).toEqual([])
    expect(blindJumps(fastDrops.map((drop) => drop.takeoff), VIEW_W).map((jump) => jump.frame)).toEqual([2455])
    // None of them lands on a hazard: every drop lands on the room's own floor or on the Echo the route
    // places for it (fast route, frame 2455, step 7's ghost in the pit — the falls sign's move).
    for (const [name, drops] of [['careful', carefulDrops], ['fast', fastDrops]] as const) {
      for (const drop of drops) {
        expect(drop.takeoff.landingFrame, `${name}: drop at frame ${drop.takeoff.frame} landed`).not.toBeNull()
        expect(dropLandsSafely(drop), `${name}: drop at frame ${drop.takeoff.frame} lands on floor, water, deck or Echo`).toBe(true)
      }
    }
    const ghostLanding = fastDrops.find((drop) => drop.takeoff.frame === 2455)!
    expect([ghostLanding.onPlatform, Math.round(ghostLanding.takeoff.landingX! / TILE)]).toEqual([true, 195])
  })

  it('has a blind-jump check that actually fires: a planted off-screen landing is flagged', () => {
    const planted: Takeoff = {
      frame: 0,
      x: 100,
      y: 176,
      viewLeft: 0,
      viewTop: 0,
      apexY: 176,
      landingFrame: 30,
      landingX: 500,
      landingY: 200,
    }
    expect(blindJumps([planted], VIEW_W)).toHaveLength(1)
  })

  it('passes the checkpoint-gap check (D): seven gaps 7.3–16.3 s est. ≤ 45 s and control within 18 f', () => {
    const report = checkpointReport(TEST_B_2_PROFILE, createTestB2RouteDriver)
    expect(report.applicable).toBe(true)
    expect(report.passes, JSON.stringify(report)).toBe(true)
    expect(report.gaps.map((gap) => [gap.fromCol, gap.toCol])).toEqual([
      [3, 29], [29, 56], [56, 85], [85, 117], [117, 147], [147, 178], [178, 206],
    ])
    const seconds = report.gaps.map((gap) => gap.seconds)
    expect(Math.min(...seconds)).toBeCloseTo(7.3, 1)
    expect(Math.max(...seconds)).toBeCloseTo(16.3, 1)
    for (const gap of report.gaps) expect(gap.seconds).toBeLessThanOrEqual(45)
    expect(report.respawnToControlFrames).toBeLessThanOrEqual(18)
  })

  it('takes 30 to 90 s on the guide own `est.` base, measured along its own way', () => {
    const report = checkpointReport(TEST_B_2_PROFILE, createTestB2RouteDriver)
    const estSeconds = report.gaps.reduce((sum, gap) => sum + gap.seconds, 0)
    expect(estSeconds).toBeGreaterThanOrEqual(30)
    expect(estSeconds).toBeLessThanOrEqual(90)
  })

  it('clears with every jump press 0–3 frames late (uniform late-press jitter, H)', () => {
    const jitter = jitterClear(TEST_B_2_PROFILE, createTestB2RouteDriver, 'route')
    expect(jitter.perturbationReal).toBe(true)
    expect(jitter.passes, JSON.stringify(jitter.runs)).toBe(true)
    expect(jitter.runs.map((run) => [run.delayF, run.won])).toEqual([[0, true], [1, true], [2, true], [3, true]])
    // Every press scheduled to fire late really fired: no perturbation was lost to a later press.
    for (const run of jitter.runs) {
      expect(run.delivered, `delay ${run.delayF}: delivered edges`).toBe(run.scheduled)
      if (run.delayF > 0) expect(run.scheduled).toBeGreaterThan(0)
    }
  })

  it('keeps a safe spot every ≤ 20 s on the guide’s proxy (H)', () => {
    const safe = safeSpotReport(TEST_B_2_PROFILE, createTestB2RouteDriver, 'route')
    expect(safe.applicable).toBe(true)
    expect(safe.passes, JSON.stringify([safe.longestSeconds])).toBe(true)
  })

  it('survives random input from the real flags and the last landing with no sampled soft-lock, solid overlap or crash (K)', () => {
    // The freeze probe reads static tiles only: this is sampled collision and freeze coverage, not a
    // proof of recovery from dynamic gates.
    const { entries, cols } = realEntries()
    expect(cols).toEqual([29, 56, 85, 117, 147, 178, 204])
    const visited = new Set<number>()
    const findings = fuzzLevel(LEVEL_ROWS, {
      runs: 32,
      entries,
      rulesFor: () => TEST_B_2_PROFILE.rules,
      watch: (sim) => {
        visited.add(Math.floor(sim.player.x / TILE))
      },
    })
    expect(findings, JSON.stringify(findings)).toEqual([])
    for (const col of [29, 56, 85, 117, 147, 178, 204]) expect(visited.has(col), `the seeds exercised col ${col}`).toBe(true)
  })

  it('leaves over a fifth of its life on the Echo its route needs longest (M)', () => {
    // The room's configured Echo life is 360; the same keys are played with shorter lives and the first
    // winning life is found by a coarse-to-fine sweep (step 10, then one by one inside the bracket).
    expect(LIFE).toBe(360)
    const map = parseLevel(TEST_B_2_PROFILE.rows)
    const inputs = testB2RouteInputs()
    const play = (echoLifeF: number) => {
      const sim = createSim(map, undefined, { ...TEST_B_2_PROFILE.rules, echoLifeF })
      for (const input of inputs) {
        stepSim(sim, input)
        if (sim.deaths > 0) return { won: false, deaths: sim.deaths, frames: sim.frames }
      }
      return { won: sim.goalReached, deaths: sim.deaths, frames: sim.frames }
    }
    expect(play(LIFE)).toEqual({ won: true, deaths: 0, frames: TEST_B_2_AUTOPILOT_FRAMES })
    let bracket = -1
    for (let life = 10; life <= LIFE; life += 10) {
      if (play(life).won) {
        bracket = life
        break
      }
    }
    expect(bracket, 'some life wins').toBeGreaterThan(0)
    let shortest = bracket
    for (let life = Math.max(1, bracket - 9); life <= bracket; life++) {
      if (play(life).won) {
        shortest = life
        break
      }
    }
    expect(shortest).toBe(281)
    expect(play(shortest - 1).won, 'one frame less and the route fails').toBe(false)
    expect(1 - shortest / LIFE).toBeGreaterThanOrEqual(ECHO_MARGIN_FLOOR)
    expect(shortest, 'inside the 20 % floor (288 f of 360)').toBeLessThanOrEqual(LIFE * (1 - ECHO_MARGIN_FLOOR))
  })

  it('leaves step 4’s gear-92 Echo 67 frames of life when Pip is clear of gate 107', () => {
    const map = parseLevel(TEST_B_2_PROFILE.rows)
    const inputs = testB2RouteInputs()
    const sim = createSim(map, undefined, TEST_B_2_PROFILE.rules)
    const door = sim.switches.doors.find((d) => d.x === 107 * TILE)!
    const gear92 = () => sim.field.echoes.find((echo) => echo.x / TILE > 91 && echo.x / TILE < 93)
    let placedFrame = -1
    let clearFrame = -1
    let lifeAtClear = -1
    for (let f = 0; f < inputs.length; f++) {
      const before = sim.field.echoes.length
      stepSim(sim, inputs[f]!)
      if (placedFrame < 0 && sim.field.echoes.length > before && gear92() !== undefined) placedFrame = f + 1
      // Fully clear of gate 107: Pip's left edge is past the gate column's right edge (col 108).
      if (clearFrame < 0 && placedFrame >= 0 && sim.player.x > door.x + door.w) {
        clearFrame = f + 1
        lifeAtClear = gear92()?.life ?? -1
      }
    }
    expect(placedFrame).toBe(1192)
    expect(clearFrame).toBe(1484)
    expect(lifeAtClear).toBe(67)
  })

  it('carries the room’s medal table: the designer run and the fast line each win and earn the author medal', () => {
    const designer = runTestB2Route()
    const fast = runTestB2FastRoute()
    expect(designer.won).toBe(true)
    expect(fast.won).toBe(true)
    expect(medalFor(designer.frames, TEST_B_2_MEDAL_TIMES)).toBe('author')
    expect(medalFor(fast.frames, TEST_B_2_MEDAL_TIMES)).toBe('author')
    expect(TEST_B_2_MEDAL_TIMES.gold).toBeGreaterThanOrEqual(TEST_B_2_AUTOPILOT_FRAMES)
    expect(TEST_B_2_MEDAL_TIMES.author).toBeGreaterThanOrEqual(fast.frames)
  })
})
