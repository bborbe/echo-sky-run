/**
 * The level toolkit, applied to level 1-1 (First Flight).
 *
 * First Flight goes out to the mill and comes back over the roofs, so its automatic clear is the
 * level's own scripted route (`level1-1.route.ts`) through the real `stepSim`. The route's take-offs
 * feed the blind-jump and long-fall checks, so no required landing is off screen at take-off. The
 * pit and the windmill leap proofs live beside the level in `level1-1.test.ts`, where the same real
 * step sweeps every launch and every wheel timing.
 *
 * The browser playthrough is the required check that cannot run in vitest — it lives in
 * `scripts/e2e.mjs` and `make test` runs it beside this file.
 */

import { describe, expect, it } from 'vitest'
import { SPRINT_MAX, TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { LEVEL_1_1_ROWS, PIT } from './level1-1.level.ts'
import { createLevel11RouteDriver, LEVEL_1_1_PROFILE, level11RouteInputs, runLevel11Route } from './level1-1.route.ts'
import { blindJumps, unseenFalls } from '../toolkit/blind-jump.ts'
import { checkpointReport, respawnToControlFrames } from '../toolkit/checkpoints.ts'
import { jitterClear, safeSpotReport } from '../toolkit/jitter.ts'
import { sweepNoEcho } from '../toolkit/no-echo.ts'
import { encounterList, firstLethalBeforeSafe } from '../toolkit/encounters.ts'
import { fuzzLevel } from '../toolkit/fuzz.ts'
import { echoBeats } from '../toolkit/level.ts'
import { findPits } from '../toolkit/level.ts'
import { ECHO_MARGIN_FLOOR, echoTimingMargin } from '../toolkit/level-check.ts'
import { logicalViewWidth, VIEW_H } from '../render/camera.ts'
import { TOOLKIT_VIEWPORT, type Takeoff } from '../toolkit/autopilot.ts'

const MAP = parseLevel(LEVEL_1_1_ROWS)

/** 960×540 is the smallest viewport an agent drives, so it is the worst case for a blind landing. */
const VIEW_W = logicalViewWidth(TOOLKIT_VIEWPORT.width, TOOLKIT_VIEWPORT.height)

describe('level 1-1 passes the level toolkit', () => {
  it('is cleared by the scripted route on the populated level, with no deaths', () => {
    const run = runLevel11Route()

    expect(run.won).toBe(true)
    expect(run.died).toBe(false)
    expect(run.deaths).toBe(0)
    expect(run.echoesPlaced).toBe(3)
  })

  it('has one pit, and its width is the toolkit pits list', () => {
    const pits = findPits(MAP)
    expect(pits).toHaveLength(1)
    expect(pits[0].firstCol).toBe(PIT.fromCol)
    expect(pits[0].lastCol).toBe(PIT.toCol)
    // The pit is narrower than a flat sprint jump, so the generic width rule does not call it an
    // Echo beat. A full-meter sprint jump can cross it as an accepted expert shortcut; a player
    // who does not sprint needs the Echo here (`level1-1.no-sprint.test.ts`).
    expect(echoBeats(MAP)).toEqual([])
  })

  it('keeps every jump on the critical path inside the view it was made from', () => {
    const run = runLevel11Route()
    expect(run.takeoffs.length).toBeGreaterThan(2)

    expect(blindJumps(run.takeoffs, VIEW_W)).toEqual([])
  })

  it('has a blind-jump check that actually fires: a planted off-screen landing is flagged', () => {
    // A check that cannot fire is worse than no check. This known-positive control stays on 1-1.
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

  it('measures the view the renderer actually draws at 960x540', () => {
    // The blind-jump check is only as good as this number: a re-derived width would measure a
    // viewport the game does not draw.
    expect(VIEW_W).toBe(398)
  })

  it('passes the long-fall half of the blind-jump check (E): five tiles below every landing', () => {
    const run = runLevel11Route()
    expect(unseenFalls(run.takeoffs, VIEW_H, MAP.rows * TILE)).toEqual([])
  })

  it('puts the player back in control within 18 frames of a pit death', () => {
    expect(respawnToControlFrames(MAP, undefined, LEVEL_1_1_PROFILE.rules)).toBeLessThanOrEqual(18)
  })

  it('passes the checkpoint-gap check (D): every respawn gap ≤ 45 s and control within 18 f', () => {
    const report = checkpointReport(LEVEL_1_1_PROFILE, createLevel11RouteDriver)
    expect(report.applicable).toBe(true)
    expect(report.passes, JSON.stringify(report)).toBe(true)
    expect(report.gaps.length).toBe(4)
    for (const gap of report.gaps) expect(gap.seconds).toBeLessThanOrEqual(45)
    expect(report.respawnToControlFrames).toBeLessThanOrEqual(18)
  })

  // The jitter check holds sprint for every route, and 1-1's own route never sprints. At the route's real
  // speed a run that jumps 2 frames late meets a goomba on the way home and dies (0, 1 and 3 clear): the
  // script does not look at enemies. So this proves the jumps' tolerance at a sprint, not at a walk.
  it('clears at a sprint with every jump up to 3 frames late, and keeps a safe spot every ≤ 20 s (H)', () => {
    const jitter = jitterClear(LEVEL_1_1_PROFILE, createLevel11RouteDriver)
    expect(jitter.passes, JSON.stringify(jitter.runs)).toBe(true)
    expect(jitter.perturbationReal).toBe(true)

    const safe = safeSpotReport(LEVEL_1_1_PROFILE, createLevel11RouteDriver)
    expect(safe.applicable).toBe(true)
    expect(safe.passes, JSON.stringify(safe)).toBe(true)
    expect(safe.longestSeconds).toBeLessThanOrEqual(20)
  })

  it('only a full-meter sprint crosses the pit without the Echo', () => {
    const pit = { firstCol: PIT.fromCol, lastCol: PIT.toCol, widthPx: (PIT.toCol - PIT.fromCol + 1) * TILE }
    const sweep = sweepNoEcho(MAP, pit)
    expect(sweep.attempts).toBeGreaterThan(1000)
    // The accepted expert shortcut: every clear is a full-meter sprint launch (ground or stomp
    // bounce), and no walking or part-meter launch state clears.
    expect(sweep.clears.length).toBeGreaterThan(0)
    for (const clear of sweep.clears) {
      expect(Math.abs(clear.vx), JSON.stringify(clear)).toBe(SPRINT_MAX)
      expect(['ground', 'bounce'], JSON.stringify(clear)).toContain(clear.kind)
    }
    expect(sweep.clears.filter((clear) => Math.abs(clear.vx) < SPRINT_MAX)).toEqual([])
  })

  it('leaves time on every Echo of the route: at least a fifth of its life when its jump lands (M)', () => {
    const margins = echoTimingMargin(MAP, level11RouteInputs(), true, LEVEL_1_1_PROFILE.rules)
    expect(margins).toHaveLength(3)
    for (const echo of margins) expect(echo.margin, JSON.stringify(echo)).toBeGreaterThanOrEqual(ECHO_MARGIN_FLOOR)
  })

  it('survives random input with no soft-lock, solid overlap or crash (K)', () => {
    const findings = fuzzLevel(LEVEL_1_1_ROWS, { rulesFor: () => LEVEL_1_1_PROFILE.rules })
    expect(findings, JSON.stringify(findings)).toEqual([])
  })

  it('meets every mechanic safely before its first lethal use (L)', () => {
    const encounters = encounterList(MAP)
    expect(encounters.length).toBeGreaterThan(0)
    expect(firstLethalBeforeSafe(encounters)).toEqual([])
  })
})
