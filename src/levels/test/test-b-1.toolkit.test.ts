/**
 * The level toolkit, applied to B-1 "The Bell Stair" as the live test room `test-b-1`. Same checks as
 * every level, driven by the room's own designer route (`test-b-1.route.ts`), because the general
 * rightward autopilot cannot borrow its ghosts from a lamp room step by step.
 *
 *   A. the route clears the *populated* room, with no deaths (the autopilot run inside `make test`)
 *   C. the no-Echo proof is B-1's own slow searches — not repeated here: `test-b-1-no-echo-step-
 *      {1a,1b,3,4,6}.slow.test.ts` (one per step, zero clears), `test-b-1-chaser.slow.test.ts`
 *      (steps 2 and 5, closed by the Chaser on the populated map) and `test-b-1-never-stuck.slow.test.ts`
 *      (a witness from every standing place). Each of them carries the two-tile-gap control that proves
 *      the search fires.
 *   D. every respawn gap is ≤ 45 s on the guide's estimated walking-time base, a respawn returns control
 *      within 18 frames, and the route is 30 to 90 s on that base
 *   E. no jump on either route lands outside the view it was made from, with the room's own camera
 *      looks, and every long fall shows five tiles below the landing
 *   H. the critical path clears with every jump press up to 3 frames late (uniform late-press jitter),
 *      with a safe spot every ≤ 20 s on the guide's proxy
 *   K. random input from the real flags and the last landing finds no sampled soft-lock, solid overlap
 *      or crash
 *   M. the shortest Echo life the route still clears with leaves at least a fifth of 240 f, and step 6's
 *      gear-171 Echo leaves 170 f when Pip is clear of gate 178
 *
 * Check M's route reading (`echoTimingMargin`) counts step 6's gear-171 Echo to the goal because it is
 * still holding its switch when it expires — its job is done at gate 178, long before. The shortest-life
 * measurement and the direct gear-171 assertion below are the readings that hold for a switch-holder, as
 * on 5-4.
 */

import { describe, expect, it } from 'vitest'
import { ECHO_LIFE_F } from '../../echo/echo.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { medalFor } from '../../game/medals.ts'
import { PLAYER_W, TILE } from '../../physics/constants.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { logicalViewWidth } from '../../render/camera.ts'
import { TOOLKIT_VIEWPORT } from '../../toolkit/autopilot.ts'
import { blindJumps, unseenFalls } from '../../toolkit/blind-jump.ts'
import { checkpointReport } from '../../toolkit/checkpoints.ts'
import { fuzzLevel } from '../../toolkit/fuzz.ts'
import { jitterClear, safeSpotReport } from '../../toolkit/jitter.ts'
import { ECHO_MARGIN_FLOOR } from '../../toolkit/level-check.ts'
import { profileMap } from '../../toolkit/level.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import { LEVEL_ROWS } from './test-b-1.level.ts'
import {
  createTestB1RouteDriver,
  runTestB1FastRoute,
  runTestB1Route,
  TEST_B_1_PROFILE,
  testB1RouteInputs,
} from './test-b-1.route.ts'
import { TEST_B_1_SPEC } from './test-b-1.spec.ts'
import { TEST_B_1_AUTOPILOT_FRAMES, TEST_B_1_MEDAL_TIMES } from './test-b-1.times.ts'

const MAP = profileMap(TEST_B_1_PROFILE)
const VIEW_W = logicalViewWidth(TOOLKIT_VIEWPORT.width, TOOLKIT_VIEWPORT.height)
const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

interface Trace {
  readonly checkpoints: readonly number[]
  readonly crossings: readonly string[]
  readonly stompFrame: number
}

/** Replay a route's inputs and record the flags claimed, the gates crossed and step 1b's stomp frame. */
function trace(inputs: readonly SimInput[]): Trace {
  const sim = createSim(parseLevel(LEVEL_ROWS), undefined, TEST_B_1_PROFILE.rules)
  const eater = sim.enemies.enemies.find((e) => e.kind === 'dream-eater' && e.baseX > 34 * TILE && e.baseX < 41 * TILE)!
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
  const sim = createSim(parseLevel(LEVEL_ROWS), undefined, TEST_B_1_PROFILE.rules)
  const driver = createTestB1RouteDriver()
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
    if (landing === null && sim.player.grounded && !sim.player.onPlatform && sim.player.x >= 195 * TILE && sim.player.x < 197 * TILE) {
      landing = cloneSim(sim)
    }
  }
  expect(landing, 'the route reaches the last landing').not.toBeNull()
  const open = landing!
  entries.push(() => cloneSim(open))
  cols.push(Math.floor(open.player.x / TILE))
  // The same landing with the bell gate shut: wait for the plate Echo to expire and the lamps to come home.
  const shut = cloneSim(open)
  for (let f = 0; f < 200; f++) stepSim(shut, IDLE)
  entries.push(() => cloneSim(shut))
  cols.push(Math.floor(shut.player.x / TILE))
  return { entries, cols }
}

describe('B-1 passes the level toolkit', () => {
  it('is a 203 × 26 map, as the spec declares', () => {
    expect(LEVEL_ROWS).toHaveLength(26)
    for (const row of LEVEL_ROWS) expect(row).toHaveLength(203)
    expect(TEST_B_1_SPEC.structure).toEqual({ cols: 203, rows: 26 })
  })

  it('is cleared by the designer route on the populated room, with no deaths', () => {
    const run = runTestB1Route()
    expect([run.won, run.died, run.deaths, run.echoesPlaced, run.frames]).toEqual([true, false, 0, 10, TEST_B_1_AUTOPILOT_FRAMES])
  })

  it('claims its six flags in order, crosses its seven gates in order and stomps step 1b’s eater at frame 532', () => {
    const t = trace(testB1RouteInputs())
    expect(t.checkpoints).toEqual([28, 50, 75, 102, 128, 161])
    expect(t.crossings).toEqual(['23@160', '45@676', '88@1376', '123@1822', '157@2153', '178@2314', '197@2520'])
    expect(t.stompFrame).toBe(532)
  })

  it('is cleared by the fast route on the populated room too, with no deaths', () => {
    const run = runTestB1FastRoute()
    expect([run.won, run.died, run.deaths, run.echoesPlaced]).toEqual([true, false, 0, 10])
  })

  it('keeps both checks on both routes with the room’s camera looks (E)', () => {
    const careful = runTestB1Route()
    const fast = runTestB1FastRoute()
    expect(careful.takeoffs.length).toBeGreaterThanOrEqual(16)
    expect(blindJumps(careful.takeoffs, VIEW_W)).toEqual([])
    expect(unseenFalls(careful.takeoffs, 224, MAP.rows * TILE)).toEqual([])
    expect(blindJumps(fast.takeoffs, VIEW_W)).toEqual([])
    expect(unseenFalls(fast.takeoffs, 224, MAP.rows * TILE)).toEqual([])
  })

  it('passes the checkpoint-gap check (D): seven gaps 5.9–14.7 s est. ≤ 45 s and control within 18 f', () => {
    const report = checkpointReport(TEST_B_1_PROFILE, createTestB1RouteDriver)
    expect(report.applicable).toBe(true)
    expect(report.passes, JSON.stringify(report)).toBe(true)
    expect(report.gaps.map((gap) => [gap.fromCol, gap.toCol])).toEqual([
      [3, 28], [28, 50], [50, 75], [75, 102], [102, 128], [128, 161], [161, 200],
    ])
    const seconds = report.gaps.map((gap) => gap.seconds)
    expect(Math.min(...seconds)).toBeCloseTo(5.9, 1)
    expect(Math.max(...seconds)).toBeCloseTo(14.7, 1)
    for (const gap of report.gaps) expect(gap.seconds).toBeLessThanOrEqual(45)
    expect(report.respawnToControlFrames).toBeLessThanOrEqual(18)
  })

  it('takes 30 to 90 s on the guide own `est.` base, measured along its own way', () => {
    const report = checkpointReport(TEST_B_1_PROFILE, createTestB1RouteDriver)
    const estSeconds = report.gaps.reduce((sum, gap) => sum + gap.seconds, 0)
    expect(estSeconds).toBeGreaterThanOrEqual(30)
    expect(estSeconds).toBeLessThanOrEqual(90)
  })

  it('clears with every jump press 0–3 frames late (uniform late-press jitter, H)', () => {
    const jitter = jitterClear(TEST_B_1_PROFILE, createTestB1RouteDriver, 'route')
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
    const safe = safeSpotReport(TEST_B_1_PROFILE, createTestB1RouteDriver, 'route')
    expect(safe.applicable).toBe(true)
    expect(safe.passes, JSON.stringify([safe.longestSeconds])).toBe(true)
  })

  it('survives random input from the real flags and the last landing with no sampled soft-lock, solid overlap or crash (K)', () => {
    // The freeze probe reads static tiles only: this is sampled collision and freeze coverage, not a
    // proof of recovery from dynamic gates.
    const { entries, cols } = realEntries()
    expect(cols).toEqual([28, 50, 75, 102, 128, 161, 196, 196])
    const visited = new Set<number>()
    const findings = fuzzLevel(LEVEL_ROWS, {
      runs: 32,
      entries,
      rulesFor: () => TEST_B_1_PROFILE.rules,
      watch: (sim) => {
        visited.add(Math.floor(sim.player.x / TILE))
      },
    })
    expect(findings, JSON.stringify(findings)).toEqual([])
    for (const col of [28, 50, 75, 102, 128, 161, 196]) expect(visited.has(col), `the seeds exercised col ${col}`).toBe(true)
  })

  it('leaves over a fifth of its life on the Echo its route needs longest (M)', () => {
    // The same keys with a shorter Echo life: 188 f is the shortest life the route still clears with (it
    // was swept 1–240 f); at 187 f gate 88 shuts just before Pip enters the low corridor.
    const map = parseLevel(TEST_B_1_PROFILE.rows)
    const inputs = testB1RouteInputs()
    const play = (echoLifeF: number) => {
      const sim = createSim(map, undefined, { ...TEST_B_1_PROFILE.rules, echoLifeF })
      let shutBeforePass: number | null = null
      for (const input of inputs) {
        stepSim(sim, input)
        const gate88 = sim.switches.doors.find((d) => d.x === 88 * TILE)
        // Shut while Pip stands just left of the gate's column (cols 86-88): he never gets through.
        if (shutBeforePass === null && gate88 !== undefined && !gate88.open && sim.player.x > 86 * TILE && sim.player.x < 88 * TILE) shutBeforePass = sim.frames
      }
      return { won: sim.goalReached, deaths: sim.deaths, frames: sim.frames, shutBeforePass }
    }
    expect(play(188)).toEqual({ won: true, deaths: 0, frames: TEST_B_1_AUTOPILOT_FRAMES, shutBeforePass: null })
    const short = play(187)
    expect(short.won, 'one frame less and the route fails').toBe(false)
    expect(short.shutBeforePass, 'gate 88 is shut while Pip is still left of it').not.toBeNull()
    expect(1 - 188 / ECHO_LIFE_F).toBeGreaterThanOrEqual(ECHO_MARGIN_FLOOR)
    expect(188, 'inside the 20 % floor (192 f of 240)').toBeLessThanOrEqual(ECHO_LIFE_F * (1 - ECHO_MARGIN_FLOOR))
  })

  it('leaves step 6’s gear-171 Echo 170 frames when Pip is clear of gate 178', () => {
    const map = parseLevel(TEST_B_1_PROFILE.rows)
    const inputs = testB1RouteInputs()
    const sim = createSim(map, undefined, TEST_B_1_PROFILE.rules)
    let placedFrame = -1
    let clearFrame = -1
    for (let f = 0; f < inputs.length; f++) {
      const before = sim.field.echoes.length
      stepSim(sim, inputs[f]!)
      if (placedFrame < 0 && sim.field.echoes.length > before) {
        const echo = sim.field.echoes[sim.field.echoes.length - 1]!
        if (echo.x / TILE > 169 && echo.x / TILE < 172) placedFrame = f + 1
      }
      // Fully clear of gate 178: Pip's left edge is past the gate column's right edge (col 179).
      if (clearFrame < 0 && placedFrame >= 0 && sim.player.x > 179 * TILE) clearFrame = f + 1
    }
    expect(placedFrame).toBe(2257)
    expect(clearFrame).toBe(2327)
    expect(ECHO_LIFE_F - (clearFrame - placedFrame)).toBe(170)
  })

  it('carries the room’s medal table: the designer run and the fast line each win and earn the author medal', () => {
    const designer = runTestB1Route()
    const fast = runTestB1FastRoute()
    expect(designer.won).toBe(true)
    expect(fast.won).toBe(true)
    expect(medalFor(designer.frames, TEST_B_1_MEDAL_TIMES)).toBe('author')
    expect(medalFor(fast.frames, TEST_B_1_MEDAL_TIMES)).toBe('author')
    expect(TEST_B_1_MEDAL_TIMES.gold).toBeGreaterThanOrEqual(TEST_B_1_AUTOPILOT_FRAMES)
    expect(TEST_B_1_MEDAL_TIMES.author).toBeGreaterThanOrEqual(fast.frames)
  })
})
