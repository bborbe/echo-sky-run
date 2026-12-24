/**
 * Level 5-1 "Borrowed Time": what makes the accepted room `test-5-1` a level. The room's own proofs (every room's way,
 * the wasted ghosts, what must not be possible) stand in `test/test-5-1*.test.ts` and play the same map.
 */

import { describe, expect, it } from 'vitest'
import { medalFor } from '../game/medals.ts'
import { createSim, stepSim } from '../game/sim.ts'
import { TILE } from '../physics/constants.ts'
import { parseLevel, isSolid, tileAt } from '../physics/tilemap.ts'
import { Camera, CAMERA_LOOK_MARGIN_X, lookRight } from '../render/camera.ts'
import { findLevel } from './catalogue.ts'
import { simRulesFor } from './sim-rules.ts'
import { ROOM_5_1_COLS as C } from './test/test-5-1.level.ts'
import { LEVEL_5_1_ROWS, LEVEL_META } from './level5-1.level.ts'
import { LEVEL_5_1_REPLAY } from './level5-1.replay.ts'
import { LEVEL_5_1_PROFILE, level51RouteInputs, runLevel51CoinRoute, runLevel51Route } from './level5-1.route.ts'
import { LEVEL_5_1_AUTOPILOT_FRAMES, LEVEL_5_1_MEDAL_TIMES } from './level5-1.times.ts'
import { recordLevelRun } from './record.ts'
import { decodeInputs } from './replay-format.ts'
import { replayLocked } from './replay-lock.ts'
import { findTestRoom } from './test-rooms.ts'

const MAP = parseLevel(LEVEL_5_1_ROWS)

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
    expect(LEVEL_5_1_MEDAL_TIMES).toEqual({ author: 3173, gold: 4231, silver: 5289, bronze: 6347 })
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

describe('the looks of level 5-1', () => {
  /** The view's left and right edges after it has settled on a standing Pip at `x`, with the level's looks on. */
  const viewAt = (viewW: number, x: number): { left: number; right: number } => {
    const cam = new Camera()
    cam.setViewWidth(viewW)
    for (let f = 0; f < 180; f++) {
      const look = lookRight(LEVEL_META.looks, x)
      cam.update(x, 274, 14, MAP.cols * TILE, MAP.rows * TILE, 0, true, 1, undefined, look, undefined, look === undefined ? undefined : CAMERA_LOOK_MARGIN_X)
    }
    return { left: cam.x, right: cam.x + viewW }
  }

  it('look 1 shows the far bank of the wide pit at the pit’s edge on 16:9 and 16:10, with Pip 16 px from the left edge', () => {
    const x = C.pitFirst * TILE - 20
    // Without the look the plain view hides the far bank.
    const plain = new Camera()
    plain.setViewWidth(398)
    for (let f = 0; f < 180; f++) plain.update(x, 274, 14, MAP.cols * TILE, MAP.rows * TILE, 0, true)
    expect(plain.x + 398, 'the plain view hides it').toBeLessThan(C.farFirst * TILE)
    for (const viewW of [398, 358]) {
      const view = viewAt(viewW, x)
      // 16:9 keeps the two tiles this test always asked for; 16:10 is one tile narrower, and one tile is the floor.
      expect(view.right, `view width ${viewW}: the far bank`).toBeGreaterThanOrEqual((C.farFirst + (viewW === 398 ? 2 : 1)) * TILE)
      expect(x - view.left, `view width ${viewW}: Pip stays in the picture`).toBeGreaterThanOrEqual(CAMERA_LOOK_MARGIN_X)
    }
    expect(viewAt(398, C.pitFirst * TILE).right, 'at the lip on 16:9').toBeGreaterThanOrEqual(LEVEL_META.looks[0].showCol * TILE)
  })

  it('look 2 shows the switch and the whole gate from the room’s flag on 16:9 and 16:10', () => {
    const x = C.checkpoint2 * TILE
    expect(lookRight(LEVEL_META.looks, x)).toBe(LEVEL_META.looks[1].showCol * TILE)
    for (const viewW of [398, 358]) {
      const view = viewAt(viewW, x)
      expect(view.left, `view width ${viewW}`).toBeLessThanOrEqual(C.gate3b * TILE)
      expect(view.right, `view width ${viewW}: the gate wholly in view`).toBeGreaterThanOrEqual((C.gate3b + 1) * TILE)
      expect(x - view.left, `view width ${viewW}: Pip stays in the picture`).toBeGreaterThanOrEqual(CAMERA_LOOK_MARGIN_X)
    }
  })

  it('at 4:3 the view is narrower than the pit allows, and the gate is cut by 5 px: what is seen there', () => {
    // The pit is 19 tiles wide and the far bank starts at col 76 (1216 px). A 299 px view with Pip 16 px from its
    // left edge reaches 1175 px at the pit's edge (892) and 1195 px at the lip (912): the far bank is not in
    // the picture at all. The look cannot hold more without pushing Pip off the left edge.
    for (const x of [C.pitFirst * TILE - 20, C.pitFirst * TILE]) {
      const view = viewAt(299, x)
      expect(view.right).toBeLessThan(C.farFirst * TILE)
      expect(x - view.left).toBe(CAMERA_LOOK_MARGIN_X)
    }
    // Look 2's gate is col 123 (1968..1984). At 299 px from the flag (1696) the right edge is 1979 px:
    // 11 of the gate's 16 px show, 5 px past the right edge; at the switch (1872) the whole gate is in view.
    const flag = viewAt(299, C.checkpoint2 * TILE)
    expect(flag.right).toBeLessThan((C.gate3b + 1) * TILE)
    expect(flag.right).toBeGreaterThan(C.gate3b * TILE)
    expect(viewAt(299, C.switch3b.col * TILE).right).toBeGreaterThanOrEqual((C.gate3b + 1) * TILE)
  })

  it('hands the browser the same run', () => {
    expect(level51RouteInputs()).toHaveLength(LEVEL_5_1_AUTOPILOT_FRAMES)
  })
})
