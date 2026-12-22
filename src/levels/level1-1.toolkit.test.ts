/**
 * The level toolkit, applied to level 1-1. Every later level runs the same four checks, so this file
 * is the template as much as it is 1-1's gate:
 *
 *   A. the autopilot clears the *populated* level, with no deaths
 *   B. no launch state crosses an Echo beat without the Echo
 *   D. every respawn gap is ≤ 45 s, and a respawn returns control within 18 frames
 *   E. no jump on the critical path lands outside the view it was made from, and a long fall shows
 *      five tiles below the landing
 *   H. the critical path clears with every jump up to 3 frames late, with a safe spot every ≤ 20 s
 *   K. random input finds no soft-lock, no solid overlap and no crash
 *   L. every mechanic is met safely before its first lethal use
 *
 * The browser playthrough is the required check that cannot run in vitest — it lives in
 * `scripts/e2e.mjs` and `make test` runs it beside this file.
 */

import { describe, expect, it } from 'vitest'
import { TILE } from '../physics/constants.ts'
import { LEVEL_1_1_ECHO_AT_X, LEVEL_1_1_GAP, LEVEL_1_1_ROWS, LEVEL_META } from './level1-1.level.ts'
import { profileRules } from './level-rules.ts'
import { runAutopilot, TOOLKIT_VIEWPORT, type Takeoff } from '../toolkit/autopilot.ts'
import { blindJumps, unseenFalls } from '../toolkit/blind-jump.ts'
import { checkpointReport } from '../toolkit/checkpoints.ts'
import { encounterList, firstLethalBeforeSafe } from '../toolkit/encounters.ts'
import { fuzzLevel } from '../toolkit/fuzz.ts'
import { jitterClear, safeSpotReport } from '../toolkit/jitter.ts'
import { echoBeats, profileMap, type LevelToolkitProfile } from '../toolkit/level.ts'
import { sweepNoEcho } from '../toolkit/no-echo.ts'
import { logicalViewWidth, VIEW_H } from '../render/camera.ts'

const LEVEL: LevelToolkitProfile = {
  id: '1-1',
  rows: LEVEL_1_1_ROWS,
  echoAtX: LEVEL_1_1_ECHO_AT_X,
  rules: profileRules(LEVEL_META),
}

const MAP = profileMap(LEVEL)

/** 960×540 is the smallest viewport an agent drives, so it is the worst case for a blind landing. */
const VIEW_W = logicalViewWidth(TOOLKIT_VIEWPORT.width, TOOLKIT_VIEWPORT.height)

describe('level 1-1 passes the level toolkit', () => {
  it('is cleared by the autopilot on the populated level, with no deaths', () => {
    const run = runAutopilot(LEVEL)

    expect(run.won).toBe(true)
    expect(run.died).toBe(false)
    expect(run.deaths).toBe(0)
    // The crossing the level is built around: exactly one Echo, placed mid-gap.
    expect(run.echoesPlaced).toBe(1)
  })

  it('has exactly one Echo beat, and it is the gap the level was built around', () => {
    const beats = echoBeats(MAP)

    expect(beats).toHaveLength(1)
    expect(beats[0].firstCol).toBe(LEVEL_1_1_GAP.firstCol)
    expect(beats[0].lastCol).toBe(LEVEL_1_1_GAP.lastCol)
  })

  it('cannot be crossed without the Echo, from any launch state', () => {
    const beats = echoBeats(MAP)
    expect(beats.length).toBeGreaterThan(0)

    for (const beat of beats) {
      const sweep = sweepNoEcho(MAP, beat)
      expect(sweep.attempts).toBeGreaterThan(1000)
      expect(sweep.clears).toEqual([])
    }
  })

  it('keeps every jump on the critical path inside the view it was made from', () => {
    const run = runAutopilot(LEVEL)
    expect(run.takeoffs.length).toBeGreaterThan(2)

    // The Echo gap is 208 px wide on a 398 px view, and the jump off the Echo carries Pip 231 px.
    // The camera's 64 px lead shows that landing at take-off, so in the view the player actually has
    // it is not a blind jump. Before the toolkit applied the lead it measured a no-lead view and
    // flagged this landing; that was a false positive, not a design target. The tutorial sign before
    // the gap still makes the beat readable.
    expect(blindJumps(run.takeoffs, VIEW_W)).toEqual([])
  })

  it('has a blind-jump check that actually fires: a planted off-screen landing is flagged', () => {
    // A check that cannot fire is worse than no check. This known-positive control stays on 1-1 now
    // that the Echo jump is no longer a false positive.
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

  it('passes the checkpoint-gap check (D): both respawn gaps ≤ 45 s and control within 18 f', () => {
    const report = checkpointReport(LEVEL)
    expect(report.applicable).toBe(true)
    expect(report.passes, JSON.stringify(report)).toBe(true)
    for (const gap of report.gaps) expect(gap.seconds).toBeLessThanOrEqual(45)
    expect(report.respawnToControlFrames).toBeLessThanOrEqual(18)
  })

  it('passes the long-fall half of the blind-jump check (E): five tiles below every landing', () => {
    const run = runAutopilot(LEVEL)
    expect(unseenFalls(run.takeoffs, VIEW_H, MAP.rows * TILE)).toEqual([])
  })

  it('clears with every jump up to 3 frames late, and keeps a safe spot every ≤ 20 s (H)', () => {
    const jitter = jitterClear(LEVEL)
    expect(jitter.passes, JSON.stringify(jitter.runs)).toBe(true)
    expect(jitter.perturbationReal).toBe(true)

    const safe = safeSpotReport(LEVEL)
    expect(safe.applicable).toBe(true)
    expect(safe.passes, JSON.stringify(safe)).toBe(true)
  })

  it('survives random input with no soft-lock, solid overlap or crash (K)', () => {
    const findings = fuzzLevel(LEVEL_1_1_ROWS, { rulesFor: () => profileRules(LEVEL_META) })
    expect(findings, JSON.stringify(findings)).toEqual([])
  })

  it('meets every mechanic safely before its first lethal use (L)', () => {
    const encounters = encounterList(MAP)
    expect(encounters.length).toBeGreaterThan(0)
    expect(firstLethalBeforeSafe(encounters)).toEqual([])
  })
})
