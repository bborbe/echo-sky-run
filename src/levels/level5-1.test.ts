/**
 * Level 5-1 "Borrowed Time": what makes the accepted room `test-5-1` a level. The room's own proofs (every room's way,
 * the wasted ghosts, what must not be possible) stand in `test/test-5-1*.test.ts` and play the same map.
 */

import { describe, expect, it } from 'vitest'
import { medalFor } from '../game/medals.ts'
import { createSim, stepSim, type SimInput } from '../game/sim.ts'
import { TILE } from '../physics/constants.ts'
import { parseLevel, SPAWN, findTile, isSolid, tileAt } from '../physics/tilemap.ts'
import { Camera, logicalViewWidth, lookRight } from '../render/camera.ts'
import { TOOLKIT_VIEWPORT } from '../toolkit/autopilot.ts'
import { blindJumps } from '../toolkit/blind-jump.ts'
import { checkpointReport } from '../toolkit/checkpoints.ts'
import { safeSpotReport } from '../toolkit/jitter.ts'
import { fuzzLevel } from '../toolkit/fuzz.ts'
import { findLevel } from './catalogue.ts'
import { simRulesFor } from './sim-rules.ts'
import { ROOM_5_1_COLS as C } from './test/test-5-1.level.ts'
import { FLAG_COLS, LEVEL_5_1_ROWS, LEVEL_META } from './level5-1.level.ts'
import { LEVEL_5_1_REPLAY } from './level5-1.replay.ts'
import { createLevel51RouteDriver, LEVEL_5_1_PROFILE, level51RouteInputs, runLevel51CoinRoute, runLevel51Route } from './level5-1.route.ts'
import { LEVEL_5_1_AUTOPILOT_FRAMES, LEVEL_5_1_MEDAL_TIMES } from './level5-1.times.ts'
import { recordLevelRun } from './record.ts'
import { decodeInputs } from './replay-format.ts'
import { replayLocked } from './replay-lock.ts'
import { findTestRoom } from './test-rooms.ts'

const MAP = parseLevel(LEVEL_5_1_ROWS)
const VIEW_W = logicalViewWidth(TOOLKIT_VIEWPORT.width, TOOLKIT_VIEWPORT.height)
const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

describe('level 5-1 is the accepted room', () => {
  it('has the room’s own rows, lamps, rules, glass and music, and World 5’s look', () => {
    const level = findLevel('5-1')!
    const room = findTestRoom('test-5-1')!
    expect(level.rows).toBe(room.rows)
    expect(level.echoRooms).toBe(room.echoRooms)
    expect(level.glassCases).toBe(room.glassCases)
    expect(level.music).toBe('world-5')
    expect(simRulesFor('5-1')).toEqual(simRulesFor('test-5-1'))
    expect(level.artKit?.name).toBe('crown-of-hours')
    expect([level.set, level.name, level.role]).toEqual(['WORLD 5', 'BORROWED TIME', 'intro'])
  })

  it('stands its furniture on ground and in the open, and hangs nothing in a wall', () => {
    for (const d of LEVEL_META.artKit.decor!) {
      if (d.kind === 'hourglass') {
        const col = Math.floor(d.col)
        expect(isSolid(tileAt(MAP, col, d.floorRow)), `floor under the hourglass at ${d.col}`).toBe(true)
        for (const row of [d.floorRow - 1, d.floorRow - 2]) expect(isSolid(tileAt(MAP, col, row)), `hourglass at ${d.col}`).toBe(false)
      } else expect(isSolid(tileAt(MAP, Math.floor(d.col), Math.floor(d.row))), `${d.kind} at ${d.col},${d.row}`).toBe(false)
    }
  })
})

describe('the routes and the medals of 5-1', () => {
  it('clears without a death, with one ghost in every room, in the stored time', () => {
    const run = runLevel51Route()
    expect([run.won, run.deaths, run.echoesPlaced, run.frames]).toEqual([true, 0, 7, LEVEL_5_1_AUTOPILOT_FRAMES])
  })

  it('takes all three Relic Coins in one run, with one ghost more', () => {
    const run = runLevel51CoinRoute()
    expect([run.won, run.deaths, run.echoesPlaced, run.coinsCollected]).toEqual([true, 0, 8, 3])
  })

  it('stores the four thresholds of the normal formula: a normal clear, the silver time, is over a minute', () => {
    expect(LEVEL_5_1_MEDAL_TIMES).toEqual({ author: 2837, gold: 3782, silver: 4728, bronze: 5673 })
    expect(LEVEL_5_1_MEDAL_TIMES.silver / 60).toBeGreaterThanOrEqual(60)
    // A new player's smooth run of the room, 2026-12-24: 75.2 s.
    expect(medalFor(Math.round(75.2 * 60), LEVEL_5_1_MEDAL_TIMES)).toBe('silver')
  })
})

describe('golden replay of level 5-1', () => {
  const inputs = decodeInputs(LEVEL_5_1_REPLAY.inputs)

  it('replays the recorded run to the same frame-exact finish', () => {
    expect(inputs).toHaveLength(LEVEL_5_1_REPLAY.frames)
    const sim = createSim(MAP, undefined, LEVEL_5_1_PROFILE.rules)
    for (const input of inputs) stepSim(sim, input)
    const { x, y, vx, vy } = sim.player
    expect(sim.goalReached).toBe(true)
    expect({ x, y, vx, vy, score: sim.score, deaths: sim.deaths }).toEqual(LEVEL_5_1_REPLAY.finish)
  })

  it('fails when a single input frame is altered', () => {
    const press = inputs.findIndex((input) => input.jumpPressed)
    const sim = createSim(MAP, undefined, LEVEL_5_1_PROFILE.rules)
    inputs.forEach((input, i) => stepSim(sim, i === press ? { ...input, jumpPressed: false } : input))
    expect(sim.goalReached && sim.player.x === LEVEL_5_1_REPLAY.finish.x).toBe(false)
  })

  it('is what the recorder emits, on the level’s own populated map', () => {
    expect(recordLevelRun(LEVEL_5_1_PROFILE, (rows, record) => runLevel51Route({ rows, record }), LEVEL_5_1_ROWS)).toEqual(LEVEL_5_1_REPLAY)
  })

  it('crosses every flag on the recorded frame', () => {
    const lock = replayLocked(MAP, inputs, LEVEL_META.sectionBounds, LEVEL_5_1_PROFILE.rules)
    expect(lock.sections.map((s) => s.frame)).toEqual(LEVEL_5_1_REPLAY.sections.map((s) => s.frame))
  })
})

describe('level 5-1 passes the level toolkit', () => {
  it('keeps every jump on its way inside the view it was made from (E)', () => {
    const run = runLevel51Route()
    expect(run.takeoffs.length).toBeGreaterThanOrEqual(8)
    expect(blindJumps(run.takeoffs, VIEW_W)).toEqual([])
  })

  it('shows the far bank of the wide pit to Pip standing at its edge', () => {
    const x = C.pitFirst * TILE - 20
    const cam = new Camera()
    cam.setViewWidth(VIEW_W)
    const look = (looks: typeof LEVEL_META.looks | undefined): number => {
      for (let f = 0; f < 90; f++) cam.update(x, 274, 14, MAP.cols * TILE, MAP.rows * TILE, 0, true, 1, undefined, lookRight(looks, x))
      return cam.x + VIEW_W
    }
    expect(look(undefined), 'the plain view hides it').toBeLessThan(C.farFirst * TILE)
    expect(look(LEVEL_META.looks)).toBeGreaterThanOrEqual((C.farFirst + 2) * TILE)
    expect(x - cam.x, 'Pip stays in the picture').toBeGreaterThanOrEqual(32)
  })

  it('claims its flags in order, so a death past one does not send Pip back to the start', () => {
    const sim = createSim(MAP, undefined, LEVEL_5_1_PROFILE.rules)
    expect(sim.checkpoints.map((cp) => cp.x / TILE)).toEqual(FLAG_COLS)
    for (const cp of sim.checkpoints) {
      sim.player.x = cp.x
      sim.player.y = cp.y + TILE - sim.player.h
      stepSim(sim, IDLE)
      expect(sim.respawn).toEqual({ x: cp.x, y: cp.y })
      expect(sim.respawn.x).not.toBe(findTile(MAP, SPAWN)!.x)
    }
  })

  it('keeps every respawn gap under 45 s, and a safe spot every 20 s (D, H)', () => {
    const report = checkpointReport(LEVEL_5_1_PROFILE, createLevel51RouteDriver)
    expect(report.passes, JSON.stringify(report)).toBe(true)
    expect(report.gaps).toHaveLength(7)
    const safe = safeSpotReport(LEVEL_5_1_PROFILE, createLevel51RouteDriver, 'route')
    expect(safe.passes, JSON.stringify(safe)).toBe(true)
  })

  it('survives random input with no soft-lock, solid overlap or crash, in every room (K)', () => {
    const findings = fuzzLevel(LEVEL_5_1_ROWS, {
      runs: 32,
      spots: [5, 40, 84, 110, 132, 160, 190].map((col) => ({ col, row: 17 })),
      rulesFor: () => LEVEL_5_1_PROFILE.rules,
    })
    expect(findings, JSON.stringify(findings)).toEqual([])
  })

  it('hands the browser the same run', () => {
    expect(level51RouteInputs()).toHaveLength(LEVEL_5_1_AUTOPILOT_FRAMES)
  })
})
