/**
 * The level toolkit, applied to level 1-2 (The Millrace). Same checks as every level, driven by the
 * level's own scripted route (`level1-2.route.ts`), because the way turns round three times.
 *
 *   A. the route clears the *populated* level, with no deaths
 *   D. every respawn gap is ≤ 45 s, and a respawn returns control within 18 frames
 *   E. no jump on the critical path lands outside the view it was made from, and a long fall shows
 *      five tiles below the landing
 *   H. the critical path clears with every jump up to 3 frames late, with a safe spot every ≤ 20 s
 *   K. random input finds no soft-lock, no solid overlap and no crash
 *   L. every mechanic is met safely before its first lethal use
 *   M. each Echo has at least a fifth of its life left when its job is done
 *   O. no power-up is dead
 *
 * The level has no pit, so `sweepNoEcho`, which sweeps pits, has nothing to sweep. The Echo requirement is
 * the gates: the gate tests below and the proof in `level1-2.test.ts` carry it.
 *
 * The browser playthrough is the required check that cannot run in vitest — it lives in
 * `scripts/e2e.mjs` and `make test` runs it beside this file.
 */

import { describe, expect, it } from 'vitest'
import { ECHO_LIFE_F } from '../echo/echo.ts'
import { WINDUP_F, WINDUP_RANGE_PX } from '../game/enemies.ts'
import { createSim, stepSim } from '../game/sim.ts'
import { stepSwitches } from '../game/switches.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { findTile, isSolid, SPAWN, tileAt } from '../physics/tilemap.ts'
import { logicalViewWidth, VIEW_H } from '../render/camera.ts'
import { TOOLKIT_VIEWPORT, type Takeoff } from '../toolkit/autopilot.ts'
import { blindJumps, unseenFalls } from '../toolkit/blind-jump.ts'
import { checkpointReport } from '../toolkit/checkpoints.ts'
import { encounterList, firstLethalBeforeSafe } from '../toolkit/encounters.ts'
import { fuzzLevel } from '../toolkit/fuzz.ts'
import { jitterClear, safeSpotReport } from '../toolkit/jitter.ts'
import { ECHO_MARGIN_FLOOR, echoTimingMargin } from '../toolkit/level-check.ts'
import { echoBeats, findPits, profileMap } from '../toolkit/level.ts'
import { powerUpReport } from '../toolkit/powerup.ts'
import { GATE, LEVEL_1_2_COLS, LEVEL_1_2_ROWS, SWITCH } from './level1-2.level.ts'
import { createLevel12RouteDriver, LEVEL_1_2_PROFILE, level12RouteInputs, runLevel12Route } from './level1-2.route.ts'

const MAP = profileMap(LEVEL_1_2_PROFILE)
const GATES = ['granary', 'cellar', 'race'] as const

/** 960×540 is the smallest viewport an agent drives, so it is the worst case for a blind landing. */
const VIEW_W = logicalViewWidth(TOOLKIT_VIEWPORT.width, TOOLKIT_VIEWPORT.height)

describe('level 1-2 passes the level toolkit', () => {
  it('is cleared by the scripted route on the populated level, with no deaths', () => {
    const run = runLevel12Route()

    expect(run.won).toBe(true)
    expect(run.died).toBe(false)
    expect(run.deaths).toBe(0)
    expect(run.echoesPlaced).toBe(4)
  })

  it('has no pit, and so no pit-based Echo beat: the Echo requirement is the gates', () => {
    expect(findPits(MAP)).toEqual([])
    expect(echoBeats(MAP)).toEqual([])
  })

  it('keeps every jump on the critical path inside the view it was made from', () => {
    const run = runLevel12Route()
    expect(run.takeoffs.length).toBeGreaterThan(2)

    expect(blindJumps(run.takeoffs, VIEW_W)).toEqual([])
  })

  it('has a blind-jump check that actually fires: a planted off-screen landing is flagged', () => {
    // A check that cannot fire is worse than no check. This is the known-positive control.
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
    // The guide's fallback when no designer run exists is path pixels ÷ WALK_MAX. The way winds, so the
    // path is the route's, not the distance from spawn to flag. The guide asks for 60-90 s; the level is
    // shorter than that and was accepted as played.
    const report = checkpointReport(LEVEL_1_2_PROFILE, createLevel12RouteDriver)
    const estSeconds = report.gaps.reduce((sum, gap) => sum + gap.seconds, 0)
    expect(estSeconds).toBeGreaterThanOrEqual(40)
    expect(estSeconds).toBeLessThanOrEqual(60)
  })

  it('measures the view the renderer actually draws at 960x540', () => {
    expect(VIEW_W).toBe(398)
  })

  it('is the width its own metadata claims', () => {
    expect(MAP.cols).toBe(LEVEL_1_2_COLS)
  })

  it('hangs three gears and shuts all three gates at the start, each standing on its floor', () => {
    const sim = createSim(MAP)
    expect(sim.switches.switches).toHaveLength(3)
    // The big sluice is three doors abreast.
    expect(sim.switches.doors).toHaveLength(5)
    for (const door of sim.switches.doors) {
      expect(door.open).toBe(false)
      expect(door.latches).toBe(false)
      expect(door.h).toBe(48)
      expect(isSolid(tileAt(MAP, door.x / TILE, (door.y + door.h) / TILE))).toBe(true)
    }
  })

  it('seals every gate into its frame, so it cannot be jumped over or walked around', () => {
    for (const name of GATES) {
      const { fromCol, toCol, fromRow, toRow } = GATE[name]
      for (let col = fromCol; col <= toCol; col++) {
        expect(isSolid(tileAt(MAP, col, fromRow - 1)), `${name}: over col ${col}`).toBe(true)
        expect(isSolid(tileAt(MAP, col, toRow + 1)), `${name}: under col ${col}`).toBe(true)
      }
    }
  })

  it('opens a gate only while its gear is held, so an Echo is what holds it', () => {
    for (const name of GATES) {
      const sim = createSim(MAP)
      const held = { x: SWITCH[name].col * TILE, y: SWITCH[name].row * TILE, w: 12, h: 14 }
      const away = { x: 36 * TILE, y: 12 * TILE, w: 12, h: 14 }
      const open = (): boolean[] =>
        sim.switches.doors.filter((d) => d.x >= GATE[name].fromCol * TILE && d.x <= GATE[name].toCol * TILE).map((d) => d.open)
      const all = (value: boolean): boolean[] => open().map(() => value)

      stepSwitches(sim.switches, away, [])
      expect(open(), name).toEqual(all(false))
      stepSwitches(sim.switches, held, [])
      expect(open(), name).toEqual(all(true))
      // Pip walks off; the Echo left in the gear keeps holding it, which is the level's whole lesson.
      stepSwitches(sim.switches, away, [held])
      expect(open(), name).toEqual(all(true))
      stepSwitches(sim.switches, away, [])
      expect(open(), name).toEqual(all(false))
    }
  })

  it('claims its respawn points in order, so a death past one does not send Pip back to the start', () => {
    const sim = createSim(MAP)
    const spawn = findTile(MAP, SPAWN)!
    expect(sim.checkpoints.map((cp) => cp.x / TILE)).toEqual([6, 29, 49])

    for (const cp of sim.checkpoints) {
      sim.player.x = cp.x
      sim.player.y = cp.y + TILE - sim.player.h
      stepSim(sim, { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false })
      expect(sim.respawn).toEqual({ x: cp.x, y: cp.y })
      expect(sim.respawn.x).not.toBe(spawn.x)
    }
  })

  it('gives every attack at least 18 frames of wind-up', () => {
    // The engine's wind-up is an approach trigger: the hit lands WINDUP_F frames after the enemy
    // notices Pip. The criterion's 18-frame floor is read off this constant, not guessed.
    expect(WINDUP_F).toBeGreaterThanOrEqual(18)
    expect(WINDUP_RANGE_PX).toBeGreaterThan(0)
  })

  it('passes the checkpoint-gap check (D): every respawn gap ≤ 45 s and control within 18 f', () => {
    const report = checkpointReport(LEVEL_1_2_PROFILE, createLevel12RouteDriver)
    expect(report.applicable).toBe(true)
    expect(report.passes, JSON.stringify(report)).toBe(true)
    // Start to the shaft, to the cellar's flag, to the loft's, to the goal.
    expect(report.gaps.map((gap) => [gap.fromCol, gap.toCol])).toEqual([[36, 6], [6, 29], [29, 49], [49, 27]])
    for (const gap of report.gaps) expect(gap.seconds).toBeLessThanOrEqual(45)
    expect(report.respawnToControlFrames).toBeLessThanOrEqual(18)
  })

  it('passes the long-fall half of the blind-jump check (E): five tiles below every landing', () => {
    expect(unseenFalls(runLevel12Route().takeoffs, VIEW_H, MAP.rows * TILE)).toEqual([])
  })

  // The check holds sprint for every route, and 1-2's own route never sprints. So it is run at both paces:
  // the first proves the jumps' tolerance at a sprint, the second at the speed the route is played at.
  it('clears with every jump up to 3 frames late, at a sprint and at its own speed (H)', () => {
    for (const sprint of [true, false]) {
      const jitter = jitterClear(LEVEL_1_2_PROFILE, createLevel12RouteDriver, sprint)
      expect(jitter.passes, `sprint ${sprint}: ${JSON.stringify(jitter.runs)}`).toBe(true)
      expect(jitter.perturbationReal).toBe(true)
    }
  })

  it('keeps a safe spot every ≤ 20 s (H)', () => {
    const safe = safeSpotReport(LEVEL_1_2_PROFILE, createLevel12RouteDriver)
    expect(safe.applicable).toBe(true)
    expect(safe.passes, JSON.stringify(safe)).toBe(true)
  })

  it('survives random input with no soft-lock, solid overlap or crash (K)', () => {
    const findings = fuzzLevel(LEVEL_1_2_ROWS, { runs: 12, frames: 2400, rulesFor: () => LEVEL_1_2_PROFILE.rules })
    expect(findings, JSON.stringify(findings)).toEqual([])
  })

  it('meets every mechanic safely before its first lethal use (L)', () => {
    const encounters = encounterList(MAP)
    expect(encounters.length).toBeGreaterThan(0)
    expect(firstLethalBeforeSafe(encounters)).toEqual([])
  })

  it('leaves time on every Echo of the route: at least a fifth of its life when its job is done (M)', () => {
    // An Echo in a gear has done its job when Pip is clear of the gate. `echoTimingMargin` cannot see that:
    // it counts a held gear until the Echo is gone. It does read the one Echo that is a step, at the pit.
    const sim = createSim(MAP)
    const passed: Partial<Record<(typeof GATES)[number], number>> = {}
    for (const input of level12RouteInputs()) {
      stepSim(sim, input)
      const { x } = sim.player
      const life = sim.field.echoes[0]?.life ?? 0
      const feet = (sim.player.y + sim.player.h) / TILE
      if (x + PLAYER_W <= GATE.granary.fromCol * TILE && feet <= GATE.granary.toRow + 1) passed.granary ??= life
      if (x >= (GATE.cellar.toCol + 1) * TILE && feet > GATE.cellar.fromRow) passed.cellar ??= life
      if (x + PLAYER_W <= GATE.race.fromCol * TILE && x > 24 * TILE && feet === GATE.race.toRow + 1) passed.race ??= life
    }
    for (const name of GATES) expect((passed[name] ?? 0) / ECHO_LIFE_F, name).toBeGreaterThanOrEqual(ECHO_MARGIN_FLOOR)

    const step = echoTimingMargin(MAP, level12RouteInputs(), true, LEVEL_1_2_PROFILE.rules)[2]!
    expect(step.x).toBeGreaterThan(48 * TILE)
    expect(step.margin).toBeGreaterThanOrEqual(ECHO_MARGIN_FLOOR)
  })

  it('has no dead or marginal power-ups, because it has no `?` block at all (O)', () => {
    expect(powerUpReport(MAP)).toEqual({ dead: [], marginal: [], earned: [] })
  })
})
