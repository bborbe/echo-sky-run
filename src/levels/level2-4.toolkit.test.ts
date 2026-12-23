/**
 * The level toolkit, applied to level 2-4 (Last Departure). Same checks as every level, driven by the
 * level's own careful route (`level2-4.route.ts`), because the general autopilot cannot ride an Echo onto a
 * ship or call a container.
 *
 *   A. the route clears the *populated* level, with no deaths
 *   C. no launch clears the three pits without the Echo
 *   D. every respawn gap is ≤ 45 s, and a respawn returns control within 18 frames
 *   E. no jump on the critical path lands outside the view it was made from; no long fall hides its landing
 *   H. the critical path clears with every jump up to 3 frames late, with a safe spot every ≤ 20 s
 *   K. random input finds no soft-lock, no solid overlap and no crash
 *   M. a FINDING: the two Echoes that carry Pip onto a ship read 0 % in the toolkit's own measure — see below
 *   O. which power-ups are earned, and the one that is not
 *
 * The browser playthrough is the required check that cannot run in vitest — it lives in
 * `scripts/e2e.mjs` and `make test` runs it beside this file.
 */

import { describe, expect, it } from 'vitest'
import { ECHO_LIFE_F } from '../echo/echo.ts'
import { createSim, stepSim } from '../game/sim.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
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
import { COIN_COLS, DOCK_ROW, FLAG, FLAG_COLS, GATE, LEVEL_2_4_ROWS, MOMENT, PRACTICE, WATER, YARD } from './level2-4.level.ts'
import {
  createLevel24RouteDriver, LEVEL_2_4_PROFILE, LEVEL_2_4_ROUTE, level24RouteInputs, runLevel24FastRoute, runLevel24Route,
} from './level2-4.route.ts'
import { LEVEL_2_4_SPEC } from './level2-4.spec.ts'
import { enemyFreeRows } from './record.ts'
import { createRouteDriver, runScriptedRoute } from './scripted-route.ts'

const MAP = profileMap(LEVEL_2_4_PROFILE)
const IDLE = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

/** 960×540 is the smallest viewport an agent drives, so it is the worst case for a blind landing. */
const VIEW_W = logicalViewWidth(TOOLKIT_VIEWPORT.width, TOOLKIT_VIEWPORT.height)

describe('level 2-4 passes the level toolkit', () => {
  it('is cleared by the scripted route on the populated level, with no deaths', () => {
    const run = runLevel24Route()
    expect([run.won, run.died, run.deaths, run.echoesPlaced]).toEqual([true, false, 0, 5])
  })

  it('has three pits, each wider than a sprint jump: the water, the channel before the mole and the channel before the quay', () => {
    expect(findPits(MAP).map((pit) => [pit.firstCol, pit.lastCol])).toEqual([
      [WATER.fromCol, WATER.toCol],
      [MOMENT.pierEnd + 1, MOMENT.mole.from - 1],
      [MOMENT.mole.to + 1, MOMENT.quayCol - 1],
    ])
    expect(echoBeats(MAP)).toHaveLength(3)
  })

  it.each([
    ['the water under the container', WATER.fromCol, WATER.toCol],
    ['the channel between pier and mole', MOMENT.pierEnd + 1, MOMENT.mole.from - 1],
    ['the channel between mole and quay', MOMENT.mole.to + 1, MOMENT.quayCol - 1],
  ])('has no launch that clears %s without the Echo (C)', (_name, first, last) => {
    const beat = echoBeats(MAP).find((pit) => pit.firstCol === first && pit.lastCol === last)!
    expect(beat).toBeDefined()
    const sweep = sweepNoEcho(MAP, beat)
    expect(sweep.attempts).toBeGreaterThan(100)
    expect(sweep.clears).toEqual([])
  })

  it('has a no-Echo sweep that actually fires: a net hung in the channel at the pier is caught, thousands of ways', () => {
    // The known positive: hang a net one column past the pier's end, in the channel, and the sweep catches it.
    const rows = LEVEL_2_4_ROWS.map((row, r) => (r >= 20 && r <= 30 ? `${row.slice(0, MOMENT.pierEnd + 1)}R${row.slice(MOMENT.pierEnd + 2)}` : row))
    const map = profileMap({ ...LEVEL_2_4_PROFILE, rows })
    const beat = echoBeats(map).find((pit) => pit.firstCol === MOMENT.pierEnd + 1)!
    expect(beat).toBeDefined()
    expect(sweepNoEcho(map, beat).clears.length).toBeGreaterThan(500)
  })

  it('keeps every jump on the critical path inside the view it was made from', () => {
    for (const run of [runLevel24Route(), runLevel24FastRoute()]) {
      // The lift's jump to the net, the ferry's two, the hop aboard and ashore, the step and the ledge, the
      // messenger, the tender, over the flag, the way out, aboard the container, the last departure.
      expect(run.takeoffs.length).toBeGreaterThanOrEqual(12)
      expect(blindJumps(run.takeoffs, VIEW_W)).toEqual([])
    }
  })

  it('has a blind-jump check that actually fires: the planted off-screen landing', () => {
    const planted: Takeoff = {
      frame: 0, x: 100, y: 176, viewLeft: 0, viewTop: 0, apexY: 176, landingFrame: 30, landingX: 500, landingY: 200,
    }
    expect(blindJumps([planted], VIEW_W)).toHaveLength(1)
    // And the route's long leap from the third net of the room has no counterpart here: no unseen fall.
    expect(unseenFalls(runLevel24Route().takeoffs, VIEW_H, MAP.rows * TILE)).toEqual([])
  })

  it('takes 60 to 90 s on the guide own `est.` base, measured along its own way', () => {
    const report = checkpointReport(LEVEL_2_4_PROFILE, createLevel24RouteDriver)
    const estSeconds = report.gaps.reduce((sum, gap) => sum + gap.seconds, 0)
    expect(estSeconds).toBeGreaterThanOrEqual(60)
    expect(estSeconds).toBeLessThanOrEqual(90)
  })

  it('is as large as its layout says, and both edges are closed', () => {
    expect([MAP.cols, MAP.rows]).toEqual([316, 39])
    for (let row = 0; row < MAP.rows; row++) {
      expect(tileAt(MAP, 0, row)).toBe('#')
      expect(tileAt(MAP, MAP.cols - 1, row)).toBe('#')
    }
  })

  it('claims its respawn points in order, so a death past one does not send Pip back to the start', () => {
    const sim = createSim(MAP, undefined, LEVEL_2_4_PROFILE.rules)
    const spawn = findTile(MAP, SPAWN)!
    expect(sim.checkpoints.map((cp) => cp.x / TILE)).toEqual(FLAG_COLS)
    for (const cp of sim.checkpoints) {
      sim.player.x = cp.x
      sim.player.y = cp.y + TILE - sim.player.h
      stepSim(sim, IDLE)
      expect(sim.respawn).toEqual({ x: cp.x, y: cp.y })
      expect(sim.respawn.x).not.toBe(spawn.x)
    }
    // Only the pier's flag grants Super: it is the first at or past the level's middle.
    expect(sim.superCheckpoint?.x).toBe(FLAG.pier * TILE)
    expect(sim.power).toBe('super')
  })

  it('passes the checkpoint-gap check (D): every respawn gap ≤ 45 s and control within 18 f', () => {
    const report = checkpointReport(LEVEL_2_4_PROFILE, createLevel24RouteDriver)
    expect(report.applicable).toBe(true)
    expect(report.passes, JSON.stringify(report)).toBe(true)
    expect(report.gaps.map((gap) => [gap.fromCol, gap.toCol])).toEqual([
      [3, 22], [22, 62], [62, 87], [87, 121], [121, 182], [182, 214], [214, 311],
    ])
    for (const gap of report.gaps) expect(gap.seconds).toBeLessThanOrEqual(45)
    expect(report.respawnToControlFrames).toBeLessThanOrEqual(18)
  })

  it('clears with every jump up to 3 frames late (H)', () => {
    const jitter = jitterClear(LEVEL_2_4_PROFILE, createLevel24RouteDriver, 'route')
    expect(jitter.passes, JSON.stringify(jitter.runs)).toBe(true)
    expect(jitter.perturbationReal).toBe(true)
  })

  it('keeps a safe spot every ≤ 20 s (H)', () => {
    const safe = safeSpotReport(LEVEL_2_4_PROFILE, createLevel24RouteDriver, 'route')
    expect(safe.applicable).toBe(true)
    expect(safe.passes, JSON.stringify([safe.longestSeconds])).toBe(true)
  })

  it('survives random input with no soft-lock, solid overlap or crash, on its mole and its quay (K)', () => {
    // A random player does not cross the channels, so the runs start from every flag and from the mole and the quay too.
    const quayF = { n: 0 }
    const moleF = { n: 0 }
    const findings = fuzzLevel(LEVEL_2_4_ROWS, {
      runs: 32,
      spots: [{ col: 220, row: DOCK_ROW }, { col: 308, row: DOCK_ROW }],
      rulesFor: () => LEVEL_2_4_PROFILE.rules,
      watch: ({ player: p }) => {
        if (!p.grounded) return
        const col = Math.floor((p.x + PLAYER_W / 2) / TILE)
        if (p.y + p.h === DOCK_ROW * TILE && col >= MOMENT.mole.from && col <= MOMENT.mole.to) moleF.n += 1
        if (p.y + p.h === DOCK_ROW * TILE && col >= MOMENT.quayCol) quayF.n += 1
      },
    })
    expect(findings, JSON.stringify(findings)).toEqual([])
    expect(moleF.n).toBeGreaterThan(300)
    // The quay is short and ends at the goal: a random run there finishes or falls in quickly.
    expect(quayF.n).toBeGreaterThan(30)
  })

  // A FINDING, not a pass, and the check is not loosened: `echoTimingMargin` ends a placement's sequence on
  // the level's own ground (a tile or a net), and a ship's deck is a platform, so the tender's Echo and the
  // last departure's Echo are read to the pier and the quay instead — 313 and 364 frames after placement,
  // more than the 240 f Echo life. 2-3's moment Echo ends its sequence in the ship's rigging, a net, and read
  // 20–60 %. The Echoes that end on ground read 34 % and 59 %.
  it('leaves time on the Echoes that end on ground, and reads none on the two that carry Pip onto a ship (M)', () => {
    const line = echoMarginLine(LEVEL_2_4_SPEC, [])
    expect(line.status, line.detail).toBe('fail')
    expect(line.detail).toContain('4 Echoes')
    // The measure runs on the enemy-free map, as check M does, and drops the messenger's Echo, which holds the switch.
    const stripped = profileMap({ ...LEVEL_2_4_PROFILE, rows: stripEnemiesAndItems(LEVEL_2_4_ROWS) })
    const steps = echoTimingMargin(stripped, level24RouteInputs(stripEnemiesAndItems(LEVEL_2_4_ROWS)), true, LEVEL_2_4_PROFILE.rules)
      .filter((step) => !step.heldSwitch)
    expect(steps).toHaveLength(4)
    // The ferry (to the far goods) and the way out (to the mole) end on ground, with a fifth of life left.
    expect(steps[0]!.margin).toBeGreaterThanOrEqual(ECHO_MARGIN_FLOOR)
    expect(steps[2]!.margin).toBeGreaterThanOrEqual(ECHO_MARGIN_FLOOR)
    expect(steps[2]!.margin).toBeLessThan(0.7)
    // The tender and the last departure end on a ship's deck, a platform, so the measure runs on to the pier and the quay.
    expect(steps[1]!.margin).toBe(0)
    expect(steps[3]!.margin).toBe(0)
    // And each Echo's own job, read in the level's tests, is done within 180 frames of its press.
    expect(ECHO_LIFE_F).toBe(240)
  })

  it('has a margin check that fails a route which does not reach the goal', () => {
    const line = echoMarginLine({ ...LEVEL_2_4_SPEC, route: () => [] }, [])
    expect([line.status, line.detail]).toEqual(['fail', "the level's own route does not reach the goal, so its margins say nothing"])
  })

  it('has no dead mushroom: the one ? block stands before the flag that makes him Super (O)', () => {
    expect(powerUpReport(MAP)).toEqual({ earned: [115], marginal: [], dead: [] })
  })
})

describe('what the toolkit had to learn for 2-4', () => {
  it('takes the enemies and the ? block out of the recorded map, and the careful route still clears it', () => {
    const rows = enemyFreeRows(LEVEL_2_4_ROWS)
    expect(LEVEL_2_4_ROWS.join('')).toMatch(/[xb?]/)
    expect(rows.join('')).not.toMatch(/[xb?]/)
    // The piston is a prop, deterministic, and stays in the recorded map.
    expect(rows.join('').split('p')).toHaveLength(2)
    expect(stripEnemiesAndItems(LEVEL_2_4_ROWS)).toEqual(rows)
    const run = runScriptedRoute(LEVEL_2_4_ROUTE, { rows, rules: LEVEL_2_4_PROFILE.rules })
    expect([run.won, run.deaths, run.echoesPlaced]).toEqual([true, 0, 5])
    expect(LEVEL_2_4_ROWS.join('').split('c')).toHaveLength(4)
    expect([COIN_COLS.yard, COIN_COLS.roof, COIN_COLS.channel]).toEqual([40, 105, 202])
    expect([YARD.fromCol, GATE.col, PRACTICE.dockEnd]).toEqual([28, 100, 130])
  })

  it('leaves the ferry and the way out to the Echo: without the key the route never leaves the yard', () => {
    const flat = LEVEL_2_4_ROUTE.map((move) => ({ ...move, echo: false }))
    const sim = createSim(MAP, undefined, LEVEL_2_4_PROFILE.rules)
    const driver = createRouteDriver(flat)
    for (let f = 0; f < 600; f++) stepSim(sim, driver.input(sim))
    expect(sim.field.echoes).toHaveLength(0)
    expect(sim.player.x).toBeLessThan(42 * TILE)
  })
})
