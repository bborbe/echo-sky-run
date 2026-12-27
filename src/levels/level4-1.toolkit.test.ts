/**
 * The level toolkit, applied to level 4-1 (Updraft). Same checks as every level, driven by the level's own careful
 * route (`level4-1.route.ts`), because the general autopilot cannot turn round or wait for a fan.
 *
 *   A. the route clears the *populated* level, with no deaths
 *   C. the pit has no way across, so the no-Echo sweep has nothing to launch over: the way goes up and back
 *   D. every respawn gap is ≤ 45 s, and a respawn returns control within 18 frames
 *   E. no jump on the critical path lands outside the view it was made from
 *   H. the critical path clears with every jump up to 3 frames late, with a safe spot every ≤ 20 s
 *   K. random input finds no soft-lock, no solid overlap and no crash
 *   M. at least a fifth of each Echo's life is left when its job is done
 *   O. the level has no ? block, so no mushroom is wasted
 *
 * What must not be possible without the wind, or without the fan, is searched on the same map in
 * `test/test-4-1.slow.test.ts`, with Nimbus too.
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
import { powerUpReport } from '../toolkit/powerup.ts'
import { FLAG, FLAG_COLS, GROUND, HALL_BANK, HANG, LEVEL_4_1_ROWS, LOOP, RIGHT_LEDGE, SHAFT_TOP } from './level4-1.level.ts'
import { createLevel41RouteDriver, LEVEL_4_1_FAST_ROUTE, LEVEL_4_1_PROFILE, level41RouteInputs, runLevel41FastRoute, runLevel41Route } from './level4-1.route.ts'
import { scriptedRouteInputs } from './scripted-route.ts'

const MAP = profileMap(LEVEL_4_1_PROFILE)
const IDLE = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

/** 960×540 is the smallest viewport an agent drives, so it is the worst case for a blind landing. */
const VIEW_W = logicalViewWidth(TOOLKIT_VIEWPORT.width, TOOLKIT_VIEWPORT.height)

describe('level 4-1 passes the level toolkit', () => {
  it('is cleared by the scripted route on the populated level, with no deaths', () => {
    const run = runLevel41Route()
    expect([run.won, run.died, run.deaths, run.echoesPlaced]).toEqual([true, false, 0, 7])
  })

  it('has one pit, and no floor behind it to jump to (C)', () => {
    expect(findPits(MAP).map((pit) => [pit.firstCol, pit.lastCol])).toEqual([[120, 125]])
    expect(echoBeats(MAP)).toEqual([])
    // Its far side is a wall up to the roof.
    for (let row = LOOP.ledge; row < MAP.rows; row++) expect(tileAt(MAP, LOOP.wind + 3, row)).toBe('#')
  })

  it('keeps every jump on the critical path inside the view it was made from, with room below a long fall (E)', () => {
    for (const run of [runLevel41Route(), runLevel41FastRoute()]) {
      expect(run.takeoffs.length).toBeGreaterThanOrEqual(11)
      expect(blindJumps(run.takeoffs, VIEW_W)).toEqual([])
      expect(unseenFalls(run.takeoffs, VIEW_H, MAP.rows * TILE)).toEqual([])
    }
    const planted: Takeoff = { frame: 0, x: 100, y: 176, viewLeft: 0, viewTop: 0, apexY: 176, landingFrame: 30, landingX: 500, landingY: 200 }
    expect(blindJumps([planted], VIEW_W)).toHaveLength(1)
  })

  it('is as large as its layout says, and both edges are closed', () => {
    expect([MAP.cols, MAP.rows]).toEqual([174, 40])
    for (let row = 0; row < MAP.rows; row++) {
      expect(tileAt(MAP, 0, row)).toBe('#')
      expect(tileAt(MAP, MAP.cols - 1, row)).toBe('#')
    }
  })

  it('claims its respawn points in order, so a death past one does not send Pip back to the start', () => {
    const sim = createSim(MAP, undefined, LEVEL_4_1_PROFILE.rules)
    const spawn = findTile(MAP, SPAWN)!
    expect(sim.checkpoints.map((cp) => cp.x / TILE)).toEqual(FLAG_COLS)
    for (const cp of sim.checkpoints) {
      sim.player.x = cp.x
      sim.player.y = cp.y + TILE - sim.player.h
      stepSim(sim, IDLE)
      expect(sim.respawn).toEqual({ x: cp.x, y: cp.y })
      expect(sim.respawn.x).not.toBe(spawn.x)
    }
    // Only the pit's flag grants Super: it is the first at or past the level's middle.
    expect(sim.superCheckpoint?.x).toBe(FLAG.pit * TILE)
  })

  it('passes the checkpoint-gap check (D): every respawn gap ≤ 45 s and control within 18 f', () => {
    const report = checkpointReport(LEVEL_4_1_PROFILE, createLevel41RouteDriver)
    expect(report.applicable).toBe(true)
    expect(report.passes, JSON.stringify(report)).toBe(true)
    expect(report.gaps.map((gap) => [gap.fromCol, gap.toCol])).toEqual([[3, 27], [27, 66], [66, 113], [113, 129], [129, 146], [146, 168]])
    for (const gap of report.gaps) expect(gap.seconds).toBeLessThanOrEqual(45)
    expect(report.respawnToControlFrames).toBeLessThanOrEqual(18)
  })

  it('takes 60 to 90 s on the guide own `est.` base, measured along its own way', () => {
    const report = checkpointReport(LEVEL_4_1_PROFILE, createLevel41RouteDriver)
    const estSeconds = report.gaps.reduce((sum, gap) => sum + gap.seconds, 0)
    expect(estSeconds).toBeGreaterThanOrEqual(60)
    expect(estSeconds).toBeLessThanOrEqual(90)
  })

  it('clears with every jump up to 3 frames late (H)', () => {
    const jitter = jitterClear(LEVEL_4_1_PROFILE, createLevel41RouteDriver, 'route')
    expect(jitter.passes, JSON.stringify(jitter.runs)).toBe(true)
    expect(jitter.perturbationReal).toBe(true)
  })

  it('keeps a safe spot every ≤ 20 s (H)', () => {
    const safe = safeSpotReport(LEVEL_4_1_PROFILE, createLevel41RouteDriver, 'route')
    expect(safe.applicable).toBe(true)
    expect(safe.passes, JSON.stringify([safe.longestSeconds])).toBe(true)
  })

  it('survives random input with no soft-lock, solid overlap or crash, on every floor of its way (K)', () => {
    const stood = new Set<number>()
    const findings = fuzzLevel(LEVEL_4_1_ROWS, {
      runs: 32,
      spots: [{ col: 45, row: 28 }, { col: 73, row: 35 }, { col: 80, row: HANG.bank.row - 1 }, { col: 98, row: 35 }, { col: 116, row: 22 }, { col: 157, row: 20 }, { col: 162, row: 9 }],
      rulesFor: () => LEVEL_4_1_PROFILE.rules,
      watch: ({ player: p }) => {
        if (p.grounded && !p.onPlatform) stood.add((p.y + p.h) / TILE)
      },
    })
    expect(findings, JSON.stringify(findings)).toEqual([])
    for (const row of [GROUND, RIGHT_LEDGE, HANG.lip.row, HANG.bank.row, HALL_BANK, LOOP.ledge, SHAFT_TOP]) expect(stood.has(row), `row ${row} of ${[...stood].join()}`).toBe(true)
  })

  it('leaves time on every Echo: a fifth of its life on the careful route, a quarter on the fast one (M)', () => {
    const careful = echoTimingMargin(MAP, level41RouteInputs(), true, LEVEL_4_1_PROFILE.rules)
    expect(careful).toHaveLength(7)
    for (const step of careful) expect(step.margin).toBeGreaterThanOrEqual(ECHO_MARGIN_FLOOR)
    const fast = echoTimingMargin(MAP, scriptedRouteInputs(LEVEL_4_1_FAST_ROUTE, LEVEL_4_1_ROWS, LEVEL_4_1_PROFILE.rules), true, LEVEL_4_1_PROFILE.rules)
    expect(fast).toHaveLength(6)
    // The 3-second rule: from leaving a needed Echo to the landing after it.
    for (const step of fast) expect(step.endFrame - step.placeFrame).toBeLessThanOrEqual(180)
  })

  it('has no ? block, so no mushroom is dead (O)', () => {
    expect(powerUpReport(MAP)).toEqual({ earned: [], marginal: [], dead: [] })
  })
})
