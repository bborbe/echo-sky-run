// The plain boss room test-5-B: the frame-by-frame proof that each room inside the joined map behaves
// exactly like its own single room (same inputs, same positions relative to the room's origin, same
// hits, same key), small and big; the joined map's shape; and the scripted full runs.

import { describe, expect, it } from 'vitest'
import { createSim, stepSim, warpReady, type SimInput, type SimState } from '../../game/sim.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import { SMALL_H, TILE } from '../../physics/constants.ts'
import { NO_ASSISTS } from '../../game/assists.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import type { Box } from '../../physics/collision.ts'
import { clockmakerField, IDLE, key, room1Plan, room2Plan, room3Plan, room4Plan, startClockmakerRoom } from './test-clockmaker-player.ts'
import { joinedField, joinedMap, joinedRoomPlan, joinedRules, playJoinedRun, startJoinedCorridor, startJoinedLevel, startJoinedRoom } from './test-5-B-player.ts'
import { CM_FAREWELL_F, CM_JOINED_LAYOUT, joinedLastGate, joinedRoomOriginX, joinedStairSteps, joinedWayFirstCol, shiftClockmakerView } from '../../boss/clockmaker-joined.ts'
import {
  clockmakerBodyBox,
  clockmakerHit,
  clockmakerRoomSpec,
  clockmakerTells,
  clockmakerView,
  cm2CartX,
  cm2TrayX,
  CM2_FAR_X,
  CM2_HEIGHT,
  CM2_MARK_X,
  CM3_PIVOT,
  CM4_BIRD_FROM_X,
  CM4_BIRD_SPEED,
  CM4_BOTTOM_FILLER,
  CM4_ENTRY_CYCLE_F,
  CM4_LEDGE,
  CM4_LEVER,
  CM4_SHUTTER,
  CM4_SLIT,
  CM4_TAP_F,
  CM4_TAP_TO,
  CM4_TOP_FILLER,
  CM4_WIND_ZONE,
  CM4_WIRE_X0,
  CM4_WIRE_X1,
  CM4_WIRE_Y,
  CM_FLOOR_ROW,
  CM_FLOOR_Y,
  CM_SHOW_FROM,
  type ClockmakerState,
  type ClockmakerView,
} from '../../boss/clockmaker.ts'
import { Camera, CAMERA_LOOK_MARGIN_X, logicalViewWidth, lookRight } from '../../render/camera.ts'
import { viewSettles } from '../../render/view-rest.ts'
import { pendulumBob, pendulumDropPoints } from '../../game/pendulum.ts'
import { isSolid, tileAt } from '../../physics/tilemap.ts'
import { CLOCKMAKER_ROOMS } from './test-clockmaker.level.ts'
import { LEVEL_META, LEVEL_ROWS } from './test-5-B.level.ts'
import { findTestRoom } from '../test-rooms.ts'
import { simRulesFor } from '../sim-rules.ts'
import { findCheckpoints } from '../../physics/tilemap.ts'
import { echoRoomAtColumn, roomLamps, roomStartSupply } from '../../game/echo-rooms.ts'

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
      streakShift: round(s.streakShift),
      lastLaunchF: s.lastLaunchF,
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
      shutter: v.shutter === null ? null : { box: relBox(v.shutter.box, origin), open: v.shutter.open, liftPx: v.shutter.liftPx },
      wire: v.wire === null ? null : { x0: round(v.wire.x0 - origin), y0: v.wire.y0, x1: round(v.wire.x1 - origin), y1: v.wire.y1, lit: v.wire.lit },
      lever: relBox(v.lever, origin),
      viewBirds: v.birds.map((b) => ({ x: round(b.x - origin), y: round(b.y), alive: b.alive })),
    },
    // Only room 3 has the pendulum; in rooms 1 and 2 the joined map's room 3 pendulum is far away.
    pendulum: !withPendulum || pend === null ? null : { ...relBox(pendulumBob({ x: pend.x - origin, y: pend.y }, pframe), 0)! },
    pendulumFrame: withPendulum ? (sim.boss?.pendulumClock?.frame ?? null) : null,
  }
}

function singlePlan(room: 1 | 2 | 3 | 4, watch: boolean): (sim: SimState, f: number) => SimInput | null {
  if (room === 1) return room1Plan({ actAt: watch ? 180 : 240, actCycle: watch ? 1 : 0 })
  if (room === 2) return room2Plan({ actAt: 240, actCycle: watch ? 1 : 0 })
  if (room === 3) return room3Plan({ placeAt: 242, actCycle: watch ? 1 : 0 })
  return room4Plan({ actAt: 216, actCycle: watch ? 1 : 0 })
}

/**
 * Play one room in the single room and the same room inside the joined map with the same key presses,
 * frame by frame, and return the frames compared.
 */
function compareRoom(room: 1 | 2 | 3 | 4, grown: boolean, watch: boolean): number {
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
    // The joined field's own view while the room is fought; on the winning step it already shows the next room.
    const viewB = stateB.roomWon ? shiftClockmakerView(clockmakerView(stateB), origin) : joinedField(joined).view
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

// One room alone: `npx vitest run --project fast src/levels/test/test-5-B.test.ts -t "room 2"`.
describe('test-5-B frame by frame: each room in the joined map is its single room', () => {
  for (const room of [1, 2, 3, 4] as const) {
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


describe('the joined map test-5-B', () => {
  it('loads as a test room: the Clockmaker boss, five echo rooms, one spawn, one goal, four flags, one pivot', () => {
    const room = findTestRoom('test-5-B')
    expect(room).toBeDefined()
    expect(room?.id).toBe('test-5-B')
    expect(room?.boss).toBe(true)
    expect(room?.bossId).toBe('clockmaker')
    expect(room?.rows).toEqual(LEVEL_ROWS)
    expect(LEVEL_META.echoRooms).toHaveLength(5)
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
    expect(count('C')).toBe(4)
    expect(count('o')).toBe(1)
    expect(rules.windZones).toEqual([
      {
        col: CM_JOINED_LAYOUT.rooms.find((e) => e.room === 4)!.col + CM4_WIND_ZONE.col,
        row: CM4_WIND_ZONE.row,
        cols: CM4_WIND_ZONE.cols,
        rows: CM4_WIND_ZONE.rows,
        dir: CM4_WIND_ZONE.dir,
      },
    ])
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
      const rule = LEVEL_META.echoRooms[CM_JOINED_LAYOUT.rooms.indexOf(entry) + 1] as {
        readonly sign: { readonly col: number; readonly row: number }
      }
      const boardLocal = rule.sign.col - entry.col
      const boardRow = rule.sign.row
      // Room 4's way in is the corridor its stair leads to: the top of its left wall block (cols 0..8
      // above the ledge's row) is opened; the rest of its left side stays as the single room's.
      const corridor: string[] = []
      if (entry.room === 4) {
        const ledgeRow = CM4_LEDGE.y / TILE
        const wallFaceCol = (CM4_SLIT.x + CM4_SLIT.w) / TILE
        for (let r = 0; r < ledgeRow; r++) for (let c = 0; c < wallFaceCol; c++) corridor.push(`${c},${r}:${single[r]![c]}->.`)
      }
      const expected: string[] = [
        `${spec.spawn.col},${spec.spawn.row}:S->C`,
        `${spec.goal.col},${spec.goal.row}:F->.`,
        ...(entry.room === 4 ? [] : [`0,${CM_FLOOR_ROW - 2}:#->.`, `0,${CM_FLOOR_ROW - 1}:#->.`]),
        `${entry.cols - 1},${CM_FLOOR_ROW - 2}:#->.`,
        `${entry.cols - 1},${CM_FLOOR_ROW - 1}:#->.`,
        ...corridor,
        ...(boardLocal === spec.sign.col && boardRow === spec.sign.row ? [] : [`${spec.sign.col},${spec.sign.row}:i->.`, `${boardLocal},${boardRow}:.->i`]),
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
      // The board stands on its own sign tile ('i'): the single room's sign row (room 4's board stands
      // on the floor below its ledge, row 11).
      expect(rule.sign?.row).toBe(e.room === 4 ? 11 : spec.sign.row)
      expect(tileAt(map, rule.sign!.col, rule.sign!.row)).toBe('i')
      expect(rule.echoes).toBe(1)
    }
  })

  it('the way into room 4 is the stair: three 2-tile steps up to the corridor floor at the ledge’s row', () => {
    const i = CM_JOINED_LAYOUT.rooms.findIndex((e) => e.room === 4) - 1
    const first = joinedWayFirstCol(CM_JOINED_LAYOUT, i)
    const steps = joinedStairSteps(CM_JOINED_LAYOUT, i)
    expect(steps.map((st) => st.col - first)).toEqual([2, 4, 6])
    expect(steps.map((st) => st.row)).toEqual([CM_FLOOR_ROW - 2, CM_FLOOR_ROW - 4, CM_FLOOR_ROW - 6])
    expect(steps[steps.length - 1]!.row - 2, 'the corridor floor is the step above the last').toBe(CM4_LEDGE.y / TILE)
    const map = parseLevel(LEVEL_ROWS)
    for (const st of steps) {
      expect(tileAt(map, st.col, st.row), `step at ${st.col},${st.row}`).toBe('#')
      expect(tileAt(map, st.col, st.row - 1), `above step ${st.col},${st.row}`).toBe('.')
    }
    // The corridor floor: room 4's own left wall block at the ledge's row, clear to the gap at col 13.
    const e4 = CM_JOINED_LAYOUT.rooms.find((e) => e.room === 4)!
    const ledgeRow = CM4_LEDGE.y / TILE
    const wallFaceCol = (CM4_SLIT.x + CM4_SLIT.w) / TILE // the duct mouth: the corridor floor is the wall block's top up to it
    for (let c = 0; c < wallFaceCol; c++) {
      expect(tileAt(map, e4.col + c, ledgeRow), `corridor floor ${c}`).toBe('#')
      expect(tileAt(map, e4.col + c, ledgeRow - 1), `corridor air ${c}`).toBe('.')
    }
    for (let c = wallFaceCol; c < CM4_LEDGE.x / TILE; c++) expect(tileAt(map, e4.col + c, ledgeRow), `the gap at ${c}`).toBe('.')
  })

  it('touching the Clockmaker never hurts, in any room: one rule for all four, and he is drawn at the model’s own body box', () => {
    for (const room of [1, 2, 3, 4] as const) {
      // Grown Pip: the first touch costs him Super, not a life, so the hit stays readable on the state.
      const sim = startJoinedRoom(room, true, 29)
      const field = joinedField(sim)
      const origin = field.originOf(room)
      stepSim(sim, key(0))
      expect(field.stateOf(room)!.cycleF, `room ${room} beat 1 wind-up`).toBe(30)
      const body = shiftBox(clockmakerBodyBox(room, 30), origin)
      expect(field.draw!.body, `room ${room}: the drawn figure is the model’s body box`).toEqual(body)
      const p = sim.player
      const stand = (x: number): string | null => {
        p.x = x
        p.y = CM_FLOOR_Y - p.h
        p.vx = 0
        p.vy = 0
        p.grounded = true
        stepSim(sim, key(0))
        return field.stateOf(room)!.hitBy
      }
      // The wind-up frame after this one, no machine of his is at this place: the touch itself is all there is.
      expect(stand(body.x + body.w / 2 - 6), `room ${room}: touching him does not hurt`).toBeNull()
      expect([sim.deaths, sim.power], `room ${room}`).toEqual([0, 'super'])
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

  it('with the invincible assist nobody is stuck on room 4’s floor: he comes back to the flag on the ledge without losing a life; without the assist the blow does it', () => {
    for (const grown of [false, true]) for (const invincible of [true, false]) {
      const who = `${grown ? 'big' : 'small'}, invincible ${invincible}`
      const sim = startJoinedCorridor(grown)
      sim.assists = { ...sim.assists, invincible }
      const flag = joinedField(sim).originOf(4) + clockmakerRoomSpec(4).spawn.col * TILE
      for (let f = 0; f < 240 && joinedField(sim).active !== 4; f++) stepSim(sim, key(1))
      expect([joinedField(sim).active, sim.player.y > CM4_LEDGE.y + 40], `${who}: on the floor, the room runs`).toEqual([4, true])
      for (let f = 0; f < 480 && sim.player.y > CM4_LEDGE.y; f++) stepSim(sim, key(0))
      expect([sim.player.x, sim.player.y + sim.player.h <= CM4_LEDGE.y, sim.deaths, sim.roomRestarts], who).toEqual([flag, true, invincible ? 0 : 1, invincible ? 1 : 0])
      if (!invincible) continue
      // Past the shutter he can win without a ghost: nothing sends him back, and he does win.
      const past = startJoinedRoom(4, grown)
      past.assists = { ...past.assists, invincible: true }
      const O = joinedField(past).originOf(4)
      const p = past.player
      stepSim(past, key(0))
      p.x = O + 366
      p.y = CM_FLOOR_Y - p.h
      p.vx = 0
      p.vy = 0
      p.grounded = true
      for (let f = 0; f < 1000 && !joinedField(past).roomWon(4); f++) {
        const open = joinedField(past).draw!.keyOpen
        const at = p.x - O
        stepSim(past, key(p.grounded ? 0 : at < 366 ? 1 : at > 388 ? -1 : 0, open, open && p.grounded))
      }
      expect([joinedField(past).roomWon(4), past.roomRestarts, past.deaths], `${who}: past the shutter`).toEqual([true, 0, 0])
    }
  })

  it('room 4’s floor blow reaches nobody on the stair back to room 3', () => {
    const state = joinedField(startJoinedRoom(4)).stateOf(4)!
    let inside = 0
    for (let c = 0; c < 480; c++) {
      state.cycleF = c
      expect(clockmakerHit(state, -40, CM_FLOOR_Y - 14, 12, 14, true), `cycle ${c}: left of the room`).toBeNull()
      if (clockmakerHit(state, 200, CM_FLOOR_Y - 14, 12, 14, true) !== null) inside += 1
    }
    expect(inside, 'inside the room the blow hits').toBeGreaterThan(20)
  })

  it('nobody loses a life after winning room 2: from every hop that wins, hands off, running either way or turning back on the far side, he ends up standing (small and big)', () => {
    const O = joinedRoomOriginX(CM_JOINED_LAYOUT, 2)
    for (const grown of [false, true]) {
      for (const hop of [0, 1] as const) {
        let wins = 0
        for (let at = 20; at < 115; at += 3) {
          for (const after of [-1, 0, 1] as const) {
            const sim = startJoinedRoom(2, grown, 222)
            const p = sim.player
            p.x = O + 78
            sim.echoesLeft = 1
            sim.lampGhost = 'carried'
            sim.lampGhosts = ['carried']
            let first = -1
            let landed = -1
            for (let n = 0; n < 420 && sim.deaths === 0 && !joinedField(sim).roomWon(2); n++) {
              if (first < 0 && p.x >= O + 104) first = n
              const j = n - first
              if (first >= 0 && landed < 0 && j > 28 && p.grounded) landed = n
              const h = landed < 0 ? -1 : n - landed - at
              if (first < 0) stepSim(sim, key(1))
              else if (landed < 0) stepSim(sim, { ...key(j < 26 ? 1 : 0, j < 26, j === 0), echoPressed: j === 25 })
              else stepSim(sim, key(h >= 0 ? hop : 0, h >= 0 && h < 14, h === 0))
            }
            if (!joinedField(sim).roomWon(2)) continue
            wins += 1
            const who = `${grown ? 'big' : 'small'}, hop ${hop} at ${at}, then ${after}`
            for (let f = 0; f < 200; f++) stepSim(sim, key(after))
            expect([sim.deaths, p.grounded], who).toEqual([0, true])
            // Back over the whole pit from the bank he reached: the planks lie level with both banks.
            if (after === 0) continue
            const from = p.x
            for (let f = 0; f < 300; f++) stepSim(sim, key(after === 1 ? -1 : 1))
            expect([sim.deaths, p.grounded, Math.abs(p.x - from) > 18 * TILE], `${who}, and back`).toEqual([0, true, true])
          }
        }
        expect(wins, 'the sweep holds winning hops').toBeGreaterThan(6)
      }
    }
  })

  it('shows his hit where it happened and never holds up the fight: the next room starts as before', () => {
    const sim = startJoinedRoom(2, false)
    const plan = joinedRoomPlan(2, CM_JOINED_LAYOUT, { joinedHop: true })
    for (let f = 0; f < 2000 && !joinedField(sim).roomWon(2); f++) stepSim(sim, plan(sim, f) ?? IDLE)
    expect(joinedField(sim).draw!.farewell).toMatchObject({ room: 2, f: expect.any(Number) })
    expect(joinedField(sim).active, 'the fight is free for the next room at once').toBeNull()
    for (let f = 0; f < CM_FAREWELL_F; f++) stepSim(sim, IDLE)
    expect(joinedField(sim).draw!.farewell).toBeNull()
    // Room 3 starts at its own flag, with its clock at the beginning.
    for (let f = 0; f < 600 && joinedField(sim).active === null; f++) stepSim(sim, key(1, f % 40 < 20, f % 40 === 0))
    expect([joinedField(sim).active, joinedField(sim).stateOf(3)!.cycleF, sim.deaths]).toEqual([3, 0, 0])
  })

  it('room 2’s won key stays out as a step solid from above: he lands on it after the bounce and a jump to the right reaches the far bank (small and big); before the win he falls through it', () => {
    const O = joinedRoomOriginX(CM_JOINED_LAYOUT, 2)
    const drop = (sim: SimState, x: number): void => {
      const p = sim.player
      p.x = O + x
      p.y = 128 - p.h - 2
      p.vx = 0
      p.vy = 0
      p.grounded = false
    }
    for (const grown of [false, true]) {
      const who = grown ? 'big' : 'small'
      const before = startJoinedRoom(2, grown)
      drop(before, 300)
      for (let f = 0; f < 12; f++) stepSim(before, key(0))
      expect(before.player.y + before.player.h, `${who}: no step before the win`).toBeGreaterThan(140)
      expect(joinedField(before).draw?.keyStep, `${who}: no step drawn before the win`).toBeNull()
      for (const wait of [0, 1, 2, 3, 4, 5]) {
        const sim = startJoinedRoom(2, grown, 239)
        const p = sim.player
        drop(sim, 288)
        for (let f = 0; f < 20 && !joinedField(sim).roomWon(2); f++) stepSim(sim, key(0))
        expect(joinedField(sim).roomWon(2), `${who}: the landing wins`).toBe(true)
        expect(joinedField(sim).draw?.keyStep, `${who}: the won key is drawn as the step it is`).toEqual({ x: O + 288, y: 128, w: 45, h: 12 })
        for (let f = 0; f < 80; f++) stepSim(sim, key(0))
        expect([p.grounded, round(p.y + p.h), sim.deaths], `${who}: stands on the won key`).toEqual([true, 128, 0])
        // To the key's right end (333), a short stand, and an ordinary jump to the right.
        for (let f = 0; f < 60 && p.x < O + 316; f++) stepSim(sim, key(1))
        for (let f = 0; f < 30 + wait; f++) stepSim(sim, key(0))
        expect([p.grounded, round(p.y + p.h)], `${who}: still on the key at its right end`).toEqual([true, 128])
        // He may come down on the last planks of the bridge first: he runs on until he stands on the bank.
        for (let f = 0; f < 120 && !(f > 3 && p.grounded && round(p.y + p.h) === CM_FLOOR_Y); f++) stepSim(sim, key(1, f < 30, f === 0))
        expect([p.grounded, round(p.y + p.h), sim.deaths], `${who}, wait ${wait}: lands on the far bank`).toEqual([true, CM_FLOOR_Y, 0])
        expect(p.x, `${who}, wait ${wait}: past the pit`).toBeGreaterThan(O + CM2_FAR_X - 12)
      }
      // From below he goes up through it: a step from above only.
      const under = startJoinedRoom(2, grown, 239)
      drop(under, 288)
      for (let f = 0; f < 20 && !joinedField(under).roomWon(2); f++) stepSim(under, key(0))
      under.player.x = O + 300
      under.player.y = 136
      under.player.vy = -4
      under.player.grounded = false
      stepSim(under, key(0, true))
      expect(under.player.y, `${who}: the key does not stop him from below`).toBeLessThan(134)
    }
  })

  it('a death in each room puts Pip back at that room’s own flag only, with the lamp full and the cycle at its start', () => {
    // Every room once, small Pip standing still at the flag: the room’s own hazard kills him. Room 3’s
    // flag (col 7) is the coat’s safe tile (the coat is granted again each frame he is there), so he
    // walks off it onto the strip and stands still there.
    for (const room of [1, 2, 3, 4] as const) {
      const sim = startJoinedRoom(room, false)
      const field = joinedField(sim)
      const spec = clockmakerRoomSpec(room)
      const flag = field.originOf(room) + spec.spawn.col * TILE
      const startCycle = room === 4 ? CM4_ENTRY_CYCLE_F : 0
      expect(sim.player.x, `room ${room} starts at its flag`).toBe(flag)
      // Room 3: off the flag's tile (40 f left, to the room's left floor) and stand still on the strip.
      for (let f = 0; f < 40 && room === 3; f++) stepSim(sim, key(-1))
      // Room 4: the flag on the ledge is safe now, so let the room start at the flag and then stand on
      // the floor under the blows instead.
      if (room === 4) {
        stepSim(sim, key(0))
        stepSim(sim, key(0))
        sim.player.x = field.originOf(4) + 10 * TILE
        sim.player.y = CM_FLOOR_Y - sim.player.h
        sim.player.vx = 0
        sim.player.vy = 0
        sim.player.grounded = true
      }
      for (let f = 0; f < 900 && sim.deaths === 0; f++) stepSim(sim, key(0))
      expect(sim.deaths, `room ${room} kills a standing Pip`).toBeGreaterThan(0)
      // Back at this room's own flag only, at its spawn cell (room 3's flag makes Pip big, so his box
      // is taller there and his feet stand at the same height: the spawn cell's bottom).
      expect(sim.player.x, `room ${room} respawn x`).toBe(flag)
      expect(sim.player.y + sim.player.h, `room ${room} respawn feet`).toBe(spec.spawn.row * TILE + 14)
      expect(field.stateOf(room)!.roomWon, `room ${room} not won`).toBe(false)
      expect(field.stateOf(room)!.stepped, `room ${room} not stepped`).toBe(false)
      expect(field.stateOf(room)!.cycleF, `room ${room} cycle at its start`).toBe(startCycle)
      expect(field.active, `room ${room} waiting for the flag again`).toBeNull()
      // The lamp is full again: its ghost at home and its lamp clear (a lamp room's supply is its lamp).
      expect(sim.lampGhosts, `room ${room} lamp home`).toEqual(['home'])
      expect(sim.lampClears, `room ${room} lamp clear`).toEqual([true])
      expect(sim.lampGhost, `room ${room} lampGhost`).toBe('home')
      expect(sim.echoesLeft, `room ${room} no spent echo left`).toBe(0)
      // The next step starts the same room again at its own start cycle.
      stepSim(sim, key(0))
      expect(field.active, `room ${room} restarts`).toBe(room)
      expect(field.stateOf(room)!.cycleF).toBe(startCycle)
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
      for (let f = 0; f < 900 && sim.deaths === 0; f++) stepSim(sim, key(0))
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

describe('room 4 before its flag: holding C, the falls and the corners', () => {
  it('holding C does nothing in the duct: no warp at the slit, on the way or at the lever (small and big); he never enters the wall or passes the shutter', () => {
    for (const grown of [false, true]) {
      for (const point of ['slit', 'on its way', 'at the lever'] as const) {
        const sim = startJoinedRoom(4, grown)
        const field = joinedField(sim)
        const origin = field.originOf(4)
        const plan = joinedRoomPlan(4, CM_JOINED_LAYOUT)
        let placedF = -1
        for (let f = 0; f < 1400; f++) {
          const e = sim.field.echoes[0]
          if (e !== undefined) {
            if (placedF < 0) placedF = f
            const lx = e.x - origin
            if (point === 'slit' && placedF === f) break
            if (point === 'on its way' && lx <= 120 && lx >= 100) break
            if (point === 'at the lever' && field.stateOf(4)!.leverHeld) break
          }
          stepSim(sim, plan(sim, f) ?? IDLE)
        }
        const tag = `${grown ? 'big' : 'small'} ${point}`
        expect(warpReady(sim), `${tag}: room 4 has no warp`).toBe(false)
        let fired = false
        let refused = false
        for (let h = 1; h <= 30; h++) {
          stepSim(sim, key(0, false, false, false, false, h))
          const lx = sim.player.x - origin
          expect(lx, `${tag} h${h}: never inside the wall`).toBeGreaterThanOrEqual(CM4_SLIT.x + CM4_SLIT.w - 0.01)
          expect(lx + 12, `${tag} h${h}: never past the shutter`).toBeLessThanOrEqual(CM4_SHUTTER.x + 0.01)
          fired = fired || sim.warpFired
          refused = refused || sim.warpRefused
        }
        expect(fired, `${tag}: holding C fires no warp`).toBe(false)
        expect(refused, `${tag}: no warp refused`).toBe(false)
      }
    }
  })

  it('a missed jump: standing left of the flag’s column the room waits; walking right under the flag starts it, the floor blows reach him and the death returns him to room 4’s flag on the ledge within a cycle', () => {
    for (const grown of [false, true]) {
      const sim = startJoinedCorridor(grown)
      const field = joinedField(sim)
      const origin = field.originOf(4)
      const flag = origin + clockmakerRoomSpec(4).spawn.col * TILE
      const wallFace = origin + CM4_SLIT.x + CM4_SLIT.w
      let landed = false
      for (let f = 0; f < 200 && !landed; f++) {
        stepSim(sim, key(1))
        const p = sim.player
        landed = p.grounded && Math.abs(p.y + p.h - CM_FLOOR_Y) < 0.01
      }
      expect(landed, `${grown ? 'big' : 'small'} lands on the floor in the gap`).toBe(true)
      expect(sim.player.x, 'the landing is left of the ledge').toBeGreaterThanOrEqual(wallFace)
      expect(sim.player.x).toBeLessThan(origin + CM4_LEDGE.x)
      // The landing at the ledge's left edge (local ~223) is at the flag's column: the checkpoint is
      // claimed on the landing and the room starts as he slides past the start line (223.5).
      for (let f = 0; f < 120 && field.active !== 4; f++) stepSim(sim, key(0))
      expect(field.active, 'the landing at the flag’s column starts the room').toBe(4)
      expect(sim.respawn.x, 'the checkpoint was claimed on the landing').toBe(flag)
      // A player standing on the floor left of the ledge (local 190): the room waits until he walks
      // right under the flag.
      const left = startJoinedCorridor(grown)
      const leftField = joinedField(left)
      left.player.x = origin + 190
      left.player.y = CM_FLOOR_Y - left.player.h
      left.player.vx = 0
      left.player.vy = 0
      left.player.grounded = true
      for (let f = 0; f < 120; f++) stepSim(left, key(0))
      expect(leftField.active, 'standing on the floor left of the ledge: the room does not start').toBeNull()
      expect(left.deaths, 'no blow reaches him before the room starts').toBe(0)
      // Walk right along the floor: the room 4 checkpoint is claimed under the flag and the room starts.
      let cpAt = -1
      let startAt = -1
      for (let f = 0; f < 200 && startAt < 0; f++) {
        stepSim(left, key(1))
        if (cpAt < 0 && left.respawn.x === flag) cpAt = f
        if (leftField.active === 4) startAt = f
      }
      expect(cpAt, 'the room 4 checkpoint is claimed under the flag’s column').toBeGreaterThanOrEqual(0)
      expect(startAt, 'the room starts at its flag’s column (under the ledge)').toBeGreaterThanOrEqual(0)
      expect(left.player.x).toBeGreaterThanOrEqual(flag - 0.5)
      // Stand still: the floor blows reach him; within a cycle he dies and is back at room 4's flag on the ledge.
      let deathAt = -1
      for (let f = 0; f < 480 && deathAt < 0; f++) {
        stepSim(left, key(0))
        if (left.deaths > 0) deathAt = f
      }
      expect(deathAt, `${grown ? 'big' : 'small'}: the blows reach him on the floor within a cycle`).toBeGreaterThanOrEqual(0)
      expect(left.deaths).toBe(1)
      expect(left.player.x, 'back at room 4’s flag').toBe(flag)
      expect(left.player.y + left.player.h, 'on the ledge').toBe(CM4_LEDGE.y - 2)
      expect(leftField.stateOf(4)!.cycleF, 'the room restarts at its entry frame').toBe(CM4_ENTRY_CYCLE_F)
    }
  })

  it('falling off the ledge after the room started without the lamp: as soon as he stands on the floor his Echo is back (the lamp is taken again), and standing still the blows still reach him and the death returns him to the room’s flag on the ledge', () => {
    for (const grown of [false, true]) {
      // The room starts in its quiet beat (cycle 200), so the fall lands between blows and the landing is observed.
      const sim = startJoinedRoom(4, grown, 200)
      const field = joinedField(sim)
      const origin = field.originOf(4)
      const flag = origin + clockmakerRoomSpec(4).spawn.col * TILE
      // Jump left over the lamp (the lamp stands between the flag and the ledge's left edge).
      let lampTaken = false
      for (let j = 0; j < 24; j++) {
        stepSim(sim, key(-1, j < 20, j === 0))
        if (sim.lampGhost !== 'home') lampTaken = true
      }
      let landed = false
      for (let f = 0; f < 200 && !landed && sim.deaths === 0; f++) {
        stepSim(sim, key(-1))
        landed = sim.player.grounded && Math.abs(sim.player.y + sim.player.h - CM_FLOOR_Y) < 0.01
        if (!landed && sim.lampGhost !== 'home') lampTaken = true
      }
      expect(lampTaken, 'the lamp was not taken on the way off the ledge').toBe(false)
      expect(landed, `${grown ? 'big' : 'small'}: he stands on the floor`).toBe(true)
      // Standing on room 4's floor with the Echo gone home, he has it again at once.
      expect([sim.lampGhost, sim.lampGhosts[0], sim.echoesLeft], `${grown ? 'big' : 'small'}: the Echo is back on the floor`).toEqual(['carried', 'carried', 1])
      // Standing still the blows still reach him there and the death returns him to the room's flag on the ledge.
      const deaths = sim.deaths
      let deathAt = -1
      for (let f = 0; f < 480 && deathAt < 0; f++) {
        stepSim(sim, key(0))
        if (sim.deaths > deaths) deathAt = f
      }
      expect(deathAt, `${grown ? 'big' : 'small'}: the blows reach him on the floor within a cycle`).toBeGreaterThanOrEqual(0)
      expect(sim.player.x, 'back at room 4’s flag').toBe(flag)
      expect(sim.player.y + sim.player.h, 'on the ledge').toBe(CM4_LEDGE.y - 2)
    }
  })

  it('standing on room 4’s floor with the Echo gone home: it is back at once, from every floor start of the study (small and big)', () => {
    for (const grown of [false, true]) {
      let starts = 0
      for (let phase = 1; phase < 480; phase += 30) for (let x = 146; x < CM4_SHUTTER.x - 12; x += 22) {
        const sim = startJoinedRoom(4, grown, phase)
        stepSim(sim, key(0))
        const origin = joinedField(sim).originOf(4)
        Object.assign(sim.player, { x: origin + x, y: CM_FLOOR_Y - sim.player.h, vx: 0, vy: 0, grounded: true })
        // The study's own skip: a start where a blow is already landing in the next 12 frames is not a floor start.
        const q = cloneSim(sim)
        let bad = false
        for (let f = 0; f < 12; f++) {
          stepSim(q, key(0))
          if (q.deaths || (grown && q.power === 'small')) bad = true
        }
        if (bad) continue
        starts++
        const who = `${grown ? 'big' : 'small'} at x ${x}, phase ${phase}`
        // Ghost home and no Echo in hand: the start the study measured on the live game.
        expect([sim.lampGhost, sim.echoesLeft, sim.field.echoes.length], `${who}: the Echo is gone home`).toEqual(['home', 0, 0])
        stepSim(sim, key(0))
        expect([sim.lampGhost, sim.lampGhosts[0], sim.echoesLeft], `${who}: the Echo is back at once`).toEqual(['carried', 'carried', 1])
      }
      expect(starts, `${grown ? 'big' : 'small'}: the study’s floor starts`).toBe(117)
    }
  })

  it('whoever drops to room 4’s floor without the lamp gets the Echo there, otherwise that player is stuck again', () => {
    // Wanted on purpose (topic manager, 2026-12-28): Pip cannot climb back to the lamp from this floor, so
    // a player who drops down first gets the Echo on the floor instead of being stuck there again.
    for (const grown of [false, true]) {
      const who = grown ? 'big' : 'small'
      const sim = startJoinedRoom(4, grown, 200)
      const origin = joinedField(sim).originOf(4)
      // Jump left over the lamp from the flag and drop to the floor: the lamp is never touched.
      let lampTouched = false
      for (let j = 0; j < 24; j++) {
        stepSim(sim, key(-1, j < 20, j === 0))
        if (sim.lampGhost !== 'home') lampTouched = true
      }
      let landed = false
      for (let f = 0; f < 200 && !landed && sim.deaths === 0; f++) {
        stepSim(sim, key(sim.player.x - origin > 212 ? -1 : 0))
        landed = sim.player.grounded && Math.abs(sim.player.y + sim.player.h - CM_FLOOR_Y) < 0.01
        if (!landed && sim.lampGhost !== 'home') lampTouched = true
      }
      expect(lampTouched, `${who}: the lamp was not touched on the way down`).toBe(false)
      expect(landed, `${who}: on the floor`).toBe(true)
      expect([sim.lampGhost, sim.lampGhosts[0], sim.echoesLeft], `${who}: the Echo is his on the floor`).toEqual(['carried', 'carried', 1])
      expect([sim.deaths, sim.roomRestarts], `${who}: the room does not restart`).toEqual([0, 0])
      // He is not stuck: the Echo he was given can be placed in the air.
      stepSim(sim, key(0, true, true))
      stepSim(sim, key(0, false, false, false, true))
      expect(sim.field.echoes.length, `${who}: the given Echo can be placed`).toBe(1)
    }
  })

  it('a real missed throw: when the Echo runs out he has it again in the same step while he stands on the floor, and on the step he lands when it ran out in the air; a second miss the same, no restart, the lamp goes back into his hand once per return', () => {
    for (const grown of [false, true]) {
      const who = grown ? 'big' : 'small'
      const sim = startJoinedRoom(4, grown, 180)
      const field = joinedField(sim)
      const state = field.stateOf(4)!
      const origin = field.originOf(4)
      // The lamp going back into his hand: from anything else to carried.
      let backInHand = 0
      let last: string = sim.lampGhost
      let jumpAt = 0
      let prevJump = false
      const step = (opts: { dir?: -1 | 0 | 1; jump?: number; echo?: boolean } = {}): void => {
        const c = state.cycleF
        const blow = c < 180 && c % 60 >= 30
        if (opts.jump !== undefined) jumpAt = opts.jump
        else if (blow && sim.player.grounded && jumpAt <= 0) jumpAt = 24
        const jump = jumpAt > 0
        const press = opts.echo === true && !sim.player.grounded && sim.player.y + sim.player.h < CM_FLOOR_Y - 40
        stepSim(sim, key(opts.dir ?? 0, jump, jump && !prevJump, false, press))
        prevJump = jump
        if (jumpAt > 0) jumpAt -= 1
        if (last !== 'carried' && sim.lampGhost === 'carried') backInHand += 1
        last = sim.lampGhost
      }
      const onFloor = (): boolean => sim.player.grounded && Math.abs(sim.player.y + sim.player.h - CM_FLOOR_Y) < 0.01
      // Take the lamp on the ledge (it stands right of the flag) and walk left off the ledge to the floor.
      const lampX = origin + 15 * TILE + 8
      for (let f = 0; f < 200 && sim.lampGhost === 'home'; f++) step({ dir: sim.player.x + 6 < lampX ? 1 : 0 })
      expect([sim.lampGhost, sim.echoesLeft], `${who}: the lamp is taken on the ledge`).toEqual(['carried', 1])
      for (let f = 0; f < 300 && !onFloor(); f++) step({ dir: -1 })
      expect(onFloor(), `${who}: on the floor`).toBe(true)
      // A missed throw: jump and press C high in the air on the floor, away from the duct, and come down
      // clear of the Echo so he stands on the floor while it runs out.
      const miss = (dir: -1 | 1): void => {
        for (let f = 0; f < 120 && !onFloor(); f++) step()
        let placed = false
        for (let f = 0; f < 60 && !placed; f++) {
          step({ dir, jump: f === 0 ? 20 : undefined, echo: true })
          placed = sim.field.echoes.length > 0
        }
        expect(placed, `${who}: the Echo is placed`).toBe(true)
        expect(sim.lampGhost, `${who}: the lamp is out while the Echo is out`).toBe('out')
        for (let f = 0; f < 120 && !onFloor(); f++) step({ dir })
        expect(onFloor(), `${who}: on the floor, clear of the Echo`).toBe(true)
      }
      // Play until the Echo has run out; returns the frame of the expiry step and what he has then.
      const runOut = (): { at: number; grounded: boolean; lamp: string; left: number } => {
        expect(sim.field.echoes.length, `${who}: the Echo is out`).toBe(1)
        for (let f = 0; f < 400; f++) {
          step()
          if (sim.field.echoes.length === 0) return { at: sim.frames, grounded: onFloor(), lamp: sim.lampGhost, left: sim.echoesLeft }
        }
        throw new Error(`${who}: the Echo never ran out`)
      }
      // First miss: it runs out while he stands on the floor, and he has it again in that same step.
      miss(1)
      const e1 = runOut()
      expect(e1.grounded, `${who}: the first miss runs out on the floor`).toBe(true)
      expect([e1.lamp, e1.left], `${who}: the Echo is back in the same step`).toEqual(['carried', 1])
      expect(backInHand, `${who}: the lamp goes back into his hand once for the first return`).toBe(2)
      // Second miss: the same again.
      miss(-1)
      const e2 = runOut()
      expect(e2.grounded, `${who}: the second miss runs out on the floor`).toBe(true)
      expect([e2.lamp, e2.left], `${who}: the Echo is back in the same step again`).toEqual(['carried', 1])
      expect(backInHand, `${who}: the lamp goes back into his hand once for the second return`).toBe(3)
      // Third miss: it runs out in the air; the Echo waits on the floor and is his on the step he lands.
      for (let f = 0; f < 600 && !(state.cycleF >= 190 && state.cycleF <= 200); f++) step()
      miss(1)
      for (let f = 0; f < 400 && (sim.field.echoes[0]?.life ?? 0) > 12; f++) step()
      step({ jump: 24 })
      const e3 = runOut()
      expect(e3.grounded, `${who}: the third miss runs out in the air`).toBe(false)
      expect([e3.lamp, e3.left], `${who}: nothing is given in the air`).toEqual(['home', 0])
      let landed: { lamp: string; left: number } | null = null
      for (let f = 0; f < 120 && landed === null; f++) {
        step()
        if (onFloor()) landed = { lamp: sim.lampGhost, left: sim.echoesLeft }
      }
      expect(landed, `${who}: he lands on the floor`).not.toBeNull()
      expect([landed!.lamp, landed!.left], `${who}: the Echo is his on the step he lands`).toEqual(['carried', 1])
      expect(backInHand, `${who}: the lamp goes back into his hand once per return`).toBe(4)
      expect([sim.roomRestarts, sim.deaths], `${who}: the room does not restart and no blow hits him`).toEqual([0, 0])
    }
  })

  it('the farthest corners (behind the board, at the shutter, under the ledge): the room starts on the way there, the blows reach him and the death returns him to the room’s flag on the ledge', () => {
    for (const grown of [false, true]) {
      for (const [name, corner] of [['behind the board', 310], ['at the shutter', 324], ['under the ledge', 290]] as const) {
        const sim = startJoinedCorridor(grown)
        const field = joinedField(sim)
        const origin = field.originOf(4)
        const flag = origin + clockmakerRoomSpec(4).spawn.col * TILE
        let placed = false
        for (let f = 0; f < 400 && !placed; f++) {
          stepSim(sim, key(1))
          const p = sim.player
          placed = p.grounded && Math.abs(p.y + p.h - CM_FLOOR_Y) < 0.01 && Math.abs(p.x - origin - corner) < 6
        }
        expect(placed, `${grown ? 'big' : 'small'} ${name}: reached`).toBe(true)
        expect(field.active, `${grown ? 'big' : 'small'} ${name}: the room is running there`).toBe(4)
        const deaths = sim.deaths
        let deathAt = -1
        for (let f = 0; f < 480 && deathAt < 0; f++) {
          stepSim(sim, key(0))
          if (sim.deaths > deaths) deathAt = f
        }
        expect(deathAt, `${grown ? 'big' : 'small'} ${name}: the blows reach him within a cycle`).toBeGreaterThanOrEqual(0)
        expect(sim.player.x, `${grown ? 'big' : 'small'} ${name}: back at the flag`).toBe(flag)
        expect(sim.player.y + sim.player.h, `${grown ? 'big' : 'small'} ${name}: on the ledge`).toBe(CM4_LEDGE.y - 2)
      }
    }
  })

  it('the corridor jump: a tap falls short; at running speed the key held 9 frames from the edge lands on the ledge, a full hold (30 f) from up to 27 px before it', () => {
    const jump = (hold: number, pxBeforeEdge: number): 'ledge' | 'floor' => {
      const sim = startJoinedCorridor(false)
      const field = joinedField(sim)
      const origin = field.originOf(4)
      const p = sim.player
      const edge = origin + CM4_SLIT.x + CM4_SLIT.w // the corridor floor's right end (the wall face)
      p.x = edge - 12 - pxBeforeEdge
      p.y = CM4_LEDGE.y - 14
      p.vx = 2.25 // running right along the corridor (the run key's speed)
      p.vy = 0
      p.grounded = true
      for (let j = 0; j < 90; j++) {
        stepSim(sim, key(1, j < hold, j === 0))
        if (j > 2 && p.grounded) {
          const feet = p.y + p.h
          if (Math.abs(feet - CM4_LEDGE.y) < 0.01 && p.x + 12 > origin + CM4_LEDGE.x) return 'ledge'
          return 'floor'
        }
      }
      return 'floor'
    }
    for (let hold = 1; hold <= 8; hold++) expect(jump(hold, 0), `tap hold ${hold} falls short`).toBe('floor')
    expect(jump(9, 0), 'hold 9 from the edge reaches the ledge').toBe('ledge')
    expect(jump(30, 0)).toBe('ledge')
    expect(jump(30, 27), 'a full hold works from 27 px before the edge').toBe('ledge')
    expect(jump(30, 28), 'and not from 28 px before').toBe('floor')
    expect(jump(15, 12), 'hold 15 works from 12 px before').toBe('ledge')
    expect(jump(15, 13), 'hold 15 not from 13 px before').toBe('floor')
  })
})

describe('the obvious play in room 4 and the lamp’s order in every room', () => {
  it('the obvious play (corridor, jump, lamp, back to the slit, ghost): the room has started before the ghost is placed and the lever holds it (small and big, every jump length that lands on the ledge)', () => {
    for (const grown of [false, true]) {
      for (let hold = 9; hold <= 30; hold++) {
        const sim = startJoinedCorridor(grown)
        const field = joinedField(sim)
        const origin = field.originOf(4)
        const p = sim.player
        const edge = origin + CM4_SLIT.x + CM4_SLIT.w
        p.x = edge - 12
        p.y = CM4_LEDGE.y - p.h
        p.vx = 2.25
        p.vy = 0
        p.grounded = true
        // The jump from the corridor's end; every hold 9..30 lands on the ledge.
        let landed = false
        for (let j = 0; j < 90 && !landed; j++) {
          stepSim(sim, key(1, j < hold, j === 0))
          if (j > 2 && p.grounded) {
            expect(p.y + p.h, `${grown ? 'big' : 'small'} hold ${hold}: lands on the ledge`).toBeCloseTo(CM4_LEDGE.y, 2)
            expect(p.x + 12, `${grown ? 'big' : 'small'} hold ${hold}: on the ledge`).toBeGreaterThan(origin + CM4_LEDGE.x)
            landed = true
          }
        }
        expect(landed, `${grown ? 'big' : 'small'} hold ${hold}: landed`).toBe(true)
        // The obvious play: walk right to the lamp, take it, turn back to the slit at once, jump the
        // floor blows on the way, jump at the wall and place the ghost in the slit (the plan's route).
        const plan = room4Plan({ originX: origin, actAt: 216 })
        let lampAt = -1
        let placed = -1
        let startedBeforePlace = false
        let held = false
        for (let f = 0; f < 900 && !held; f++) {
          stepSim(sim, plan(sim, f))
          if (lampAt < 0 && sim.lampGhost !== 'home') lampAt = f
          if (placed < 0 && sim.field.echoes.length > 0) {
            placed = f
            startedBeforePlace = field.stateOf(4)!.stepped
          }
          if (field.stateOf(4)!.leverHeld) held = true
        }
        expect(lampAt, `${grown ? 'big' : 'small'} hold ${hold}: the lamp is taken on the ledge`).toBeGreaterThanOrEqual(0)
        expect(placed, `${grown ? 'big' : 'small'} hold ${hold}: the ghost is placed in the slit`).toBeGreaterThanOrEqual(0)
        expect(startedBeforePlace, `${grown ? 'big' : 'small'} hold ${hold}: the room started before the ghost is placed`).toBe(true)
        expect(held, `${grown ? 'big' : 'small'} hold ${hold}: the lever holds the ghost`).toBe(true)
      }
    }
  })

  it('no ghost can be taken from a room’s lamp before that room has started (all four rooms)', () => {
    for (const room of [1, 2, 3, 4] as const) {
      const sim = startJoinedRoom(room, false)
      const field = joinedField(sim)
      const origin = field.originOf(room)
      // Room 4: the landing on the ledge (the ledge's left edge, at the flag's column: the landing
      // claims the room's own flag at once). Rooms 1 to 3: just inside the room's left doorway.
      const x = room === 4 ? origin + CM4_LEDGE.x - 11 : origin + 18
      const y = room === 4 ? CM4_LEDGE.y - 14 : CM_FLOOR_Y - 14
      // As if he had just walked in from the left: the previous room's flag is the last one claimed.
      const echoRoom = echoRoomAtColumn(sim.rules.echoRooms ?? [], sim.checkpoints, x)
      expect(echoRoom, `room ${room}: the echo room on entry`).toBe(room === 4 ? 4 : room - 1)
      sim.echoRoom = echoRoom
      sim.echoesLeft = roomStartSupply(sim.rules.echoRooms, echoRoom)
      sim.lampGhosts = roomLamps(sim.rules.echoRooms, echoRoom).map(() => 'home')
      sim.lampClears = sim.lampGhosts.map(() => true)
      sim.lampEchoes = sim.lampGhosts.map(() => null)
      sim.lampGhost = 'home'
      sim.lampClear = true
      const cp = sim.checkpoints[echoRoom - 1]
      sim.nextCheckpointIndex = Math.min(echoRoom, sim.checkpoints.length - 1)
      sim.nextCheckpoint = sim.checkpoints[sim.nextCheckpointIndex] ?? null
      sim.checkpoint = cp ?? null
      sim.respawn = cp !== undefined ? { x: cp.x, y: cp.y } : { x, y }
      const p = sim.player
      p.x = x
      p.y = y
      p.vx = 0
      p.vy = 0
      p.grounded = true
      let startedAt = -1
      let lampAt = -1
      for (let f = 0; f < 300 && lampAt < 0; f++) {
        stepSim(sim, key(1))
        if (startedAt < 0 && field.stateOf(room)!.stepped) startedAt = f
        if (sim.lampGhost !== 'home') lampAt = f
      }
      expect(lampAt, `room ${room}: the lamp is taken walking right`).toBeGreaterThanOrEqual(0)
      expect(startedAt, `room ${room}: the room starts`).toBeGreaterThanOrEqual(0)
      expect(startedAt, `room ${room}: the room started at or before the lamp was taken (start f ${startedAt}, lamp f ${lampAt})`).toBeLessThanOrEqual(lampAt)
    }
  })
})

describe('the scripted full runs: entrance, rooms 1 to 4, the ways and the goal', () => {
  const rows: string[] = []
  const totals: { readonly watch: boolean; readonly grown: boolean; readonly total: number }[] = []
  for (const watch of [false, true]) {
    for (const grown of [false, true]) {
      it(`${watch ? 'watching one cycle in each room' : 'acting at once'}, ${grown ? 'big' : 'small'}`, () => {
        const sim = startJoinedLevel(grown)
        const r = playJoinedRun(sim, { watch })
        totals.push({ watch, grown, total: r.total })
        const s = (f: number): string => `${f} f = ${(f / 60).toFixed(1)} s`
        rows.push(
          `${watch ? 'watch' : 'direct'} ${grown ? 'big' : 'small'}: entrance ${s(r.entrance)} | room 1 ${s(r.perRoom[0]!)} | way 1 ${s(r.perWay[0]!)} | room 2 ${s(r.perRoom[1]!)} | way 2 ${s(r.perWay[1]!)} | room 3 ${s(r.perRoom[2]!)} | way 3 ${s(r.perWay[2]!)} | room 4 ${s(r.perRoom[3]!)} | goal ${s(r.goal)} | total ${s(r.total)}`,
        )
        expect(r.goalReached, 'the goal is reached').toBe(true)
        expect(r.deaths, 'no death').toBe(0)
        expect(r.won, 'all four rooms won').toEqual([true, true, true, true])
        const after = joinedField(sim).draw!
        expect([after.room, after.roomsWon, after.preview, after.keyOpen, after.tells.length, after.barriers.length], 'the last room stays drawn: his face is dark, the way is open, no key, no warning').toEqual([4, 4, false, false, 0, 0])
        expect(r.total).toBeGreaterThan(60)
        expect(r.total).toBeLessThan(7000)
        for (const f of r.perRoom) expect(f).toBeGreaterThan(60)
        for (const f of r.perWay) expect(f).toBeGreaterThan(30)
        expect(r.goal).toBeGreaterThan(0)
      })
    }
  }
  it('prints the timings and checks the full length: the watched run is 60 s or more', () => {
    for (const row of rows) console.log('CLOCKMAKER joined', row)
    expect(rows).toHaveLength(4)
    expect(totals).toHaveLength(4)
    for (const t of totals) {
      if (t.watch) expect(t.total, `the watched full run (${t.grown ? 'big' : 'small'}) is 60 s or more`).toBeGreaterThanOrEqual(60 * 60)
    }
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
    expect(d.barriers, 'one gate per room and the last one before the goal').toHaveLength(5)
    expect(d.barrier).toEqual(shiftBox(clockmakerRoomSpec(1).barrier, field.originOf(1)))
    // The winding dial turns through the beats while Pip stands in the entrance.
    expect(d.cycleF).toBe(field.frames % 480)
    expect(d.beat).toBe(Math.floor((field.frames % 480) / 60) + 1)
  })

  it('every blow warns 42 f before it lands: the draw view carries the model’s own tell boxes, in level px', () => {
    for (const room of [1, 2, 3, 4] as const) {
      // Room 4's clock starts at its own entry frame (0), so step into beat 1's wind-up at 30.
      const sim = room === 4 ? startJoinedRoom(4, false, 29) : startJoinedRoom(room, false)
      const field = joinedField(sim)
      const origin = field.originOf(room)
      // Step to cycle frame 30 (beat 1's wind-up: the tell is up; no blow has landed).
      for (let f = 0; f <= (room === 4 ? 0 : 30); f++) stepSim(sim, key(0))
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
    for (const room of [1, 2, 3, 4] as const) {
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

describe('room 4 (the bellows duct) in the draw view of test-5-B', () => {
  const origin4 = joinedRoomOriginX(CM_JOINED_LAYOUT, 4)

  it('the shutter stands shut to the top of the picture, the streaks drift, the wire is dark and the lever waits in the slit', () => {
    const sim = startJoinedRoom(4, false, 29)
    const field = joinedField(sim)
    stepSim(sim, key(0))
    const d = field.draw!
    expect(d.room).toBe(4)
    expect(d.preview).toBe(false)
    expect(d.shutter).not.toBeNull()
    expect(d.shutter!.box).toEqual(shiftBox(CM4_SHUTTER, origin4))
    // The shutter's solid reaches far above the picture's top (its box starts above y 0); its visible
    // part runs from the picture's top edge down to the floor.
    expect(d.shutter!.box.y).toBeLessThan(0)
    expect(d.shutter!.box.y + d.shutter!.box.h).toBe(CM_FLOOR_Y)
    expect(d.shutter!.open).toBe(false)
    expect(d.shutter!.liftPx).toBe(0)
    expect(d.wire).toEqual({ x0: CM4_WIRE_X0 + origin4, y0: CM4_LEVER.y, x1: CM4_WIRE_X1 + origin4, y1: CM4_WIRE_Y, lit: false })
    expect(d.lever).toEqual(shiftBox(CM4_LEVER, origin4))
    expect(d.leverClick).toBe(false)
    expect(d.birds).toEqual([])
    // The duct's streaks drift with the wind (CM4_WIND px/f), the same shift the model keeps.
    expect(d.streakShift).toBe(field.stateOf(4)!.streakShift)
    expect(d.streakShift).toBeGreaterThan(0)
    // The barrier is the shutter, shut; the way past is closed; the duct's fillers and the shutter are solids.
    expect(d.barrier).toEqual(shiftBox(CM4_SHUTTER, origin4))
    expect(d.barriers).toContainEqual(shiftBox(CM4_SHUTTER, origin4))
    const solids: Box[] = []
    field.solidsFor?.(sim.player, solids)
    expect(solids).toContainEqual(shiftBox(CM4_SHUTTER, origin4))
    expect(solids).toContainEqual(shiftBox(CM4_TOP_FILLER, origin4))
    expect(solids).toContainEqual(shiftBox(CM4_BOTTOM_FILLER, origin4))
  })

  it('the machines are drawn as soon as they are in the picture: on the stair the duct, the rail and every room’s key, whether the room has started or not', () => {
    // The real play coming up the stair from room 3: rooms 1 to 3 won, room 4 not started.
    const sim = startJoinedRoom(4, false)
    const field = joinedField(sim)
    for (const r of [1, 2, 3] as const) field.stateOf(r)!.roomWon = true
    const origin = field.originOf(4)
    const p = sim.player
    p.x = origin - 20 // the stair's top step (cols 120..121, top 96)
    p.y = 96 - p.h
    p.vx = 0
    p.vy = 0
    p.grounded = true
    stepSim(sim, key(0))
    const d = field.draw!
    expect([d.room, d.preview], 'the boss room is room 4 in preview').toEqual([4, true])
    expect(d.shutter, 'the shutter is drawn on the stair').not.toBeNull()
    expect(d.wire, 'the wire is drawn on the stair').not.toBeNull()
    expect(d.lever, 'the lever is drawn on the stair').not.toBeNull()
    expect(d.ductOriginX).toBe(origin)
    expect(d.railOriginX, 'the rail is drawn too').toBe(field.originOf(2))
    expect(d.passage).not.toBeNull()
    expect(d.keys, 'every room’s key is drawn').toHaveLength(4)
    // A debug start at the entrance (the boss room is room 1): the other rooms' machines are drawn
    // just the same, as soon as they are in the picture.
    const sim2 = startJoinedRoom(1, false)
    const f2 = joinedField(sim2)
    stepSim(sim2, key(0))
    const d2 = f2.draw!
    expect(d2.room).toBe(1)
    expect(d2.shutter, 'room 4’s shutter is drawn from room 1’s start').not.toBeNull()
    expect(d2.wire).not.toBeNull()
    expect(d2.lever).not.toBeNull()
    expect(d2.railOriginX).toBe(f2.originOf(2))
    expect(d2.keys).toHaveLength(4)
  })

  it('beat 4: the bird is fed into the duct at 180 and presses the lever from 188 to 236: the wire glows and the shutter hangs raised, lower than the small fox (drawing only)', () => {
    const sim = startJoinedRoom(4, false, 179)
    const field = joinedField(sim)
    stepSim(sim, key(0))
    expect(field.stateOf(4)!.cycleF).toBe(CM_SHOW_FROM)
    const d0 = field.draw!
    expect(d0.showing).toBe(true)
    expect(d0.birds).toHaveLength(1)
    // Fed in at the duct mouth at 180 and already one step on its way left (CM4_BIRD_SPEED px/f).
    expect(d0.birds[0]!.x).toBe(origin4 + CM4_BIRD_FROM_X - CM4_BIRD_SPEED)
    let twitched = 0
    for (let f = 0; f < 80 && field.stateOf(4)!.cycleF !== CM4_TAP_TO; f++) {
      stepSim(sim, key(0))
      const d = field.draw!
      if (d.leverClick) {
        twitched += 1
        expect(d.shutter!.liftPx).toBeGreaterThan(0)
        expect(d.shutter!.liftPx).toBeLessThan(SMALL_H)
        expect(d.wire!.lit).toBe(true)
        expect(d.shutter!.open).toBe(false)
        // Drawing only: the shutter's solid is still the closed full box on every one of these frames.
        const solids: Box[] = []
        field.solidsFor?.(sim.player, solids)
        expect(solids).toContainEqual(shiftBox(CM4_SHUTTER, origin4))
      }
    }
    expect(twitched, 'the bird holds it for its frames').toBe(CM4_TAP_TO - CM4_TAP_F)
  })

  it('a ghost in the slit holds the lever: the wire lights, the shutter opens, the way is open, the wind and streaks stop; the win ends the fight', () => {
    const sim = startJoinedRoom(4, false)
    const field = joinedField(sim)
    const plan = joinedRoomPlan(4, CM_JOINED_LAYOUT)
    let heldAt = -1
    let shiftAtHold = -1
    for (let f = 0; f < 1400 && !field.roomWon(4); f++) {
      stepSim(sim, plan(sim, f) ?? IDLE)
      const st = field.stateOf(4)!
      const d = field.draw!
      if (st.leverHeld) {
        expect(d.shutter!.open, 'shutter open while the lever is held').toBe(true)
        expect(d.wire!.lit, 'wire lit while the lever is held').toBe(true)
        expect(d.barrier, 'the way past is open while the lever is held').toBeNull()
        expect(d.barriers.some((b) => b.x === origin4 + CM4_SHUTTER.x)).toBe(false)
        const solids: Box[] = []
        field.solidsFor?.(sim.player, solids)
        expect(solids.some((b) => b.x === origin4 + CM4_SHUTTER.x), 'the shutter is no solid while held').toBe(false)
        expect(solids).toContainEqual(shiftBox(CM4_TOP_FILLER, origin4))
        expect(st.windSpeed, 'the wind is off while the lever is held').toBe(0)
        if (heldAt < 0) {
          heldAt = f
          shiftAtHold = st.streakShift
        } else expect(st.streakShift, 'the streaks stop while the lever is held').toBe(shiftAtHold)
      }
    }
    expect(heldAt, 'the ghost reached the lever').toBeGreaterThanOrEqual(0)
    expect(field.roomWon(4), 'the key was stomped').toBe(true)
    // The room 4 barrier is gone from the shut ways and the shutter's solid is back behind Pip (the
    // model's own solidsFor after the win); the way out is the right doorway to the goal.
    expect(field.draw!.barriers.some((b) => b.x === origin4 + CM4_SHUTTER.x)).toBe(false)
    const after: Box[] = []
    field.solidsFor?.(sim.player, after)
    expect(after).toContainEqual(shiftBox(CM4_SHUTTER, origin4))
  })
})

describe('room 4’s view: the entry shows the shutter and the key; the slit has no view shift', () => {
  const VIEWS = [logicalViewWidth(960, 540), logicalViewWidth(960, 600), logicalViewWidth(720, 540)] as const // 16:9, 16:10, 4:3
  const origin4 = joinedRoomOriginX(CM_JOINED_LAYOUT, 4)
  const visible = (b: Box, left: number, viewW: number): number => Math.max(0, Math.min(b.x + b.w, left + viewW) - Math.max(b.x, left))

  it('at the flag (the ledge’s left end) the shutter is fully in view at 16:9, 16:10 and 4:3, and the key at 16:9', () => {
    for (const viewW of VIEWS) {
      const sim = startJoinedRoom(4, false)
      const map = sim.map
      const cam = new Camera()
      cam.setViewWidth(viewW)
      cam.reset()
      const p = sim.player
      for (let f = 0; f < 240; f++) {
        const keep = lookRight(LEVEL_META.looks, p.x)
        cam.update(p.x, p.y, p.h, map.cols * TILE, map.rows * TILE, 0, true, 1, undefined, keep, undefined, keep === undefined ? undefined : CAMERA_LOOK_MARGIN_X)
      }
      const shutter = shiftBox(CM4_SHUTTER, origin4)
      const key = shiftBox(clockmakerRoomSpec(4).key, origin4)
      console.log(
        `CLOCKMAKER room 4 entry view ${viewW}: camera left ${(cam.x - origin4).toFixed(1)} room px, picture ${(cam.x - origin4).toFixed(1)}..${(cam.x - origin4 + viewW).toFixed(1)}: shutter ${visible(shutter, cam.x, viewW)}/16, key ${visible(key, cam.x, viewW)}/32`,
      )
      expect(visible(shutter, cam.x, viewW), `view ${viewW}: the shutter is fully in view`).toBe(16)
      // The flag stands at the ledge's left end (the lamp right of it): the plain camera at the flag
      // shows the key whole at 16:9, cut to 25/32 at 16:10 and not at 4:3.
      expect(visible(key, cam.x, viewW), `view ${viewW}: the key in view`).toBe(viewW === 398 ? 32 : viewW === 358 ? 25 : 0)
    }
  })

  it('no look covers room 4, and at the slit the view is the ordinary following view (no shift); the lever and the wire are in the picture', () => {
    const r4 = CM_JOINED_LAYOUT.rooms.find((e) => e.room === 4)!
    for (const l of LEVEL_META.looks) expect(l.fromCol >= r4.col + r4.cols || l.showCol <= r4.col, `look ${l.fromCol}..${l.showCol} stays out of room 4`).toBe(true)
    for (const viewW of VIEWS) {
      const sim = startJoinedRoom(4, false)
      const map = sim.map
      const slitX = origin4 + CM4_SLIT.x + CM4_SLIT.w // the wall face at the slit
      expect(lookRight(LEVEL_META.looks, slitX), 'no look holds the view at the slit').toBeUndefined()
      const cam = new Camera()
      cam.setViewWidth(viewW)
      cam.reset()
      for (let f = 0; f < 240; f++) {
        cam.update(slitX, CM_FLOOR_Y - 14, 14, map.cols * TILE, map.rows * TILE, 0, true, 1)
      }
      // The ordinary following view: Pip 16 px inside the left deadzone, nothing held over.
      expect(cam.x).toBeCloseTo(slitX + 6 - 16 - viewW / 2, 6)
      const duct = shiftBox(CM4_SLIT, origin4)
      const lever = shiftBox(CM4_LEVER, origin4)
      const wireX0 = origin4 + CM4_WIRE_X0
      const wireX1 = origin4 + CM4_WIRE_X1
      const wireRun = Math.max(0, Math.min(wireX1, cam.x + viewW) - Math.max(wireX0, cam.x))
      const wireUp = cam.x <= wireX0 && wireX0 < cam.x + viewW ? CM4_LEVER.y - 6 : 0
      console.log(
        `CLOCKMAKER room 4 slit view ${viewW}: camera left ${(cam.x - origin4).toFixed(1)} room px, picture ${(cam.x - origin4).toFixed(1)}..${(cam.x - origin4 + viewW).toFixed(1)}: duct ${visible(duct, cam.x, viewW)}/128, lever ${visible(lever, cam.x, viewW)}/16, wire ceiling run ${wireRun.toFixed(1)}/${CM4_WIRE_X1 - CM4_WIRE_X0}, wire up-leg ${wireUp}/${CM4_LEVER.y - 6}, shutter ${visible(shiftBox(CM4_SHUTTER, origin4), cam.x, viewW)}/16`,
      )
      expect(visible(lever, cam.x, viewW), `view ${viewW}: the lever in the slit is in view`).toBe(16)
      expect(visible(duct, cam.x, viewW), `view ${viewW}: the duct is in view`).toBe(128)
      expect(wireRun + wireUp, `view ${viewW}: the glowing wire is visible from the slit`).toBeGreaterThan(100)
    }
  })
})

function shiftBox(b: Box, dx: number): Box {
  return { x: b.x + dx, y: b.y, w: b.w, h: b.h }
}


function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
}

/** The board's box as the renderer draws it: a 44 x 28 board on a 6 px post, standing on the ground. */
function boardBox(sign: { readonly col: number; readonly row: number }, ghosts: number): Box {
  const rowW = ghosts > 0 ? ghosts * 11 + (ghosts - 1) * 3 : 0
  const boardW = Math.max(44, rowW + 8, 28)
  const boardH = 28
  const left = Math.round(sign.col * TILE + TILE / 2 - boardW / 2)
  const ground = (sign.row + 1) * TILE
  const bottom = ground - 6
  const top = bottom - boardH
  return { x: left, y: top, w: boardW, h: ground - top }
}

describe('the boards stand where nothing covers them', () => {
  it('no board overlaps a lamp, a flag, the key, the barrier or a machine at rest', () => {
    const map = parseLevel(LEVEL_ROWS)
    for (const e of CM_JOINED_LAYOUT.rooms) {
      const spec = clockmakerRoomSpec(e.room)
      const rule = LEVEL_META.echoRooms[CM_JOINED_LAYOUT.rooms.indexOf(e) + 1] as {
        readonly sign: { readonly col: number; readonly row: number }
        readonly lamp: { readonly col: number; readonly row: number }
        readonly echoes: number
      }
      const origin = e.col * TILE
      const board = boardBox(rule.sign, rule.echoes)
      const boxes: [string, Box][] = [
        ['lamp', { x: rule.lamp.col * TILE, y: (rule.lamp.row - 2) * TILE, w: TILE, h: 2 * TILE }],
        ['flag', { x: (e.col + spec.spawn.col) * TILE, y: spec.spawn.row * TILE, w: TILE, h: TILE }],
        ['key', shiftBox(spec.key, origin)],
        ['barrier', shiftBox(spec.barrier, origin)],
      ]
      if (e.room === 2) {
        const cart = origin + cm2CartX(0)
        boxes.push(
          ['cart at rest', { x: cart, y: CM_FLOOR_Y - CM2_HEIGHT, w: 32, h: 22 }],
          ['tray at rest', { x: origin + cm2TrayX(0), y: CM_FLOOR_Y - CM2_HEIGHT, w: spec.mark.w, h: spec.mark.h }],
          ['rail', { x: origin + CM2_MARK_X, y: CM_FLOOR_Y - CM2_HEIGHT + 18, w: CM2_FAR_X - CM2_MARK_X, h: 4 }],
        )
      }
      if (e.room === 3) {
        const pivot = { x: origin + CM3_PIVOT.x, y: CM3_PIVOT.y }
        boxes.push(['bob at rest', pendulumBob(pivot, 38)])
        const drops = pendulumDropPoints(pivot)
        boxes.push(['left drop', { x: drops.left.x, y: drops.left.y - 2, w: 32, h: 9 }], ['right drop', { x: drops.right.x, y: drops.right.y - 2, w: 32, h: 9 }])
      }
      if (e.room === 4) {
        // The glowing wire (the plain picture's own boxes): up the wall from the lever, along the
        // ceiling to the shutter, down to the shutter's top; and the lever in the slit.
        boxes.push(
          ['wire ceiling run', { x: origin + CM4_WIRE_X0, y: CM4_WIRE_Y - 1, w: CM4_WIRE_X1 - CM4_WIRE_X0, h: 2 }],
          ['wire up-leg', { x: origin + CM4_WIRE_X0 - 1, y: CM4_WIRE_Y, w: 2, h: CM4_LEVER.y - CM4_WIRE_Y }],
          ['wire down-leg', { x: origin + CM4_WIRE_X1 - 1, y: CM4_WIRE_Y, w: 2, h: 8 }],
          ['lever in the slit', shiftBox(CM4_LEVER, origin)],
        )
      }
      for (const [name, b] of boxes) {
        expect(overlaps(board, b), `room ${e.room} board ${JSON.stringify(board)} vs ${name} ${JSON.stringify(b)}`).toBe(false)
      }
      // And no solid tile of the room lies in the board's box.
      for (let r = 0; r < map.rows; r++) {
        for (let c = 0; c < map.cols; c++) {
          if (!overlaps(board, { x: c * TILE, y: r * TILE, w: TILE, h: TILE })) continue
          expect(isSolid(tileAt(map, c, r)), `room ${e.room} board vs tile ${c},${r}`).toBe(false)
        }
      }
    }
  })
})

describe('the entrance look: the Clockmaker is fully in view before room 1 starts', () => {
  const VIEWS = [logicalViewWidth(960, 540), logicalViewWidth(960, 600), logicalViewWidth(720, 540)] as const // 16:9, 16:10, 4:3
  const looks = LEVEL_META.looks

  it('the look asks for no own margin: the ordinary 16 px at most, the fox never nearer the edge', () => {
    expect(LEVEL_META.looks.some((l) => 'margin' in l)).toBe(false)
  })

  for (const viewW of VIEWS) {
    for (const grown of [false, true]) {
      for (const sprint of [false, true]) {
        it(`view ${viewW} ${grown ? 'big' : 'small'} ${sprint ? 'sprint' : 'run'}: fully in view before the start line, fox never cut`, () => {
          const sim = startJoinedLevel(grown)
          const field = joinedField(sim)
          const map = sim.map
          const cam = new Camera()
          cam.setViewWidth(viewW)
          let before = 0
          let full = 0
          let firstInView = -1
          let startFrame = -1
          let startCut = 0
          let partlyAfter = 0
          let fullyAgain = -1
          let firstWarn = -1
          let firstWarnInView = -1
          let firstWave = -1
          let waveOut = 0
          let waveFrames = 0
          let reachF = -1
          let minEdge = Infinity
          let cut = 0
          for (let f = 0; f < 500; f++) {
            stepSim(sim, key(1, false, false, sprint))
            const p = sim.player
            const keep = lookRight(looks, p.x)
            cam.update(
              p.x,
              p.y,
              p.h,
              map.cols * TILE,
              map.rows * TILE,
              p.vx,
              viewSettles(p, sim.field.echoes, sim.cargo.cargo),
              1,
              undefined,
              keep,
              undefined,
              keep === undefined ? undefined : CAMERA_LOOK_MARGIN_X,
            )
            minEdge = Math.min(minEdge, p.x - cam.x)
            if (p.x < cam.x || p.x + 12 > cam.x + viewW) cut += 1
            const d = field.draw!
            const body = d.body
            const inView = body.x >= cam.x && body.x + body.w <= cam.x + viewW
            const seen = body.x < cam.x + viewW && body.x + body.w > cam.x
            if (field.active === null) {
              if (startFrame < 0) {
                before += 1
                if (inView) full += 1
                if (seen && firstInView < 0) firstInView = f
              }
            } else if (startFrame < 0) {
              startFrame = f
              startCut = Math.max(0, body.x + body.w - (cam.x + viewW))
              if (!inView) partlyAfter += 1
            } else {
              if (inView) {
                if (fullyAgain < 0) fullyAgain = f - startFrame
              } else {
                partlyAfter += 1
              }
            }
            if (field.active !== null) {
              const tells = d.tells.filter((t) => t.box.x < cam.x + viewW && t.box.x + t.box.w > cam.x)
              if (firstWarn < 0 && d.tells.length > 0) firstWarn = f
              if (firstWarnInView < 0 && tells.length > 0) firstWarnInView = f
              if (firstWave < 0 && d.waves.length > 0) firstWave = f
              if (d.waves.length > 0) {
                waveFrames += 1
                if (!d.waves.some((w) => w.x + 8 > cam.x && w.x - 8 < cam.x + viewW)) waveOut += 1
              }
            }
            const hit = sim.deaths > 0 || (grown && sim.power === 'small')
            if (hit && startFrame >= 0 && reachF < 0) {
              reachF = f
              break
            }
          }
          console.log(
            `CLOCKMAKER entrance view ${viewW} ${grown ? 'big' : 'small'} ${sprint ? 'sprint' : 'run'}: before ${before}, fully in view ${full}, first in view ${firstInView}, start ${startFrame} cut ${startCut.toFixed(1)}, partly out after start ${partlyAfter}, fully in view again ${fullyAgain < 0 ? 'never' : `${fullyAgain} f after`}, first warning ${firstWarn} (in view ${firstWarnInView}), first wave ${firstWave}, wave frames ${waveFrames} (out ${waveOut}), wave reaches the walking fox at ${reachF}, fox nearest edge ${minEdge.toFixed(1)}, fox cut frames ${cut}`,
          )
          expect(full, 'fully in view at least 60 frames before the start line').toBeGreaterThanOrEqual(60)
          expect(cut, 'the fox is never cut').toBe(0)
          expect(minEdge, 'the fox is never nearer than 16 px to the left edge').toBeGreaterThanOrEqual(16 - 0.01)
          expect(firstWarnInView, 'the first warning is in view at its first frame').toBe(firstWarn)
          expect(waveOut, 'the first wave stays in view until it reaches the fox').toBe(0)
          if (viewW === logicalViewWidth(960, 540)) {
            expect(startCut, 'at 16:9 he is cut by a few px at most on the start frame').toBeLessThanOrEqual(10)
            expect(fullyAgain, 'at 16:9 fully in view again within about 10 frames of running after the start').toBeGreaterThanOrEqual(0)
            expect(fullyAgain).toBeLessThanOrEqual(sprint ? 6 : 10)
          }
        })
      }
    }
  }

  for (const viewW of VIEWS) {
    it(`view ${viewW}: the first blow at the start line — warning from cycle 0, wave in view until it hits the fox at cycle 132`, () => {
      const sim = startJoinedRoom(1, false)
      const field = joinedField(sim)
      const map = sim.map
      const cam = new Camera()
      cam.setViewWidth(viewW)
      const updateCam = (): void => {
        const p = sim.player
        const keep = lookRight(looks, p.x)
        cam.update(p.x, p.y, p.h, map.cols * TILE, map.rows * TILE, p.vx, viewSettles(p, sim.field.echoes, sim.cargo.cargo), 1, undefined, keep, undefined, keep === undefined ? undefined : CAMERA_LOOK_MARGIN_X)
      }
      for (let f = 0; f < 80; f++) updateCam()
      let firstWarn = -1
      let firstWarnInView = -1
      let firstWave = -1
      let firstWaveInView = -1
      let hitCycle = -1
      let warnFramesInView = 0
      let waveFramesInView = 0
      let prev = -1
      for (let f = 0; f < 300; f++) {
        stepSim(sim, key(0))
        const dead = sim.deaths > 0
        const cyc = dead ? (prev < 0 ? 0 : (prev + 1) % 480) : field.stateOf(1)!.cycleF
        prev = dead ? -1 : cyc
        updateCam()
        const d = field.draw!
        const inView = (b: Box): boolean => b.x < cam.x + viewW && b.x + b.w > cam.x
        if (!dead) {
          if (firstWarn < 0 && d.tells.length > 0) firstWarn = cyc
          if (firstWarnInView < 0 && d.tells.some((t) => inView(t.box))) firstWarnInView = cyc
          if (d.tells.some((t) => t.beat === 1 && inView(t.box))) warnFramesInView += 1
          if (firstWave < 0 && d.waves.length > 0) firstWave = cyc
          if (firstWaveInView < 0 && d.waves.some((w) => inView({ x: w.x - 8, y: CM_FLOOR_Y - 10, w: 16, h: 10 }))) firstWaveInView = cyc
          if (d.waves.length > 0 && d.waves.some((w) => inView({ x: w.x - 8, y: CM_FLOOR_Y - 10, w: 16, h: 10 }))) waveFramesInView += 1
        }
        if (dead) {
          hitCycle = cyc
          break
        }
      }
      console.log(
        `CLOCKMAKER start line view ${viewW}: first warning cycle ${firstWarn} (in view ${firstWarnInView}), warning frames in view ${warnFramesInView} of 42, first wave cycle ${firstWave} (in view ${firstWaveInView}), wave frames in view ${waveFramesInView}, hits the fox at cycle ${hitCycle}`,
      )
      expect(firstWarn).toBe(0)
      expect(firstWarnInView).toBe(0)
      expect(warnFramesInView, 'the 42 f warning is in view on every frame before the blow').toBe(42)
      expect(hitCycle).toBe(132)
      if (viewW === logicalViewWidth(960, 540)) {
        expect(firstWaveInView).toBe(42)
        expect(waveFramesInView, 'the wave is in view on every frame until it reaches the fox').toBe(90)
      }
      if (viewW === logicalViewWidth(720, 540)) {
        expect(waveFramesInView, 'on 4:3 the wave is in view at least 45 frames before it reaches the fox').toBeGreaterThanOrEqual(45)
      }
    })
  }
})

describe('room 2 from its flag: he, his tray and where the gears come from are in the picture', () => {
  for (const [name, w, h] of [['16:9', 960, 540], ['16:10', 960, 600], ['4:3', 720, 540]] as const) {
    it(`${name}: from beat 1's throw to the tray gliding out, the fox at the flag`, () => {
      const viewW = logicalViewWidth(w, h)
      const e = CM_JOINED_LAYOUT.rooms.find((r) => r.room === 2)!
      const origin = e.col * TILE
      const pipX = origin + clockmakerRoomSpec(2).spawn.col * TILE
      const keep = lookRight(LEVEL_META.looks, pipX)
      expect(keep, 'the room has its own look').toBeDefined()
      const right = keep!
      expect(pipX - (right - viewW), 'the fox keeps his margin').toBeGreaterThanOrEqual(16)
      for (let f = 0; f <= 250; f++) {
        const him = shiftBox(clockmakerBodyBox(2, f), origin)
        expect(him.x + him.w, `frame ${f}: him`).toBeLessThanOrEqual(right)
        expect(origin + cm2TrayX(f), `frame ${f}: the tray`).toBeGreaterThanOrEqual(right - viewW)
      }
    })
  }
})

describe('room 3 from its flag: he and his key are in the picture', () => {
  for (const [name, w, h] of [['16:9', 960, 540], ['16:10', 960, 600], ['4:3', 720, 540]] as const) {
    it(name, () => {
      const viewW = logicalViewWidth(w, h)
      const origin = CM_JOINED_LAYOUT.rooms.find((r) => r.room === 3)!.col * TILE
      const spec = clockmakerRoomSpec(3)
      const pipX = origin + spec.spawn.col * TILE
      const right = lookRight(LEVEL_META.looks, pipX)!
      expect(right).toBeGreaterThanOrEqual(origin + clockmakerBodyBox(3).x + clockmakerBodyBox(3).w)
      expect(right).toBeGreaterThanOrEqual(origin + spec.key.x + spec.key.w)
      expect(pipX - (right - viewW), 'the fox keeps his margin').toBeGreaterThanOrEqual(16)
    })
  }
})

describe('the goal behind room 4 is shut until the key is hit', () => {
  for (const grown of [false, true]) {
    it(`${grown ? 'big' : 'small'}: past the held shutter, running right, nobody gets by the last gate; after the win it is open`, () => {
      const gate = joinedLastGate(CM_JOINED_LAYOUT)
      // From beat 4 on: no blow falls while he runs.
      const sim = startJoinedRoom(4, grown, 181)
      const field = joinedField(sim)
      const p = sim.player
      // The worst case: he stands behind the shutter already, right beside the doorway.
      p.x = joinedRoomOriginX(CM_JOINED_LAYOUT, 4) + 404
      p.y = CM_FLOOR_Y - p.h
      p.vx = 0
      let far = 0
      for (let f = 0; f < 50; f++) {
        stepSim(sim, key(1, false, false, true))
        far = Math.max(far, p.x + 12)
      }
      expect(field.roomWon(4)).toBe(false)
      expect(far, 'stopped by the gate').toBeLessThanOrEqual(gate.x + 0.01)
      expect(far, 'and really reached it').toBeGreaterThan(gate.x - 1)
      expect(field.draw!.barriers).toContainEqual(gate)
      field.stateOf(4)!.roomWon = true
      stepSim(sim, key(1))
      const solids: Box[] = []
      field.solidsFor?.(p, solids)
      expect(solids).not.toContainEqual(gate)
      expect(field.draw?.barriers ?? []).not.toContainEqual(gate)
    })
  }
})

describe('between the shutter and the last gate nobody is stuck', () => {
  // The shutter falls with him anywhere behind it, at any moment of the cycle.
  for (const grown of [false, true]) {
    it(`${grown ? 'big' : 'small'}: he clears the blows there and still hits the key, without a death or a hit`, () => {
      const origin = joinedRoomOriginX(CM_JOINED_LAYOUT, 4)
      for (const at of [354, 384, 404, 418]) {
        for (const phase of [1, 61, 121, 181, 241, 361, 421]) {
          const sim = startJoinedRoom(4, grown, phase)
          const field = joinedField(sim)
          const p = sim.player
          p.x = origin + at
          p.y = CM_FLOOR_Y - p.h
          p.vx = 0
          p.vy = 0
          let was = false
          let f = 0
          for (; f < 1100 && !field.roomWon(4); f++) {
            const c = field.stateOf(4)!.cycleF
            // He steps out of the low doorway to under the key (its middle: 384) and only jumps there:
            // before frame 42 of beats 1 to 3 over the blow, and while the key is out up through it.
            const off = 384 - (p.x - origin + 6)
            const dir: -1 | 0 | 1 = p.grounded && Math.abs(off) > 6 ? (off < 0 ? -1 : 1) : 0
            const jump = c < 180 ? c % 60 >= 34 && c % 60 < 58 : c >= 250 && c < 274
            stepSim(sim, key(dir, jump, jump && !was))
            was = jump
          }
          const say = `x ${at} from cycle frame ${phase}`
          expect(field.roomWon(4), `${say}: the key is hit`).toBe(true)
          expect(sim.deaths, `${say}: deaths`).toBe(0)
          expect(sim.power, `${say}: still his size`).toBe(grown ? 'super' : 'small')
        }
      }
    })
  }
})

describe('the shutter falls on him', () => {
  for (const grown of [false, true]) {
    it(`${grown ? 'big' : 'small'}: he walks out to a side, unhurt`, () => {
      const origin = joinedRoomOriginX(CM_JOINED_LAYOUT, 4)
      for (const at of [326, 332, 338, 344, 350]) for (const dir of [-1, 1] as const) {
        const sim = startJoinedRoom(4, grown, 181)
        const p = sim.player
        p.x = origin + at
        p.y = CM_FLOOR_Y - p.h
        p.vx = 0
        for (let f = 0; f < 60; f++) stepSim(sim, key(dir))
        const x = p.x - origin
        expect(x + 12 <= 336 || x >= 352, `from ${at} going ${dir}: free at ${x.toFixed(1)}`).toBe(true)
        expect(sim.deaths).toBe(0)
        expect(sim.power).toBe(grown ? 'super' : 'small')
      }
    })
  }
})

describe('room 3: the HOLD C label comes up when the ghost lies behind the wall', () => {
  for (const grown of [false, true]) {
    it(`${grown ? 'big' : 'small'}: not while he leaves the ghost or the bob carries it, then until he is there`, () => {
      const sim = startJoinedRoom(3, grown)
      const field = joinedField(sim)
      const origin = joinedRoomOriginX(CM_JOINED_LAYOUT, 3)
      const plan = joinedRoomPlan(3, CM_JOINED_LAYOUT)
      let up = 0
      let ghosts = 0
      for (let f = 0; f < 900 && !field.roomWon(3); f++) {
        stepSim(sim, plan(sim, f) ?? IDLE)
        if (field.active !== 3) continue
        const e = sim.field.echoes[0]
        if (e !== undefined) ghosts++
        const shown = field.cageHint!()
        if (shown !== true) continue
        up++
        expect(e, `frame ${f}`).toBeDefined()
        expect(e!.x, `frame ${f}: the ghost is behind the wall`).toBeGreaterThan(origin + 20 * TILE)
        expect(sim.player.x + 12, `frame ${f}: he is before it`).toBeLessThanOrEqual(origin + 20 * TILE)
        expect(field.roomKeyOpen(3), `frame ${f}: the key is out`).toBe(true)
      }
      expect(field.roomWon(3)).toBe(true)
      expect(up, 'the label was up').toBeGreaterThan(0)
      expect(up, 'and not all the time').toBeLessThan(ghosts)
    })
  }

  it('in the other rooms the warp hint keeps its own rule', () => {
    for (const room of [1, 2, 4] as const) expect(joinedField(startJoinedRoom(room, false, 1)).cageHint!()).toBeNull()
  })
})

describe('the open key rattles while Pip is in it without having come down on it', () => {
  for (const grown of [false, true]) {
    it(`${grown ? 'big' : 'small'}: only the open key, only while he is in it, and it does not win the room`, () => {
      const origin = joinedRoomOriginX(CM_JOINED_LAYOUT, 2)
      const key2 = clockmakerRoomSpec(2).key
      const touched = (phase: number, x: number, feet: number): boolean => {
        const field = joinedField(startJoinedRoom(2, grown, phase))
        const h = grown ? 26 : 14
        field.hits(origin + x, feet - h, 12, h)
        expect(field.roomWon(2)).toBe(false)
        return field.draw!.keyTouched
      }
      // Riding a ghost left a little low: his feet 6 px under the key's top.
      expect(touched(300, key2.x + 10, key2.y + 6)).toBe(true)
      expect(touched(300, key2.x - 13, key2.y + 6), 'before it').toBe(false)
      expect(touched(300, key2.x + 10, key2.y - 1), 'above it').toBe(false)
      expect(touched(200, key2.x + 10, key2.y + 6), 'the shut key').toBe(false)
    })
  }
})

describe('room 4 in the joined 5-B: the mouth outline reads the Echo as the room sees it', () => {
  const mouth = (origin: number): { x: number; y: number; w: number; h: number } => ({ x: origin + 112, y: 108, w: 56, h: 41 })
  it('passes vx and prevX on (room coordinates): a resting Echo beside the mouth is a miss, a moving one is not', () => {
    const sim = startJoinedRoom(4, false)
    const origin = joinedField(sim).originOf(4)
    // A resting Echo beside the duct mouth, right of the wall face and out of the wind: the mouth is outlined
    // and the miss advice shows.
    const echo: { x: number; y: number; w: number; h: number; life: number; prevX: number; prevY: number; vx?: number } = {
      x: origin + 169,
      y: 140,
      w: 32,
      h: 4,
      life: 200,
      prevX: origin + 169,
      prevY: 140,
    }
    sim.field.echoes.push(echo as never)
    stepSim(sim, key(0))
    expect(sim.boss!.status().clockmaker?.outline, 'resting beside the mouth: the mouth').toEqual(mouth(origin))
    expect(sim.boss!.status().clockmaker?.echoMissHint, 'resting beside the mouth: advice').not.toBeNull()
    // In the duct wind (its left end sticks into cols 1..8, inside the slit rows): the wind blows it left this
    // step (a laid Echo has no vx, so the wind moves it by position), so prevX differs from x in room
    // coordinates and it is no miss — no advice while it is still flying in.
    echo.x = origin + 128
    echo.y = 126
    echo.prevX = origin + 128
    echo.vx = undefined
    stepSim(sim, key(0))
    expect(echo.prevX, 'the wind moved it this step').not.toBe(echo.x)
    expect(sim.boss!.status().clockmaker?.echoMissHint, 'blown in: no advice').toBeNull()
    // Back beside the mouth with its own momentum (vx): no miss either.
    echo.x = origin + 169
    echo.y = 140
    echo.prevX = origin + 169
    echo.vx = 2.25
    stepSim(sim, key(0))
    expect(sim.boss!.status().clockmaker?.echoMissHint, 'flying in: no advice').toBeNull()
    // Resting again with no momentum: the miss is back, and the outline is still the mouth.
    echo.prevX = origin + 169
    echo.vx = undefined
    stepSim(sim, key(0))
    expect(sim.boss!.status().clockmaker?.outline, 'resting again: the mouth').toEqual(mouth(origin))
    expect(sim.boss!.status().clockmaker?.echoMissHint, 'resting again: advice').not.toBeNull()
  })
})
