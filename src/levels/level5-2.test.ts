/**
 * Level 5-2 "Minute Hand": what makes the accepted room `test-5-2` a level. The room's own proofs (every room's way,
 * the wrong ideas, what must not be possible) stand in `test/test-5-2*.test.ts` and play the same map.
 */

import { describe, expect, it } from 'vitest'
import { MEDAL_FACTOR, medalFor } from '../game/medals.ts'
import { createSim, stepSim } from '../game/sim.ts'
import { TILE } from '../physics/constants.ts'
import { parseLevel, isSolid, tileAt } from '../physics/tilemap.ts'
import { Camera, CAMERA_LOOK_MARGIN_X, lookRight, lookTop, VIEW_H } from '../render/camera.ts'
import { findLevel } from './catalogue.ts'
import { simRulesFor } from './sim-rules.ts'
import { LEVEL_META as ROOM_META, ROOM_5_2_COLS as C } from './test/test-5-2.level.ts'
import { LEVEL_5_2_ROWS, LEVEL_META } from './level5-2.level.ts'
import { LEVEL_5_2_REPLAY } from './level5-2.replay.ts'
import { LEVEL_5_2_PROFILE, level52RouteInputs, runLevel52CoinRoute, runLevel52FastRoute, runLevel52Route } from './level5-2.route.ts'
import { LEVEL_5_2_AUTOPILOT_FRAMES, LEVEL_5_2_MEDAL_TIMES } from './level5-2.times.ts'
import { recordLevelRun } from './record.ts'
import { decodeInputs } from './replay-format.ts'
import { replayLocked } from './replay-lock.ts'
import { findTestRoom } from './test-rooms.ts'

const MAP = parseLevel(LEVEL_5_2_ROWS)

describe('level 5-2 is the accepted room', () => {
  it('has the room’s own rows, lamps, rules, cargo, plates, looks and hint, and World 5’s look and music', () => {
    const level = findLevel('5-2')!
    const room = findTestRoom('test-5-2')!
    expect(level.rows).toBe(room.rows)
    expect(level.echoRooms).toBe(room.echoRooms)
    expect(level.cargo).toBe(room.cargo)
    expect(level.plates).toBe(room.plates)
    expect(level.looks).toBe(room.looks)
    expect(level.hint).toBe(room.hint)
    expect(level.music).toBe('world-5')
    expect(simRulesFor('5-2')).toEqual(simRulesFor('test-5-2'))
    expect(level.artKit?.name).toBe('crown-of-hours')
    expect([level.set, level.name, level.role]).toEqual(['WORLD 5', 'MINUTE HAND', 'develop'])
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

describe('the routes and the medals of 5-2', () => {
  it('clears without a death, with one ghost in every lamp room, in the stored time', () => {
    const run = runLevel52Route()
    expect([run.won, run.deaths, run.echoesPlaced, run.frames]).toEqual([true, 0, 7, LEVEL_5_2_AUTOPILOT_FRAMES])
  })

  it('takes all three Relic Coins in one run, with one ghost more', () => {
    const run = runLevel52CoinRoute()
    expect([run.won, run.deaths, run.echoesPlaced, run.coinsCollected]).toEqual([true, 0, 8, 3])
  })

  it('runs its fast route clear and faster than the careful one', () => {
    const fast = runLevel52FastRoute()
    expect([fast.won, fast.deaths, fast.echoesPlaced]).toEqual([true, 0, 7])
    expect(fast.frames / LEVEL_5_2_AUTOPILOT_FRAMES).toBeGreaterThanOrEqual(0.6)
    expect(fast.frames / LEVEL_5_2_AUTOPILOT_FRAMES).toBeLessThanOrEqual(0.9)
  })

  it('stores the four thresholds of the normal formula: a normal clear, the silver time, is over a minute', () => {
    expect(LEVEL_5_2_MEDAL_TIMES).toEqual({ author: 3199, gold: 4266, silver: 5332, bronze: 6399 })
    expect(LEVEL_5_2_MEDAL_TIMES.silver / 60).toBeGreaterThanOrEqual(60)
    // A clear on the silver time earns silver (the threshold is inclusive).
    expect(medalFor(LEVEL_5_2_MEDAL_TIMES.silver, LEVEL_5_2_MEDAL_TIMES)).toBe('silver')
    expect(LEVEL_5_2_MEDAL_TIMES.silver).toBe(Math.round(LEVEL_5_2_AUTOPILOT_FRAMES * MEDAL_FACTOR))
  })
})

describe('golden replay of level 5-2', () => {
  const inputs = decodeInputs(LEVEL_5_2_REPLAY.inputs)

  it('replays the recorded run to the same frame-exact finish', () => {
    expect(inputs).toHaveLength(LEVEL_5_2_REPLAY.frames)
    const sim = createSim(MAP, undefined, LEVEL_5_2_PROFILE.rules)
    for (const input of inputs) stepSim(sim, input)
    const { x, y, vx, vy } = sim.player
    expect(sim.goalReached).toBe(true)
    expect({ x, y, vx, vy, score: sim.score, deaths: sim.deaths }).toEqual(LEVEL_5_2_REPLAY.finish)
  })

  it('fails when a single input frame is altered', () => {
    // The first Echo press is room 0's ghost: without it the gate never stays open.
    const press = inputs.findIndex((input) => input.echoPressed)
    const sim = createSim(MAP, undefined, LEVEL_5_2_PROFILE.rules)
    inputs.forEach((input, i) => stepSim(sim, i === press ? { ...input, echoPressed: false } : input))
    expect(sim.goalReached && sim.player.x === LEVEL_5_2_REPLAY.finish.x).toBe(false)
  })

  it('is what the recorder emits, on the level’s own populated map', () => {
    expect(recordLevelRun(LEVEL_5_2_PROFILE, (rows, record) => runLevel52Route({ rows, record }), LEVEL_5_2_ROWS)).toEqual(LEVEL_5_2_REPLAY)
  })

  it('crosses every flag on the recorded frame', () => {
    const lock = replayLocked(MAP, inputs, LEVEL_META.sectionBounds, LEVEL_5_2_PROFILE.rules)
    expect(lock.sections.map((s) => s.frame)).toEqual(LEVEL_5_2_REPLAY.sections.map((s) => s.frame))
  })
})

describe('the looks of level 5-2', () => {
  /** The view's edges after it has settled on a standing Pip at `x` on `floorRow`, with the level's looks on. */
  const viewAt = (viewW: number, x: number, floorRow: number): { left: number; right: number; top: number } => {
    const cam = new Camera()
    cam.setViewWidth(viewW)
    for (let f = 0; f < 180; f++) {
      const look = lookRight(LEVEL_META.looks, x)
      cam.update(x, floorRow * TILE - 14, 14, MAP.cols * TILE, MAP.rows * TILE, 0, true, 1, undefined, look, lookTop(LEVEL_META.looks, x), look === undefined ? undefined : CAMERA_LOOK_MARGIN_X)
    }
    return { left: cam.x, right: cam.x + viewW, top: cam.y }
  }

  it('is the room’s own four looks, never copied', () => {
    expect(LEVEL_META.looks).toBe(ROOM_META.looks)
    expect(LEVEL_META.looks).toHaveLength(4)
  })

  it('look 1 shows the post and the lane past 1b’s wide pit at the pit’s edge on 16:9 and 16:10', () => {
    const x = C.pit1First * TILE - 20
    const plain = new Camera()
    plain.setViewWidth(398)
    for (let f = 0; f < 180; f++) plain.update(x, 18 * TILE - 14, 14, MAP.cols * TILE, MAP.rows * TILE, 0, true)
    expect(plain.x + 398, 'the plain view hides the far side').toBeLessThan((C.post1 + 3) * TILE)
    for (const viewW of [398, 358]) {
      const view = viewAt(viewW, x, 18)
      expect(view.right, `width ${viewW}: the far side`).toBeGreaterThanOrEqual((C.post1 + 4) * TILE)
      expect(x - view.left, `width ${viewW}: Pip stays in the picture`).toBeGreaterThanOrEqual(CAMERA_LOOK_MARGIN_X)
    }
    expect(viewAt(398, C.pit1First * TILE, 18).right).toBeGreaterThanOrEqual(LEVEL_META.looks[0]!.showCol * TILE)
  })

  it('look 2 shows the beetle, the hanging plate and the gate from the far bank’s flag on 16:9 and 16:10', () => {
    const x = C.checkpoint2a.col * TILE
    expect(lookRight(LEVEL_META.looks, x)).toBe(LEVEL_META.looks[1]!.showCol * TILE)
    for (const viewW of [398, 358]) {
      const view = viewAt(viewW, x, 21)
      expect(view.right, `width ${viewW}: the gate`).toBeGreaterThanOrEqual((C.gate2.col + 1) * TILE)
      expect(x - view.left, `width ${viewW}: Pip stays in the picture`).toBeGreaterThanOrEqual(CAMERA_LOOK_MARGIN_X)
      for (const [col, row, w, h] of [[C.beetle2.col, C.beetle2.row, 1, 1], [C.plate2.col, C.plate2.row, C.plate2.tiles, 1], [C.gate2.col, C.gate2.row - 3, 1, 3]] as const) {
        expect(col * TILE + w * TILE > view.left && col * TILE < view.right && row * TILE + h * TILE > view.top && row * TILE < view.top + VIEW_H, `width ${viewW}: ${col},${row}`).toBe(true)
      }
    }
  })

  it('look 3 lifts the view to row 10 so the Hook-Gull at row 11 and its warning mark are in the picture before the dive', () => {
    for (const col of [C.pit3First - 6, C.pit3First - 1]) {
      const x = col * TILE + 8
      expect(lookTop(LEVEL_META.looks, x)).toBe(LEVEL_META.looks[2]!.showRow! * TILE)
      for (const viewW of [398, 358]) {
        const view = viewAt(viewW, x, 21)
        expect(view.top, `width ${viewW}, col ${col}: the view top`).toBeLessThanOrEqual(LEVEL_META.looks[2]!.showRow! * TILE)
        expect(C.gull3.row * TILE - 3, `width ${viewW}, col ${col}: the warning mark`).toBeGreaterThan(view.top)
        expect(C.gull3.col * TILE + TILE, `width ${viewW}, col ${col}: the gull`).toBeGreaterThan(view.left)
        expect(C.gull3.col * TILE, `width ${viewW}, col ${col}: the gull`).toBeLessThan(view.right)
      }
    }
  })

  it('look 4 shows the post and the lane past step 4’s pit at its edge on 16:9 and 16:10', () => {
    const x = C.pit4First * TILE - 20
    for (const viewW of [398, 358]) {
      const view = viewAt(viewW, x, 15)
      expect(view.right, `width ${viewW}: the post`).toBeGreaterThanOrEqual((C.post4 + 1) * TILE)
      expect(x - view.left, `width ${viewW}: Pip stays in the picture`).toBeGreaterThanOrEqual(CAMERA_LOOK_MARGIN_X)
    }
  })

  it('hands the browser the same run', () => {
    expect(level52RouteInputs()).toHaveLength(LEVEL_5_2_AUTOPILOT_FRAMES)
  })
})
