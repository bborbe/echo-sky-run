/**
 * The level toolkit, applied to level 4-3 (Assembly Required). Same checks as every level, driven by the level's own careful
 * route (`level4-3.route.ts`), because the general autopilot cannot ride an Echo over a belt or wait for a saw.
 *
 *   A. the route clears the *populated* level, with no deaths
 *   C. the one bottomless pit, under step 7's belt, is crossed on foot as well: it is no Echo beat
 *   D. every respawn gap is ≤ 45 s, and a respawn returns control within 18 frames
 *   E. no jump on the critical path lands outside the view it was made from
 *   H. the critical path clears with every jump up to 3 frames late, with a safe spot every ≤ 20 s
 *   K. random input finds no soft-lock, no solid overlap and no crash
 *   M. at least a fifth of each Echo's life is left when its job is done
 *   O. the level has no ? block, so no mushroom is wasted
 *
 * What must not be possible is searched on the same map in `test/test-4-3.slow.test.ts`.
 */

import { describe, expect, it } from 'vitest'
import { ECHO_LIFE_F } from '../echo/echo.ts'
import { createSim, stepSim, type SimInput } from '../game/sim.ts'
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
import { powerUpReport } from '../toolkit/powerup.ts'
import { FLAG_COLS, LEVEL_4_3_ROWS } from './level4-3.level.ts'
import { createLevel43RouteDriver, LEVEL_4_3_FAST_ROUTE, LEVEL_4_3_PROFILE, level43RouteInputs, runLevel43FastRoute, runLevel43Route } from './level4-3.route.ts'
import { scriptedRouteInputs } from './scripted-route.ts'
import { BANK_A, CORRIDOR, DRAFT_BANK_ROW, EXIT_ROW, GROUND, HOLES_A, LEDGE, TROUGH_FLOOR } from './test/test-4-3.level.ts'

const MAP = profileMap(LEVEL_4_3_PROFILE)
const IDLE = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

/** 960×540 is the smallest viewport an agent drives, so it is the worst case for a blind landing. */
const VIEW_W = logicalViewWidth(TOOLKIT_VIEWPORT.width, TOOLKIT_VIEWPORT.height)

/** How long each Echo of a run was needed, in frames: from the key to the end of its job. */
const neededFor = (inputs: readonly SimInput[]): number[] =>
  echoTimingMargin(MAP, inputs, true, LEVEL_4_3_PROFILE.rules).map((step) => step.endFrame - step.placeFrame)

describe('level 4-3 passes the level toolkit', () => {
  it('is cleared by the scripted route on the populated level, with no deaths', () => {
    const run = runLevel43Route()
    expect([run.won, run.died, run.deaths, run.echoesPlaced]).toEqual([true, false, 0, 5])
  })

  it('has one bottomless pit, under the last belt, and no launch needs the Echo for its width (C)', () => {
    // Three tiles, with the belt's plate in the middle. What needs the Echo there is the wall behind it.
    expect(findPits(MAP)).toEqual([{ firstCol: HOLES_A[0], lastCol: HOLES_A[1], widthPx: 3 * TILE }])
    expect(echoBeats(MAP)).toEqual([])
  })

  it('keeps every jump on the critical path inside the view it was made from, with room below a long fall (E)', () => {
    for (const run of [runLevel43Route(), runLevel43FastRoute()]) {
      expect(run.takeoffs.length).toBeGreaterThanOrEqual(8)
      expect(blindJumps(run.takeoffs, VIEW_W)).toEqual([])
      expect(unseenFalls(run.takeoffs, VIEW_H, MAP.rows * TILE)).toEqual([])
    }
    const planted: Takeoff = { frame: 0, x: 100, y: 176, viewLeft: 0, viewTop: 0, apexY: 176, landingFrame: 30, landingX: 500, landingY: 200 }
    expect(blindJumps([planted], VIEW_W)).toHaveLength(1)
  })

  it('is as large as its layout says, and both edges are closed', () => {
    expect([MAP.cols, MAP.rows]).toEqual([155, 34])
    for (let row = 0; row < MAP.rows; row++) {
      expect(tileAt(MAP, 0, row)).toBe('#')
      expect(tileAt(MAP, MAP.cols - 1, row)).toBe('#')
    }
  })

  it('claims its respawn points in order, so a death past one does not send Pip back to the start', () => {
    const sim = createSim(MAP, undefined, LEVEL_4_3_PROFILE.rules)
    const spawn = findTile(MAP, SPAWN)!
    expect(sim.checkpoints.map((cp) => cp.x / TILE)).toEqual(FLAG_COLS)
    for (const cp of sim.checkpoints) {
      sim.player.x = cp.x
      sim.player.y = cp.y + TILE - sim.player.h
      stepSim(sim, IDLE)
      expect(sim.respawn).toEqual({ x: cp.x, y: cp.y })
      expect(sim.respawn.x).not.toBe(spawn.x)
    }
    // Only the slit's flag grants Super, and the slit is made for that: small he would fit through it.
    expect(sim.superCheckpoint?.x).toBe(102 * TILE)
  })

  it('passes the checkpoint-gap check (D): every respawn gap ≤ 45 s and control within 18 f', () => {
    const report = checkpointReport(LEVEL_4_3_PROFILE, createLevel43RouteDriver)
    expect(report.applicable).toBe(true)
    expect(report.passes, JSON.stringify(report)).toBe(true)
    expect(report.gaps.map((gap) => [gap.fromCol, gap.toCol])).toEqual([[3, 35], [35, 60], [60, 102], [102, 128], [128, 149]])
    for (const gap of report.gaps) expect(gap.seconds).toBeLessThanOrEqual(45)
    expect(report.respawnToControlFrames).toBeLessThanOrEqual(18)
  })

  // 35.8 s, shorter than 4-1's and 4-2's: the accepted layout is not stretched to reach a number. Two new players took 1:51 and 1:03.
  it('takes 30 to 90 s on the guide own `est.` base, measured along its own way', () => {
    const report = checkpointReport(LEVEL_4_3_PROFILE, createLevel43RouteDriver)
    const estSeconds = report.gaps.reduce((sum, gap) => sum + gap.seconds, 0)
    expect(estSeconds).toBeGreaterThanOrEqual(30)
    expect(estSeconds).toBeLessThanOrEqual(90)
  })

  it('clears with every jump up to 3 frames late (H)', () => {
    const jitter = jitterClear(LEVEL_4_3_PROFILE, createLevel43RouteDriver, 'route')
    expect(jitter.passes, JSON.stringify(jitter.runs)).toBe(true)
    expect(jitter.perturbationReal).toBe(true)
  })

  it('keeps a safe spot every ≤ 20 s (H)', () => {
    const safe = safeSpotReport(LEVEL_4_3_PROFILE, createLevel43RouteDriver, 'route')
    expect(safe.applicable).toBe(true)
    expect(safe.passes, JSON.stringify([safe.longestSeconds])).toBe(true)
  })

  it('survives random input with no soft-lock, solid overlap or crash, on every floor of its way (K)', () => {
    const stood = new Set<number>()
    const findings = fuzzLevel(LEVEL_4_3_ROWS, {
      runs: 32,
      spots: [{ col: 20, row: GROUND - 1 }, { col: 40, row: CORRIDOR - 1 }, { col: 66, row: GROUND - 1 }, { col: 77, row: LEDGE - 1 }, { col: 86, row: TROUGH_FLOOR - 1 }, { col: 96, row: DRAFT_BANK_ROW - 1 }, { col: 110, row: LEDGE - 1 }, { col: 114, row: EXIT_ROW - 1 }, { col: 142, row: BANK_A - 1 }],
      rulesFor: () => LEVEL_4_3_PROFILE.rules,
      watch: ({ player: p }) => {
        if (p.grounded && !p.onPlatform) stood.add((p.y + p.h) / TILE)
      },
    })
    expect(findings, JSON.stringify(findings)).toEqual([])
    for (const row of [GROUND, CORRIDOR, LEDGE, TROUGH_FLOOR, DRAFT_BANK_ROW, EXIT_ROW, BANK_A]) expect(stood.has(row), `row ${row} of ${[...stood].join()}`).toBe(true)
  })

  it('leaves over a fifth of its life on every Echo, on the careful route and on the fast one (M)', () => {
    const left = (frames: number): number => 1 - frames / ECHO_LIFE_F
    const careful = neededFor(level43RouteInputs())
    const fast = neededFor(scriptedRouteInputs(LEVEL_4_3_FAST_ROUTE, LEVEL_4_3_ROWS, LEVEL_4_3_PROFILE.rules))
    for (const frames of [...careful, ...fast]) expect(left(frames)).toBeGreaterThanOrEqual(ECHO_MARGIN_FLOOR)
    // The 3-second rule: from leaving a needed Echo to the end of its job.
    for (const frames of fast) expect(frames).toBeLessThanOrEqual(180)
  })

  it('has no ? block, so no mushroom is dead (O)', () => {
    expect(powerUpReport(MAP)).toEqual({ earned: [], marginal: [], dead: [] })
  })
})
