/**
 * The level toolkit, applied to B-3 "The Clockmaker's Yard" as the live test room `test-b-3`. Same checks
 * as every level, driven by the room's own designer route (`test-b-3.route.ts`), because the general
 * rightward autopilot cannot ride its belts, time its saws or stomp its Dream-Eater.
 *
 *   A. the route clears the room with no deaths (the autopilot run inside `make test`)
 *   C. the no-Echo proof is B-3's own slow searches — not repeated here: `test-b-3-no-echo-step-
 *      {2,5,6}-*.slow.test.ts` (zero clears, on the blade-free rows), the controls in
 *      `test-b-3-no-echo.slow.test.ts`, and the fine search by hand in `test-b-3-no-echo-fine.ts`.
 *   D. every respawn gap is ≤ 45 s on the guide's estimated walking-time base, a respawn returns control
 *      within 18 frames, and the route is 30 to 90 s on that base
 *   E. no jump on either route lands outside the view it was made from, with the room's own camera
 *      looks, and every long fall shows five tiles below the landing; a planted off-screen landing is
 *      flagged (positive control). The walk-off drops (footing lost without a jump press) are checked
 *      apart: 6 on the designer route, 7 on the fast line, one unseen fall each (designer f739, fast
 *      f708 — the step-3 drop into the trough), none on a hazard
 *   H. the designer route clears with every jump press up to 3 frames late (uniform late-press jitter),
 *      with a safe spot every ≤ 20 s on the guide's proxy
 *   K. random input from the real flags and the last landing finds no sampled soft-lock, solid overlap
 *      or crash
 *   M. the Echo timing: the route's eight Echoes (the Echo Goggles, two at once, 6 s = 360 f each); every
 *      Echo's sequence leaves at least 20 % of its life at the end of its job — the tightest is step 3's
 *      still Echo (placed f712, gate 79 clear at f954: 242 f used, 118 f left = 32.8 %)
 *
 * The designer route is the paper's own pause-free route with the step-4 stomp beat chosen so a press
 * 0–3 frames late still lands (2120 f). The fast line (1761 f, 16.9 % shorter) skips the stomp wait.
 */

import { describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { medalFor } from '../../game/medals.ts'
import { echoPressesSwitch, ghostPresses, switchOf } from '../../game/switches.ts'
import { TILE } from '../../physics/constants.ts'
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
import { LEVEL_ROWS } from './test-b-3.level.ts'
import {
  createTestB3RouteDriver,
  dropLandsSafely,
  runTestB3FastRoute,
  runTestB3Route,
  TEST_B_3_PROFILE,
  testB3FastRouteInputs,
  testB3RouteInputs,
  testB3WalkOffDrops,
} from './test-b-3.route.ts'
import { TEST_B_3_SPEC } from './test-b-3.spec.ts'
import { TEST_B_3_AUTOPILOT_FRAMES, TEST_B_3_MEDAL_TIMES } from './test-b-3.times.ts'

const MAP = profileMap(TEST_B_3_PROFILE)
const VIEW_W = logicalViewWidth(TOOLKIT_VIEWPORT.width, TOOLKIT_VIEWPORT.height)
const LIFE = TEST_B_3_PROFILE.rules.echoLifeF ?? 360

/** Replay a route's inputs: the flags claimed, the Echoes placed (the Goggles' eviction hides a growth) and the frames. */
function trace(inputs: readonly SimInput[]): { checkpoints: number[]; placed: string[] } {
  const sim = createSim(parseLevel(LEVEL_ROWS), undefined, TEST_B_3_PROFILE.rules)
  const checkpoints: number[] = []
  const placed: string[] = []
  for (let f = 0; f < inputs.length; f++) {
    stepSim(sim, inputs[f]!)
    for (const cp of sim.checkpoints) {
      if (sim.respawn.x === cp.x && sim.respawn.y === cp.y && !checkpoints.includes(Math.round(cp.x / TILE))) {
        checkpoints.push(Math.round(cp.x / TILE))
      }
    }
    if (sim.echoPlacedThisStep) placed.push(`${f + 1}@${(sim.field.echoes.at(-1)!.x / TILE).toFixed(1)}`)
  }
  return { checkpoints, placed }
}

/**
 * Check M for a route: every Echo's job window — from its placement to the frame Pip clears the gate it
 * holds, or the frame Pip leaves its platform for the last time (the last ride ends at the bell).
 */
function echoMargins(inputs: readonly SimInput[]): { place: number; x: number; end: number; used: number; left: number; margin: number }[] {
  const sim: any = createSim(parseLevel(LEVEL_ROWS), undefined, TEST_B_3_PROFILE.rules)
  const echoes: { id: number; place: number; x0: number; switchAt: number; gateCol: number; goneAt: number; lastRide: number }[] = []
  const byEcho = new Map<any, number>()
  for (let f = 0; f < inputs.length; f++) {
    stepSim(sim, inputs[f]!)
    const frame = f + 1
    for (const e of sim.field.echoes) {
      if (!byEcho.has(e)) {
        byEcho.set(e, echoes.length)
        echoes.push({ id: echoes.length, place: frame, x0: e.x, switchAt: -1, gateCol: -1, goneAt: -1, lastRide: -1 })
      }
    }
    if (sim.player.onPlatform) {
      for (const e of sim.field.echoes) {
        if (Math.abs(e.y - (sim.player.y + sim.player.h)) < 1 && sim.player.x + 12 > e.x && sim.player.x < e.x + e.w) {
          const at = byEcho.get(e)
          if (at !== undefined) echoes[at]!.lastRide = frame
        }
      }
    }
    const live = new Set(sim.field.echoes)
    for (const [e, id] of byEcho) {
      const E = echoes[id]!
      if (live.has(e)) {
        if (E.switchAt < 0 && echoPressesSwitch(sim.switches, e)) {
          E.switchAt = frame
          for (const d of sim.switches.doors) {
            const sw = switchOf(sim.switches, d)
            if (sw !== null && ghostPresses(sw, e)) E.gateCol = Math.round(d.x / TILE)
          }
        }
      } else if (E.goneAt < 0) E.goneAt = frame
    }
  }
  return echoes.map((E) => {
    let clearFrame = -1
    if (E.gateCol >= 0 && E.switchAt >= 0) {
      const s2: any = createSim(parseLevel(LEVEL_ROWS), undefined, TEST_B_3_PROFILE.rules)
      for (let f = 0; f < inputs.length; f++) {
        stepSim(s2, inputs[f]!)
        if (f + 1 >= E.switchAt && s2.player.x >= (E.gateCol + 1) * TILE) {
          clearFrame = f + 1
          break
        }
      }
    }
    const end = Math.max(E.lastRide, clearFrame) > 0 ? Math.max(E.lastRide, clearFrame) : E.goneAt > 0 ? E.goneAt : inputs.length
    const used = end - E.place
    const left = LIFE - used
    return { place: E.place, x: E.x0, end, used, left, margin: left / LIFE }
  })
}

/** The real starting states for the fuzz: each flag claimed by playing the route, and the last landing. */
function realEntries(): { readonly entries: readonly (() => SimState)[]; readonly cols: readonly number[] } {
  const sim = createSim(parseLevel(LEVEL_ROWS), undefined, TEST_B_3_PROFILE.rules)
  const driver = createTestB3RouteDriver()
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
    if (sim.player.grounded && !sim.player.onPlatform) landing = cloneSim(sim)
  }
  expect(landing, 'the route reaches the last landing').not.toBeNull()
  entries.push(() => cloneSim(landing!))
  cols.push(Math.floor(landing!.player.x / TILE))
  return { entries, cols }
}

describe('B-3 passes the level toolkit', () => {
  it('is a 171 × 25 map, as the spec declares', () => {
    expect(LEVEL_ROWS).toHaveLength(25)
    for (const row of LEVEL_ROWS) expect(row).toHaveLength(171)
    expect(TEST_B_3_SPEC.structure).toEqual({ cols: 171, rows: 25 })
  })

  it('is cleared by the designer route on the room’s own rows, with no deaths', () => {
    const run = runTestB3Route()
    expect([run.won, run.died, run.deaths, run.echoPlacementsX.length, run.frames]).toEqual([true, false, 0, 8, TEST_B_3_AUTOPILOT_FRAMES])
  })

  it('claims its five flags in order and places its eight Echoes at the stored frames', () => {
    const t = trace(testB3RouteInputs())
    expect(t.checkpoints).toEqual([28, 55, 81, 107, 128])
    expect(t.placed).toEqual(['81@7.6', '451@36.0', '712@62.4', '821@65.0', '1502@91.0', '1721@116.4', '1839@111.6', '2040@134.3'])
  })

  it('is cleared by the fast route on the room’s own rows too, with no deaths', () => {
    const run = runTestB3FastRoute()
    expect([run.won, run.died, run.deaths, run.echoPlacementsX.length, run.frames]).toEqual([true, false, 0, 8, 1761])
  })

  it('keeps both checks on both routes with the room’s camera looks (E), and reports the walk-off drops apart', () => {
    const careful = runTestB3Route()
    const fast = runTestB3FastRoute()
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
    const carefulDrops = testB3WalkOffDrops(false)
    const fastDrops = testB3WalkOffDrops(true)
    expect(carefulDrops.length).toBe(6)
    expect(fastDrops.length).toBe(7)
    expect(unseenFalls(carefulDrops.map((drop) => drop.takeoff), 224, MAP.rows * TILE).map((fall) => fall.frame)).toEqual([739])
    expect(unseenFalls(fastDrops.map((drop) => drop.takeoff), 224, MAP.rows * TILE).map((fall) => fall.frame)).toEqual([708])
    expect(blindJumps(carefulDrops.map((drop) => drop.takeoff), VIEW_W)).toEqual([])
    expect(blindJumps(fastDrops.map((drop) => drop.takeoff), VIEW_W)).toEqual([])
    // None lands on a hazard: every drop lands on the room's own floor.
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

  it('passes the checkpoint-gap check (D): six gaps 7.6–12.2 s est. ≤ 45 s and control within 18 f', () => {
    const report = checkpointReport(TEST_B_3_PROFILE, createTestB3RouteDriver)
    expect(report.applicable).toBe(true)
    expect(report.passes, JSON.stringify(report)).toBe(true)
    expect(report.gaps.map((gap) => [gap.fromCol, gap.toCol])).toEqual([
      [2, 28], [28, 55], [55, 81], [81, 107], [107, 128], [128, 165],
    ])
    const seconds = report.gaps.map((gap) => gap.seconds)
    expect(Math.min(...seconds)).toBeCloseTo(7.6, 1)
    expect(Math.max(...seconds)).toBeCloseTo(12.2, 1)
    for (const gap of report.gaps) expect(gap.seconds).toBeLessThanOrEqual(45)
    expect(report.respawnToControlFrames).toBeLessThanOrEqual(18)
  })

  it('takes 30 to 90 s on the guide own `est.` base, measured along its own way', () => {
    const report = checkpointReport(TEST_B_3_PROFILE, createTestB3RouteDriver)
    const estSeconds = report.gaps.reduce((sum, gap) => sum + gap.seconds, 0)
    expect(estSeconds).toBeGreaterThanOrEqual(30)
    expect(estSeconds).toBeLessThanOrEqual(90)
  })

  it('clears with every jump press 0–3 frames late (uniform late-press jitter, H)', () => {
    const jitter = jitterClear(TEST_B_3_PROFILE, createTestB3RouteDriver, 'route')
    expect(jitter.perturbationReal).toBe(true)
    expect(jitter.passes, JSON.stringify(jitter.runs)).toBe(true)
    expect(jitter.runs.map((run) => [run.delayF, run.won])).toEqual([[0, true], [1, true], [2, true], [3, true]])
    // Every jump press is delivered in the delayed runs: the step-4 stomp beat is chosen so a press up to
    // 3 frames late still lands, so no press is replaced or lost.
    for (const run of jitter.runs) {
      if (run.delayF > 0) {
        expect(run.scheduled).toBe(18)
        expect(run.delivered).toBe(18)
      }
    }
  })

  it('keeps a safe spot every ≤ 20 s on the guide’s proxy (H)', () => {
    const safe = safeSpotReport(TEST_B_3_PROFILE, createTestB3RouteDriver, 'route')
    expect(safe.applicable).toBe(true)
    expect(safe.passes, JSON.stringify([safe.longestSeconds])).toBe(true)
  })

  it('survives random input from the real flags and the last landing with no sampled soft-lock, solid overlap or crash (K)', () => {
    // The freeze probe reads static tiles only: this is sampled collision and freeze coverage, not a
    // proof of recovery from the saws or the Dream-Eater.
    const { entries, cols } = realEntries()
    expect(cols).toEqual([28, 55, 81, 107, 128, 133])
    const visited = new Set<number>()
    const findings = fuzzLevel(LEVEL_ROWS, {
      runs: 32,
      entries,
      rulesFor: () => TEST_B_3_PROFILE.rules,
      watch: (sim) => {
        visited.add(Math.floor(sim.player.x / TILE))
      },
    })
    expect(findings, JSON.stringify(findings)).toEqual([])
    for (const col of [28, 55, 81, 107, 128, 133]) expect(visited.has(col), `the seeds exercised col ${col}`).toBe(true)
  })

  it('reads its eight Echoes (the Goggles, 360 f each), and every Echo leaves at least 20 % of its life (check M)', () => {
    expect(LIFE).toBe(360)
    const margins = echoMargins(testB3RouteInputs())
    expect(margins.map((m) => m.place)).toEqual([81, 451, 712, 821, 1502, 1721, 1839, 2040])
    // The tightest is step 3's still Echo (placed f712, gate 79 clear at f954): 242 f used, 118 f left.
    const tightest = margins.reduce((a, b) => (a.margin <= b.margin ? a : b))
    expect(tightest.place).toBe(712)
    expect(tightest.end).toBe(954)
    expect(tightest.left).toBe(118)
    expect(tightest.margin).toBeCloseTo(118 / 360, 6)
    for (const m of margins) expect(m.margin, `Echo placed f${m.place}: ${(m.margin * 100).toFixed(1)} % left`).toBeGreaterThanOrEqual(ECHO_MARGIN_FLOOR)
    // The fast line's Echoes too: the same eight, each at least 20 % left (tightest still step 3's, 32.8 %).
    const fastMargins = echoMargins(testB3FastRouteInputs())
    expect(fastMargins.map((m) => m.place)).toEqual([81, 427, 681, 790, 1146, 1364, 1482, 1681])
    for (const m of fastMargins) expect(m.margin, `fast: Echo placed f${m.place}: ${(m.margin * 100).toFixed(1)} % left`).toBeGreaterThanOrEqual(ECHO_MARGIN_FLOOR)
  })

  it('carries the room’s medal table: the designer run and the fast line each win and earn the author medal', () => {
    const designer = runTestB3Route()
    const fast = runTestB3FastRoute()
    expect(designer.won).toBe(true)
    expect(fast.won).toBe(true)
    expect(medalFor(designer.frames, TEST_B_3_MEDAL_TIMES)).toBe('author')
    expect(medalFor(fast.frames, TEST_B_3_MEDAL_TIMES)).toBe('author')
    expect(TEST_B_3_MEDAL_TIMES.gold).toBeGreaterThanOrEqual(TEST_B_3_AUTOPILOT_FRAMES)
    expect(TEST_B_3_MEDAL_TIMES.author).toBeGreaterThanOrEqual(fast.frames)
  })
})
