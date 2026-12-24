/**
 * The level toolkit, applied to level 5-2 (Minute Hand). Same checks as every level, driven by the level's own
 * careful route (`level5-2.route.ts`, the room's own scripted player), because the general autopilot cannot hold a
 * Royal Chaser on a plate, ride a slow ghost, ride two moving containers, hold a hanging plate, sink a lift under the
 * Chaser or throw its last ghost off the exit.
 *
 *   A. the route clears the *populated* level, with no deaths
 *   C. the four pits are the declared Echo beats, and no launch clears any of them without the Echo
 *   D. every respawn gap is ≤ 45 s, a respawn returns control within 18 frames, and the level is 30 to 90 s on the
 *      guide's own `est.` base
 *   E. no jump on the critical path lands outside the view it was made from, and a long fall shows five tiles
 *      below the landing (the planted controls prove both halves fire)
 *   H. the critical path clears with every jump up to 3 frames late, with a safe spot every ≤ 20 s
 *   K. random input finds no soft-lock, no solid overlap and no crash
 *   M. at least a fifth of each Echo's life is left when its job is done, and the 3-second rule holds
 *   O. the level has no ? block, so no mushroom is wasted
 *
 * The 1b ghost carries Pip to the post and he steps off its end (a jump off a moving ghost above a pit is a blind
 * take-off and a long fall with nothing to see below it); the far bank's ghost is left at the apex of the jump so its
 * work — the flag behind the gate — is done within three seconds. The careful route's beetle hop jumps only on a
 * frame whose stomp holds with the press up to three frames late.
 *
 * What must not be possible is searched on the same map in `test/test-5-2.slow.test.ts`.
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
import { FLAG_COLS, LEVEL_5_2_ROWS } from './level5-2.level.ts'
import { enterRoom } from './test/test-5-2-player.ts'
import { cloneSim } from '../toolkit/reachability.ts'
import { createLevel52RouteDriver, LEVEL_5_2_PROFILE, level52RouteInputs, runLevel52CoinRoute, runLevel52Route } from './level5-2.route.ts'

const MAP = profileMap(LEVEL_5_2_PROFILE)
const VIEW_W = logicalViewWidth(TOOLKIT_VIEWPORT.width, TOOLKIT_VIEWPORT.height)
const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

describe('level 5-2 passes the level toolkit', () => {
  it('is cleared by the scripted route on the populated level, with no deaths', () => {
    const run = runLevel52Route()
    expect([run.won, run.died, run.deaths, run.echoesPlaced]).toEqual([true, false, 0, 7])
  })

  it('takes all three Relic Coins in one run, with one ghost more', () => {
    const run = runLevel52CoinRoute()
    expect([run.won, run.deaths, run.echoesPlaced, run.coinsCollected]).toEqual([true, 0, 8, 3])
  })

  it('has four pits, the declared Echo beats, and no launch clears any of them without the Echo (C)', () => {
    expect(findPits(MAP)).toEqual([
      { firstCol: 42, lastCol: 55, widthPx: 224 },
      { firstCol: 91, lastCol: 116, widthPx: 416 },
      { firstCol: 194, lastCol: 209, widthPx: 256 },
      { firstCol: 233, lastCol: 246, widthPx: 224 },
    ])
    const beats = echoBeats(MAP)
    expect(beats.map((pit) => [pit.firstCol, pit.lastCol])).toEqual([[42, 55], [91, 116], [194, 209], [233, 246]])
    for (const beat of beats) {
      const sweep = sweepNoEcho(MAP, beat)
      expect(sweep.attempts, `pit ${beat.firstCol}`).toBeGreaterThan(100)
      expect(sweep.clears, `pit ${beat.firstCol}`).toEqual([])
    }
  }, 30_000)

  it('keeps every jump on the critical path inside the view it was made from, with room below a long fall (E)', () => {
    const run = runLevel52Route()
    expect(run.takeoffs.length).toBeGreaterThanOrEqual(8)
    expect(blindJumps(run.takeoffs, VIEW_W)).toEqual([])
    expect(unseenFalls(run.takeoffs, VIEW_H, MAP.rows * TILE)).toEqual([])
    // The coin route's jumps are in view and show their landings too.
    const coin = runLevel52CoinRoute()
    expect(blindJumps(coin.takeoffs, VIEW_W)).toEqual([])
    expect(unseenFalls(coin.takeoffs, VIEW_H, MAP.rows * TILE)).toEqual([])

    const plantedBlind: Takeoff = { frame: 0, x: 100, y: 176, viewLeft: 0, viewTop: 0, apexY: 176, landingFrame: 30, landingX: 500, landingY: 200 }
    expect(blindJumps([plantedBlind], VIEW_W)).toHaveLength(1)
    const plantedFall: Takeoff = { frame: 0, x: 100, y: 100, viewLeft: 0, viewTop: 0, apexY: 100, landingFrame: 30, landingX: 200, landingY: 300 }
    expect(unseenFalls([plantedFall], VIEW_H, MAP.rows * TILE)).toHaveLength(1)
  })

  it('is as large as its layout says, and both edges are closed', () => {
    expect([MAP.cols, MAP.rows]).toEqual([283, 31])
    for (let row = 0; row < MAP.rows; row++) {
      expect(tileAt(MAP, 0, row)).toBe('#')
      expect(tileAt(MAP, MAP.cols - 1, row)).toBe('#')
    }
  })

  it('claims its respawn points in order, so a death past one does not send Pip back to the start', () => {
    const sim = createSim(MAP, undefined, LEVEL_5_2_PROFILE.rules)
    const spawn = findTile(MAP, SPAWN)!
    expect(sim.checkpoints.map((cp) => cp.x / TILE)).toEqual(FLAG_COLS)
    for (const cp of sim.checkpoints) {
      sim.player.x = cp.x
      sim.player.y = cp.y + TILE - sim.player.h
      stepSim(sim, IDLE)
      expect(sim.respawn).toEqual({ x: cp.x, y: cp.y })
      expect(sim.respawn.x).not.toBe(spawn.x)
    }
    // Only the midpoint flag, 2b's start flag at col 143, makes him Super: 2b, step 3 and step 4 need the big Pip.
    expect(sim.superCheckpoint?.x).toBe(FLAG_COLS[3]! * TILE)
  })

  it('passes the checkpoint-gap check (D): every respawn gap ≤ 45 s and control within 18 f', () => {
    const report = checkpointReport(LEVEL_5_2_PROFILE, createLevel52RouteDriver)
    expect(report.applicable).toBe(true)
    expect(report.passes, JSON.stringify(report)).toBe(true)
    expect(report.gaps.map((gap) => [gap.fromCol, gap.toCol])).toEqual([
      [3, 31], [31, 82], [82, 119], [119, 143], [143, 181], [181, 215], [215, 261], [261, 276],
    ])
    for (const gap of report.gaps) expect(gap.seconds).toBeLessThanOrEqual(45)
    expect(report.respawnToControlFrames).toBeLessThanOrEqual(18)
  })

  it('takes 30 to 90 s on the guide own `est.` base, measured along its own way', () => {
    const report = checkpointReport(LEVEL_5_2_PROFILE, createLevel52RouteDriver)
    const estSeconds = report.gaps.reduce((sum, gap) => sum + gap.seconds, 0)
    expect(estSeconds).toBeGreaterThanOrEqual(30)
    expect(estSeconds).toBeLessThanOrEqual(90)
  })

  it('clears with every jump up to 3 frames late (H)', () => {
    const jitter = jitterClear(LEVEL_5_2_PROFILE, createLevel52RouteDriver, 'route')
    expect(jitter.perturbationReal).toBe(true)
    expect(jitter.passes, JSON.stringify(jitter.runs)).toBe(true)
    expect(jitter.runs.map((run) => [run.delayF, run.won])).toEqual([[0, true], [1, true], [2, true], [3, true]])
  })

  it('keeps a safe spot every ≤ 20 s (H)', () => {
    const safe = safeSpotReport(LEVEL_5_2_PROFILE, createLevel52RouteDriver, 'route')
    expect(safe.applicable).toBe(true)
    expect(safe.passes, JSON.stringify([safe.longestSeconds])).toBe(true)
  })

  it('survives random input with no soft-lock, solid overlap or crash, from every room’s real entry (K)', () => {
    // Each run starts from a room's real entry state, reached through the route's own play (`enterRoom`): its
    // flags claimed, its lamp, Echo supply and enemies as they stand, at the tier the route enters it with
    // (small in rooms 0..3, grown from 2b's start flag on). A fuzz spot placed by column inherits the last room's
    // Echo rule and supply (`fuzz.ts` `beginAt`), which is not the room's own state, so the spots are not used.
    const entries = [0, 1, 2, 3, 4, 5, 6, 7].flatMap((room) =>
      [false, true].map((grown) => () => cloneSim(enterRoom(room, grown))),
    )
    const findings = fuzzLevel(LEVEL_5_2_ROWS, {
      runs: 32,
      frames: 1200,
      entries,
      rulesFor: () => LEVEL_5_2_PROFILE.rules,
    })
    expect(findings, JSON.stringify(findings)).toEqual([])
  }, 30_000)

  it('leaves over a fifth of its life on every Echo of the critical path, within the 3-second rule (M)', () => {
    const steps = echoTimingMargin(MAP, level52RouteInputs(), true, LEVEL_5_2_PROFILE.rules)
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
