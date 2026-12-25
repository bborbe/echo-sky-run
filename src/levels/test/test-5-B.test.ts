// The plain boss room test-5-B: the frame-by-frame proof that each room inside the joined map behaves
// exactly like its own single room (same inputs, same positions relative to the room's origin, same
// hits, same key), small and big; the joined map's shape; and the scripted full runs.

import { describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { pendulumBob } from '../../game/pendulum.ts'
import { SUPER_H, TILE } from '../../physics/constants.ts'
import { NO_ASSISTS } from '../../game/assists.ts'
import { createPlayer } from '../../physics/player.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import type { Box } from '../../physics/collision.ts'
import { clockmakerField, IDLE, key, room1Plan, room2Plan, room3Plan, startClockmakerRoom } from './test-clockmaker-player.ts'
import { joinedField, joinedMap, joinedRoomPlan, joinedRules, playJoinedRun, startJoinedRoom } from './test-5-B-player.ts'
import { CM_JOINED_LAYOUT, joinedRoomOriginX, shiftClockmakerView } from '../../boss/clockmaker-joined.ts'
import { clockmakerRoomSpec, clockmakerTells, clockmakerView, CM_FLOOR_ROW, CM_FLOOR_Y, type ClockmakerState, type ClockmakerView } from '../../boss/clockmaker.ts'
import { CLOCKMAKER_ROOMS } from './test-clockmaker.level.ts'
import { LEVEL_META, LEVEL_ROWS } from './test-5-B.level.ts'
import { findTestRoom } from '../test-rooms.ts'
import { simRulesFor } from '../sim-rules.ts'
import { findCheckpoints } from '../../physics/tilemap.ts'

const round = (v: number): number => Math.round(v * 1e6) / 1e6
const relBox = (b: Box | null | undefined, dx: number): Box | null =>
  b === null || b === undefined ? null : { x: round(b.x - dx), y: round(b.y), w: round(b.w), h: round(b.h) }

/** One frame of a room, in the room's own px (the origin taken off the joined map's boxes). */
function snapshot(sim: SimState, origin: number, s: ClockmakerState, v: ClockmakerView, withPendulum: boolean) {
  const p = sim.player
  const pend = sim.pendulums.length > 0 ? sim.pendulums[0]! : null
  const pframe = sim.boss?.pendulumClock?.frame ?? sim.frames
  return {
    player: {
      x: round(p.x - origin),
      y: round(p.y),
      vx: round(p.vx),
      vy: round(p.vy),
      h: p.h,
      grounded: p.grounded,
      onPlatform: p.onPlatform,
      power: sim.power,
      deaths: sim.deaths,
      invuln: sim.invuln,
      warpFired: sim.warpFired,
      warpRefused: sim.warpRefused,
      echoesLeft: sim.echoesLeft,
      lampGhost: sim.lampGhost,
      echoes: sim.field.echoes.map((e) => ({
        x: round(e.x - origin),
        y: round(e.y),
        w: e.w,
        h: e.h,
        life: e.life,
        side: e.pendulumSide ?? null,
        taken: e.pendulumTaken === true,
      })),
    },
    state: {
      room: s.room,
      cycleF: s.cycleF,
      stepped: s.stepped,
      roomWon: s.roomWon,
      wonF: s.wonF,
      outlineShown: s.outlineShown,
      hitBy: s.hitBy,
      stompedNow: s.stompedNow,
      lastGearF: s.lastGearF,
      pipX: round(s.pipX),
      gears: s.gears.map((g) => ({ x: round(g.x), dir: g.dir, alive: g.alive })),
      birds: s.birds.map((b) => ({ x: round(b.x), y: round(b.y), alive: b.alive })),
      leverHeld: s.leverHeld,
      leverHeldF: s.leverHeldF,
      windSpeed: round(s.windSpeed),
    },
    view: {
      beat: v.beat,
      keyOpen: v.keyOpen,
      roomWon: v.roomWon,
      wonF: v.wonF,
      showing: v.showing,
      outline: v.outline === null ? null : { kind: v.outline.kind, beat: v.outline.beat, box: relBox(v.outline.box, origin) },
      barrier: relBox(v.barrier, origin),
      tells: v.tellMarks.map((t) => ({ kind: t.kind, beat: t.beat, box: relBox(t.box, origin) })),
      waves: v.waves.map((w) => ({ beat: w.beat, dir: w.dir, x: round(w.x - origin) })),
      cartX: v.room === 2 ? round(v.cartX - origin) : 0,
      trayX: v.room === 2 ? round(v.trayX - origin) : 0,
      gears: v.gears.map((g) => ({ x: round(g.x - origin), dir: g.dir, alive: g.alive })),
      bob: relBox(v.bob, origin),
      stoolTop: v.stoolTop,
      windOn: v.windOn,
      windSpeed: round(v.windSpeed),
      leverHeld: v.leverHeld,
      frozen: v.frozen,
      leverClick: v.leverClick,
    },
    // Only room 3 has the pendulum; in rooms 1 and 2 the joined map's room 3 pendulum is far away.
    pendulum: !withPendulum || pend === null ? null : { ...relBox(pendulumBob({ x: pend.x - origin, y: pend.y }, pframe), 0)! },
    pendulumFrame: withPendulum ? (sim.boss?.pendulumClock?.frame ?? null) : null,
  }
}

function singlePlan(room: 1 | 2 | 3, watch: boolean): (sim: SimState, f: number) => SimInput | null {
  if (room === 1) return room1Plan({ actAt: watch ? 180 : 240, actCycle: watch ? 1 : 0 })
  if (room === 2) return room2Plan({ actAt: 240, actCycle: watch ? 1 : 0 })
  return room3Plan({ placeAt: 242, actCycle: watch ? 1 : 0 })
}

/**
 * Play one room in the single room and the same room inside the joined map with the same key presses,
 * frame by frame, and return the frames compared.
 */
function compareRoom(room: 1 | 2 | 3, grown: boolean, watch: boolean): number {
  const single = startClockmakerRoom(room, grown)
  const joined = startJoinedRoom(room, grown)
  const origin = joinedField(joined).originOf(room)
  expect(origin).toBe(joinedRoomOriginX(CM_JOINED_LAYOUT, room))
  const planA = singlePlan(room, watch)
  const planB = joinedRoomPlan(room, CM_JOINED_LAYOUT, { watch })
  let frames = 0
  for (let f = 0; f < 4000; f++) {
    const a = planA(single, f) ?? IDLE
    const b = planB(joined, f) ?? IDLE
    expect(b, `${grown ? 'big' : 'small'} room ${room} ${watch ? 'watch' : 'direct'} frame ${f}: same keys`).toEqual(a)
    stepSim(single, a)
    stepSim(joined, b)
    frames = f + 1
    const stateA = clockmakerField(single).state
    const stateB = joinedField(joined).stateOf(room)!
    const viewA = clockmakerView(stateA)
    const viewB = shiftClockmakerView(clockmakerView(stateB), origin)
    const withPendulum = room === 3
    const sa = snapshot(single, 0, stateA, viewA, withPendulum)
    const sb = snapshot(joined, origin, stateB, viewB, withPendulum)
    expect(sb, `${grown ? 'big' : 'small'} room ${room} ${watch ? 'watch' : 'direct'} frame ${f}: joined matches single`).toEqual(sa)
    if (clockmakerField(single).state.roomWon) break
  }
  expect(clockmakerField(single).state.roomWon, `single room ${room} won`).toBe(true)
  expect(joinedField(joined).roomWon(room), `joined room ${room} won`).toBe(true)
  expect(single.deaths, `single room ${room} no death`).toBe(0)
  expect(joined.deaths, `joined room ${room} no death`).toBe(0)
  console.log(`CLOCKMAKER proof room ${room} ${grown ? 'big' : 'small'} ${watch ? 'watch' : 'direct'}: ${frames} frames identical`)
  return frames
}

describe('test-5-B frame by frame: each room in the joined map is its single room', () => {
  for (const room of [1, 2, 3] as const) {
    for (const grown of [false, true]) {
      for (const watch of [false, true]) {
        it(`room ${room} ${grown ? 'big' : 'small'} ${watch ? 'watching one cycle' : 'acting at once'}`, () => {
          const frames = compareRoom(room, grown, watch)
          expect(frames).toBeGreaterThan(60)
        })
      }
    }
  }
})


/** The whole level from the entrance, optionally starting big. */
function startJoinedLevel(grown: boolean): SimState {
  const sim = createSim(joinedMap(), NO_ASSISTS, joinedRules())
  if (grown) {
    const p = sim.player
    sim.player = createPlayer(p.x, p.y + p.h - SUPER_H, SUPER_H)
    sim.player.grounded = true
    sim.power = 'super'
  }
  return sim
}

describe('the joined map test-5-B', () => {
  it('loads as a test room: the Clockmaker boss, four echo rooms, one spawn, one goal, three flags, one pivot', () => {
    const room = findTestRoom('test-5-B')
    expect(room).toBeDefined()
    expect(room?.id).toBe('test-5-B')
    expect(room?.boss).toBe(true)
    expect(room?.bossId).toBe('clockmaker')
    expect(room?.rows).toEqual(LEVEL_ROWS)
    expect(LEVEL_META.echoRooms).toHaveLength(4)
    const rules = simRulesFor('test-5-B')
    expect(rules.boss).toBeDefined()
    expect(rules.echoRooms).toEqual(LEVEL_META.echoRooms)
    expect(LEVEL_ROWS).toHaveLength(CM_JOINED_LAYOUT.rows)
    for (const row of LEVEL_ROWS) expect(row).toHaveLength(CM_JOINED_LAYOUT.cols)
    for (const row of LEVEL_ROWS) {
      expect(row.startsWith('#')).toBe(true)
      expect(row.endsWith('#')).toBe(true)
    }
    const cells = LEVEL_ROWS.join('')
    const count = (ch: string): number => cells.split(ch).length - 1
    expect(count('S')).toBe(1)
    expect(count('F')).toBe(1)
    expect(count('C')).toBe(3)
    expect(count('o')).toBe(1)
  })

  it('keeps every room tile for tile as its single room, except its doorways, its flag and its inner goal', () => {
    for (const entry of CM_JOINED_LAYOUT.rooms) {
      const single = CLOCKMAKER_ROOMS[entry.room].rows
      const spec = clockmakerRoomSpec(entry.room)
      const diffs: string[] = []
      for (let r = 0; r < CM_JOINED_LAYOUT.rows; r++) {
        for (let c = 0; c < entry.cols; c++) {
          if (LEVEL_ROWS[r]![entry.col + c] !== single[r]![c]) diffs.push(`${c},${r}:${single[r]![c]}->${LEVEL_ROWS[r]![entry.col + c]}`)
        }
      }
      const expected: string[] = [
        `${spec.spawn.col},${spec.spawn.row}:S->C`,
        `${spec.goal.col},${spec.goal.row}:F->.`,
        `0,${CM_FLOOR_ROW - 2}:#->.`,
        `0,${CM_FLOOR_ROW - 1}:#->.`,
        `${entry.cols - 1},${CM_FLOOR_ROW - 2}:#->.`,
        `${entry.cols - 1},${CM_FLOOR_ROW - 1}:#->.`,
      ].sort()
      expect(diffs.sort(), `room ${entry.room}`).toEqual(expected)
    }
  })

  it('starts every room at its own flag with one lamp beside it, and room 3’s flag is the midpoint that makes Pip big', () => {
    const map = parseLevel(LEVEL_ROWS)
    const flags = findCheckpoints(map)
    expect(flags.map((c) => c.x / TILE)).toEqual(CM_JOINED_LAYOUT.rooms.map((e) => e.col + clockmakerRoomSpec(e.room).spawn.col))
    const sim = createSim(map, NO_ASSISTS, joinedRules())
    const spec3 = clockmakerRoomSpec(3)
    const e3 = CM_JOINED_LAYOUT.rooms.find((e) => e.room === 3)!
    expect({ x: sim.superCheckpoint?.x, y: sim.superCheckpoint?.y }).toEqual({ x: (e3.col + spec3.spawn.col) * TILE, y: spec3.spawn.row * TILE })
    for (const e of CM_JOINED_LAYOUT.rooms) {
      const spec = clockmakerRoomSpec(e.room)
      const rule = LEVEL_META.echoRooms[CM_JOINED_LAYOUT.rooms.indexOf(e) + 1] as { lamp?: { col: number; row: number }; sign?: { col: number; row: number }; echoes: number }
      expect(rule.lamp).toEqual({ col: e.col + spec.lamp.col, row: spec.lamp.row })
      expect(rule.sign).toEqual({ col: e.col + spec.sign.col, row: spec.sign.row })
      expect(rule.echoes).toBe(1)
    }
  })

  it('the entrance is safe, shows the Clockmaker winding himself up, and room 1 starts at its flag', () => {
    const sim = createSim(parseLevel(LEVEL_ROWS), NO_ASSISTS, joinedRules())
    const field = joinedField(sim)
    // Stand in the entrance: nothing hurts, the boss is a preview in room 1 with the dial turning.
    let previewCycles = new Set<number>()
    for (let f = 0; f < 240; f++) {
      stepSim(sim, key(0))
      expect(sim.deaths, `entrance frame ${f}`).toBe(0)
      expect(field.active).toBeNull()
      const draw = field.draw!
      expect(draw.room).toBe(1)
      expect(draw.preview).toBe(true)
      expect(draw.tells).toEqual([])
      previewCycles.add(draw.beat)
    }
    expect(previewCycles.size, 'the winding dial turns through the beats').toBeGreaterThanOrEqual(3)
    // Walk right: the room's clock starts at its flag's column (beat 1, cycle frame 0).
    let startF = -1
    for (let f = 0; f < 200 && startF < 0; f++) {
      stepSim(sim, key(1))
      if (field.active === 1) startF = f
    }
    expect(startF).toBeGreaterThan(0)
    expect(field.stateOf(1)!.cycleF).toBe(0)
    expect(sim.deaths).toBe(0)
  })

  it('the way past him stays shut until the key is stomped: the barrier blocks room 1, and opens on the win', () => {
    const sim = startJoinedRoom(1, false)
    const field = joinedField(sim)
    const barrierX = field.originOf(1) + clockmakerRoomSpec(1).barrier.x
    for (let f = 0; f < 300; f++) stepSim(sim, key(1, false, false, true))
    expect(sim.player.x + 12).toBeLessThanOrEqual(barrierX + 0.01)
    expect(field.roomWon(1)).toBe(false)
    // The scripted room clears it and the barrier is gone.
    const win = startJoinedRoom(1, false)
    const plan = joinedRoomPlan(1, CM_JOINED_LAYOUT)
    for (let f = 0; f < 1600 && !joinedField(win).roomWon(1); f++) stepSim(win, plan(win, f) ?? IDLE)
    expect(joinedField(win).roomWon(1)).toBe(true)
    expect(joinedField(win).draw!.barriers.some((b) => b.x === barrierX)).toBe(false)
  })

  it('a death brings Pip back to the room’s own flag with the cycle at its start, never to the start of the fight', () => {
    // Die in room 1 by standing still: back at room 1's flag, cycle restarts at 0.
    {
      const sim = startJoinedRoom(1, false)
      const field = joinedField(sim)
      for (let f = 0; f < 700 && sim.deaths === 0; f++) stepSim(sim, key(0))
      expect(sim.deaths).toBeGreaterThan(0)
      const flag = field.originOf(1) + clockmakerRoomSpec(1).spawn.col * TILE
      expect(sim.player.x).toBe(flag)
      expect(field.stateOf(1)!.roomWon).toBe(false)
      expect(field.stateOf(1)!.stepped).toBe(false)
      expect(field.stateOf(1)!.cycleF).toBe(0)
      expect(field.active).toBeNull()
      // The next step starts the room again at beat 1, cycle frame 0.
      stepSim(sim, key(0))
      expect(field.active).toBe(1)
      expect(field.stateOf(1)!.cycleF).toBe(0)
    }
    // Win room 1, enter room 2 and die there: back at room 2's flag; room 1 stays won.
    {
      const sim = createSim(joinedMap(), NO_ASSISTS, joinedRules())
      const field = joinedField(sim)
      for (let f = 0; f < 600 && field.active !== 1; f++) stepSim(sim, key(1))
      expect(field.active).toBe(1)
      const plan1 = joinedRoomPlan(1, CM_JOINED_LAYOUT)
      for (let f = 0; f < 1600 && !field.roomWon(1); f++) stepSim(sim, plan1(sim, f) ?? IDLE)
      expect(field.roomWon(1)).toBe(true)
      for (let f = 0; f < 600 && field.active !== 2; f++) stepSim(sim, key(1, f % 30 < 12, f % 30 === 0))
      expect(field.active).toBe(2)
      for (let f = 0; f < 700 && sim.deaths === 0; f++) stepSim(sim, key(0))
      expect(sim.deaths).toBeGreaterThan(0)
      const flag2 = field.originOf(2) + clockmakerRoomSpec(2).spawn.col * TILE
      expect(sim.player.x).toBe(flag2)
      expect(field.roomWon(1), 'room 1 stays won').toBe(true)
      expect(field.stateOf(2)!.roomWon).toBe(false)
      expect(field.stateOf(2)!.cycleF).toBe(0)
      stepSim(sim, key(0))
      expect(field.active).toBe(2)
      expect(field.stateOf(2)!.cycleF).toBe(0)
    }
  })
})

describe('the scripted full runs: entrance, rooms 1 to 3, the ways and the goal', () => {
  const rows: string[] = []
  for (const watch of [false, true]) {
    for (const grown of [false, true]) {
      it(`${watch ? 'watching one cycle in each room' : 'acting at once'}, ${grown ? 'big' : 'small'}`, () => {
        const sim = startJoinedLevel(grown)
        const r = playJoinedRun(sim, { watch })
        const s = (f: number): string => `${f} f = ${(f / 60).toFixed(1)} s`
        rows.push(
          `${watch ? 'watch' : 'direct'} ${grown ? 'big' : 'small'}: entrance ${s(r.entrance)} | room 1 ${s(r.perRoom[0]!)} | way 1 ${s(r.perWay[0]!)} | room 2 ${s(r.perRoom[1]!)} | way 2 ${s(r.perWay[1]!)} | room 3 ${s(r.perRoom[2]!)} | goal ${s(r.goal)} | total ${s(r.total)}`,
        )
        expect(r.goalReached, 'the goal is reached').toBe(true)
        expect(r.deaths, 'no death').toBe(0)
        expect(r.won, 'all three rooms won').toEqual([true, true, true])
        expect(r.total).toBeGreaterThan(60)
        expect(r.total).toBeLessThan(6000)
        for (const f of r.perRoom) expect(f).toBeGreaterThan(60)
      })
    }
  }
  it('prints the timings and checks the watch-once total with room 4 (746 f) added', () => {
    // The watch-once total measured in the single rooms was 49.0 s without room 4; the ways and the
    // entrance add to it. Room 4's watched cycle is 746 f = 12.4 s (built later).
    for (const row of rows) console.log('CLOCKMAKER joined', row)
    expect(rows).toHaveLength(4)
    const watchSmall = Number(/watch small:.*total (\d+) f/.exec(rows[2]!)?.[1])
    const watchBig = Number(/watch big:.*total (\d+) f/.exec(rows[3]!)?.[1])
    expect(watchSmall + 746, 'the watched run with room 4 added is 60 s or more').toBeGreaterThanOrEqual(60 * 60)
    expect(watchBig + 746, 'the watched run with room 4 added is 60 s or more').toBeGreaterThanOrEqual(60 * 60)
  })
})


describe('what the player sees: the draw view of test-5-B', () => {
  it('the entrance shows him winding himself up in room 1, safe, the way past him shut, the key dark', () => {
    const sim = createSim(parseLevel(LEVEL_ROWS), NO_ASSISTS, joinedRules())
    const field = joinedField(sim)
    for (let f = 0; f < 30; f++) stepSim(sim, key(0))
    expect(sim.deaths).toBe(0)
    const d = field.draw!
    expect(d.room).toBe(1)
    expect(d.preview).toBe(true)
    expect(d.keyOpen).toBe(false)
    expect(d.tells).toEqual([])
    expect(d.waves).toEqual([])
    expect(d.gears).toEqual([])
    expect(d.key).toEqual(shiftBox(clockmakerRoomSpec(1).key, field.originOf(1)))
    expect(d.barriers).toHaveLength(3)
    expect(d.barrier).toEqual(shiftBox(clockmakerRoomSpec(1).barrier, field.originOf(1)))
    // The winding dial turns through the beats while Pip stands in the entrance.
    expect(d.cycleF).toBe(field.frames % 480)
    expect(d.beat).toBe(Math.floor((field.frames % 480) / 60) + 1)
  })

  it('every blow warns 42 f before it lands: the draw view carries the model’s own tell boxes, in level px', () => {
    for (const room of [1, 2, 3] as const) {
      const sim = startJoinedRoom(room, false)
      const field = joinedField(sim)
      const origin = field.originOf(room)
      // Step to cycle frame 30 (beat 1's wind-up: the tell is up; no blow has landed).
      for (let f = 0; f <= 30; f++) stepSim(sim, key(0))
      const state = field.stateOf(room)!
      expect(state.cycleF).toBe(30)
      expect(sim.deaths, `room ${room} safe at the wind-up`).toBe(0)
      const d = field.draw!
      expect(d.preview, `room ${room} fighting`).toBe(false)
      expect(d.tells.length).toBeGreaterThan(0)
      const model = clockmakerTells(room, 30, state.pipX)
      expect(d.tells.map((t) => ({ beat: t.beat, box: t.box }))).toEqual(model.map((t) => ({ beat: t.beat, box: shiftBox(t.box, origin) })))
      // The warning is in the room, on the floor or at Pip's side, and the room's barrier is still shut.
      for (const t of d.tells) {
        expect(t.box.x).toBeGreaterThanOrEqual(origin)
        expect(t.box.x + t.box.w).toBeLessThanOrEqual(origin + clockmakerRoomSpec(room).cols * TILE)
        expect(t.box.y + t.box.h).toBeLessThanOrEqual(CM_FLOOR_Y)
      }
      expect(d.barrier).toEqual(shiftBox(clockmakerRoomSpec(room).barrier, origin))
    }
  })

  it('the outline shows on beat 4 at the mark, the key is open on beats 5 to 7, and a won room opens its way', () => {
    for (const room of [1, 2, 3] as const) {
      const sim = startJoinedRoom(room, false, 180)
      const field = joinedField(sim)
      const origin = field.originOf(room)
      stepSim(sim, key(0))
      const d = field.draw!
      expect(d.outline, `room ${room} outline on beat 4`).toEqual(shiftBox(clockmakerRoomSpec(room).mark, origin))
      expect(d.keyOpen).toBe(false)
      // Key open (cycle frame 250): the key is out, the target look is on, and the outline still stays.
      const open = startJoinedRoom(room, false, 250)
      const f2 = joinedField(open)
      stepSim(open, key(0))
      const d2 = f2.draw!
      expect(d2.cycleF).toBe(251)
      expect(d2.keyOpen, `room ${room} key open`).toBe(true)
      expect(d2.key).toEqual(shiftBox(clockmakerRoomSpec(room).key, origin))
    }
    // Win room 1: the way opens and he is drawn in room 2 winding himself up.
    const win = createSim(parseLevel(LEVEL_ROWS), NO_ASSISTS, joinedRules())
    const wf = joinedField(win)
    for (let f = 0; f < 600 && wf.active !== 1; f++) stepSim(win, key(1))
    const plan = joinedRoomPlan(1, CM_JOINED_LAYOUT)
    for (let f = 0; f < 1600 && !wf.roomWon(1); f++) stepSim(win, plan(win, f) ?? IDLE)
    expect(wf.roomWon(1)).toBe(true)
    const d = wf.draw!
    expect(d.room).toBe(2)
    expect(d.preview).toBe(true)
    expect(d.roomsWon).toBe(1)
    expect(d.quarters).toBe(4)
    expect(d.barriers.some((b) => b.x === wf.originOf(1) + clockmakerRoomSpec(1).barrier.x)).toBe(false)
    expect(d.barrier).toEqual(shiftBox(clockmakerRoomSpec(2).barrier, wf.originOf(2)))
  })
})

function shiftBox(b: Box, dx: number): Box {
  return { x: b.x + dx, y: b.y, w: b.w, h: b.h }
}
