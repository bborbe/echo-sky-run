/**
 * Level 5-3 "The Pendulum": what makes the accepted room `test-5-3` a level. The room's own proofs (every room's way,
 * the wrong ideas, what must not be possible) stand in `test/test-5-3*.test.ts` and play the same map.
 */

import { levelDrawMeta } from '../render/draw-meta.ts'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { MEDAL_FACTOR, medalFor } from '../game/medals.ts'
import { claimedThisStep } from '../game/splits.ts'
import { createSim, stepSim } from '../game/sim.ts'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { findLevel } from './catalogue.ts'
import { simRulesFor } from './sim-rules.ts'
import { LEVEL_META as ROOM_META, ROOM_5_3_COLS as C } from './test/test-5-3.level.ts'
import { LEVEL_5_3_ROWS, LEVEL_META } from './level5-3.level.ts'
import { LEVEL_5_3_REPLAY } from './level5-3.replay.ts'
import { LEVEL_5_3_PROFILE, level53RouteInputs, runLevel53CoinRoute, runLevel53Route } from './level5-3.route.ts'
import { LEVEL_5_3_AUTOPILOT_FRAMES, LEVEL_5_3_MEDAL_TIMES } from './level5-3.times.ts'
import { recordLevelRun } from './record.ts'
import { decodeInputs } from './replay-format.ts'
import { replayLocked } from './replay-lock.ts'
import { findTestRoom } from './test-rooms.ts'

const MAP = parseLevel(LEVEL_5_3_ROWS)

describe('level 5-3 is the accepted room', () => {
  it('has the room’s own rows, lamps, rules, looks, throw strips and lure cue, and World 5’s look and music', () => {
    const level = findLevel('5-3')!
    const room = findTestRoom('test-5-3')!
    expect(level.rows).toBe(room.rows)
    expect(level.echoRooms).toBe(room.echoRooms)
    expect(level.looks).toBe(room.looks)
    expect(level.music).toBe('world-5')
    expect(simRulesFor('5-3')).toEqual(simRulesFor('test-5-3'))
    expect(level.artKit?.name).toBe('crown-of-hours')
    expect([level.set, level.name, level.role]).toEqual(['WORLD 5', 'THE PENDULUM', 'develop'])
  })
})

describe('the routes and the medals of 5-3', () => {
  it('clears without a death, with one ghost in every room, in the stored time', () => {
    const run = runLevel53Route()
    expect([run.won, run.deaths, run.echoesPlaced, run.frames]).toEqual([true, 0, 8, LEVEL_5_3_AUTOPILOT_FRAMES])
  })

  it('takes all three Relic Coins in one run', () => {
    const run = runLevel53CoinRoute()
    expect([run.won, run.deaths, run.coinsCollected]).toEqual([true, 0, 3])
  })

  it('stores the four thresholds of the normal formula: the silver time is over a minute', () => {
    expect(LEVEL_5_3_MEDAL_TIMES).toEqual({ author: 3805, gold: 5073, silver: 6341, bronze: 7609 })
    expect(LEVEL_5_3_MEDAL_TIMES.silver / 60).toBeGreaterThanOrEqual(60)
    expect(medalFor(LEVEL_5_3_MEDAL_TIMES.silver, LEVEL_5_3_MEDAL_TIMES)).toBe('silver')
    expect(LEVEL_5_3_MEDAL_TIMES.silver).toBe(Math.round(LEVEL_5_3_AUTOPILOT_FRAMES * MEDAL_FACTOR))
  })

  it('hands the browser the same run', () => {
    expect(level53RouteInputs()).toHaveLength(LEVEL_5_3_AUTOPILOT_FRAMES)
  })
})

describe('golden replay of level 5-3', () => {
  const inputs = decodeInputs(LEVEL_5_3_REPLAY.inputs)

  it('replays the recorded run to the same frame-exact finish', () => {
    expect(inputs).toHaveLength(LEVEL_5_3_REPLAY.frames)
    const sim = createSim(MAP, undefined, LEVEL_5_3_PROFILE.rules)
    for (const input of inputs) stepSim(sim, input)
    const { x, y, vx, vy } = sim.player
    expect(sim.goalReached).toBe(true)
    expect({ x, y, vx, vy, score: sim.score, deaths: sim.deaths }).toEqual(LEVEL_5_3_REPLAY.finish)
  })

  it('fails when a single input frame is altered', () => {
    // The first Echo press is room 0's ghost: without it the bob never carries a ghost through the fence.
    const press = inputs.findIndex((input) => input.echoPressed)
    const sim = createSim(MAP, undefined, LEVEL_5_3_PROFILE.rules)
    inputs.forEach((input, i) => stepSim(sim, i === press ? { ...input, echoPressed: false } : input))
    expect(sim.goalReached && sim.player.x === LEVEL_5_3_REPLAY.finish.x).toBe(false)
  })

  it('is what the recorder emits, on the level’s own populated map', () => {
    expect(recordLevelRun(LEVEL_5_3_PROFILE, (rows, record) => runLevel53Route({ rows, record }), LEVEL_5_3_ROWS)).toEqual(LEVEL_5_3_REPLAY)
  })

  it('crosses every flag on the recorded frame', () => {
    const lock = replayLocked(MAP, inputs, LEVEL_META.sectionBounds, LEVEL_5_3_PROFILE.rules, LEVEL_5_3_PROFILE.sectionClaimBounds)
    expect(lock.sections.map((s) => s.frame)).toEqual(LEVEL_5_3_REPLAY.sections.map((s) => s.frame))
  })

  it('records the 3b left-chamber split on the flag’s claim, not on the roof crossing above it', () => {
    // Pip crosses col 77 (x 1232) on the roof above long before the leftward throw into the chamber where the
    // at-height flag is claimed: the split is the claim frame, and the other six splits sit at their flags.
    const sim = createSim(MAP, undefined, LEVEL_5_3_PROFILE.rules)
    const claimFrame = new Map<number, number>()
    for (const input of inputs) {
      const cp = sim.checkpoint
      const idx = sim.nextCheckpointIndex
      stepSim(sim, input)
      const claim = claimedThisStep({ checkpoint: cp, nextCheckpointIndex: idx }, sim)
      if (claim !== undefined && !claimFrame.has(claim.x)) claimFrame.set(claim.x, sim.frames)
    }
    const lock = replayLocked(MAP, inputs, LEVEL_META.sectionBounds, LEVEL_5_3_PROFILE.rules, LEVEL_5_3_PROFILE.sectionClaimBounds)
    const flag3b = C.flag3bLeft.col * TILE
    expect(claimFrame.get(flag3b), 'the 3b flag was claimed').toBeDefined()
    expect(lock.sections[3]!.frame, '3b left-chamber split is the claim frame').toBe(claimFrame.get(flag3b))
    expect(lock.sections[3]!.frame).toBeGreaterThan(1136) // not the roof crossing at 1081, before the throw
    for (const [i, s] of lock.sections.entries()) {
      if (i === 3) continue
      const claim = claimFrame.get(s.bound)
      expect(claim, `bound ${s.bound} claimed`).toBeDefined()
      // A plain flag's x crossing sits at its column, within a few frames of the claim.
      expect(Math.abs(s.frame! - claim!), `bound ${s.bound}: crossing vs claim`).toBeLessThanOrEqual(12)
    }
  })
})

describe('the shipped 5-3 draws what the plain room draws', () => {
  it('has every drawing field the test room has, as the renderer reads them from the level or the room', () => {
    const level = findLevel('5-3')!
    const room = findTestRoom('test-5-3')!
    // Every field the renderer and the camera read from `(findLevel(id) ?? findTestRoom(id))`, plus the sign's
    // line ends and the music: what test-5-3 draws, 5-3 draws.
    const fields = ['openings', 'throwStrips', 'lureCue', 'glassCases', 'looks', 'smoothPendulums', 'wells', 'updrafts', 'echoRooms', 'hintGoneAtCol', 'hintGoneAtGhost'] as const
    for (const key of fields) {
      expect((level as unknown as Record<string, unknown>)[key], key).toEqual((room as unknown as Record<string, unknown>)[key])
    }
    // 3b's window outline: the shipped level declares it and the renderer reads it from the level, not a test room only.
    expect(level.openings).toEqual([{ fromCol: 82, toCol: 82, fromRow: 37, toRow: 40 }])
    // The world state's openings line resolves the level first, as throwStrips does: a shipped 5-3 draws the frame.
    const main = readFileSync(new URL('../main.ts', import.meta.url), 'utf8')
    expect(main).toContain('openings: drawMeta.openings,')
    expect(levelDrawMeta('5-3').openings).toEqual(levelDrawMeta('test-5-3').openings)
    expect(levelDrawMeta('5-3').openings?.length).toBeGreaterThan(0)
    expect(levelDrawMeta('5-3').lureCue).toEqual(levelDrawMeta('test-5-3').lureCue)
  })
})

describe('the looks of level 5-3', () => {
  it('is the room’s own looks, never copied, and the sign has the second-half lure board with the in-room cue', () => {
    expect(LEVEL_META.looks).toBe(ROOM_META.looks)
    expect(LEVEL_META.looks).toHaveLength(6)
    // 4b on the deck: the view shifts down to row 32 so the Chaser below, the ghost spot and the ball share one picture.
    expect(LEVEL_META.looks.some((l) => l.fromCol === C.lamp4b.col + 1 && l.showCol === C.strip4bFirst + 3 && (l as { showRow?: number }).showRow === 32)).toBe(true)
    expect(LEVEL_META.echoRooms[6]!.picture).toBe('lures')
    expect(LEVEL_META.lureCue).toEqual({ echo: { x: 2047.46875, y: 544.25 }, chaserRoom: 6 })
  })

  it('keeps the landings in the picture: 4b’s ledge from the strip, step 5’s wind and ledge from the lip', () => {
    for (const [col, far] of [
      [C.strip4bFirst, C.ledge4bFirst + 1],
      [C.pit5aFirst - 3, C.ledge5First + 2],
    ] as const) {
      expect(LEVEL_META.looks.some((l) => l.fromCol === col && l.showCol === far)).toBe(true)
      expect(col * TILE).toBeLessThan(far * TILE)
    }
  })
})
