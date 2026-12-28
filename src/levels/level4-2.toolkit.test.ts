/**
 * The level toolkit, applied to level 4-2 (The Spillway). Same checks as every level, driven by the level's own careful
 * route (`level4-2.route.ts`), because the general autopilot cannot leave an Echo in the water or wait for an eel.
 *
 *   A. the route clears the *populated* level, with no deaths
 *   C. the level has no bottomless pit: whoever falls lands in water or on a floor
 *   D. every respawn gap is ≤ 45 s, and a respawn returns control within 18 frames
 *   E. no jump on the critical path lands outside the view it was made from
 *   H. the critical path clears with every jump up to 3 frames late, with a safe spot every ≤ 20 s
 *   K. random input finds no soft-lock, no solid overlap and no crash
 *   M. at least a fifth of each Echo's life is left when its job is done; for one on a switch, when he is through the gate
 *   O. the level has no ? block, so no mushroom is wasted
 *
 * What must not be possible is searched on the same map in `test/test-4-2.slow.test.ts`.
 */

import { describe, expect, it } from 'vitest'
import { ECHO_LIFE_F } from '../echo/echo.ts'
import { createSim, stepSim, type SimInput } from '../game/sim.ts'
import { SUPER_H, TILE } from '../physics/constants.ts'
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
import { DECK, FLAG, FLAG_COLS, GROUND, LEDGE, LEVEL_4_2_ROWS, LOFT, PIT_WATER, STREAM, WALK } from './level4-2.level.ts'
import { createLevel42RouteDriver, LEVEL_4_2_FAST_ROUTE, LEVEL_4_2_PROFILE, level42RouteInputs, runLevel42FastRoute, runLevel42Route } from './level4-2.route.ts'
import { scriptedRouteInputs } from './scripted-route.ts'

const MAP = profileMap(LEVEL_4_2_PROFILE)
const IDLE = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

/** 960×540 is the smallest viewport an agent drives, so it is the worst case for a blind landing. */
const VIEW_W = logicalViewWidth(TOOLKIT_VIEWPORT.width, TOOLKIT_VIEWPORT.height)

/**
 * How long each Echo of a run was needed, in frames. `echoTimingMargin` ends at his first landing, which for the two on
 * a switch is before they are even there: those are needed until he is out of the gate they hold.
 */
function neededFor(inputs: readonly SimInput[]): number[] {
  const sim = createSim(MAP, undefined, LEVEL_4_2_PROFILE.rules)
  const { doors } = sim.switches
  const through = doors.map(() => Infinity)
  inputs.forEach((input, f) => {
    stepSim(sim, input)
    doors.forEach((door, n) => {
      if (sim.player.x > door.x + door.w) through[n] = Math.min(through[n], f + 1)
    })
  })
  const steps = echoTimingMargin(MAP, inputs, true, LEVEL_4_2_PROFILE.rules)
  expect(steps.map((step) => step.heldSwitch)).toEqual([false, true, false, false, true])
  let gate = 0
  return steps.map((step) => (step.heldSwitch ? through[gate++] : step.endFrame) - step.placeFrame)
}

describe('level 4-2 passes the level toolkit', () => {
  it('is cleared by the scripted route on the populated level, with no deaths', () => {
    const run = runLevel42Route()
    expect([run.won, run.died, run.deaths, run.echoesPlaced]).toEqual([true, false, 0, 5])
  })

  it('has no bottomless pit (C)', () => {
    expect(findPits(MAP)).toEqual([])
    expect(echoBeats(MAP)).toEqual([])
  })

  it('keeps every jump on the critical path inside the view it was made from, with room below a long fall (E)', () => {
    for (const run of [runLevel42Route(), runLevel42FastRoute()]) {
      expect(run.takeoffs.length).toBeGreaterThanOrEqual(8)
      expect(blindJumps(run.takeoffs, VIEW_W)).toEqual([])
      // One fall shows less than five tiles below its landing: from the Echo high over the pit down onto the ledge. The
      // ledge itself is in view as he jumps, with more than a tile of the wall under it, and behind it is firm ground.
      const falls = unseenFalls(run.takeoffs, VIEW_H, MAP.rows * TILE)
      expect(falls.map((fall) => fall.landingY + SUPER_H)).toEqual([LEDGE * TILE])
      expect(falls[0].viewBottom).toBeGreaterThan((LEDGE + 1) * TILE)
    }
    const planted: Takeoff = { frame: 0, x: 100, y: 176, viewLeft: 0, viewTop: 0, apexY: 176, landingFrame: 30, landingX: 500, landingY: 200 }
    expect(blindJumps([planted], VIEW_W)).toHaveLength(1)
  })

  it('is as large as its layout says, and both edges are closed', () => {
    expect([MAP.cols, MAP.rows]).toEqual([167, 34])
    for (let row = 0; row < MAP.rows; row++) {
      expect(tileAt(MAP, 0, row)).toBe('#')
      expect(tileAt(MAP, MAP.cols - 1, row)).toBe('#')
    }
  })

  it('claims its respawn points in order, so a death past one does not send Pip back to the start', () => {
    const sim = createSim(MAP, undefined, LEVEL_4_2_PROFILE.rules)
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
    const report = checkpointReport(LEVEL_4_2_PROFILE, createLevel42RouteDriver)
    expect(report.applicable).toBe(true)
    expect(report.passes, JSON.stringify(report)).toBe(true)
    expect(report.gaps.map((gap) => [gap.fromCol, gap.toCol])).toEqual([[3, 42], [42, 81], [81, 121], [121, 141], [141, 163]])
    for (const gap of report.gaps) expect(gap.seconds).toBeLessThanOrEqual(45)
    expect(report.respawnToControlFrames).toBeLessThanOrEqual(18)
  })

  // 44.9 s, shorter than 4-1's: the accepted layout is not stretched to reach a number. A new player took 2:40.
  it('takes 40 to 90 s on the guide own `est.` base, measured along its own way', () => {
    const report = checkpointReport(LEVEL_4_2_PROFILE, createLevel42RouteDriver)
    const estSeconds = report.gaps.reduce((sum, gap) => sum + gap.seconds, 0)
    expect(estSeconds).toBeGreaterThanOrEqual(40)
    expect(estSeconds).toBeLessThanOrEqual(90)
  })

  it('clears with every jump up to 3 frames late (H)', () => {
    const jitter = jitterClear(LEVEL_4_2_PROFILE, createLevel42RouteDriver, 'route')
    expect(jitter.passes, JSON.stringify(jitter.runs)).toBe(true)
    expect(jitter.perturbationReal).toBe(true)
  })

  it('keeps a safe spot every ≤ 20 s (H)', () => {
    const safe = safeSpotReport(LEVEL_4_2_PROFILE, createLevel42RouteDriver, 'route')
    expect(safe.applicable).toBe(true)
    expect(safe.passes, JSON.stringify([safe.longestSeconds])).toBe(true)
  })

  it('survives random input with no soft-lock, solid overlap or crash, on every floor of its way (K)', () => {
    const stood = new Set<number>()
    const findings = fuzzLevel(LEVEL_4_2_ROWS, {
      runs: 32,
      spots: [{ col: 30, row: GROUND - 1 }, { col: 63, row: DECK - 1 }, { col: 69, row: LOFT - 2 }, { col: 97, row: WALK - 1 }, { col: 110, row: STREAM - 1 }, { col: 133, row: PIT_WATER - 1 }, { col: 153, row: WALK - 1 }],
      rulesFor: () => LEVEL_4_2_PROFILE.rules,
      watch: ({ player: p }) => {
        if (p.grounded && !p.onPlatform) stood.add((p.y + p.h) / TILE)
      },
    })
    expect(findings, JSON.stringify(findings)).toEqual([])
    for (const row of [GROUND, DECK, LOFT - 1, STREAM, WALK]) expect(stood.has(row), `row ${row} of ${[...stood].join()}`).toBe(true)
  })

  it('leaves over a fifth of its life on every Echo, on the careful route and on the fast one (M)', () => {
    const left = (frames: number): number => 1 - frames / ECHO_LIFE_F
    const careful = neededFor(level42RouteInputs())
    const fast = neededFor(scriptedRouteInputs(LEVEL_4_2_FAST_ROUTE, LEVEL_4_2_ROWS, LEVEL_4_2_PROFILE.rules))
    for (const frames of [...careful, ...fast]) expect(left(frames)).toBeGreaterThanOrEqual(ECHO_MARGIN_FLOOR)
    // With the whole-ghost press the last gate's Echo is needed 26 frames less (28% → 39% left); the least is now the
    // first stream's Echo, at 32%.
    expect(Math.min(...careful.map(left))).toBe(left(careful[0]))
    expect(Math.round(100 * left(careful[0]))).toBe(32)
    expect(Math.round(100 * left(careful[4]))).toBe(39)
    // The 3-second rule: from leaving a needed Echo to the end of its job.
    for (const frames of fast) expect(frames).toBeLessThanOrEqual(180)
  })

  it('has no ? block, so no mushroom is dead (O)', () => {
    expect(powerUpReport(MAP)).toEqual({ earned: [], marginal: [], dead: [] })
  })
})
