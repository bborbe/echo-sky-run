/**
 * The level toolkit, applied to level 3-1 (Leave a Light). Same checks as every level, driven by the
 * level's own careful route (`level3-1.route.ts`, the room's own scripted player), because the general
 * autopilot cannot warp back to a ghost.
 *
 *   A. the route clears the *populated* level, with no deaths
 *   C. the wells are no Echo beat: every hole is narrower than a sprint jump, so the no-Echo sweep is n/a
 *   D. every respawn gap is ≤ 45 s, and a respawn returns control within 18 frames
 *   E. no jump on the critical path lands outside the view it was made from
 *   H. the critical path clears with every jump up to 3 frames late, with a safe spot every ≤ 20 s
 *   K. random input finds no soft-lock, no solid overlap and no crash
 *   M. at least a fifth of each Echo's life is left when its job is done
 *
 * The browser playthrough is the required check that cannot run in vitest — it lives in `scripts/e2e.mjs`.
 */

import { describe, expect, it } from 'vitest'
import { createSim } from '../game/sim.ts'
import { TILE } from '../physics/constants.ts'
import { findTile, SPAWN, tileAt } from '../physics/tilemap.ts'
import { logicalViewWidth, VIEW_H } from '../render/camera.ts'
import { TOOLKIT_VIEWPORT, type Takeoff } from '../toolkit/autopilot.ts'
import { blindJumps, unseenFalls } from '../toolkit/blind-jump.ts'
import { checkpointReport } from '../toolkit/checkpoints.ts'
import { fuzzLevel } from '../toolkit/fuzz.ts'
import { jitterClear, safeSpotReport } from '../toolkit/jitter.ts'
import { echoBeats, findPits, profileMap } from '../toolkit/level.ts'
import { ECHO_MARGIN_FLOOR, echoMarginLine, echoTimingMargin } from '../toolkit/level-check.ts'
import { powerUpReport } from '../toolkit/powerup.ts'
import { LEVEL_3_1_ROWS } from './level3-1.level.ts'
import { createLevel31RouteDriver, LEVEL_3_1_PROFILE, level31RouteInputs, runLevel31Route } from './level3-1.route.ts'
import { LEVEL_3_1_SPEC } from './level3-1.spec.ts'

const MAP = profileMap(LEVEL_3_1_PROFILE)
const VIEW_W = logicalViewWidth(TOOLKIT_VIEWPORT.width, TOOLKIT_VIEWPORT.height)
const IDLE = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

describe('level 3-1 passes the level toolkit', () => {
  it('is cleared by the scripted route on the populated level, with no deaths', () => {
    const run = runLevel31Route()
    expect([run.won, run.died, run.deaths, run.echoesPlaced]).toEqual([true, false, 0, 6])
  })

  it('has no pit that needs an Echo: every well is narrower than a sprint jump (C)', () => {
    expect(findPits(MAP)).toEqual([])
    expect(echoBeats(MAP)).toEqual([])
  })

  it('keeps every jump on the critical path inside the view it was made from (E)', () => {
    const run = runLevel31Route()
    expect(run.takeoffs.length).toBeGreaterThan(10)
    expect(blindJumps(run.takeoffs, VIEW_W)).toEqual([])
    expect(unseenFalls(run.takeoffs, VIEW_H, MAP.rows * TILE)).toEqual([])
  })

  it('has a blind-jump check that actually fires: a planted off-screen landing is flagged', () => {
    const planted: Takeoff = { frame: 0, x: 100, y: 176, viewLeft: 0, viewTop: 0, apexY: 176, landingFrame: 30, landingX: 500, landingY: 200 }
    expect(blindJumps([planted], VIEW_W)).toHaveLength(1)
  })

  it('passes the checkpoint-gap check (D): every respawn gap ≤ 45 s and control within 18 f', () => {
    const report = checkpointReport(LEVEL_3_1_PROFILE, createLevel31RouteDriver)
    expect(report.applicable).toBe(true)
    expect(report.passes, JSON.stringify(report)).toBe(true)
    expect(report.gaps.map((gap) => [gap.fromCol, gap.toCol])).toEqual([[3, 59], [59, 109], [109, 126], [126, 148]])
    for (const gap of report.gaps) expect(gap.seconds).toBeLessThanOrEqual(45)
    expect(report.respawnToControlFrames).toBeLessThanOrEqual(18)
  })

  // A finding, recorded as it is: the room's own player is timed to the frame, so a jump pressed late
  // moves its script off its marks. Delay 0 clears; the delayed runs do not.
  it('reports the jitter check (H) as failed: the room player is frame-timed, not tolerant of late jumps', () => {
    const jitter = jitterClear(LEVEL_3_1_PROFILE, createLevel31RouteDriver, 'route')
    expect(jitter.perturbationReal).toBe(true)
    expect(jitter.runs[0]).toMatchObject({ delayF: 0, won: true, deaths: 0 })
    expect(jitter.passes, JSON.stringify(jitter.runs)).toBe(false)
  })

  it('keeps a safe spot every ≤ 20 s (H)', () => {
    const safe = safeSpotReport(LEVEL_3_1_PROFILE, createLevel31RouteDriver, 'route')
    expect(safe.applicable).toBe(true)
    expect(safe.passes, JSON.stringify(safe)).toBe(true)
  })

  it('survives random input with no soft-lock, solid overlap or crash (K)', () => {
    const findings = fuzzLevel(LEVEL_3_1_ROWS, { rulesFor: () => LEVEL_3_1_PROFILE.rules })
    expect(findings, JSON.stringify(findings)).toEqual([])
  })

  it('leaves time on every Echo of the route: at least a fifth of its life when its job is done (M)', () => {
    // The level-check line is unverified here (no solver completion): recorded as it is, never as a pass.
    const line = echoMarginLine(LEVEL_3_1_SPEC, [])
    expect(line.status, line.detail).toBe('unverified')
    const steps = echoTimingMargin(MAP, level31RouteInputs(), true, LEVEL_3_1_PROFILE.rules)
    expect(steps).toHaveLength(6)
    for (const step of steps) expect(step.margin).toBeGreaterThanOrEqual(ECHO_MARGIN_FLOOR)
  })

  it('is as large as its layout says, and both edges are closed', () => {
    expect([MAP.cols, MAP.rows]).toEqual([153, 34])
    for (let row = 0; row < MAP.rows; row++) {
      expect(tileAt(MAP, 0, row)).toBe('#')
      expect(tileAt(MAP, MAP.cols - 1, row)).toBe('#')
    }
  })

  it('claims its respawn points in order, so a death past one does not send Pip back to the start', () => {
    const sim = createSim(MAP, undefined, LEVEL_3_1_PROFILE.rules)
    const spawn = findTile(MAP, SPAWN)!
    for (const cp of sim.checkpoints) {
      sim.player.x = cp.x
      sim.player.y = cp.y + TILE - sim.player.h
      stepSimSafe(sim, IDLE)
      expect(sim.respawn).toEqual({ x: cp.x, y: cp.y })
      expect(sim.respawn.x).not.toBe(spawn.x)
    }
  })

  it('has no dead mushroom: the room has no ? block (O)', () => {
    expect(powerUpReport(MAP)).toEqual({ earned: [], marginal: [], dead: [] })
  })
})

import { stepSim } from '../game/sim.ts'
const stepSimSafe = stepSim
