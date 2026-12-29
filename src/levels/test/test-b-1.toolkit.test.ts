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
 *   D. every respawn gap is ≤ 45 s, a respawn returns control within 18 frames, and the route is
 *      30 to 90 s on the guide's own `est.` base
 *   E. no jump on the critical path lands outside the view it was made from
 *   H. the critical path clears with every jump up to 3 frames late, with a safe spot every ≤ 20 s
 *   K. random input finds no soft-lock, no solid overlap and no crash
 *   M. the shortest Echo life the route still clears with leaves at least a fifth of 240 f
 *
 * Check M's route reading (`echoTimingMargin`) counts step 6's gear-171 Echo to the goal because it is
 * still holding its switch when it expires — its job is done at gate 178, long before. The shortest-life
 * measurement below is the reading that holds for a switch-holder, as on 5-4.
 */

import { describe, expect, it } from 'vitest'
import { ECHO_LIFE_F } from '../../echo/echo.ts'
import { createSim, stepSim } from '../../game/sim.ts'
import { TILE } from '../../physics/constants.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { logicalViewWidth } from '../../render/camera.ts'
import { TOOLKIT_VIEWPORT } from '../../toolkit/autopilot.ts'
import { blindJumps, unseenFalls } from '../../toolkit/blind-jump.ts'
import { checkpointReport } from '../../toolkit/checkpoints.ts'
import { fuzzLevel } from '../../toolkit/fuzz.ts'
import { jitterClear, safeSpotReport } from '../../toolkit/jitter.ts'
import { ECHO_MARGIN_FLOOR } from '../../toolkit/level-check.ts'
import { profileMap } from '../../toolkit/level.ts'
import { LEVEL_ROWS } from './test-b-1.level.ts'
import {
  createTestB1RouteDriver,
  runTestB1FastRoute,
  runTestB1Route,
  TEST_B_1_PROFILE,
  testB1RouteInputs,
} from './test-b-1.route.ts'
import { TEST_B_1_AUTOPILOT_FRAMES, TEST_B_1_MEDAL_TIMES } from './test-b-1.times.ts'

const MAP = profileMap(TEST_B_1_PROFILE)
const VIEW_W = logicalViewWidth(TOOLKIT_VIEWPORT.width, TOOLKIT_VIEWPORT.height)

describe('B-1 passes the level toolkit', () => {
  it('is cleared by the designer route on the populated room, with no deaths', () => {
    const run = runTestB1Route()
    expect([run.won, run.died, run.deaths, run.echoesPlaced, run.frames]).toEqual([true, false, 0, 10, TEST_B_1_AUTOPILOT_FRAMES])
  })

  it('is cleared by the fast route on the populated room too, with no deaths', () => {
    const run = runTestB1FastRoute()
    expect([run.won, run.died, run.deaths, run.echoesPlaced]).toEqual([true, false, 0, 10])
  })

  it('keeps every jump on the critical path inside the view it was made from (E)', () => {
    const run = runTestB1Route()
    expect(run.takeoffs.length).toBeGreaterThanOrEqual(16)
    expect(blindJumps(run.takeoffs, VIEW_W)).toEqual([])
    expect(unseenFalls(run.takeoffs, 224, MAP.rows * TILE)).toEqual([])
    // The fast line's jumps are in view too.
    expect(blindJumps(runTestB1FastRoute().takeoffs, VIEW_W)).toEqual([])
  })

  it('passes the checkpoint-gap check (D): every respawn gap ≤ 45 s and control within 18 f', () => {
    const report = checkpointReport(TEST_B_1_PROFILE, createTestB1RouteDriver)
    expect(report.applicable).toBe(true)
    expect(report.passes, JSON.stringify(report)).toBe(true)
    expect(report.gaps.map((gap) => [gap.fromCol, gap.toCol])).toEqual([
      [3, 28], [28, 50], [50, 75], [75, 102], [102, 128], [128, 161], [161, 200],
    ])
    for (const gap of report.gaps) expect(gap.seconds).toBeLessThanOrEqual(45)
    expect(report.respawnToControlFrames).toBeLessThanOrEqual(18)
  })

  it('takes 30 to 90 s on the guide own `est.` base, measured along its own way', () => {
    const report = checkpointReport(TEST_B_1_PROFILE, createTestB1RouteDriver)
    const estSeconds = report.gaps.reduce((sum, gap) => sum + gap.seconds, 0)
    expect(estSeconds).toBeGreaterThanOrEqual(30)
    expect(estSeconds).toBeLessThanOrEqual(90)
  })

  it('clears with every jump up to 3 frames late (H)', () => {
    const jitter = jitterClear(TEST_B_1_PROFILE, createTestB1RouteDriver, 'route')
    expect(jitter.perturbationReal).toBe(true)
    expect(jitter.passes, JSON.stringify(jitter.runs)).toBe(true)
    expect(jitter.runs.map((run) => [run.delayF, run.won])).toEqual([[0, true], [1, true], [2, true], [3, true]])
  })

  it('keeps a safe spot every ≤ 20 s (H)', () => {
    const safe = safeSpotReport(TEST_B_1_PROFILE, createTestB1RouteDriver, 'route')
    expect(safe.applicable).toBe(true)
    expect(safe.passes, JSON.stringify([safe.longestSeconds])).toBe(true)
  })

  it('survives random input with no soft-lock, solid overlap or crash, in every step (K)', () => {
    const findings = fuzzLevel(LEVEL_ROWS, {
      runs: 32,
      spots: [6, 40, 52, 77, 105, 130, 163].map((col) => ({ col, row: 13 })),
      rulesFor: () => TEST_B_1_PROFILE.rules,
    })
    expect(findings, JSON.stringify(findings)).toEqual([])
  })

  it('leaves over a fifth of its life on the Echo its route needs longest (M)', () => {
    // The same keys with a shorter Echo life: the shortest life the route still clears with is the
    // time its longest-needed Echo is needed (step 3's, which the belt carries from the lip to gear 90).
    const map = parseLevel(TEST_B_1_PROFILE.rows)
    const inputs = testB1RouteInputs()
    const play = (echoLifeF: number) => {
      const sim = createSim(map, undefined, { ...TEST_B_1_PROFILE.rules, echoLifeF })
      for (const input of inputs) stepSim(sim, input)
      return [sim.goalReached, sim.deaths, sim.frames]
    }
    const needed = 188
    expect(play(needed)).toEqual([true, 0, TEST_B_1_AUTOPILOT_FRAMES])
    expect(play(needed - 1)[0], 'one frame less and it fails').toBe(false)
    expect(1 - needed / ECHO_LIFE_F).toBeGreaterThanOrEqual(ECHO_MARGIN_FLOOR)
    expect(needed, 'inside the 20 % floor (192 f of 240)').toBeLessThanOrEqual(ECHO_LIFE_F * (1 - ECHO_MARGIN_FLOOR))
  })

  it('carries the room\'s medal table, the designer run inside gold and the fast line inside author', () => {
    expect(TEST_B_1_MEDAL_TIMES.gold).toBeGreaterThanOrEqual(TEST_B_1_AUTOPILOT_FRAMES)
    expect(TEST_B_1_MEDAL_TIMES.author).toBeGreaterThanOrEqual(runTestB1FastRoute().frames)
  })
})
