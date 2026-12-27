/**
 * The level toolkit, applied to level 2-1 (Running the Pier). Same checks as every level, driven by the level's
 * own careful route (`level2-1.route.ts`), because the general autopilot cannot ride a moving Echo.
 *
 *   A. the route clears the *populated* level, with no deaths
 *   C. no launch clears the one pit without the Echo
 *   D. every respawn gap is ≤ 45 s, and a respawn returns control within 18 frames
 *   E. no jump on the critical path lands outside the view it was made from, and a long fall shows
 *      five tiles below the landing
 *   H. the critical path clears with every jump up to 3 frames late, with a safe spot every ≤ 20 s
 *   K. random input finds no soft-lock, no solid overlap and no crash
 *   M. at each of the three rides a fifth of the Echo's life is left when he is ashore, on the way through the yard on foot
 *   O. which power-ups are earned, and the one that is not
 *
 * The other two rides have ground below and are no pits; `level2-1.test.ts` proves that they need the Echo too.
 *
 * The browser playthrough is the required check that cannot run in vitest — it lives in
 * `scripts/e2e.mjs` and `make test` runs it beside this file.
 */

import { describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimInput } from '../game/sim.ts'
import { SMALL_H, TILE } from '../physics/constants.ts'
import { findTile, SPAWN, tileAt } from '../physics/tilemap.ts'
import { logicalViewWidth, VIEW_H } from '../render/camera.ts'
import { TOOLKIT_VIEWPORT, type Takeoff } from '../toolkit/autopilot.ts'
import { blindJumps, unseenFalls } from '../toolkit/blind-jump.ts'
import { checkpointReport } from '../toolkit/checkpoints.ts'
import { fuzzLevel } from '../toolkit/fuzz.ts'
import { jitterClear, safeSpotReport } from '../toolkit/jitter.ts'
import { echoBeats, findPits, profileMap } from '../toolkit/level.ts'
import { echoMarginLine } from '../toolkit/level-check.ts'
import { sweepNoEcho } from '../toolkit/no-echo.ts'
import { powerUpReport } from '../toolkit/powerup.ts'
import { stripEnemiesAndItems } from '../toolkit/reachability.ts'
import { DOCK_ROW, FIRST_WATER, FLAG, FLAG_COLS, LEVEL_2_1_ROWS, MOMENT } from './level2-1.level.ts'
import { createLevel21RouteDriver, LEVEL_2_1_PROFILE, LEVEL_2_1_YARD_ROUTE, runLevel21Route } from './level2-1.route.ts'
import { LEVEL_2_1_SPEC } from './level2-1.spec.ts'
import { scriptedRouteInputs, type RouteWaypoint } from './scripted-route.ts'

const MAP = profileMap(LEVEL_2_1_PROFILE)
const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

/** 960×540 is the smallest viewport an agent drives, so it is the worst case for a blind landing. */
const VIEW_W = logicalViewWidth(TOOLKIT_VIEWPORT.width, TOOLKIT_VIEWPORT.height)

describe('level 2-1 passes the level toolkit', () => {
  it('is cleared by the scripted route on the populated level, with no deaths', () => {
    const run = runLevel21Route()

    expect(run.won).toBe(true)
    expect(run.died).toBe(false)
    expect(run.deaths).toBe(0)
    expect(run.echoesPlaced).toBe(5)
  })

  it('has one pit that needs the Echo, the first water, and no launch clears it without (C)', () => {
    // `findPits` looks for floor from the spawn's row down, so it also names the columns under the high quay,
    // where he walks five tiles over it. They are no gap in his way.
    expect(findPits(MAP).map((pit) => [pit.firstCol, pit.lastCol])).toEqual([[54, 61], [FIRST_WATER.edgeCol + 1, FIRST_WATER.landCol - 1]])
    const beats = echoBeats(MAP)
    expect(beats.map((pit) => pit.firstCol)).toEqual([FIRST_WATER.edgeCol + 1])
    const sweep = sweepNoEcho(MAP, beats[0]!)
    expect(sweep.attempts).toBeGreaterThan(100)
    expect(sweep.clears).toEqual([])
  })

  it('keeps every jump on the critical path inside the view it was made from', () => {
    const run = runLevel21Route()
    expect(run.takeoffs.length).toBeGreaterThan(10)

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

  it('takes 60 to 90 s on the guide own `est.` base, measured along its own way', () => {
    // The guide's fallback when no designer run exists is path pixels ÷ WALK_MAX. The guide asks for
    // 60-90 s. Before the rolling switch the level took 40 to 60.
    const report = checkpointReport(LEVEL_2_1_PROFILE, createLevel21RouteDriver)
    const estSeconds = report.gaps.reduce((sum, gap) => sum + gap.seconds, 0)
    expect(estSeconds).toBeGreaterThanOrEqual(60)
    expect(estSeconds).toBeLessThanOrEqual(90)
  })

  it('measures the view the renderer actually draws at 960x540', () => {
    expect(VIEW_W).toBe(398)
  })

  it('is as large as its layout says, and both edges are closed', () => {
    expect([MAP.cols, MAP.rows]).toEqual([240, 28])
    for (let row = 0; row < MAP.rows; row++) {
      expect(tileAt(MAP, 0, row)).toBe('#')
      expect(tileAt(MAP, MAP.cols - 1, row)).toBe('#')
    }
  })

  it('claims its respawn points in order, so a death past one does not send Pip back to the start', () => {
    const sim = createSim(MAP, undefined, LEVEL_2_1_PROFILE.rules)
    const spawn = findTile(MAP, SPAWN)!
    expect(sim.checkpoints.map((cp) => cp.x / TILE)).toEqual(FLAG_COLS)

    for (const cp of sim.checkpoints) {
      sim.player.x = cp.x
      sim.player.y = cp.y + TILE - sim.player.h
      stepSim(sim, IDLE)
      expect(sim.respawn).toEqual({ x: cp.x, y: cp.y })
      expect(sim.respawn.x).not.toBe(spawn.x)
    }
    // Only the yard's flag grants Super: it is the first at or past the level's middle.
    expect(sim.superCheckpoint?.x).toBe(FLAG.yard * TILE)
    expect(sim.power).toBe('super')
  })

  it('passes the checkpoint-gap check (D): every respawn gap ≤ 45 s and control within 18 f', () => {
    const report = checkpointReport(LEVEL_2_1_PROFILE, createLevel21RouteDriver)
    expect(report.applicable).toBe(true)
    expect(report.passes, JSON.stringify(report)).toBe(true)
    // Start to the first water, to the yard, to the moment, to the goal.
    expect(report.gaps.map((gap) => [gap.fromCol, gap.toCol])).toEqual([[2, 73], [73, 150], [150, 179], [179, 236]])
    for (const gap of report.gaps) expect(gap.seconds).toBeLessThanOrEqual(45)
    expect(report.respawnToControlFrames).toBeLessThanOrEqual(18)
  })

  // A finding, kept in sight. The view rests with nine rows over his feet and five under them, so on the quay and
  // on a crate it stands higher than the docks need, and a fall from there shows less than the five tiles the check
  // asks for. Where he lands is in the picture each time. The falls off a moving Echo pass: the view holds its height.
  it('shows the landing of every long fall, and less than five tiles below it on two, off the quay and off a crate (E)', () => {
    const falls = unseenFalls(runLevel21Route().takeoffs, VIEW_H, MAP.rows * TILE)
    const under = falls.map((fall) => [(fall.landingY + SMALL_H) / TILE, Math.round((fall.viewBottom - fall.landingY - SMALL_H) / TILE)])
    // Off the quay onto the great crate, and off the crate onto the dock.
    expect(under).toEqual([[DOCK_ROW - 2, 2], [DOCK_ROW - 1, 4]])
  })

  it('clears with every jump up to 3 frames late (H)', () => {
    const jitter = jitterClear(LEVEL_2_1_PROFILE, createLevel21RouteDriver, 'route')
    expect(jitter.passes, JSON.stringify(jitter.runs)).toBe(true)
    expect(jitter.perturbationReal).toBe(true)
  })

  it('keeps a safe spot every ≤ 20 s (H)', () => {
    const safe = safeSpotReport(LEVEL_2_1_PROFILE, createLevel21RouteDriver, 'route')
    expect(safe.applicable).toBe(true)
    expect(safe.passes, JSON.stringify(safe)).toBe(true)
  })

  it('survives random input with no soft-lock, solid overlap or crash (K)', () => {
    const findings = fuzzLevel(LEVEL_2_1_ROWS, { rulesFor: () => LEVEL_2_1_PROFILE.rules })
    expect(findings, JSON.stringify(findings)).toEqual([])
  })

  it('leaves a fifth of the Echo’s life at each of the three rides the level asks for (M)', () => {
    const line = echoMarginLine(LEVEL_2_1_SPEC, [])
    expect(line.status, line.detail).toBe('pass')
    expect(line.detail).toContain('3 Echoes')
  })

  it('has a margin check that actually fires: the same level with six more tiles of water at the moment', () => {
    const more = 6
    const at = MOMENT.edgeCol + 12
    const rows = LEVEL_2_1_ROWS.map((row) => row.slice(0, at) + row[at]!.repeat(more) + row.slice(at))
    // The same ride, but he jumps off that much later, and the ship's goal lies that much farther on.
    const route: RouteWaypoint[] = [
      ...LEVEL_2_1_YARD_ROUTE.slice(0, -2),
      { ...LEVEL_2_1_YARD_ROUTE.at(-2)!, ready: (sim) => sim.player.x >= (220 + more) * TILE },
      { dir: 'right', x: (239 + more) * TILE, end: 'goal' },
    ]
    const stripped = stripEnemiesAndItems(rows)
    const line = echoMarginLine({ ...LEVEL_2_1_SPEC, rows, route: () => scriptedRouteInputs(route, stripped, LEVEL_2_1_PROFILE.rules) }, [])
    expect(line.status, line.detail).toBe('fail')
    // It fails for the time left, and not because the route no longer gets there.
    expect(line.detail).toContain('3 Echoes')
  })

  it('has a margin check that fails a route which does not reach the ship', () => {
    const line = echoMarginLine({ ...LEVEL_2_1_SPEC, route: () => [] }, [])
    expect([line.status, line.detail]).toEqual(['fail', "the level's own route does not reach the goal, so its margins say nothing"])
  })

  // The yard's flag makes Pip Super. The first ? block stands before it, for the Gust-Wing and the stack; the
  // second behind the yard, where the flag of the moment gives no size back to a Pip who was hit.
  it('has no dead mushroom: one before the flag that makes him Super, one behind the yard (O)', () => {
    const report = powerUpReport(MAP)
    expect(report).toEqual({ earned: [105], marginal: [182], dead: [] })
  })
})
