/**
 * The level toolkit, applied to level 1-3 (Rooftop Ruse). Same checks as every level, driven by the level's
 * own careful route (`level1-3.route.ts`), because the way goes past the hatch and back.
 *
 *   A. the route clears the *populated* level, with no deaths
 *   D. every respawn gap is ≤ 45 s, and a respawn returns control within 18 frames
 *   E. no jump on the critical path lands outside the view it was made from, and a long fall shows
 *      five tiles below the landing
 *   H. the critical path clears with every jump up to 3 frames late, with a safe spot every ≤ 20 s
 *   K. random input finds no soft-lock, no solid overlap and no crash
 *   L. the Chaser-Bot is met behind a wall before one can get at Pip (only that: see the test)
 *   M. each Echo has at least a fifth of its life left when its job is done
 *   O. no power-up is dead
 *
 * The level has no pit, so `sweepNoEcho`, which sweeps pits, has nothing to sweep. The Echo requirement is
 * the bot: the sweeps in `level1-3.test.ts` and the search in `level1-3.search.slow.test.ts` carry it.
 *
 * The browser playthrough is the required check that cannot run in vitest — it lives in
 * `scripts/e2e.mjs` and `make test` runs it beside this file.
 */

import { describe, expect, it } from 'vitest'
import { ECHO_LIFE_F } from '../echo/echo.ts'
import { WINDUP_F, WINDUP_RANGE_PX } from '../game/enemies.ts'
import { createSim, stepSim, type SimInput } from '../game/sim.ts'
import { TILE } from '../physics/constants.ts'
import { CHASER_BOT, findTile, findTiles, isSolid, parseLevel, SPAWN, tileAt } from '../physics/tilemap.ts'
import { logicalViewWidth, VIEW_H } from '../render/camera.ts'
import { TOOLKIT_VIEWPORT, type Takeoff } from '../toolkit/autopilot.ts'
import { blindJumps, unseenFalls } from '../toolkit/blind-jump.ts'
import { checkpointReport } from '../toolkit/checkpoints.ts'
import { fuzzLevel } from '../toolkit/fuzz.ts'
import { jitterClear, safeSpotReport } from '../toolkit/jitter.ts'
import { ECHO_MARGIN_FLOOR, echoTimingMargin } from '../toolkit/level-check.ts'
import { echoBeats, findPits, profileMap } from '../toolkit/level.ts'
import { powerUpReport } from '../toolkit/powerup.ts'
import { COURT, FLAG, GLASSHOUSE, GUARD, LEVEL_1_3_COLS, LEVEL_1_3_ROWS } from './level1-3.level.ts'
import { createLevel13RouteDriver, LEVEL_1_3_PROFILE, level13RouteInputs, runLevel13Route } from './level1-3.route.ts'

const MAP = profileMap(LEVEL_1_3_PROFILE)
const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

/** 960×540 is the smallest viewport an agent drives, so it is the worst case for a blind landing. */
const VIEW_W = logicalViewWidth(TOOLKIT_VIEWPORT.width, TOOLKIT_VIEWPORT.height)

describe('level 1-3 passes the level toolkit', () => {
  it('is cleared by the scripted route on the populated level, with no deaths', () => {
    const run = runLevel13Route()

    expect(run.won).toBe(true)
    expect(run.died).toBe(false)
    expect(run.deaths).toBe(0)
    expect(run.echoesPlaced).toBe(3)
  })

  it('has no pit, and so no pit-based Echo beat: the Echo requirement is the bot', () => {
    expect(findPits(MAP)).toEqual([])
    expect(echoBeats(MAP)).toEqual([])
  })

  it('keeps every jump on the critical path inside the view it was made from', () => {
    const run = runLevel13Route()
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

  it('takes 45 to 50 s on the guide own `est.` base, measured along its own way', () => {
    // The guide's fallback when no designer run exists is path pixels ÷ WALK_MAX. The guide asks for
    // 60-90 s; the level is shorter than that and was accepted as played. It was 35 to 45 s before the guarded roof,
    // which makes the way longer on purpose: 47 s now.
    const report = checkpointReport(LEVEL_1_3_PROFILE, createLevel13RouteDriver)
    const estSeconds = report.gaps.reduce((sum, gap) => sum + gap.seconds, 0)
    expect(estSeconds).toBeGreaterThanOrEqual(45)
    expect(estSeconds).toBeLessThanOrEqual(50)
  })

  it('measures the view the renderer actually draws at 960x540', () => {
    expect(VIEW_W).toBe(398)
  })

  it('is the width its own metadata claims, and both edges are closed', () => {
    expect(MAP.cols).toBe(LEVEL_1_3_COLS)
    for (let row = 0; row < MAP.rows; row++) {
      expect(tileAt(MAP, 0, row)).toBe('#')
      expect(tileAt(MAP, LEVEL_1_3_COLS - 1, row)).toBe('#')
    }
  })

  it('claims its respawn points in order, so a death past one does not send Pip back to the start', () => {
    const sim = createSim(MAP, undefined, LEVEL_1_3_PROFILE.rules)
    const spawn = findTile(MAP, SPAWN)!
    expect(sim.checkpoints.map((cp) => cp.x / TILE)).toEqual([FLAG.square.col, FLAG.tower.col, FLAG.roof.col])

    for (const cp of sim.checkpoints) {
      sim.player.x = cp.x
      sim.player.y = cp.y + TILE - sim.player.h
      stepSim(sim, IDLE)
      expect(sim.respawn).toEqual({ x: cp.x, y: cp.y })
      expect(sim.respawn.x).not.toBe(spawn.x)
    }
    // Only the last flag grants Super. The one at the tower stands past the middle too; the level names the roof's.
    expect(sim.superCheckpoint?.x).toBe(FLAG.roof.col * TILE)
    expect(sim.power).toBe('super')
  })

  it('gives every attack at least 18 frames of wind-up', () => {
    expect(WINDUP_F).toBeGreaterThanOrEqual(18)
    expect(WINDUP_RANGE_PX).toBeGreaterThan(0)
  })

  it('passes the checkpoint-gap check (D): every respawn gap ≤ 45 s and control within 18 f', () => {
    const report = checkpointReport(LEVEL_1_3_PROFILE, createLevel13RouteDriver)
    expect(report.applicable).toBe(true)
    expect(report.passes, JSON.stringify(report)).toBe(true)
    // Start to the square's flag, to the tower's, to the roof's, to the goal.
    expect(report.gaps.map((gap) => [gap.fromCol, gap.toCol])).toEqual([[3, 44], [44, 58], [58, 80], [80, 108]])
    for (const gap of report.gaps) expect(gap.seconds).toBeLessThanOrEqual(45)
    expect(report.respawnToControlFrames).toBeLessThanOrEqual(18)
  })

  it('passes the long-fall half of the blind-jump check (E): five tiles below every landing', () => {
    expect(unseenFalls(runLevel13Route().takeoffs, VIEW_H, MAP.rows * TILE)).toEqual([])
  })

  // The check holds sprint for every route, and this route never sprints. So it is run at both paces: the
  // first proves the jumps' tolerance at a sprint, the second at the speed the route is played at.
  it('clears with every jump up to 3 frames late, at a sprint and at its own speed (H)', () => {
    for (const sprint of [true, false]) {
      const jitter = jitterClear(LEVEL_1_3_PROFILE, createLevel13RouteDriver, sprint)
      expect(jitter.passes, `sprint ${sprint}: ${JSON.stringify(jitter.runs)}`).toBe(true)
      expect(jitter.perturbationReal).toBe(true)
    }
  })

  it('keeps a safe spot every ≤ 20 s (H)', () => {
    const safe = safeSpotReport(LEVEL_1_3_PROFILE, createLevel13RouteDriver)
    expect(safe.applicable).toBe(true)
    expect(safe.passes, JSON.stringify(safe)).toBe(true)
  })

  it('survives random input with no soft-lock, solid overlap or crash (K)', () => {
    const findings = fuzzLevel(LEVEL_1_3_ROWS, { rulesFor: () => LEVEL_1_3_PROFILE.rules })
    expect(findings, JSON.stringify(findings)).toEqual([])
  })

  // The toolkit's own list (`encounterList`) calls an enemy lethal beside a pit only, and knows no Chaser-Bot and
  // no Gust-Wing. In a level without a pit it can find nothing, so it is not asked here. Not covered: the
  // Goomba and the Gust-Wing, which Pip meets in the open the first time.
  it('shows the Chaser-Bot behind a wall before one can get at Pip (L)', () => {
    /** The level's bots from left to right, the way Pip comes: true for one that open air connects to him. */
    const loose = (rows: readonly string[]): boolean[] => {
      const map = parseLevel(rows)
      const spawn = findTile(map, SPAWN)!
      const seen = new Set<string>()
      const queue: [number, number][] = [[spawn.x / TILE, spawn.y / TILE]]
      for (let next = queue.pop(); next !== undefined; next = queue.pop()) {
        const [c, r] = next
        if (c < 0 || c >= map.cols || r < -1 || r >= map.rows || seen.has(`${c},${r}`) || isSolid(tileAt(map, c, r))) continue
        seen.add(`${c},${r}`)
        queue.push([c - 1, r], [c + 1, r], [c, r - 1], [c, r + 1])
      }
      return findTiles(map, CHASER_BOT)
        .sort((a, b) => a.x - b.x)
        .map((bot) => seen.has(`${bot.x / TILE},${bot.y / TILE}`))
    }
    expect(loose(LEVEL_1_3_ROWS)).toEqual([false, true, true])
    // One pane out of the glasshouse, and the first bot he ever sees gets at him.
    const row = GLASSHOUSE.floorRow - 1
    const open = LEVEL_1_3_ROWS.map((line, r) => (r === row ? `${line.slice(0, GLASSHOUSE.fromCol)}.${line.slice(GLASSHOUSE.fromCol + 1)}` : line))
    expect(loose(open)).toEqual([true, true, true])
  })

  it('leaves time on every Echo of the route: at least a fifth of its life when its job is done (M)', () => {
    // The first Echo is a step, which `echoTimingMargin` reads. The second holds the shutter: its job is done when he
    // is through it, which `echoTimingMargin` cannot see, because it counts a held gear until the Echo is gone. The
    // third is the lure: its job is done when he is off the court's floor and on the balcony, out of the bot's reach.
    const steps = echoTimingMargin(MAP, level13RouteInputs(), true, LEVEL_1_3_PROFILE.rules)
    expect(steps).toHaveLength(3)
    expect(steps.map((step) => step.heldSwitch)).toEqual([false, true, false])
    expect(steps[0]!.margin).toBeGreaterThanOrEqual(ECHO_MARGIN_FLOOR)

    const sim = createSim(MAP, undefined, LEVEL_1_3_PROFILE.rules)
    let through: number | null = null
    let left: number | null = null
    let entered = false
    for (const input of level13RouteInputs()) {
      stepSim(sim, input)
      if (sim.player.x >= (GUARD.shutter.col + 1) * TILE) through ??= sim.field.echoes[0]?.life ?? 0
      const feet = (sim.player.y + sim.player.h) / TILE
      const inCourt = sim.player.x > COURT.fromCol * TILE && sim.player.x < COURT.toCol * TILE
      entered ||= inCourt && sim.player.grounded && feet === COURT.floorRow
      if (entered && sim.player.grounded && feet < COURT.floorRow) left ??= sim.field.echoes[0]?.life ?? 0
    }
    expect(through! / ECHO_LIFE_F).toBeGreaterThanOrEqual(ECHO_MARGIN_FLOOR)
    expect(left! / ECHO_LIFE_F).toBeGreaterThanOrEqual(ECHO_MARGIN_FLOOR)
  })

  it('has no dead or marginal power-up: the one mushroom comes before the first bot (O)', () => {
    const report = powerUpReport(MAP, LEVEL_1_3_PROFILE.rules)
    expect(report.dead).toEqual([])
    expect(report.marginal).toEqual([])
    expect(report.earned).toEqual([16])
  })
})
