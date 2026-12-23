/**
 * The level toolkit, applied to level 2-2 (Heavy Lifting). Same checks as every level, driven by the
 * level's own careful route (`level2-2.route.ts`), because the general autopilot cannot ride a moving
 * Echo or a called lift.
 *
 *   A. the route clears the *populated* level, with no deaths
 *   C. no launch clears the open water without the Echo
 *   D. every respawn gap is ≤ 45 s, and a respawn returns control within 18 frames
 *   E. no jump on the critical path lands outside the view it was made from
 *   H. the critical path clears with every jump up to 3 frames late, with a safe spot every ≤ 20 s
 *   K. random input finds no soft-lock, no solid overlap and no crash
 *   M. at least a fifth of each Echo's life is left when its job is done — the switch's when he is
 *      clear of the gate, the two rides' when he lands
 *   O. which power-ups are earned, and the one that is not
 *
 * The open water is the toolkit's one pit here, and the shuttle crosses it, not an Echo: the level's
 * two Echo beats are gaps over the dock, which `level2-2.test.ts` proves no plain jump crosses.
 *
 * The browser playthrough is the required check that cannot run in vitest — it lives in
 * `scripts/e2e.mjs` and `make test` runs it beside this file.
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
import { ECHO_MARGIN_FLOOR, echoMarginLine, echoTimingMargin } from '../toolkit/level-check.ts'
import { sweepNoEcho } from '../toolkit/no-echo.ts'
import { powerUpReport } from '../toolkit/powerup.ts'
import { stripEnemiesAndItems } from '../toolkit/reachability.ts'
import { ECHO_LIFE_F } from '../echo/echo.ts'
import type { SimState } from '../game/sim.ts'
import { FLAG, FLAG_COLS, LEVEL_2_2_ROWS, MOMENT } from './level2-2.level.ts'
import { createLevel22RouteDriver, LEVEL_2_2_PROFILE, LEVEL_2_2_ROUTE, level22RouteInputs, runLevel22Route } from './level2-2.route.ts'
import { LEVEL_2_2_SPEC } from './level2-2.spec.ts'
import { scriptedRouteInputs, type RouteWaypoint } from './scripted-route.ts'

const MAP = profileMap(LEVEL_2_2_PROFILE)
const IDLE = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

/** 960×540 is the smallest viewport an agent drives, so it is the worst case for a blind landing. */
const VIEW_W = logicalViewWidth(TOOLKIT_VIEWPORT.width, TOOLKIT_VIEWPORT.height)

describe('level 2-2 passes the level toolkit', () => {
  it('is cleared by the scripted route on the populated level, with no deaths', () => {
    const run = runLevel22Route()

    expect(run.won).toBe(true)
    expect(run.died).toBe(false)
    expect(run.deaths).toBe(0)
    expect(run.echoesPlaced).toBe(3)
  })

  it('has one pit, the open water, which the shuttle crosses and no launch clears without the Echo (C)', () => {
    expect(findPits(MAP).map((pit) => [pit.firstCol, pit.lastCol])).toEqual([[52, 69]])
    // The toolkit names it an Echo beat because it is wider than a jump; the shuttle carries him over it.
    const beats = echoBeats(MAP)
    expect(beats.map((pit) => pit.firstCol)).toEqual([52])
    const sweep = sweepNoEcho(MAP, beats[0]!)
    expect(sweep.attempts).toBeGreaterThan(100)
    expect(sweep.clears).toEqual([])
    // Known positive: the same sweep clears a gap of eight tiles.
    const flat = [...Array.from({ length: 4 }, () => '.'.repeat(24)), `S${'.'.repeat(6)}${'#'.repeat(8)}${'.'.repeat(8)}F`, `${'#'.repeat(7)}${'.'.repeat(8)}${'#'.repeat(9)}`]
    const narrow = sweepNoEcho(profileMap({ ...LEVEL_2_2_PROFILE, rows: flat }), { firstCol: 7, lastCol: 14, widthPx: 8 * TILE })
    expect(narrow.clears.length).toBeGreaterThan(0)
  })

  it('keeps every jump on the critical path inside the view it was made from', () => {
    const run = runLevel22Route()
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

  it('takes 40 to 60 s on the guide own `est.` base, measured along its own way', () => {
    // The guide's fallback when no designer run exists is path pixels ÷ WALK_MAX. The guide asks for
    // 60-90 s; the level is shorter than that and was accepted as played, as 2-1 was.
    const report = checkpointReport(LEVEL_2_2_PROFILE, createLevel22RouteDriver)
    const estSeconds = report.gaps.reduce((sum, gap) => sum + gap.seconds, 0)
    expect(estSeconds).toBeGreaterThanOrEqual(40)
    expect(estSeconds).toBeLessThanOrEqual(60)
  })

  it('measures the view the renderer actually draws at 960x540', () => {
    expect(VIEW_W).toBe(398)
  })

  it('is as large as its layout says, and both edges are closed', () => {
    expect([MAP.cols, MAP.rows]).toEqual([195, 38])
    for (let row = 0; row < MAP.rows; row++) {
      expect(tileAt(MAP, 0, row)).toBe('#')
      expect(tileAt(MAP, MAP.cols - 1, row)).toBe('#')
    }
  })

  it('claims its respawn points in order, so a death past one does not send Pip back to the start', () => {
    const sim = createSim(MAP, undefined, LEVEL_2_2_PROFILE.rules)
    const spawn = findTile(MAP, SPAWN)!
    expect(sim.checkpoints.map((cp) => cp.x / TILE)).toEqual(FLAG_COLS)

    for (const cp of sim.checkpoints) {
      sim.player.x = cp.x
      sim.player.y = cp.y + TILE - sim.player.h
      stepSim(sim, IDLE)
      expect(sim.respawn).toEqual({ x: cp.x, y: cp.y })
      expect(sim.respawn.x).not.toBe(spawn.x)
    }
    // Only the moment's flag grants Super: it is the first at or past the level's middle.
    expect(sim.superCheckpoint?.x).toBe(FLAG.moment * TILE)
    expect(sim.power).toBe('super')
  })

  it('passes the checkpoint-gap check (D): every respawn gap ≤ 45 s and control within 18 f', () => {
    const report = checkpointReport(LEVEL_2_2_PROFILE, createLevel22RouteDriver)
    expect(report.applicable).toBe(true)
    expect(report.passes, JSON.stringify(report)).toBe(true)
    // Start to the water, to the gate, to the moment, to the goal.
    expect(report.gaps.map((gap) => [gap.fromCol, gap.toCol])).toEqual([[2, 48], [48, 86], [86, 143], [143, 190]])
    for (const gap of report.gaps) expect(gap.seconds).toBeLessThanOrEqual(45)
    expect(report.respawnToControlFrames).toBeLessThanOrEqual(18)
  })

  it('shows the landing of every long fall (E)', () => {
    const falls = unseenFalls(runLevel22Route().takeoffs, VIEW_H, MAP.rows * TILE)
    expect(falls).toEqual([])
  })

  it('clears with every jump up to 3 frames late (H)', () => {
    // The route presses the run key itself: it needs it for the pen and the moment's hop, and lets it go
    // for the slow Echoes.
    const jitter = jitterClear(LEVEL_2_2_PROFILE, createLevel22RouteDriver, 'route')
    expect(jitter.passes, JSON.stringify(jitter.runs)).toBe(true)
    expect(jitter.perturbationReal).toBe(true)
  })

  it('keeps a safe spot every ≤ 20 s (H)', () => {
    const safe = safeSpotReport(LEVEL_2_2_PROFILE, createLevel22RouteDriver, 'route')
    expect(safe.applicable).toBe(true)
    expect(safe.passes, JSON.stringify(safe)).toBe(true)
  })

  it('survives random input with no soft-lock, solid overlap or crash (K)', () => {
    const findings = fuzzLevel(LEVEL_2_2_ROWS, { rulesFor: () => LEVEL_2_2_PROFILE.rules })
    expect(findings, JSON.stringify(findings)).toEqual([])
  })

  it('leaves time on every Echo of the route: at least a fifth of its life when its job is done (M)', () => {
    // The two step Echoes are read by `echoTimingMargin`; the switch-holder's job is done when he is clear of the gate.
    const line = echoMarginLine(LEVEL_2_2_SPEC, [])
    expect(line.status, line.detail).toBe('pass')
    expect(line.detail).toContain('2 Echoes')
    expect(line.detail).toContain('1 Echo holds a switch')

    const steps = echoTimingMargin(MAP, level22RouteInputs(), true, LEVEL_2_2_PROFILE.rules)
    expect(steps).toHaveLength(3)
    expect(steps[0]!.heldSwitch).toBe(true)
    for (const step of steps.slice(1)) expect(step.margin).toBeGreaterThanOrEqual(ECHO_MARGIN_FLOOR)

    const sim = createSim(MAP, undefined, LEVEL_2_2_PROFILE.rules)
    let left: number | null = null
    for (const input of level22RouteInputs()) {
      stepSim(sim, input)
      if (sim.player.x > 105 * TILE) left ??= sim.field.echoes.at(-1)?.life ?? 0
    }
    expect(left).not.toBeNull()
    expect(left! / ECHO_LIFE_F).toBeGreaterThanOrEqual(ECHO_MARGIN_FLOOR)
  })

  it('has a margin check that actually fires: the same level with six more tiles of water at the moment', () => {
    const more = 6
    const at = MOMENT.shaft.to + 1
    const rows = LEVEL_2_2_ROWS.map((row) => row.slice(0, at) + row[at]!.repeat(more) + row.slice(at))
    // The same ride, but he hops off that much later, and the goal lies that much farther on.
    const route: RouteWaypoint[] = LEVEL_2_2_ROUTE.map((move, i, all) =>
      i === all.length - 2
        ? { ...move, ready: (sim: SimState) => sim.player.x >= (162.5 + more) * TILE }
        : i === all.length - 1
          ? { ...move, x: (190 + more) * TILE }
          : move,
    )
    const stripped = stripEnemiesAndItems(rows)
    const line = echoMarginLine({ ...LEVEL_2_2_SPEC, rows, route: () => scriptedRouteInputs(route, stripped, LEVEL_2_2_PROFILE.rules) }, [])
    expect(line.status, line.detail).toBe('fail')
    // It fails for the time left, and not because the route no longer gets there.
    expect(line.detail).toContain('2 Echoes')
  })

  it('has a margin check that fails a route which does not reach the goal', () => {
    const line = echoMarginLine({ ...LEVEL_2_2_SPEC, route: () => [] }, [])
    expect([line.status, line.detail]).toEqual(['fail', "the level's own route does not reach the goal, so its margins say nothing"])
  })

  // The ? block at col 72 stands before the moment's flag at col 143, which is the one that makes Pip Super:
  // it helps a small Pip through the pen and the gate, and there is none behind the flag to be marginal.
  it('has no dead mushroom: the one ? block stands before the flag that makes him Super (O)', () => {
    const report = powerUpReport(MAP)
    expect(report).toEqual({ earned: [72], marginal: [], dead: [] })
  })
})
