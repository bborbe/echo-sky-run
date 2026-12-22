/**
 * The level toolkit, applied to level 4-1. Same checks as 1-1's template, run on a level that
 * combines the momentum Echo with wind:
 *
 *   A. the autopilot clears the *populated* level, with no deaths
 *   B. no launch state crosses the chasm's Echo beat without the Echo
 *   D. every respawn gap is ≤ 45 s, and a respawn returns control within 18 frames
 *   E. no jump on the critical path lands outside the view it was made from, and a long fall shows
 *      five tiles below the landing
 *   H. the critical path clears with every jump up to 3 frames late, with a safe spot every ≤ 20 s
 *   K. random input finds no soft-lock, no solid overlap and no crash
 *   L. every mechanic is met safely before its first lethal use
 */

import { describe, expect, it } from 'vitest'
import { TILE } from '../physics/constants.ts'
import { LEVEL_4_1_GAP, LEVEL_ROWS } from './level4-1.level.ts'
import { LEVEL_4_1_PROFILE } from './level4-1.route.ts'
import { simRulesFor } from './sim-rules.ts'
import { runAutopilot, TOOLKIT_VIEWPORT, type Takeoff } from '../toolkit/autopilot.ts'
import { blindJumps, unseenFalls } from '../toolkit/blind-jump.ts'
import { checkpointReport } from '../toolkit/checkpoints.ts'
import { encounterList, firstLethalBeforeSafe } from '../toolkit/encounters.ts'
import { fuzzLevel } from '../toolkit/fuzz.ts'
import { jitterClear, safeSpotReport } from '../toolkit/jitter.ts'
import { echoBeats, profileMap } from '../toolkit/level.ts'
import { sweepNoEcho } from '../toolkit/no-echo.ts'
import { logicalViewWidth, VIEW_H } from '../render/camera.ts'

const MAP = profileMap(LEVEL_4_1_PROFILE)

/** 960×540 is the smallest viewport an agent drives, so it is the worst case for a blind landing. */
const VIEW_W = logicalViewWidth(TOOLKIT_VIEWPORT.width, TOOLKIT_VIEWPORT.height)

describe('level 4-1 passes the level toolkit', () => {
  it('is cleared by the autopilot on the populated level, with no deaths', () => {
    const run = runAutopilot(LEVEL_4_1_PROFILE)

    expect(run.won).toBe(true)
    expect(run.died).toBe(false)
    expect(run.deaths).toBe(0)
    expect(run.echoesPlaced).toBe(1)
  })

  it('has exactly one Echo beat, and it is the chasm the level was built around', () => {
    const beats = echoBeats(MAP)

    expect(beats).toHaveLength(1)
    expect(beats[0].firstCol).toBe(LEVEL_4_1_GAP.firstCol)
    expect(beats[0].lastCol).toBe(LEVEL_4_1_GAP.lastCol)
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
    const run = runAutopilot(LEVEL_4_1_PROFILE)
    expect(run.takeoffs.length).toBeGreaterThan(1)

    expect(blindJumps(run.takeoffs, VIEW_W)).toEqual([])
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

  it('measures the view the renderer actually draws at 960x540', () => {
    expect(VIEW_W).toBe(398)
  })

  it('passes the checkpoint-gap check (D): every respawn gap ≤ 45 s and control within 18 f', () => {
    const report = checkpointReport(LEVEL_4_1_PROFILE)
    expect(report.applicable).toBe(true)
    expect(report.passes, JSON.stringify(report)).toBe(true)
    for (const gap of report.gaps) expect(gap.seconds).toBeLessThanOrEqual(45)
    expect(report.respawnToControlFrames).toBeLessThanOrEqual(18)
  })

  it('passes the long-fall half of the blind-jump check (E): five tiles below every landing', () => {
    const run = runAutopilot(LEVEL_4_1_PROFILE)
    expect(unseenFalls(run.takeoffs, VIEW_H, MAP.rows * TILE)).toEqual([])
  })

  it('clears with every jump up to 3 frames late, and keeps a safe spot every ≤ 20 s (H)', () => {
    const jitter = jitterClear(LEVEL_4_1_PROFILE)
    expect(jitter.passes, JSON.stringify(jitter.runs)).toBe(true)
    expect(jitter.perturbationReal).toBe(true)

    const safe = safeSpotReport(LEVEL_4_1_PROFILE)
    expect(safe.applicable).toBe(true)
    expect(safe.passes, JSON.stringify(safe)).toBe(true)
  })

  it('survives random input with no soft-lock, solid overlap or crash (K)', () => {
    const findings = fuzzLevel(LEVEL_ROWS, { rulesFor: () => simRulesFor('4-1') })
    expect(findings, JSON.stringify(findings)).toEqual([])
  })

  it('meets every mechanic safely before its first lethal use (L)', () => {
    const encounters = encounterList(MAP)
    expect(encounters.length).toBeGreaterThan(0)
    expect(firstLethalBeforeSafe(encounters)).toEqual([])
  })
})
