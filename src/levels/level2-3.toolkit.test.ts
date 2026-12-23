/**
 * The level toolkit, applied to level 2-3 (Hook and Sail). Same checks as every level, driven by the level's own
 * careful route (`level2-3.route.ts`), because the general autopilot cannot climb a net or lure a gull.
 *
 *   A. the route clears the *populated* level, with no deaths
 *   C. no launch clears the sea without the Echo
 *   D. every respawn gap is ≤ 45 s, and a respawn returns control within 18 frames
 *   E. no jump on the critical path, off a net or off the ground, lands outside the view it was made from; one long
 *      fall shows its landing and too little below it, which is pinned here as a finding
 *   H. the critical path clears with every jump up to 3 frames late, with a safe spot every ≤ 20 s
 *   K. random input finds no soft-lock, no solid overlap and no crash
 *   M. at least a fifth of each Echo's life is left when its job is done — a lure's when he is past the enemy
 *   O. which power-ups are earned, and the one that is not
 *
 * The browser playthrough is the required check that cannot run in vitest — it lives in
 * `scripts/e2e.mjs` and `make test` runs it beside this file.
 */

import { describe, expect, it } from 'vitest'
import { ECHO_LIFE_F } from '../echo/echo.ts'
import { createSim, stepSim } from '../game/sim.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { findTile, isRigging, SPAWN, tileAt } from '../physics/tilemap.ts'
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
import { BOT, FLAG, FLAG_COLS, HATCH, HOP, LEVEL_2_3_ROWS, MOMENT, QUAY_ROW, SHIP, SHIP_ROW } from './level2-3.level.ts'
import {
  createLevel23RouteDriver, LEVEL_2_3_PROFILE, LEVEL_2_3_ROUTE, level23RouteInputs, runLevel23FastRoute, runLevel23Route,
} from './level2-3.route.ts'
import { LEVEL_2_3_SPEC } from './level2-3.spec.ts'
import { enemyFreeRows } from './record.ts'
import { createRouteDriver, runScriptedRoute, type RouteWaypoint } from './scripted-route.ts'
import { inHatch } from './test/test-2-3-player.ts'

const MAP = profileMap(LEVEL_2_3_PROFILE)
const IDLE = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

/** 960×540 is the smallest viewport an agent drives, so it is the worst case for a blind landing. */
const VIEW_W = logicalViewWidth(TOOLKIT_VIEWPORT.width, TOOLKIT_VIEWPORT.height)

describe('level 2-3 passes the level toolkit', () => {
  it('is cleared by the scripted route on the populated level, with no deaths', () => {
    const run = runLevel23Route()
    expect([run.won, run.died, run.deaths, run.echoesPlaced]).toEqual([true, false, 0, 3])
  })

  it('has one pit, the sea from the quay to the map’s end, which no launch clears without the Echo (C)', () => {
    // The ship hangs over the spawn's row, so the toolkit reads the sea on under her.
    expect(findPits(MAP).map((pit) => [pit.firstCol, pit.lastCol])).toEqual([[MOMENT.quayEnd, 172]])
    const beats = echoBeats(MAP)
    expect(beats).toHaveLength(1)
    // Launched from the top of the quay and the end of its plank, with Up held: the rigging counts when it is caught.
    const sweep = sweepNoEcho(MAP, beats[0]!)
    expect(sweep.attempts).toBeGreaterThan(100)
    expect(sweep.clears).toEqual([])
  })

  it('has a no-Echo sweep that sees the rigging: hung nearer to the quay it is caught, up to fourteen tiles away', () => {
    const { from, to } = MOMENT.rigging
    const clears = (gap: number): number => {
      const at = MOMENT.quayEnd + 1 + gap
      const rows = LEVEL_2_3_ROWS.map((row) => {
        const net = row.slice(from, to + 1)
        if (net !== 'R'.repeat(to - from + 1)) return row
        const bare = row.slice(0, from) + '.'.repeat(net.length) + row.slice(to + 1)
        return bare.slice(0, at) + net + bare.slice(at + net.length)
      })
      const map = profileMap({ ...LEVEL_2_3_PROFILE, rows })
      // The last tiles before the edge are enough: the longest flights start there. The test above sweeps them all.
      return sweepNoEcho(map, echoBeats(map)[0]!, 48).clears.length
    }
    expect(clears(2)).toBeGreaterThan(500)
    expect(clears(14)).toBeGreaterThan(0)
    // The shipped distance, by the same way of moving it.
    expect(clears(from - MOMENT.quayEnd - 1)).toBe(0)
  })

  it('keeps every jump on the critical path inside the view it was made from, the leaps off the nets too', () => {
    for (const run of [runLevel23Route(), runLevel23FastRoute()]) {
      // The hatch, over the bot, back, over the flag, three leaps between the nets, off the quay, into the rigging.
      expect(run.takeoffs.length).toBeGreaterThanOrEqual(9)
      expect(run.takeoffs.filter((t) => t.x >= HOP.nets[0].col * TILE - 8 && t.x < (HOP.nets[1].col + 1) * TILE)).toHaveLength(3)
      expect(blindJumps(run.takeoffs, VIEW_W)).toEqual([])
    }
  })

  it('has a blind-jump check that actually fires on a leap off a net: the long one, held right to the end', () => {
    const last = LEVEL_2_3_ROUTE.findLastIndex((move) => move.landX !== undefined)
    const far: RouteWaypoint[] = LEVEL_2_3_ROUTE.map((move, i) => (i === last ? { ...move, landX: undefined } : move))
    const run = runScriptedRoute(far, { rows: LEVEL_2_3_ROWS, rules: LEVEL_2_3_PROFILE.rules })
    expect(run.won).toBe(true)
    expect(blindJumps(run.takeoffs, VIEW_W)).toHaveLength(1)
    const planted: Takeoff = {
      frame: 0, x: 100, y: 176, viewLeft: 0, viewTop: 0, apexY: 176, landingFrame: 30, landingX: 500, landingY: 200,
    }
    expect(blindJumps([planted], VIEW_W)).toHaveLength(1)
  })

  // A FINDING, not a pass. Check E wants five rows below a long fall's landing in the picture. From the top of the
  // third net the quay's floor is in the picture, and next to nothing below it. The layout is the accepted one and
  // stays; there is solid quay below, no hazard. A second such fall, or a landing out of sight, turns this red.
  it('shows the landing of its one long fall, from the third net to the quay, but not five rows below it (E)', () => {
    const falls = unseenFalls(runLevel23Route().takeoffs, VIEW_H, MAP.rows * TILE)
    expect(falls).toHaveLength(1)
    const [fall] = falls
    expect(fall!.landingY + 14).toBe(QUAY_ROW * TILE)
    expect(fall!.viewBottom).toBeGreaterThan(QUAY_ROW * TILE)
    expect(fall!.viewBottom).toBeLessThan(fall!.requiredBottom)
    for (let row = QUAY_ROW; row < MAP.rows; row++) expect(tileAt(MAP, HOP.quayFromCol, row)).toBe('#')
  })

  it('takes 60 to 90 s on the guide own `est.` base, measured along its own way', () => {
    const report = checkpointReport(LEVEL_2_3_PROFILE, createLevel23RouteDriver)
    const estSeconds = report.gaps.reduce((sum, gap) => sum + gap.seconds, 0)
    expect(estSeconds).toBeGreaterThanOrEqual(60)
    expect(estSeconds).toBeLessThanOrEqual(90)
  })

  it('is as large as its layout says, and both edges are closed', () => {
    expect([MAP.cols, MAP.rows]).toEqual([174, 76])
    for (let row = 0; row < MAP.rows; row++) {
      expect(tileAt(MAP, 0, row)).toBe('#')
      expect(tileAt(MAP, MAP.cols - 1, row)).toBe('#')
    }
  })

  it('claims its respawn points in order, so a death past one does not send Pip back to the start', () => {
    const sim = createSim(MAP, undefined, LEVEL_2_3_PROFILE.rules)
    const spawn = findTile(MAP, SPAWN)!
    expect(sim.checkpoints.map((cp) => cp.x / TILE)).toEqual(FLAG_COLS)
    for (const cp of sim.checkpoints) {
      sim.player.x = cp.x
      sim.player.y = cp.y + TILE - sim.player.h
      stepSim(sim, IDLE)
      expect(sim.respawn).toEqual({ x: cp.x, y: cp.y })
      expect(sim.respawn.x).not.toBe(spawn.x)
    }
    // Only the zigzag's flag grants Super: it is the first at or past the level's middle.
    expect(sim.superCheckpoint?.x).toBe(FLAG.nets * TILE)
    expect(sim.power).toBe('super')
  })

  it('passes the checkpoint-gap check (D): every respawn gap ≤ 45 s and control within 18 f', () => {
    const report = checkpointReport(LEVEL_2_3_PROFILE, createLevel23RouteDriver)
    expect(report.applicable).toBe(true)
    expect(report.passes, JSON.stringify(report)).toBe(true)
    expect(report.gaps.map((gap) => [gap.fromCol, gap.toCol])).toEqual([[3, 16], [16, 45], [45, 63], [63, 94], [94, 123], [123, 169]])
    for (const gap of report.gaps) expect(gap.seconds).toBeLessThanOrEqual(45)
    expect(report.respawnToControlFrames).toBeLessThanOrEqual(18)
  })

  it('clears with every jump up to 3 frames late (H)', () => {
    const jitter = jitterClear(LEVEL_2_3_PROFILE, createLevel23RouteDriver, 'route')
    expect(jitter.passes, JSON.stringify(jitter.runs)).toBe(true)
    expect(jitter.perturbationReal).toBe(true)
  })

  it('keeps a safe spot every ≤ 20 s (H)', () => {
    const safe = safeSpotReport(LEVEL_2_3_PROFILE, createLevel23RouteDriver, 'route')
    expect(safe.applicable).toBe(true)
    expect(safe.passes, JSON.stringify([safe.longestSeconds])).toBe(true)
  })

  it('survives random input with no soft-lock, solid overlap or crash, on its nets, its quay and its ship (K)', () => {
    // A random player does not cross the sea, so the runs start from every flag and from the rigging as well.
    const nets = new Set<number>()
    let quayF = 0
    let shipF = 0
    const findings = fuzzLevel(LEVEL_2_3_ROWS, {
      runs: 32,
      spots: [{ col: 153, row: 20 }],
      rulesFor: () => LEVEL_2_3_PROFILE.rules,
      watch: ({ player: p }) => {
        const col = Math.floor((p.x + PLAYER_W / 2) / TILE)
        if (p.climb) nets.add(col)
        if (!p.grounded) return
        if (p.y + p.h === QUAY_ROW * TILE && col >= HOP.quayFromCol) quayF += 1
        if (p.y + p.h === SHIP_ROW * TILE && col >= SHIP.fromCol) shipF += 1
      },
    })
    expect(findings, JSON.stringify(findings)).toEqual([])
    for (const col of [11, 24, 37, HATCH.netFromCol, HATCH.col, BOT.netCol, ...HOP.nets.map((net) => net.col), 153]) {
      expect(nets.has(col), `the net at ${col}, of ${[...nets].join()}`).toBe(true)
    }
    expect(quayF).toBeGreaterThan(300)
    expect(shipF).toBeGreaterThan(0)
  })

  it('leaves time on every Echo of the route: at least a fifth of its life when its job is done (M)', () => {
    const line = echoMarginLine(LEVEL_2_3_SPEC, [])
    expect(line.status, line.detail).toBe('pass')
    expect(line.detail).toContain('3 Echoes')
    // The check ends an Echo's job at the first ground or net he reaches. For the ride that is the rigging.
    const steps = echoTimingMargin(MAP, level23RouteInputs(), true, LEVEL_2_3_PROFILE.rules)
    expect(steps).toHaveLength(3)
    expect(steps[2]!.margin).toBeGreaterThanOrEqual(ECHO_MARGIN_FLOOR)
    expect(steps[2]!.margin).toBeLessThan(0.6)

    // A lure's job goes on: at the hatch until he is over the gull's place, on the deck until the lift has taken
    // him three rows up, out of the bot's reach. Its Echo's life is read there.
    const sim = createSim(MAP, undefined, LEVEL_2_3_PROFILE.rules)
    const left: number[] = []
    let echoes = 0
    for (const input of level23RouteInputs()) {
      stepSim(sim, input)
      if (input.echoPressed) echoes += 1
      const feet = sim.player.y + sim.player.h
      const life = sim.field.echoes.at(-1)?.life ?? 0
      if (echoes === 1 && left.length === 0 && inHatch(sim)) left.push(life)
      if (echoes === 2 && left.length === 1 && sim.cargoRiding === 1 && feet <= 47 * TILE) left.push(life)
    }
    expect(left).toHaveLength(2)
    for (const life of left) expect(life / ECHO_LIFE_F).toBeGreaterThanOrEqual(ECHO_MARGIN_FLOOR)
  })

  it('has a margin check that fails a route which does not reach the goal', () => {
    const line = echoMarginLine({ ...LEVEL_2_3_SPEC, route: () => [] }, [])
    expect([line.status, line.detail]).toEqual(['fail', "the level's own route does not reach the goal, so its margins say nothing"])
  })

  it('has no dead mushroom: the one ? block stands before the flag that makes him Super (O)', () => {
    expect(powerUpReport(MAP)).toEqual({ earned: [41], marginal: [], dead: [] })
  })
})

describe('what the toolkit had to learn for 2-3', () => {
  it('leaves the net behind a gull standing when it takes the enemies out', () => {
    for (const rows of [stripEnemiesAndItems(LEVEL_2_3_ROWS), enemyFreeRows(LEVEL_2_3_ROWS)]) {
      expect(LEVEL_2_3_ROWS[HATCH.gullRow]![HATCH.col]).toBe('Y')
      expect(rows[HATCH.gullRow]![HATCH.col]).toBe('R')
      expect(rows.join('')).not.toMatch(/[kYr?]/)
    }
  })

  it('climbs with Up and leaps from net to net: without the key the same route stands before the first net', () => {
    const flat = LEVEL_2_3_ROUTE.map((move) => ({ ...move, up: false }))
    const sim = createSim(MAP, undefined, LEVEL_2_3_PROFILE.rules)
    const driver = createRouteDriver(flat)
    for (let f = 0; f < 600; f++) stepSim(sim, driver.input(sim))
    expect(sim.player.climb).toBe(false)
    expect(sim.player.x).toBeLessThan(12 * TILE)
    expect(isRigging(tileAt(MAP, 11, 70))).toBe(true)
  })
})
