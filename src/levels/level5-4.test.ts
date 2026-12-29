/**
 * Level 5-4 "The Eleventh Hour": what makes the accepted room `test-5-4` a level. The room's own proofs (every
 * room's way, the wrong ideas, what must not be possible) stand in `test/test-5-4*.test.ts` and play the same map.
 */

import { describe, expect, it } from 'vitest'
import { MEDAL_FACTOR, medalFor } from '../game/medals.ts'
import { claimedThisStep } from '../game/splits.ts'
import { createSim, stepSim } from '../game/sim.ts'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { levelDrawMeta } from '../render/draw-meta.ts'
import { resultsHeading, worldClearLine } from '../render/renderer.ts'
import { clearOutcome, findLevel, isLastLevelOfWorld, levelSet } from './catalogue.ts'
import { LEVEL_META as ROOM_META, ROOM_5_4_COLS as C } from './test/test-5-4.level.ts'
import { LEVEL_5_4_ROWS, LEVEL_META } from './level5-4.level.ts'
import { LEVEL_5_4_REPLAY } from './level5-4.replay.ts'
import { LEVEL_5_4_PROFILE, level54RouteInputs, runLevel54CoinRoute, runLevel54Route } from './level5-4.route.ts'
import { LEVEL_5_4_AUTOPILOT_FRAMES, LEVEL_5_4_MEDAL_TIMES } from './level5-4.times.ts'
import { recordLevelRun } from './record.ts'
import { decodeInputs } from './replay-format.ts'
import { replayLocked } from './replay-lock.ts'
import { simRulesFor } from './sim-rules.ts'
import { findTestRoom } from './test-rooms.ts'

const MAP = parseLevel(LEVEL_5_4_ROWS)

describe('level 5-4 is the accepted room', () => {
  it('has the room’s own rows, lamps, rules, looks and pictures, and World 5’s look and music', () => {
    const level = findLevel('5-4')!
    const room = findTestRoom('test-5-4')!
    expect(level.rows).toBe(room.rows)
    expect(level.echoRooms).toBe(room.echoRooms)
    expect(level.looks).toBe(room.looks)
    expect(level.music).toBe('world-5')
    expect(simRulesFor('5-4')).toEqual(simRulesFor('test-5-4'))
    expect(level.artKit?.name).toBe('crown-of-hours')
    expect([level.set, level.name, level.role]).toEqual(['WORLD 5', 'THE ELEVENTH HOUR', 'twist'])
  })
})

describe('the routes and the medals of 5-4', () => {
  it('clears without a death, with seven presses of the Echo key (none on the stair, two in step 3), in the stored time', () => {
    const run = runLevel54Route()
    expect([run.won, run.deaths, run.echoesPlaced, run.frames]).toEqual([true, 0, 7, LEVEL_5_4_AUTOPILOT_FRAMES])
  })

  it('takes all three Relic Coins in one run: the wheel’s, the shelf’s in the slime’s empty nest, and the stream’s', () => {
    const run = runLevel54CoinRoute()
    expect([run.won, run.deaths, run.coinsCollected]).toEqual([true, 0, 3])
    // The three coins of the joined map: (16,28) the wheel, (71,24) the shelf, (158,23) the stream under the walk.
    const coins = createSim(MAP, undefined, LEVEL_5_4_PROFILE.rules).relicCoins.coins.map((c) => [c.x / TILE, c.y / TILE])
    // The map scan order: row 23 (the stream), row 24 (the shelf), row 28 (the wheel).
    expect(coins).toEqual([
      [C.coin4.col, C.coin4.row],
      [C.coin3.col, C.coin3.row],
      [C.coin1.col, C.coin1.row],
    ])
  })

  it('stores the four thresholds of the normal formula: the silver time is the page’s normal clear, over a minute', () => {
    expect(LEVEL_5_4_MEDAL_TIMES).toEqual({ author: 3172, gold: 4230, silver: 5287, bronze: 6344 })
    expect(LEVEL_5_4_MEDAL_TIMES.silver / 60).toBeGreaterThanOrEqual(60)
    expect(medalFor(LEVEL_5_4_MEDAL_TIMES.silver, LEVEL_5_4_MEDAL_TIMES)).toBe('silver')
    expect(LEVEL_5_4_MEDAL_TIMES.silver).toBe(Math.round(LEVEL_5_4_AUTOPILOT_FRAMES * MEDAL_FACTOR))
    // The page: a clean run 46.7 s, a normal clear about 89 s; the scripted clear is 2799 f = 46.6 s.
    expect(LEVEL_5_4_AUTOPILOT_FRAMES).toBe(2799)
    expect(LEVEL_5_4_MEDAL_TIMES.silver / 60).toBeCloseTo(88.1, 1)
  })

  it('hands the browser the same run', () => {
    const inputs = level54RouteInputs()
    expect(inputs).toHaveLength(LEVEL_5_4_AUTOPILOT_FRAMES)
    const sim = createSim(MAP, undefined, LEVEL_5_4_PROFILE.rules)
    for (const input of inputs) stepSim(sim, input)
    const run = runLevel54Route()
    expect([sim.goalReached, sim.deaths, sim.frames]).toEqual([run.won, run.deaths, run.frames])
  })
})

describe('golden replay of level 5-4', () => {
  const inputs = decodeInputs(LEVEL_5_4_REPLAY.inputs)

  it('replays the recorded run to the same frame-exact finish', () => {
    expect(inputs).toHaveLength(LEVEL_5_4_REPLAY.frames)
    const sim = createSim(MAP, undefined, LEVEL_5_4_PROFILE.rules)
    for (const input of inputs) stepSim(sim, input)
    const { x, y, vx, vy } = sim.player
    expect(sim.goalReached).toBe(true)
    expect({ x, y, vx, vy, score: sim.score, deaths: sim.deaths }).toEqual(LEVEL_5_4_REPLAY.finish)
  })

  it('fails when a single input frame is altered', () => {
    // The first Echo press is step 1's ghost, the step across the pit off the wheel: without it the far bank is out of reach.
    const press = inputs.findIndex((input) => input.echoPressed)
    const sim = createSim(MAP, undefined, LEVEL_5_4_PROFILE.rules)
    inputs.forEach((input, i) => stepSim(sim, i === press ? { ...input, echoPressed: false } : input))
    expect(sim.goalReached && sim.player.x === LEVEL_5_4_REPLAY.finish.x).toBe(false)
  })

  it('is what the recorder emits, on the level’s own populated map', () => {
    expect(recordLevelRun(LEVEL_5_4_PROFILE, (rows, record) => runLevel54Route({ rows, record }), LEVEL_5_4_ROWS)).toEqual(LEVEL_5_4_REPLAY)
  })

  it('records every split on its flag’s claim, the echo rooms’ own boundary', () => {
    const sim = createSim(MAP, undefined, LEVEL_5_4_PROFILE.rules)
    const claimFrame = new Map<number, number>()
    let crossingMid = -1
    for (const input of inputs) {
      const cp = sim.checkpoint
      const idx = sim.nextCheckpointIndex
      const fromX = sim.player.x
      stepSim(sim, input)
      const claim = claimedThisStep({ checkpoint: cp, nextCheckpointIndex: idx }, sim)
      if (claim !== undefined && !claimFrame.has(claim.x)) claimFrame.set(claim.x, sim.frames)
      if (crossingMid < 0 && fromX < C.stairStep2 * TILE && sim.player.x >= C.stairStep2 * TILE) crossingMid = sim.frames
    }
    const lock = replayLocked(MAP, inputs, LEVEL_META.sectionBounds, LEVEL_5_4_PROFILE.rules, LEVEL_5_4_PROFILE.sectionClaimBounds)
    expect(lock.sections.map((s) => s.frame)).toEqual(LEVEL_5_4_REPLAY.sections.map((s) => s.frame))
    for (const s of lock.sections) {
      expect(s.frame, `bound ${s.bound} is its flag's claim`).toBe(claimFrame.get(s.bound))
    }
    // The midpoint flag (103,20) is claimed in the air over the stair, 15 f before Pip's left edge crosses its column.
    expect(lock.sections[2]!.frame).toBe(1503)
    expect(crossingMid).toBe(1518)
  })
})

describe('the shipped 5-4 draws what the plain room draws', () => {
  it('has every drawing field the test room has, as the renderer and the camera read them', () => {
    const level = findLevel('5-4')!
    const room = findTestRoom('test-5-4')!
    const fields = [
      'openings', 'throwStrips', 'lureCue', 'glassCases', 'looks', 'smoothPendulums', 'wells', 'updrafts', 'echoRooms',
      'hintGoneAtCol', 'hintGoneAtGhost', 'roomPictures', 'launchStrips', 'jumpStrips', 'beetleFold', 'gazeDeckOnly', 'plates',
      'shutGatePush', 'lampHint',
    ] as const
    for (const key of fields) {
      expect((level as unknown as Record<string, unknown>)[key], key).toEqual((room as unknown as Record<string, unknown>)[key])
    }
    const a = levelDrawMeta('5-4')
    const b = levelDrawMeta('test-5-4')
    expect({ ...a, goggles: false }).toEqual({ ...b, goggles: false })
    expect(a.roomPictures?.length).toBeGreaterThan(0)
    expect(a.launchStrips?.length).toBeGreaterThan(0)
    expect(a.jumpStrips?.length).toBeGreaterThan(0)
    expect(a.beetleFold).toBe(true)
    expect(a.gazeDeckOnly).toBe(true)
  })
})

describe('the looks of level 5-4', () => {
  it('is the room’s own looks, never copied, and the three flags beside a board are drawn 13 px right', () => {
    expect(LEVEL_META.looks).toBe(ROOM_META.looks)
    expect(LEVEL_META.looks).toHaveLength(5)
    // 5-4 has no `i` board tiles: its signs are the rooms' own, drawn by `drawEchoRoomSigns`, so `boardDx`
    // (which shifts an `i` board) had nothing to move and is gone. Step 2's board moved into the chamber
    // (col 56), so checkpoint0's flag at col 44 stands on its own column; the other three still clear theirs.
    const kit = LEVEL_META.artKit
    expect(kit.boardDx).toBeUndefined()
    expect(kit.flagDx).toEqual([
      { col: C.checkpoint1.col, dx: 13 },
      { col: C.checkpoint3b.col, dx: 13 },
      { col: C.checkpoint4.col, dx: 13 },
    ])
  })
})

describe('level 5-4 is not the world’s end', () => {
  it('shows the ordinary level result and no world clear, because the boss 5-B comes after it', () => {
    // The shell's results screen sets `world` only on a world's last level (main.ts: `world: screen === 'results' &&
    // isLastLevelOfWorld(currentLevel) ? levelSet(currentLevel) : undefined`). 5-B, the Clockmaker, stands after 5-4
    // on World 5's path, so 5-4 is not the last level and `world` stays undefined.
    const world = isLastLevelOfWorld('5-4') ? levelSet('5-4') : undefined
    expect(world).toBeUndefined()
    expect(resultsHeading(world)).toBe('LEVEL CLEAR')
    expect(worldClearLine(world)).toBeNull()
    expect(clearOutcome('5-4')).toBe('results')
  })
})
