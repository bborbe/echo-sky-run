/**
 * The level toolkit, applied to B-4 "The Thirteenth Hour" as the live test room `test-b-4`. Same checks
 * as every level, driven by the room's own designer route (`test-b-4.route.ts`), because the general
 * rightward autopilot cannot ride its belts, warp back to a ghost or time its blades.
 *
 *   A. the route clears the room with no deaths (the autopilot run inside `make test`)
 *   C. the no-Echo proof is B-4's own slow searches — not repeated here: `test-b-4-no-echo-step-
 *      {2,3,4,5}.slow.test.ts` (one per step, zero clears, also with all blades removed), the controls in
 *      `test-b-4-no-echo.slow.test.ts` and the Echo/warp window sweep in `test-b-4-windows.slow.test.ts`.
 *   D. every respawn gap is ≤ 45 s on the guide's estimated walking-time base, a respawn returns control
 *      within 18 frames, and the route is 30 to 90 s on that base
 *   E. no jump on either route lands outside the view it was made from, with the room's own camera
 *      looks, and every long fall shows five tiles below the landing; a planted off-screen landing is
 *      flagged (positive control). The walk-off drops (footing lost without a jump press) are checked
 *      apart: 12 on the designer route, 16 on the fast line, two unseen falls each, none on a hazard
 *   H. the designer route clears with every jump press up to 3 frames late (uniform late-press jitter),
 *      with a safe spot every ≤ 20 s on the guide's proxy
 *   K. random input from the real flags and the last landing finds no sampled soft-lock, solid overlap
 *      or crash
 *   M. the Echo timing: the route's four Echoes, the shortest life the route still clears with (192 f of
 *      240 — exactly at the 20 % floor, not above it; the step-4 Echo rides the belt 191 f to the warp and
 *      191 f fails with warp refused), and the warp-bound margins: step 4 leaves 49 f (20.4 %), step 5
 *      leaves 54 f. The step-4 warp holds from Echo x 1948.5 (clear of the blade's cutting circle) and
 *      fires at 1960.9 px: safe for all 180 blade beats and both sizes
 *
 * The designer route is the robust line: the paper's route with the dash jumps replaced by chains whose
 * presses sit in the middle of their windows (a jump press 0–3 frames late still lands). The fast line
 * (2196 f) is the paper's own no-pause route, kept as the expert line.
 */

import { describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { medalFor } from '../../game/medals.ts'
import { TILE } from '../../physics/constants.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { logicalViewWidth } from '../../render/camera.ts'
import { TOOLKIT_VIEWPORT, type Takeoff } from '../../toolkit/autopilot.ts'
import { blindJumps, unseenFalls } from '../../toolkit/blind-jump.ts'
import { checkpointReport } from '../../toolkit/checkpoints.ts'
import { fuzzLevel } from '../../toolkit/fuzz.ts'
import { jitterClear, safeSpotReport } from '../../toolkit/jitter.ts'
import { ECHO_MARGIN_FLOOR, echoTimingMargin } from '../../toolkit/level-check.ts'
import { profileMap } from '../../toolkit/level.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import { runWithDriver } from '../scripted-route.ts'
import { LEVEL_ROWS } from './test-b-4.level.ts'
import {
  createTestB4RouteDriver,
  dropLandsSafely,
  runTestB4FastRoute,
  runTestB4Route,
  TEST_B_4_PROFILE,
  testB4RouteInputs,
  testB4WalkOffDrops,
} from './test-b-4.route.ts'
import { TEST_B_4_SPEC } from './test-b-4.spec.ts'
import { TEST_B_4_AUTOPILOT_FRAMES, TEST_B_4_MEDAL_TIMES } from './test-b-4.times.ts'

const MAP = profileMap(TEST_B_4_PROFILE)
const VIEW_W = logicalViewWidth(TOOLKIT_VIEWPORT.width, TOOLKIT_VIEWPORT.height)
const LIFE = TEST_B_4_PROFILE.rules.echoLifeF ?? 240

/** Replay a route's inputs: the flags claimed, the Echoes placed and the warps (the gates are warped over). */
function trace(inputs: readonly SimInput[]): { checkpoints: number[]; placed: string[]; warps: string[] } {
  const sim = createSim(parseLevel(LEVEL_ROWS), undefined, TEST_B_4_PROFILE.rules)
  const checkpoints: number[] = []
  const placed: string[] = []
  const warps: string[] = []
  let prevEchoes = 0
  for (let f = 0; f < inputs.length; f++) {
    stepSim(sim, inputs[f]!)
    for (const cp of sim.checkpoints) {
      if (sim.respawn.x === cp.x && sim.respawn.y === cp.y && !checkpoints.includes(Math.round(cp.x / TILE))) {
        checkpoints.push(Math.round(cp.x / TILE))
      }
    }
    if (sim.warpFired) warps.push(`${f + 1}@${(sim.player.x / TILE).toFixed(1)}`)
    if (sim.field.echoes.length > prevEchoes) placed.push(`${f + 1}@${(sim.field.echoes.at(-1)!.x / TILE).toFixed(1)}`)
    prevEchoes = sim.field.echoes.length
  }
  return { checkpoints, placed, warps }
}

/** The real starting states for the fuzz: each flag claimed by playing the route, and the last landing. */
function realEntries(): { readonly entries: readonly (() => SimState)[]; readonly cols: readonly number[] } {
  const sim = createSim(parseLevel(LEVEL_ROWS), undefined, TEST_B_4_PROFILE.rules)
  const driver = createTestB4RouteDriver()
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
    if (landing === null && sim.player.grounded && !sim.player.onPlatform && sim.player.x >= 147 * TILE) {
      landing = cloneSim(sim)
    }
  }
  expect(landing, 'the route reaches the last landing').not.toBeNull()
  entries.push(() => cloneSim(landing!))
  cols.push(Math.floor(landing!.player.x / TILE))
  return { entries, cols }
}

describe('B-4 passes the level toolkit', () => {
  it('is a 156 × 24 map, as the spec declares', () => {
    expect(LEVEL_ROWS).toHaveLength(24)
    for (const row of LEVEL_ROWS) expect(row).toHaveLength(156)
    expect(TEST_B_4_SPEC.structure).toEqual({ cols: 156, rows: 24 })
  })

  it('is cleared by the designer route on the room’s own rows, with no deaths', () => {
    const run = runTestB4Route()
    expect([run.won, run.died, run.deaths, run.echoPlacementsX.length, run.echoesPlaced, run.frames]).toEqual([true, false, 0, 7, 4, TEST_B_4_AUTOPILOT_FRAMES])
  })

  it('claims its five flags in order, places its Echoes and warps at the stored frames', () => {
    const t = trace(testB4RouteInputs())
    expect(t.checkpoints).toEqual([43, 68, 85, 105, 134])
    expect(t.placed).toEqual(['710@73.6', '1138@91.5', '1585@110.6', '2140@139.6'])
    expect(t.warps).toEqual(['802@79.8', '1776@123.2', '2326@146.8'])
  })

  it('is cleared by the fast route on the room’s own rows too, with no deaths', () => {
    const run = runTestB4FastRoute()
    expect([run.won, run.died, run.deaths, run.echoPlacementsX.length, run.echoesPlaced]).toEqual([true, false, 0, 7, 4])
  })

  it('keeps both checks on both routes with the room’s camera looks (E), and reports the walk-off drops apart', () => {
    const careful = runTestB4Route()
    const fast = runTestB4FastRoute()
    // A visibility check over an empty list passes vacuously: both routes must have completed landings.
    for (const [name, run] of [['careful', careful], ['fast', fast]] as const) {
      const landed = run.takeoffs.filter((takeoff) => takeoff.landingFrame !== null)
      expect(landed.length, `${name}: completed jump landings`).toBeGreaterThan(0)
      expect(run.takeoffs.slice(0, -1).every((takeoff) => takeoff.landingFrame !== null), `${name}: every take-off but the bell’s landed`).toBe(true)
    }
    expect(blindJumps(careful.takeoffs, VIEW_W)).toEqual([])
    expect(unseenFalls(careful.takeoffs, 224, MAP.rows * TILE)).toEqual([])
    expect(blindJumps(fast.takeoffs, VIEW_W)).toEqual([])
    expect(unseenFalls(fast.takeoffs, 224, MAP.rows * TILE)).toEqual([])
    // Walk-off drops (footing lost without a jump press) are not jump take-offs: collected with the same
    // camera looks and checked apart, never mixed into the jump lists above.
    const carefulDrops = testB4WalkOffDrops(false)
    const fastDrops = testB4WalkOffDrops(true)
    expect(carefulDrops.length).toBe(12)
    expect(fastDrops.length).toBe(16)
    expect(unseenFalls(carefulDrops.map((drop) => drop.takeoff), 224, MAP.rows * TILE).map((fall) => fall.frame)).toEqual([352, 1304])
    expect(unseenFalls(fastDrops.map((drop) => drop.takeoff), 224, MAP.rows * TILE).map((fall) => fall.frame)).toEqual([405, 1274])
    expect(blindJumps(carefulDrops.map((drop) => drop.takeoff), VIEW_W)).toEqual([])
    expect(blindJumps(fastDrops.map((drop) => drop.takeoff), VIEW_W)).toEqual([])
    // None lands on a hazard: every drop lands on the room's own floor or a one-way board.
    for (const [name, drops] of [['careful', carefulDrops], ['fast', fastDrops]] as const) {
      for (const drop of drops) {
        expect(drop.takeoff.landingFrame, `${name}: drop at frame ${drop.takeoff.frame} landed`).not.toBeNull()
        expect(dropLandsSafely(drop), `${name}: drop at frame ${drop.takeoff.frame} lands on floor`).toBe(true)
      }
    }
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

  it('passes the checkpoint-gap check (D): six gaps 7.7–12.1 s est. ≤ 45 s and control within 18 f', () => {
    const report = checkpointReport(TEST_B_4_PROFILE, createTestB4RouteDriver)
    expect(report.applicable).toBe(true)
    expect(report.passes, JSON.stringify(report)).toBe(true)
    expect(report.gaps.map((gap) => [gap.fromCol, gap.toCol])).toEqual([
      [3, 43], [43, 68], [68, 85], [85, 105], [105, 134], [134, 151],
    ])
    const seconds = report.gaps.map((gap) => gap.seconds)
    expect(Math.min(...seconds)).toBeCloseTo(7.7, 1)
    expect(Math.max(...seconds)).toBeCloseTo(12.1, 1)
    for (const gap of report.gaps) expect(gap.seconds).toBeLessThanOrEqual(45)
    expect(report.respawnToControlFrames).toBeLessThanOrEqual(18)
  })

  it('takes 30 to 90 s on the guide own `est.` base, measured along its own way', () => {
    const report = checkpointReport(TEST_B_4_PROFILE, createTestB4RouteDriver)
    const estSeconds = report.gaps.reduce((sum, gap) => sum + gap.seconds, 0)
    expect(estSeconds).toBeGreaterThanOrEqual(30)
    expect(estSeconds).toBeLessThanOrEqual(90)
  })

  it('clears with every jump press 0–3 frames late (uniform late-press jitter, H)', () => {
    const jitter = jitterClear(TEST_B_4_PROFILE, createTestB4RouteDriver, 'route')
    expect(jitter.perturbationReal).toBe(true)
    expect(jitter.passes, JSON.stringify(jitter.runs)).toBe(true)
    expect(jitter.runs.map((run) => [run.delayF, run.won])).toEqual([[0, true], [1, true], [2, true], [3, true]])
    // The chain presses come 4–6 frames apart, so one press of the 18 is replaced by the next in the
    // delayed runs (17 delivered of 18 scheduled); every other one fires.
    for (const run of jitter.runs) {
      if (run.delayF > 0) {
        expect(run.scheduled).toBe(18)
        expect(run.delivered).toBeGreaterThanOrEqual(run.scheduled - 1)
      }
    }
  })

  it('keeps a safe spot every ≤ 20 s on the guide’s proxy (H)', () => {
    const safe = safeSpotReport(TEST_B_4_PROFILE, createTestB4RouteDriver, 'route')
    expect(safe.applicable).toBe(true)
    expect(safe.passes, JSON.stringify([safe.longestSeconds])).toBe(true)
  })

  it('survives random input from the real flags and the last landing with no sampled soft-lock, solid overlap or crash (K)', () => {
    // The freeze probe reads static tiles only: this is sampled collision and freeze coverage, not a
    // proof of recovery from the blades.
    const { entries, cols } = realEntries()
    expect(cols).toEqual([43, 68, 85, 105, 134, 147])
    const visited = new Set<number>()
    const findings = fuzzLevel(LEVEL_ROWS, {
      runs: 32,
      entries,
      rulesFor: () => TEST_B_4_PROFILE.rules,
      watch: (sim) => {
        visited.add(Math.floor(sim.player.x / TILE))
      },
    })
    expect(findings, JSON.stringify(findings)).toEqual([])
    for (const col of [43, 68, 85, 105, 134, 147]) expect(visited.has(col), `the seeds exercised col ${col}`).toBe(true)
  })

  it('reads its four Echoes, and the step-4 Echo leaves 49 f of 240 at the warp (check M)', () => {
    expect(LIFE).toBe(240)
    const placements = echoTimingMargin(parseLevel(TEST_B_4_PROFILE.rows), testB4RouteInputs(), true, TEST_B_4_PROFILE.rules)
    expect(placements.map((p) => `${p.placeFrame}@${(p.x / TILE).toFixed(1)}`)).toEqual(['710@73.6', '1138@91.5', '1585@110.6', '2140@139.6'])
    // echoTimingMargin ends a sequence at Pip's first landing; the warp-bound Echoes are read at their warps.
    const sim = createSim(parseLevel(TEST_B_4_PROFILE.rows), undefined, TEST_B_4_PROFILE.rules)
    const inputs = testB4RouteInputs()
    const warpFrames: number[] = []
    const placedFrames: number[] = []
    let prevEchoes = 0
    for (let f = 0; f < inputs.length; f++) {
      stepSim(sim, inputs[f]!)
      if (sim.warpFired) warpFrames.push(f + 1)
      if (sim.field.echoes.length > prevEchoes) placedFrames.push(f + 1)
      prevEchoes = sim.field.echoes.length
    }
    expect(warpFrames).toEqual([802, 1776, 2326])
    // Step 4: the Echo placed at f1585 rides the belt to the warp at f1776 — 191 f of its 240, 49 f left (20.4 %).
    expect(LIFE - (warpFrames[1]! - placedFrames[2]!)).toBe(49)
    expect((LIFE - (warpFrames[1]! - placedFrames[2]!)) / LIFE).toBeGreaterThan(ECHO_MARGIN_FLOOR)
    // Step 5: placed at f2140, warped at f2326 — 54 f left.
    expect(LIFE - (warpFrames[2]! - placedFrames[3]!)).toBe(54)
  })

  it('clears with a 192 f Echo life at the shortest, 20.0 % left — exactly at the 20 % floor (check M)', () => {
    // The step-4 Echo must live 191 f to the warp (240 − 49 = 191): a 191 f life fails with warp refused.
    // The floor wants 48 f left (192 f life), and the shortest life the route clears with is 192 f — the
    // floor met, not beaten; the Echo on its 240 f life leaves 49 f (20.4 %). The warp holds from Echo
    // x 1948.5 (clear of the blade's cutting circle) at 1960.9 px: safe for all 180 blade beats and both sizes.
    const play = (life: number) => {
      try {
        const r = runWithDriver(createTestB4RouteDriver(), { rows: LEVEL_ROWS, rules: { ...TEST_B_4_PROFILE.rules, echoLifeF: life } })
        return r.won
      } catch {
        return false
      }
    }
    expect(play(240)).toBe(true)
    expect(play(192)).toBe(true)
    expect(play(191)).toBe(false)
    // The floor wants 48 f left of 240; the shortest life that clears (192 f) leaves exactly 48 f.
    expect(LIFE - 192).toBeGreaterThanOrEqual(LIFE * ECHO_MARGIN_FLOOR)
    expect(192).toBe(LIFE * (1 - ECHO_MARGIN_FLOOR))
  })

  it('carries the room’s medal table: the designer run and the fast line each win and earn the author medal', () => {
    const designer = runTestB4Route()
    const fast = runTestB4FastRoute()
    expect(designer.won).toBe(true)
    expect(fast.won).toBe(true)
    expect(medalFor(designer.frames, TEST_B_4_MEDAL_TIMES)).toBe('author')
    expect(medalFor(fast.frames, TEST_B_4_MEDAL_TIMES)).toBe('author')
    expect(TEST_B_4_MEDAL_TIMES.gold).toBeGreaterThanOrEqual(TEST_B_4_AUTOPILOT_FRAMES)
    expect(TEST_B_4_MEDAL_TIMES.author).toBeGreaterThanOrEqual(fast.frames)
  })
})
