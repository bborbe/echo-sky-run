/**
 * The level toolkit, applied to level 5-1 (Borrowed Time). Same checks as every level, driven by the level's own
 * careful route (`level5-1.route.ts`, the room's own scripted player), because the general autopilot cannot borrow
 * its ghost from a lamp room by room, wait for a Royal Beetle or carry a turtle's shell.
 *
 *   A. the route clears the *populated* level, with no deaths
 *   C. the one pit is the declared 19-tile Echo beat, and no launch clears it without the Echo
 *   D. every respawn gap is ≤ 45 s, a respawn returns control within 18 frames, and the level is 30 to 90 s on the
 *      guide's own `est.` base
 *   E. no jump on the critical path lands outside the view it was made from, and a long fall shows five tiles
 *      below the landing (the planted controls prove both halves fire)
 *   H. the critical path clears with every jump up to 3 frames late, with a safe spot every ≤ 20 s
 *   K. random input finds no soft-lock, no solid overlap and no crash
 *   M. at least a fifth of each Echo's life is left when its job is done, and the 3-second rule holds
 *   O. the level has no ? block, so no mushroom is wasted
 *
 * The coin route's last Echo (the switch-holder of the gallery's hatch) is not measured by M: the coin detour
 * adds 67 frames between leaving it and the goal, so 15 f of its 240 are left at the finish. It is a switch-holder
 * whose job is the hatch, open when Pip crosses it; the detour is optional and off the critical path. Its high
 * Echo bounce over the pit is likewise not checked by `unseenFalls`: the Relic Coin over the pit (row 8) can only
 * be reached from an Echo at 243 px or higher, and the view's top margin holds a take-off at 172 px with the bottom
 * at 348 px at best — the 352 px the check asks for cannot be shown from there. The goal route takes the low Echo
 * over the pit instead, and `unseenFalls` is asserted on it.
 *
 * What must not be possible is searched on the same map in `test/test-5-1-long.slow.test.ts`.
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
import { sweepNoEcho } from '../toolkit/no-echo.ts'
import { powerUpReport } from '../toolkit/powerup.ts'
import { FLAG_COLS, LEVEL_5_1_ROWS } from './level5-1.level.ts'
import { createLevel51RouteDriver, LEVEL_5_1_PROFILE, level51RouteInputs, runLevel51CoinRoute, runLevel51Route } from './level5-1.route.ts'

const MAP = profileMap(LEVEL_5_1_PROFILE)
const VIEW_W = logicalViewWidth(TOOLKIT_VIEWPORT.width, TOOLKIT_VIEWPORT.height)
const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

describe('level 5-1 passes the level toolkit', () => {
  it('is cleared by the scripted route on the populated level, with no deaths', () => {
    const run = runLevel51Route()
    expect([run.won, run.died, run.deaths, run.echoesPlaced]).toEqual([true, false, 0, 7])
  })

  it('takes all three Relic Coins in one run, with one ghost more', () => {
    const run = runLevel51CoinRoute()
    expect([run.won, run.deaths, run.echoesPlaced, run.coinsCollected]).toEqual([true, 0, 8, 3])
  })

  it('has one 19-tile pit, the declared Echo beat, and no launch clears it without the Echo (C)', () => {
    expect(findPits(MAP)).toEqual([{ firstCol: 57, lastCol: 75, widthPx: 304 }])
    const beats = echoBeats(MAP)
    expect(beats.map((pit) => [pit.firstCol, pit.lastCol])).toEqual([[57, 75]])
    const sweep = sweepNoEcho(MAP, beats[0]!)
    expect(sweep.attempts).toBeGreaterThan(100)
    expect(sweep.clears).toEqual([])
  })

  it('keeps every jump on the critical path inside the view it was made from, with room below a long fall (E)', () => {
    const run = runLevel51Route()
    expect(run.takeoffs.length).toBeGreaterThanOrEqual(8)
    expect(blindJumps(run.takeoffs, VIEW_W)).toEqual([])
    expect(unseenFalls(run.takeoffs, VIEW_H, MAP.rows * TILE)).toEqual([])
    // The coin route's jumps are in view too; its high Echo bounce is the optional detour off the critical path.
    expect(blindJumps(runLevel51CoinRoute().takeoffs, VIEW_W)).toEqual([])

    const plantedBlind: Takeoff = { frame: 0, x: 100, y: 176, viewLeft: 0, viewTop: 0, apexY: 176, landingFrame: 30, landingX: 500, landingY: 200 }
    expect(blindJumps([plantedBlind], VIEW_W)).toHaveLength(1)
    const plantedFall: Takeoff = { frame: 0, x: 100, y: 100, viewLeft: 0, viewTop: 0, apexY: 100, landingFrame: 30, landingX: 200, landingY: 300 }
    expect(unseenFalls([plantedFall], VIEW_H, MAP.rows * TILE)).toHaveLength(1)
  })

  it('is as large as its layout says, and both edges are closed', () => {
    expect([MAP.cols, MAP.rows]).toEqual([216, 22])
    for (let row = 0; row < MAP.rows; row++) {
      expect(tileAt(MAP, 0, row)).toBe('#')
      expect(tileAt(MAP, MAP.cols - 1, row)).toBe('#')
    }
  })

  it('claims its respawn points in order, so a death past one does not send Pip back to the start', () => {
    const sim = createSim(MAP, undefined, LEVEL_5_1_PROFILE.rules)
    const spawn = findTile(MAP, SPAWN)!
    expect(sim.checkpoints.map((cp) => cp.x / TILE)).toEqual(FLAG_COLS)
    for (const cp of sim.checkpoints) {
      sim.player.x = cp.x
      sim.player.y = cp.y + TILE - sim.player.h
      stepSim(sim, IDLE)
      expect(sim.respawn).toEqual({ x: cp.x, y: cp.y })
      expect(sim.respawn.x).not.toBe(spawn.x)
    }
    // Only the third flag, after "Make it big", makes him Super: room 5's two jumps and the shell need the big Pip.
    expect(sim.superCheckpoint?.x).toBe(FLAG_COLS[3]! * TILE)
  })

  it('passes the checkpoint-gap check (D): every respawn gap ≤ 45 s and control within 18 f', () => {
    const report = checkpointReport(LEVEL_5_1_PROFILE, createLevel51RouteDriver)
    expect(report.applicable).toBe(true)
    expect(report.passes, JSON.stringify(report)).toBe(true)
    expect(report.gaps.map((gap) => [gap.fromCol, gap.toCol])).toEqual([
      [3, 31], [31, 80], [80, 106], [106, 129], [129, 149], [149, 183], [183, 212],
    ])
    for (const gap of report.gaps) expect(gap.seconds).toBeLessThanOrEqual(45)
    expect(report.respawnToControlFrames).toBeLessThanOrEqual(18)
  })

  it('takes 30 to 90 s on the guide own `est.` base, measured along its own way', () => {
    const report = checkpointReport(LEVEL_5_1_PROFILE, createLevel51RouteDriver)
    const estSeconds = report.gaps.reduce((sum, gap) => sum + gap.seconds, 0)
    expect(estSeconds).toBeGreaterThanOrEqual(30)
    expect(estSeconds).toBeLessThanOrEqual(90)
  })

  it('clears with every jump up to 3 frames late (H)', () => {
    const jitter = jitterClear(LEVEL_5_1_PROFILE, createLevel51RouteDriver, 'route')
    expect(jitter.perturbationReal).toBe(true)
    expect(jitter.passes, JSON.stringify(jitter.runs)).toBe(true)
    expect(jitter.runs.map((run) => [run.delayF, run.won])).toEqual([[0, true], [1, true], [2, true], [3, true]])
  })

  it('keeps a safe spot every ≤ 20 s (H)', () => {
    const safe = safeSpotReport(LEVEL_5_1_PROFILE, createLevel51RouteDriver, 'route')
    expect(safe.applicable).toBe(true)
    expect(safe.passes, JSON.stringify([safe.longestSeconds])).toBe(true)
  })

  it('survives random input with no soft-lock, solid overlap or crash, in every room (K)', () => {
    const findings = fuzzLevel(LEVEL_5_1_ROWS, {
      runs: 32,
      spots: [5, 40, 84, 110, 132, 160, 190].map((col) => ({ col, row: 17 })),
      rulesFor: () => LEVEL_5_1_PROFILE.rules,
    })
    expect(findings, JSON.stringify(findings)).toEqual([])
  })

  it('leaves over a fifth of its life on every Echo of the critical path, within the 3-second rule (M)', () => {
    const steps = echoTimingMargin(MAP, level51RouteInputs(), true, LEVEL_5_1_PROFILE.rules)
    expect(steps).toHaveLength(7)
    for (const step of steps) {
      expect(1 - (step.endFrame - step.placeFrame) / ECHO_LIFE_F).toBeGreaterThanOrEqual(ECHO_MARGIN_FLOOR)
      expect(step.endFrame - step.placeFrame).toBeLessThanOrEqual(180)
    }
  })

  it('has no ? block, so no mushroom is dead (O)', () => {
    expect(powerUpReport(MAP)).toEqual({ earned: [], marginal: [], dead: [] })
  })
})
