/**
 * The level toolkit, applied to level 3-2 (Closing Time). Same checks as every level, driven by the
 * level's own careful route (`level3-2.route.ts`, the room's own scripted player), because the general
 * autopilot cannot warp back to a ghost.
 *
 *   A. the route clears the *populated* level, with no deaths
 *   C. no launch clears the bottomless drop without the Echo
 *   D. every respawn gap is ≤ 45 s, and a respawn returns control within 18 frames
 *   E. no jump on the critical path lands outside the view it was made from
 *   H. the critical path clears with every jump up to 3 frames late, with a safe spot every ≤ 20 s
 *   K. random input finds no soft-lock, no solid overlap and no crash
 *   M. at least a fifth of each Echo's life is left when its job is done
 *
 * The browser playthrough is the required check that cannot run in vitest — it lives in `scripts/e2e.mjs`.
 */

import { describe, expect, it } from 'vitest'
import { createSim, stepSim } from '../game/sim.ts'
import { TILE } from '../physics/constants.ts'
import { findTile, SPAWN, tileAt } from '../physics/tilemap.ts'
import { logicalViewWidth, VIEW_H } from '../render/camera.ts'
import { TOOLKIT_VIEWPORT, type Takeoff } from '../toolkit/autopilot.ts'
import { blindJumps, unseenFalls } from '../toolkit/blind-jump.ts'
import { checkpointReport } from '../toolkit/checkpoints.ts'
import { fuzzLevel } from '../toolkit/fuzz.ts'
import { jitterClear, safeSpotReport } from '../toolkit/jitter.ts'
import { echoBeats, findPits, profileMap } from '../toolkit/level.ts'
import { ECHO_MARGIN_FLOOR, echoTimingMargin } from '../toolkit/level-check.ts'
import { ECHO_LIFE_F } from '../echo/echo.ts'
import { powerUpReport } from '../toolkit/powerup.ts'
import { LEVEL_3_2_ROWS } from './level3-2.level.ts'
import { createLevel32RouteDriver, LEVEL_3_2_PROFILE, level32RouteInputs, runLevel32Route } from './level3-2.route.ts'

const MAP = profileMap(LEVEL_3_2_PROFILE)
const VIEW_W = logicalViewWidth(TOOLKIT_VIEWPORT.width, TOOLKIT_VIEWPORT.height)
const IDLE = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

describe('level 3-2 passes the level toolkit', () => {
  it('is cleared by the scripted route on the populated level, with no deaths', () => {
    const run = runLevel32Route()
    expect([run.won, run.died, run.deaths, run.echoesPlaced]).toEqual([true, false, 0, 5])
  })

  it('has one pit, the bottomless drop, narrower than a sprint jump so no Echo beat (C)', () => {
    expect(findPits(MAP).map((pit) => [pit.firstCol, pit.lastCol])).toEqual([[116, 118]])
    expect(echoBeats(MAP)).toEqual([])
  })

  it('keeps every jump on the critical path inside the view it was made from (E)', () => {
    const run = runLevel32Route()
    expect(run.takeoffs.length).toBeGreaterThan(10)
    expect(blindJumps(run.takeoffs, VIEW_W)).toEqual([])
    expect(unseenFalls(run.takeoffs, VIEW_H, MAP.rows * TILE)).toEqual([])
  })

  it('has a blind-jump check that actually fires: a planted off-screen landing is flagged', () => {
    const planted: Takeoff = { frame: 0, x: 100, y: 176, viewLeft: 0, viewTop: 0, apexY: 176, landingFrame: 30, landingX: 500, landingY: 200 }
    expect(blindJumps([planted], VIEW_W)).toHaveLength(1)
  })

  it('passes the checkpoint-gap check (D): every respawn gap ≤ 45 s and control within 18 f', () => {
    const report = checkpointReport(LEVEL_3_2_PROFILE, createLevel32RouteDriver)
    expect(report.applicable).toBe(true)
    expect(report.passes, JSON.stringify(report)).toBe(true)
    expect(report.gaps.map((gap) => [gap.fromCol, gap.toCol])).toEqual([[3, 66], [66, 86], [86, 122], [122, 133]])
    for (const gap of report.gaps) expect(gap.seconds).toBeLessThanOrEqual(45)
    expect(report.respawnToControlFrames).toBeLessThanOrEqual(18)
  })

  it('clears with every jump up to 3 frames late (H)', () => {
    const jitter = jitterClear(LEVEL_3_2_PROFILE, createLevel32RouteDriver, 'route')
    expect(jitter.perturbationReal).toBe(true)
    expect(jitter.passes, JSON.stringify(jitter.runs)).toBe(true)
    expect(jitter.runs.map((run) => [run.delayF, run.won])).toEqual([[0, true], [1, true], [2, true], [3, true]])
  })

  it('keeps a safe spot every ≤ 20 s (H)', () => {
    const safe = safeSpotReport(LEVEL_3_2_PROFILE, createLevel32RouteDriver, 'route')
    expect(safe.applicable).toBe(true)
    expect(safe.passes, JSON.stringify(safe)).toBe(true)
  })

  it('survives random input with no soft-lock, solid overlap or crash (K)', () => {
    const findings = fuzzLevel(LEVEL_3_2_ROWS, { rulesFor: () => LEVEL_3_2_PROFILE.rules })
    expect(findings, JSON.stringify(findings)).toEqual([])
  })

  it('leaves at least a fifth of the Echo\'s life at every warp, and at the end of each step Echo\'s job (M)', () => {
    const inputs = level32RouteInputs()
    // A warp ghost's job ends at the warp, not at the hop that left it: read its life on the frame before
    // `warpFired`, while the ghost is still alive and about to be used up.
    const sim = createSim(MAP, undefined, LEVEL_3_2_PROFILE.rules)
    const atWarp: number[] = []
    let prevFired = false
    for (const input of inputs) {
      const lifeBefore = sim.field.echoes.at(-1)?.life ?? 0
      stepSim(sim, input)
      if (sim.warpFired && !prevFired) atWarp.push(lifeBefore / ECHO_LIFE_F)
      prevFired = sim.warpFired
    }
    expect(atWarp).toHaveLength(3)
    for (const left of atWarp) expect(left).toBeGreaterThanOrEqual(ECHO_MARGIN_FLOOR)
    // The two Echoes that are steps (the look's and the bat's bait) still have a fifth left when he lands.
    const steps = echoTimingMargin(MAP, inputs, true, LEVEL_3_2_PROFILE.rules)
    expect(steps).toHaveLength(5)
    for (const step of steps) expect(step.margin).toBeGreaterThanOrEqual(ECHO_MARGIN_FLOOR)
  })

  it('is as large as its layout says, and both edges are closed', () => {
    expect([MAP.cols, MAP.rows]).toEqual([137, 43])
    for (let row = 0; row < MAP.rows; row++) {
      expect(tileAt(MAP, 0, row)).toBe('#')
      expect(tileAt(MAP, MAP.cols - 1, row)).toBe('#')
    }
  })

  it('claims its respawn points in order, so a death past one does not send Pip back to the start', () => {
    const sim = createSim(MAP, undefined, LEVEL_3_2_PROFILE.rules)
    const spawn = findTile(MAP, SPAWN)!
    for (const cp of sim.checkpoints) {
      sim.player.x = cp.x
      sim.player.y = cp.y + TILE - sim.player.h
      stepSim(sim, IDLE)
      expect(sim.respawn).toEqual({ x: cp.x, y: cp.y })
      expect(sim.respawn.x).not.toBe(spawn.x)
    }
  })

  it('has no dead mushroom: the room has no ? block (O)', () => {
    expect(powerUpReport(MAP)).toEqual({ earned: [], marginal: [], dead: [] })
  })
})
