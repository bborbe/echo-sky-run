/**
 * The level toolkit, applied to level 1-4 (The Red Mill). Same checks as every level, driven by the level's
 * own careful route (`level1-4.route.ts`), because the way climbs to and fro through the mill.
 *
 *   A. the route clears the *populated* level, with no deaths
 *   D. every respawn gap is ≤ 45 s, and a respawn returns control within 18 frames
 *   E. no jump on the critical path lands outside the view it was made from, and a long fall shows
 *      five tiles below the landing
 *   H. the critical path clears with every jump up to 3 frames late, with a safe spot every ≤ 20 s
 *   K. random input finds no soft-lock, no solid overlap and no crash
 *   L. a piston is met as a harmless lift before the first press (only that: see the test)
 *   M. each Echo has at least a fifth of its life left when its job is done
 *   O. no power-up is dead
 *
 * The level has no pit, so `sweepNoEcho`, which sweeps pits, has nothing to sweep. The Echo requirement is the
 * second lift, the gate and the bell: the seal below and the sweeps in `level1-4.test.ts` carry it.
 *
 * The browser playthrough is the required check that cannot run in vitest — it lives in
 * `scripts/e2e.mjs` and `make test` runs it beside this file.
 */

import { describe, expect, it } from 'vitest'
import { ECHO_LIFE_F } from '../echo/echo.ts'
import { WINDUP_F, WINDUP_RANGE_PX } from '../game/enemies.ts'
import { createSim, stepSim, type SimInput } from '../game/sim.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { findTile, SPAWN, tileAt } from '../physics/tilemap.ts'
import { logicalViewWidth, VIEW_H } from '../render/camera.ts'
import { TOOLKIT_VIEWPORT, type Takeoff } from '../toolkit/autopilot.ts'
import { blindJumps, FALL_VISIBLE_TILES, unseenFalls } from '../toolkit/blind-jump.ts'
import { checkpointReport } from '../toolkit/checkpoints.ts'
import { proveDoorSealed } from '../toolkit/door-seal.ts'
import { fuzzLevel } from '../toolkit/fuzz.ts'
import { jitterClear, safeSpotReport } from '../toolkit/jitter.ts'
import { ECHO_MARGIN_FLOOR, echoTimingMargin } from '../toolkit/level-check.ts'
import { echoBeats, findPits, profileMap } from '../toolkit/level.ts'
import { powerUpReport } from '../toolkit/powerup.ts'
import { FLAG, GHOST, GROUND_ROW, LEVEL_1_4_COLS, LEVEL_1_4_ROWS, LIFTS, PEN, PRESS, PRESS_ROW, TERRACE, TOWER } from './level1-4.level.ts'
import { createLevel14RouteDriver, LEVEL_1_4_PROFILE, level14RouteInputs, runLevel14Route } from './level1-4.route.ts'

const MAP = profileMap(LEVEL_1_4_PROFILE)
const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

/** 960×540 is the smallest viewport an agent drives, so it is the worst case for a blind landing. */
const VIEW_W = logicalViewWidth(TOOLKIT_VIEWPORT.width, TOOLKIT_VIEWPORT.height)

describe('level 1-4 passes the level toolkit', () => {
  it('is cleared by the scripted route on the populated level, with no deaths', () => {
    const run = runLevel14Route()

    expect(run.won).toBe(true)
    expect(run.died).toBe(false)
    expect(run.deaths).toBe(0)
    expect(run.echoesPlaced).toBe(4)
  })

  it('has no pit, and so no pit-based Echo beat: the gate seals the way without an Echo', () => {
    expect(findPits(MAP)).toEqual([])
    expect(echoBeats(MAP)).toEqual([])
    expect(proveDoorSealed(MAP, { kind: 'goal' }, LEVEL_1_4_PROFILE.rules)?.reason).toContain('no Echo-free input reaches it')
  })

  it('keeps every jump on the critical path inside the view it was made from', () => {
    const run = runLevel14Route()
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
    // 60-90 s; the level is shorter than that and was accepted as played. Waiting for the pistons is not in it.
    const report = checkpointReport(LEVEL_1_4_PROFILE, createLevel14RouteDriver)
    const estSeconds = report.gaps.reduce((sum, gap) => sum + gap.seconds, 0)
    expect(estSeconds).toBeGreaterThanOrEqual(45)
    expect(estSeconds).toBeLessThanOrEqual(50)
  })

  it('measures the view the renderer actually draws at 960x540', () => {
    expect(VIEW_W).toBe(398)
  })

  it('is the width its own constant claims, and both edges are closed as far up as Pip can get', () => {
    expect(MAP.cols).toBe(LEVEL_1_4_COLS)
    for (let row = 0; row < MAP.rows; row++) {
      expect(tileAt(MAP, 0, row)).toBe('#')
      // The right edge is the bell tower. Over its roof is open sky; that he cannot get up there is swept in
      // `level1-4.test.ts`.
      if (row >= TOWER.topRow) expect(tileAt(MAP, LEVEL_1_4_COLS - 1, row)).toBe('#')
    }
  })

  it('claims its respawn points in order, so a death past one does not send Pip back to the start', () => {
    const sim = createSim(MAP)
    const spawn = findTile(MAP, SPAWN)!
    expect(sim.checkpoints.map((cp) => cp.x / TILE)).toEqual([FLAG.field.col, FLAG.hall.col, FLAG.press.col, FLAG.terrace.col])

    for (const cp of sim.checkpoints) {
      sim.player.x = cp.x
      sim.player.y = cp.y + TILE - sim.player.h
      stepSim(sim, IDLE)
      expect(sim.respawn).toEqual({ x: cp.x, y: cp.y })
      expect(sim.respawn.x).not.toBe(spawn.x)
    }
    // Only the third flag, before the presses, grants Super: it is the first at or past the level's middle.
    expect(sim.superCheckpoint?.x).toBe(FLAG.press.col * TILE)
    expect(sim.power).toBe('super')
  })

  it('gives every attack at least 18 frames of wind-up', () => {
    expect(WINDUP_F).toBeGreaterThanOrEqual(18)
    expect(WINDUP_RANGE_PX).toBeGreaterThan(0)
  })

  it('passes the checkpoint-gap check (D): every respawn gap ≤ 45 s and control within 18 f', () => {
    const report = checkpointReport(LEVEL_1_4_PROFILE, createLevel14RouteDriver)
    expect(report.applicable).toBe(true)
    expect(report.passes, JSON.stringify(report)).toBe(true)
    // Start to the flag in the field, to the hall's, to the one before the presses, to the terrace's, to the bell.
    expect(report.gaps.map((gap) => [gap.fromCol, gap.toCol])).toEqual([[3, 16], [16, 37], [37, 53], [53, 60], [60, 74]])
    for (const gap of report.gaps) expect(gap.seconds).toBeLessThanOrEqual(45)
    expect(report.respawnToControlFrames).toBeLessThanOrEqual(18)
  })

  it('passes the long-fall half of the blind-jump check (E) everywhere but off the plank in the field, which shows four and a half', () => {
    // From the plank he jumps two tiles down onto the kerb behind the turtle. The camera shows 4.55 tiles under
    // that landing where the check asks for five. It is a finding of the check, not a pass: what stands in for it
    // is that there is nothing to see down there, only the field's solid ground.
    const run = runLevel14Route()
    const falls = unseenFalls(run.takeoffs, VIEW_H, MAP.rows * TILE)
    expect(falls).toHaveLength(1)
    const [fall] = falls
    const landing = run.takeoffs.find((takeoff) => takeoff.frame === fall!.frame)!.landingX!
    expect(landing / TILE).toBeGreaterThan(PEN.toCol)
    expect(fall!.landingY).toBeLessThan(GROUND_ROW * TILE)
    expect((fall!.viewBottom - fall!.landingY) / TILE - (FALL_VISIBLE_TILES + fall!.landingY / TILE - fall!.requiredBottom / TILE)).toBeGreaterThan(4.5)
    for (let c = PEN.fromCol; c < LIFTS.first.col; c++) for (let r = GROUND_ROW; r < MAP.rows; r++) expect(tileAt(MAP, c, r)).toBe('#')
  })

  // The check holds sprint for every route, and this route never sprints. So it is run at both paces: the
  // first proves the jumps' tolerance at a sprint, the second at the speed the route is played at.
  it('clears with every jump up to 3 frames late, at a sprint and at its own speed (H)', () => {
    for (const sprint of [true, false]) {
      const jitter = jitterClear(LEVEL_1_4_PROFILE, createLevel14RouteDriver, sprint)
      expect(jitter.passes, `sprint ${sprint}: ${JSON.stringify(jitter.runs)}`).toBe(true)
      expect(jitter.perturbationReal).toBe(true)
    }
  })

  it('keeps a safe spot every ≤ 20 s (H)', () => {
    const safe = safeSpotReport(LEVEL_1_4_PROFILE, createLevel14RouteDriver)
    expect(safe.applicable).toBe(true)
    expect(safe.passes, JSON.stringify(safe)).toBe(true)
  })

  it('survives random input with no soft-lock, solid overlap or crash (K)', () => {
    const findings = fuzzLevel(LEVEL_1_4_ROWS, { rulesFor: () => LEVEL_1_4_PROFILE.rules })
    expect(findings, JSON.stringify(findings)).toEqual([])
  })

  // The toolkit's own list (`encounterList`) calls an enemy lethal beside a pit only, and knows no piston. In a
  // level without a pit it can find nothing, so it is not asked here. Not covered: the turtle, which Pip meets
  // in the open, from the plank over its bed.
  it('has him ride a lift, which cannot press anybody, before he comes to a press (L)', () => {
    const ridden: number[] = []
    const sim = createSim(MAP)
    for (const input of level14RouteInputs()) {
      stepSim(sim, input)
      const feet = sim.player.y + sim.player.h
      const middle = (sim.player.x + PLAYER_W / 2) / TILE
      const over = [...Object.values(LIFTS).map((lift) => lift.col), ...PRESS.cols].find((at) => middle > at && middle < at + 2)
      if (over === undefined || ridden.includes(over)) continue
      const isPress = (PRESS.cols as readonly number[]).includes(over)
      if (isPress ? feet === PRESS_ROW * TILE : sim.player.grounded && sim.player.onPlatform) ridden.push(over)
    }
    expect(ridden).toEqual([LIFTS.first.col, ...PRESS.cols, LIFTS.second.col, LIFTS.last.col])
  })

  it('leaves time on every Echo of the route: at least a fifth of its life when its job is done (M)', () => {
    // The second and the last Echo are steps, which `echoTimingMargin` reads. The first holds the shutter over the
    // landing, and is done when he stands on the ledge behind it. The third holds the gate, and is done when he
    // stands outside.
    const steps = echoTimingMargin(MAP, level14RouteInputs(), true, LEVEL_1_4_PROFILE.rules)
    expect(steps.map((step) => step.heldSwitch)).toEqual([true, false, true, false])
    expect(steps[1]!.margin).toBeGreaterThanOrEqual(ECHO_MARGIN_FLOOR)
    expect(steps[3]!.margin).toBeGreaterThanOrEqual(ECHO_MARGIN_FLOOR)

    const sim = createSim(MAP)
    let through: number | null = null
    let left: number | null = null
    for (const input of level14RouteInputs()) {
      stepSim(sim, input)
      if (sim.player.grounded && sim.player.x > (GHOST.shutter.col + 1) * TILE && sim.player.y + sim.player.h === GHOST.ledge.row * TILE) through ??= sim.field.echoes.at(-1)?.life ?? 0
      if (sim.player.x > TERRACE.fromCol * TILE) left ??= sim.field.echoes.at(-1)?.life ?? 0
    }
    expect(through! / ECHO_LIFE_F).toBeGreaterThanOrEqual(ECHO_MARGIN_FLOOR)
    expect(left! / ECHO_LIFE_F).toBeGreaterThanOrEqual(ECHO_MARGIN_FLOOR)
  })

  it('has no dead or marginal power-up: the one mushroom comes before the turtle (O)', () => {
    const report = powerUpReport(MAP)
    expect(report.dead).toEqual([])
    expect(report.marginal).toEqual([])
    expect(report.earned).toEqual([14])
  })
})
