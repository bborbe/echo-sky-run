// Room 4 rebuilt (the safe ledge, the start at 0, the duct mouth, the clock that stands while the ghost
// holds the lever, and the wind that slides the ghost out from under Pip). Every rule is switched on by
// this room only; the last describe names the levels that opt in.
//   npx vitest run --project fast src/levels/test/test-clockmaker-room4-safe-ledge.test.ts

import { describe, expect, it } from 'vitest'
import { bossSolidsInto, createSim, respawnPlayer, simRoomWarp, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { NO_ASSISTS } from '../../game/assists.ts'
import { overlapsSolid } from '../../physics/collision.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { PLAYER_W, TILE } from '../../physics/constants.ts'
import { canPlaceEcho, echoBoxAt, echoMouthBox, echoPlacement, echoRefusal, warpArrival, ECHO_H, ECHO_W, type EchoMouthSpec } from '../../echo/echo.ts'
import {
  CM4_ENTRY_CYCLE_F,
  CM4_LEDGE,
  CM4_LEVER,
  CM4_MISS_ZONE,
  CM4_MOUTH_INSET,
  CM4_MOUTH_ZONE,
  CM4_SHUTTER,
  CM4_SLIT,
  CM_FLOOR_Y,
  CM_KEY_FROM,
  CM_ROOM4,
  clockmakerBlowWindows,
  clockmakerHit,
  clockmakerKeyOpen,
  clockmakerOutline,
  clockmakerRoomSpec,
  clockmakerTells,
  cm4EchoMissHint,
  cm4EchoMouth,
  createClockmakerState,
  stepClockmaker,
  type ClockmakerState,
} from '../../boss/clockmaker.ts'
import { CM_JOINED_LAYOUT } from '../../boss/clockmaker-joined.ts'
import { clockmakerField, clockmakerRules, key, ROOM4_PLACE_FRAME, startClockmakerRoom } from './test-clockmaker-player.ts'
import { joinedField, joinedMap, joinedRules, startJoinedCorridor, startJoinedRoom } from './test-5-B-player.ts'
import { applyRunStart } from '../../game/run-start.ts'
import { CLOCKMAKER_ROOMS } from './test-clockmaker.level.ts'
import { LEVEL_CATALOGUE } from '../catalogue.ts'
import { simRulesFor } from '../sim-rules.ts'
import { TEST_ROOMS } from '../test-rooms.ts'

const WALL_X = CM4_SLIT.x + CM4_SLIT.w // 144, the wall face and the duct mouth
const IDLE: SimInput = key(0)

/** Walk left from the flag on the ledge: take the lamp, drop off the ledge, run to the wall. */
function walkToWall(sim: SimState, cap = 400): number {
  for (let f = 0; f < cap; f++) {
    const p = sim.player
    if (p.grounded && p.x <= WALL_X + 0.01 && sim.lampGhost === 'carried' && Math.abs(p.y + p.h - CM_FLOOR_Y) < 0.01) return f
    stepSim(sim, key(sim.lampGhost === 'carried' ? -1 : 1))
  }
  return -1
}

/** Jump at the wall and press the Echo at `placeFrame`; returns the placed echo box (as left, before the wind). */
function jumpAndPlace(grown: boolean, placeFrame: number, phase = 180): { sim: SimState; placed: boolean; box: { x: number; y: number; w: number; h: number } | null } {
  const sim = startClockmakerRoom(4, grown, phase)
  walkToWall(sim)
  for (let f = 0; f <= placeFrame; f++) stepSim(sim, key(-1, f < 45, f === 0, false, f === placeFrame))
  const e = sim.field.echoes[0]
  return { sim, placed: e !== undefined, box: e === undefined ? null : { x: e.prevX ?? e.x, y: e.prevY ?? e.y, w: e.w, h: e.h } }
}

describe('room 4: the ledge is safe and a try starts at cycle frame 0', () => {
  it('one minute on the ledge, small and big: never hit, never dies; the three waves, the show, the bird and the key out all run', () => {
    for (const grown of [false, true]) {
      const sim = startClockmakerRoom(4, grown)
      const fld = clockmakerField(sim)
      const seen = { blows: new Set<number>(), show: false, bird: false, keyOpen: false }
      for (let f = 0; f < 60 * 60 && !sim.goalReached; f++) {
        stepSim(sim, IDLE)
        const c = fld.state.cycleF
        if (c === 42 || c === 102 || c === 162) seen.blows.add(c)
        if (c === 180) seen.show = true
        if (c === 188 && fld.view.birds.length > 0) seen.bird = true
        if (c === 240 && fld.view.keyOpen) seen.keyOpen = true
      }
      expect([...seen.blows].sort((a, b) => a - b), `${grown ? 'big' : 'small'}: the three blows ran`).toEqual([42, 102, 162])
      expect([seen.show, seen.bird, seen.keyOpen], `${grown ? 'big' : 'small'}: show, bird and key`).toEqual([true, true, true])
      expect(fld.state.hitCount, `${grown ? 'big' : 'small'} on the ledge: never hit in one minute`).toBe(0)
      expect(sim.deaths, `${grown ? 'big' : 'small'} on the ledge: never dies`).toBe(0)
      expect(fld.state.roomWon, 'standing on the ledge never wins').toBe(false)
    }
  })

  it('the room enters at cycle frame 0; the hint before the first blow shows on frames 0..41 and clears at 42', () => {
    expect(CM4_ENTRY_CYCLE_F).toBe(0)
    const state = createClockmakerState(4)
    expect(state.cycleF).toBe(0)
    const shown: number[] = []
    for (let f = 0; f < 80; f++) {
      stepClockmaker(state, [])
      const out = clockmakerOutline(state)
      if (out !== null) {
        expect(out.box, 'the entry hint marks the slit mouth').toEqual(CM_ROOM4.mark)
        shown.push(state.cycleF)
      }
    }
    expect(shown).toEqual(Array.from({ length: 42 }, (_, i) => i))
    expect(clockmakerOutline(state), 'the hint is gone at 42, the first blow').toBeNull()
  })
})

describe('room 4: the blow spares the ledge, its edge and a Pip just jumping down from it', () => {
  it('standing on the ledge, half over either edge, never hit during the first blow (small and big)', () => {
    for (const grown of [false, true]) {
      for (const [name, x] of [
        ['left edge half over', CM4_LEDGE.x - 6],
        ['on the ledge', CM4_LEDGE.x + 20],
        ['right edge half over', CM4_LEDGE.x + CM4_LEDGE.w - 6],
      ] as const) {
        const sim = startClockmakerRoom(4, grown, 0)
        sim.player.x = x
        sim.player.y = CM4_LEDGE.y - sim.player.h
        sim.player.vx = 0
        sim.player.vy = 0
        sim.player.grounded = true
        for (let f = 0; f < 60; f++) stepSim(sim, IDLE)
        expect(clockmakerField(sim).state.hitCount, `${grown ? 'big' : 'small'} ${name}: never hit`).toBe(0)
      }
    }
  })

  it('a Pip just jumping down from the ledge is hit only by the floor blow, never by the ledge', () => {
    const at = (cycleF: number): ClockmakerState => {
      const state = createClockmakerState(4)
      for (let f = 0; f < 480 * 2 && state.cycleF !== cycleF; f++) stepClockmaker(state, [])
      expect(state.cycleF).toBe(cycleF)
      return state
    }
    for (const grown of [false, true]) {
      for (const feet of [70, 100, 140, 177]) {
        // A box over the ledge's x range, feet just below the ledge: never hit at any blow height (max 14 px).
        expect(clockmakerHit(at(42), CM4_LEDGE.x + 20, feet - 14, 12, 14, false), `${grown ? 'big' : 'small'} feet ${feet}: air below the ledge is safe`).toBeNull()
      }
      // The floor's own reach still hurts: at feet 192 on beat 1 (8 px) it is a hit.
      expect(clockmakerHit(at(42), 200, CM_FLOOR_Y - 14, 12, 14, true), 'the floor blow still hits the floor').toBe('blow')
      // Under the ledge too (the floor blow runs the whole floor): feet 185 is inside the 8 px reach.
      expect(clockmakerHit(at(42), CM4_LEDGE.x + 20, 185 - 14, 12, 14, false), 'the floor blow still reaches under the ledge').toBe('blow')
      // And the blow's tallest reach on the floor is 14 px (beat 3): feet 15 px above the floor are safe there.
      expect(clockmakerHit(at(162), 200, CM_FLOOR_Y - 14 - 15, 12, 14, false), 'the beat 3 blow reaches 14 px above the floor').toBeNull()
      expect(clockmakerHit(at(162), 200, CM_FLOOR_Y - 14 - 13, 12, 14, false), '13 px above the floor is still inside the beat 3 reach').toBe('blow')
      void grown
    }
  })

  it('the wave ends before the ledge: every tell is on the floor and none overlaps the ledge', () => {
    for (const w of clockmakerBlowWindows(4)) {
      for (let f = w.tellFrom; f <= w.tellTo; f++) {
        const tells = clockmakerTells(4, f).filter((t) => t.beat === w.beat)
        expect(tells, `cycle ${f}: one floor tell`).toHaveLength(1)
        const b = tells[0]!.box
        expect(b.y, 'the tell lies on the floor').toBe(CM_FLOOR_Y - 8)
        const overlaps = b.x + b.w > CM4_LEDGE.x && b.x < CM4_LEDGE.x + CM4_LEDGE.w && b.y + b.h > CM4_LEDGE.y && b.y < CM4_LEDGE.y + CM4_LEDGE.h
        expect(overlaps, `cycle ${f}: the wave box does not touch the ledge`).toBe(false)
      }
    }
  })
})

describe('room 4: the mouth pulls a ghost left near the slit into it', () => {
  const mouth: EchoMouthSpec = cm4EchoMouth()
  const emptyMap = parseLevel(Array.from({ length: 14 }, () => '.'.repeat(20)))

  it('geometry: within 16 px above or below the slit and up to 24 px in front, snapped to the slit height 10 px in', () => {
    const box = { x: 120, y: 108, w: ECHO_W, h: ECHO_H }
    expect(echoMouthBox(box, [mouth], emptyMap), '16 px above the slit').toEqual({ x: 120, y: 124, w: ECHO_W, h: ECHO_H })
    expect(echoMouthBox({ x: 120, y: 149, w: ECHO_W, h: ECHO_H }, [mouth], emptyMap), '16 px below the slit bottom').toEqual({
      x: 120,
      y: 133,
      w: ECHO_W,
      h: ECHO_H,
    })
    expect(echoMouthBox({ x: 168, y: 126, w: ECHO_W, h: ECHO_H }, [mouth], emptyMap), '24 px in front of the mouth face, set 10 px inside').toEqual({
      x: WALL_X - CM4_MOUTH_INSET,
      y: 126,
      w: ECHO_W,
      h: ECHO_H,
    })
    expect(echoMouthBox({ x: 120, y: 107, w: ECHO_W, h: ECHO_H }, [mouth], emptyMap), '17 px above: untouched').toEqual({ x: 120, y: 107, w: ECHO_W, h: ECHO_H })
    expect(echoMouthBox({ x: 120, y: 150, w: ECHO_W, h: ECHO_H }, [mouth], emptyMap), '17 px below: untouched').toEqual({ x: 120, y: 150, w: ECHO_W, h: ECHO_H })
    expect(echoMouthBox({ x: 169, y: 126, w: ECHO_W, h: ECHO_H }, [mouth], emptyMap), '25 px in front: untouched').toEqual({ x: 169, y: 126, w: ECHO_W, h: ECHO_H })
    expect(echoMouthBox({ x: 111, y: 126, w: ECHO_W, h: ECHO_H }, [mouth], emptyMap), 'over the lever: untouched').toEqual({ x: 111, y: 126, w: ECHO_W, h: ECHO_H })
    expect(echoMouthBox({ x: 120, y: 108, w: ECHO_W, h: ECHO_H }, undefined, emptyMap), 'no mouth rule: untouched').toEqual({ x: 120, y: 108, w: ECHO_W, h: ECHO_H })
    // The far corners of the reach (24 px in front, 16 px above or below) all work: the owner's misses
    // near the wall (about 15 px too low, 7 to 21 px too far from the wall) sit inside this band.
    for (const [x, y] of [
      [168, 108],
      [168, 149],
      [112, 108],
      [112, 149],
    ] as const) {
      expect(echoMouthBox({ x, y, w: ECHO_W, h: ECHO_H }, [mouth], emptyMap), `corner ${x},${y}`).toEqual({
        x: Math.min(x, WALL_X - CM4_MOUTH_INSET),
        y: Math.max(CM4_SLIT.y, Math.min(CM4_SLIT.y + CM4_SLIT.h - ECHO_H, y)),
        w: ECHO_W,
        h: ECHO_H,
      })
    }
  })

  it('only where the slit straight line in front of it is free: a wall between the mouth and the ghost blocks the pull', () => {
    const rows = Array.from({ length: 14 }, () => Array.from({ length: 20 }, () => '.'))
    rows[8]![9] = '#' // x 144..160, y 128..144: straight in front of the slit
    const blocked = parseLevel(rows.map((r) => r.join('')))
    expect(echoMouthBox({ x: 168, y: 126, w: ECHO_W, h: ECHO_H }, [mouth], blocked), 'a wall in the way: untouched').toEqual({ x: 168, y: 126, w: ECHO_W, h: ECHO_H })
    expect(echoMouthBox({ x: 168, y: 126, w: ECHO_W, h: ECHO_H }, [mouth], emptyMap), 'the same ghost with a free line: pulled').toEqual({
      x: WALL_X - CM4_MOUTH_INSET,
      y: 126,
      w: ECHO_W,
      h: ECHO_H,
    })
  })

  it('a real press near the wall: 25 jump frames in a row work (12..36), small and big; the ghost is left inside the slit', () => {
    for (const grown of [false, true]) {
      const accepted: number[] = []
      for (let j = 0; j < 60; j++) {
        const r = jumpAndPlace(grown, j)
        if (r.placed) {
          accepted.push(j)
          expect(r.box!.y, `frame ${j}: at the slit height`).toBeGreaterThanOrEqual(CM4_SLIT.y)
          expect(r.box!.y! + ECHO_H, `frame ${j}: inside the slit`).toBeLessThanOrEqual(CM4_SLIT.y + CM4_SLIT.h)
          expect(r.box!.x, `frame ${j}: set into the mouth`).toBeLessThanOrEqual(WALL_X - CM4_MOUTH_INSET)
        }
      }
      expect(accepted[0], `${grown ? 'big' : 'small'}: first working frame`).toBe(12)
      expect(accepted[accepted.length - 1], `${grown ? 'big' : 'small'}: last working frame`).toBe(36)
      expect(accepted, `${grown ? 'big' : 'small'}: every frame 12..36 works`).toEqual(Array.from({ length: 25 }, (_, i) => 12 + i))
    }
  })

  it('keys let go after C: a ghost left at frames 12, 18 or 36 is pulled in and reaches the lever on the wind alone, small and big', () => {
    for (const grown of [false, true]) {
      for (const j of [12, 18, 36]) {
        const sim = startClockmakerRoom(4, grown, 180)
        walkToWall(sim)
        for (let f = 0; f <= j; f++) stepSim(sim, key(-1, f < 45, f === 0, false, f === j))
        expect(sim.field.echoes.length, `${grown ? 'big' : 'small'} frame ${j}: placed`).toBe(1)
        for (let f = 0; f < 40; f++) stepSim(sim, IDLE)
        expect(clockmakerField(sim).view.leverHeld, `${grown ? 'big' : 'small'} frame ${j}: the wind takes it to the lever`).toBe(true)
      }
    }
  })

  it('what the game shows for the press follows the same rule: no refusal where C works, and NO ROOM (not JUMP THEN C) where it does not, small and big', () => {
    for (const grown of [false, true]) {
      for (const j of [12, 20, 36]) {
        const sim = startClockmakerRoom(4, grown, 180)
        walkToWall(sim)
        for (let f = 0; f < j; f++) stepSim(sim, key(-1, f < 45, f === 0))
        const p = sim.player
        const box = { x: p.x, y: p.y, w: PLAYER_W, h: p.h }
        const solids = bossSolidsInto(sim)
        expect(canPlaceEcho(sim.field, box, sim.map, false, solids, sim.rules.echoMouths), `${grown ? 'big' : 'small'} frame ${j}: C works`).toBe(true)
        expect(echoRefusal(sim.field, box, sim.map, false, false, false, solids, sim.rules.echoMouths), `${grown ? 'big' : 'small'} frame ${j}: no refusal`).toBeNull()
        if (j < 19 || j > 31) {
          expect(canPlaceEcho(sim.field, box, sim.map, false, solids), `${grown ? 'big' : 'small'} frame ${j}: without the mouth rule it would refuse`).toBe(false)
        }
        stepSim(sim, key(-1, true, false, false, true))
        expect(sim.field.echoes.length, `${grown ? 'big' : 'small'} frame ${j}: the press places`).toBe(1)
        expect(sim.echoRefusal, `${grown ? 'big' : 'small'} frame ${j}: no refusal bubble`).toBeNull()
      }
      for (const j of [5, 40]) {
        const sim = startClockmakerRoom(4, grown, 180)
        walkToWall(sim)
        for (let f = 0; f < j; f++) stepSim(sim, key(-1, f < 45, f === 0))
        const p = sim.player
        const box = { x: p.x, y: p.y, w: PLAYER_W, h: p.h }
        const solids = bossSolidsInto(sim)
        expect(echoRefusal(sim.field, box, sim.map, false, false, false, solids, sim.rules.echoMouths), `${grown ? 'big' : 'small'} frame ${j}: refused at the wall`).toBe('wall')
        stepSim(sim, key(-1, true, false, false, true))
        expect(sim.field.echoes.length, `${grown ? 'big' : 'small'} frame ${j}: refused`).toBe(0)
        expect(sim.echoRefusal?.reason, `${grown ? 'big' : 'small'} frame ${j}: NO ROOM, not JUMP THEN C`).toBe('wall')
        // The refusal's dashed box is the ghost box as it would have been left.
        expect(sim.echoRefusal?.box, `${grown ? 'big' : 'small'} frame ${j}: the wall sign box`).toEqual(echoBoxAt(box))
      }
    }
  })
})

describe('room 4: the clock stands at 240 while the ghost holds the lever', () => {
  it('a ghost arriving during the waves sets the clock to 240 at once, so the blow at 42 never hits', () => {
    for (const grown of [false, true]) {
      const sim = startClockmakerRoom(4, grown, 40)
      const fld = clockmakerField(sim)
      sim.player.x = 10 * TILE
      sim.player.y = CM_FLOOR_Y - sim.player.h
      sim.player.vx = 0
      sim.player.vy = 0
      sim.player.grounded = true
      // The ghost is already on the lever during beat 1's wind-up (cycle 40, the blow lands at 42).
      sim.field.echoes.push({ x: CM4_LEVER.x + 2, y: CM4_LEVER.y + 1, w: 32, h: 4, life: 100, prevX: CM4_LEVER.x + 2, prevY: CM4_LEVER.y + 1 })
      stepSim(sim, IDLE)
      expect(fld.view.leverHeld, 'the lever is held').toBe(true)
      expect(fld.state.cycleF, 'the clock jumps to 240 at once, not runs on to 240').toBe(CM_KEY_FROM)
      expect(fld.state.hitCount, 'no blow hits after the ghost did its job').toBe(0)
      expect(clockmakerKeyOpen(fld.state.cycleF), 'the key is out while the clock stands').toBe(true)
      // The ghost goes: the clock runs on from 240 and the shutter is shut.
      sim.field.echoes.length = 0
      stepSim(sim, IDLE)
      expect(fld.view.leverHeld).toBe(false)
      expect(fld.state.cycleF, 'the clock runs on from 240').toBe(CM_KEY_FROM + 1)
      expect(clockmakerField(sim).barrier(), 'the shutter is shut again').toEqual(CM4_SHUTTER)
      expect(fld.view.windSpeed, 'the wind returns').toBeGreaterThan(0)
    }
  })

  it('a practice start with the ghost already on the lever has the clock at 240 on the first tick', () => {
    for (const grown of [false, true]) {
      const sim = startClockmakerRoom(4, grown)
      sim.field.echoes.push({ x: CM4_LEVER.x + 2, y: CM4_LEVER.y + 1, w: 32, h: 4, life: 100 })
      stepSim(sim, IDLE)
      expect(clockmakerField(sim).state.cycleF, `${grown ? 'big' : 'small'}: first tick at 240`).toBe(CM_KEY_FROM)
      expect(clockmakerField(sim).view.leverHeld).toBe(true)
    }
  })

  it('the tin bird of the beat 4 show never stops the clock', () => {
    const sim = startClockmakerRoom(4, false, 179)
    const fld = clockmakerField(sim)
    let last = fld.state.cycleF
    let sawTap = false
    for (let f = 0; f < 70; f++) {
      stepSim(sim, IDLE)
      if (fld.view.leverHeld) throw new Error('the bird does not hold the lever')
      if (fld.view.leverClick) sawTap = true
      if (fld.state.cycleF !== last + 1) throw new Error(`the bird stopped the clock at ${last} -> ${fld.state.cycleF}`)
      last = fld.state.cycleF
    }
    expect(sawTap, 'the bird tapped the lever during the run').toBe(true)
    expect(clockmakerField(sim).barrier(), 'the shutter stays shut through the bird show').toEqual(CM4_SHUTTER)
  })

  it('the tick the ghost runs out: walking and sprinting into the shutter, 1 px inside is put through to the key side, 1 px outside is stopped, never stuck, never hurt, small and big', () => {
    for (const grown of [false, true]) {
      for (const mode of ['walk', 'sprint'] as const) {
        for (const start of ['inside', 'outside'] as const) {
          const who = `${grown ? 'big' : 'small'} ${mode} ${start}`
          const sim = startJoinedRoom(4, grown)
          const field = joinedField(sim)
          const origin = field.originOf(4)
          playIdle(sim, 2)
          // The ghost's last two frames: the shutter shuts on the second step, while Pip is moving in.
          sim.field.echoes.push({ x: origin + CM4_LEVER.x + 2, y: CM4_LEVER.y + 1, prevX: origin + CM4_LEVER.x + 2, prevY: CM4_LEVER.y + 1, w: 32, h: 4, life: 2 })
          const left = origin + CM4_SHUTTER.x
          const right = left + CM4_SHUTTER.w
          const p = sim.player
          p.x = start === 'inside' ? left - 12 + 1 : left - 12 - 1
          p.y = CM_FLOOR_Y - p.h
          p.vx = 0
          p.vy = 0
          p.grounded = true
          const deaths = sim.deaths
          for (let f = 0; f < 40; f++) stepSim(sim, key(1, false, false, mode === 'sprint'))
          expect(field.stateOf(4)!.leverHeld, `${who}: the ghost is gone`).toBe(false)
          expect(sim.deaths, `${who}: never hurt`).toBe(deaths)
          if (start === 'inside') {
            expect(p.x, `${who}: put through to the key side`).toBeGreaterThanOrEqual(right)
          } else {
            expect(p.x + 12, `${who}: stopped by the shut shutter`).toBeLessThanOrEqual(left + 0.01)
            expect(p.x, `${who}: not pushed through from the left`).toBeLessThan(left)
          }
        }
      }
    }
  })
})

/** Step the sim with no keys, ignoring the result. */
function playIdle(sim: SimState, frames: number): void {
  for (let f = 0; f < frames; f++) stepSim(sim, IDLE)
}

describe('room 4: the wind slides a ghost out from under Pip, room 4 only', () => {
  it('Pip standing on his own ghost at the wall no longer stops it: the ghost slides left and reaches the lever', () => {
    for (const grown of [false, true]) {
      const sim = startClockmakerRoom(4, grown, 180)
      walkToWall(sim)
      for (let f = 0; f <= ROOM4_PLACE_FRAME; f++) stepSim(sim, key(-1, f < 45, f === 0, false, f === ROOM4_PLACE_FRAME))
      const echo = sim.field.echoes[0]
      expect(echo, 'the ghost is placed').toBeDefined()
      const x0 = echo!.x
      // Hold left against the wall: Pip falls onto his own ghost and the wall stops him.
      for (let f = 0; f < 40; f++) stepSim(sim, key(-1))
      expect(sim.player.x, 'Pip is still against the wall').toBeGreaterThan(WALL_X - 14)
      expect(echo!.x, 'the ghost slid out from under him').toBeLessThan(x0 - 8)
      expect(clockmakerField(sim).view.leverHeld, 'the ghost reached the lever').toBe(true)
    }
  })
})

describe('room 4: a ghost drawn into the slit never takes Pip along', () => {
  it('with the warp on: holding the Echo key to a ghost inside the slit is refused or lands in a free place, small and big', () => {
    for (const grown of [false, true]) {
      const base = clockmakerRules(4)!
      const rules = { ...base, echoRooms: base.echoRooms!.map((r) => ({ ...r, warp: true })) }
      const sim = createSim(parseLevel(CLOCKMAKER_ROOMS[4].rows), NO_ASSISTS, rules)
      clockmakerField(sim).startAtPhase(180)
      if (grown) {
        const p = sim.player
        p.h = 26
        p.y = p.y + 14 - 26
        p.grounded = true
        sim.power = 'super'
      }
      sim.player.meter = 112
      walkToWall(sim)
      for (let f = 0; f <= ROOM4_PLACE_FRAME; f++) stepSim(sim, key(-1, f < 45, f === 0, false, f === ROOM4_PLACE_FRAME))
      const echo = sim.field.echoes[0]
      expect(echo, `${grown ? 'big' : 'small'}: the ghost is inside the slit`).toBeDefined()
      expect(echo!.y).toBeGreaterThanOrEqual(CM4_SLIT.y)
      expect(echo!.y + ECHO_H).toBeLessThanOrEqual(CM4_SLIT.y + CM4_SLIT.h)
      const before = { x: sim.player.x, y: sim.player.y }
      let fired = false
      let refused = false
      let arrivalTick: { box: { x: number; y: number; w: number; h: number }; boss: { x: number; y: number; w: number; h: number }[]; warp: { x: number; y: number; w: number; h: number }[] } | null = null
      for (let f = 0; f < 40; f++) {
        const wasFired = sim.warpFired
        stepSim(sim, key(0, false, false, false, false, f + 1))
        if (sim.warpFired) fired = true
        if (sim.warpRefused) refused = true
        if (sim.warpFired && !wasFired && arrivalTick === null) {
          const p = sim.player
          arrivalTick = {
            box: { x: p.x, y: p.y, w: PLAYER_W, h: p.h },
            boss: bossSolidsInto(sim).map((b) => ({ x: b.x, y: b.y, w: b.w, h: b.h })),
            warp: sim.warpSolids.map((b) => ({ x: b.x, y: b.y, w: b.w, h: b.h })),
          }
        }
      }
      if (fired) {
        expect(arrivalTick, `${grown ? 'big' : 'small'}: the arrival tick was captured`).not.toBeNull()
        const box = arrivalTick!.box
        expect(overlapsSolid(box, sim.map), `${grown ? 'big' : 'small'}: the warp lands in a free place, not in a wall`).toBe(false)
        // On the arrival tick the warp's own solid list carries the boss's solids (the duct fillers and the
        // shut shutter), and the arrival is clear of every one of them.
        expect(arrivalTick!.boss.length, `${grown ? 'big' : 'small'}: room 4 has boss solids`).toBeGreaterThan(0)
        for (const s of arrivalTick!.boss) {
          expect(
            arrivalTick!.warp.some((w) => w.x === s.x && w.y === s.y && w.w === s.w && w.h === s.h),
            `${grown ? 'big' : 'small'}: the warp's solids see the boss solid ${s.x},${s.y},${s.w}x${s.h} on the arrival tick`,
          ).toBe(true)
          expect(box.x + box.w > s.x && box.x < s.x + s.w && box.y + box.h > s.y && box.y < s.y + s.h, `${grown ? 'big' : 'small'}: the arrival is not inside a boss solid`).toBe(false)
        }
      } else {
        expect([refused, sim.player.x, sim.player.y], `${grown ? 'big' : 'small'}: refused, Pip stays`).toEqual([true, before.x, before.y])
      }
      // The direct warp check on the ghost box inside the slit: null (refused) or a free arrival box.
      const field = sim.field
      field.echoes.length = 0
      field.echoes.push({ x: WALL_X - CM4_MOUTH_INSET, y: CM4_SLIT.y, prevX: WALL_X - CM4_MOUTH_INSET, prevY: CM4_SLIT.y, w: ECHO_W, h: ECHO_H, life: 240 })
      const arrival = warpArrival(field, sim.map, grown ? 26 : 14, bossSolidsInto(sim), [], [])
      if (arrival !== null) {
        expect(overlapsSolid(arrival, sim.map), 'a direct warp arrival is free of the map').toBe(false)
        expect(arrival.x, 'the arrival stands right of the wall face').toBeGreaterThanOrEqual(WALL_X)
      }
    }
  })
})

describe('room 4: miss advice, one-pixel boundary seeds, live-floor dodge and the corridor start', () => {
  it('miss advice is a 24 px band around the mouth capture bounds, read from the nearest edge; the outline stays the mouth', () => {
    expect(CM4_MISS_ZONE, 'the capture bounds grown 24 px on every side').toEqual({
      x: CM4_MOUTH_ZONE.x - 24,
      y: CM4_MOUTH_ZONE.y - 24,
      w: CM4_MOUTH_ZONE.w + 48,
      h: CM4_MOUTH_ZONE.h + 48,
    })
    const still = (x: number, y: number) => ({ x, y, prevX: x, prevY: y, w: ECHO_W, h: ECHO_H, life: 60, vx: 0 })
    expect(cm4EchoMissHint([still(150, 107)]), '1 px above the capture bounds: lower').toBe('lower')
    expect(cm4EchoMissHint([still(150, 150)]), '1 px below the capture bounds: higher').toBe('higher')
    expect(cm4EchoMissHint([still(169, 126)]), '1 px right of the capture bounds: closer').toBe('closer')
    expect(cm4EchoMissHint([still(150, 120)]), 'inside the capture bounds: not a miss').toBeNull()
    expect(cm4EchoMissHint([still(100, 126)]), 'on the lever: no miss').toBeNull()
    expect(cm4EchoMissHint([still(150, 108 - 24 - 1)]), 'beyond the advice band: no miss').toBeNull()
    expect(cm4EchoMissHint([still(168 + 24 + 1, 126)]), 'beyond the advice band on the right: no miss').toBeNull()
    expect(cm4EchoMissHint([still(169, 150)]), 'nearest edge wins (bottom 1 px vs right 1 px, tie): higher').toBe('higher')
  })

  it('real presses one pixel outside each mouth edge get the right advice through echoPlacement with the boss solids', () => {
    const base = clockmakerRules(4)!
    const mouthBox = { x: CM4_MOUTH_ZONE.x, y: CM4_MOUTH_ZONE.y, w: CM4_MOUTH_ZONE.w, h: CM4_MOUTH_ZONE.h }
    const press = (bx: number, by: number) => {
      const sim = createSim(parseLevel(CLOCKMAKER_ROOMS[4].rows), NO_ASSISTS, base)
      const solids = bossSolidsInto(sim)
      const player = { x: bx + (ECHO_W - 12) / 2, y: by - 14, w: 12, h: 14 }
      const decision = echoPlacement(sim.field, player, sim.map, { echoMouths: sim.rules.echoMouths, solids })
      const state = createClockmakerState(4)
      stepClockmaker(state, sim.field.echoes)
      return { decision, echoes: sim.field.echoes, view: clockmakerOutline(state), hint: cm4EchoMissHint(sim.field.echoes), raw: echoBoxAt(player) }
    }
    for (const [bx, by, want] of [
      [150, CM4_MOUTH_ZONE.y - 1, 'lower'],
      [150, CM4_MOUTH_ZONE.y + CM4_MOUTH_ZONE.h + 1, 'higher'],
      [CM4_MOUTH_ZONE.x + CM4_MOUTH_ZONE.w + 1, 126, 'closer'],
    ] as const) {
      const r = press(bx, by)
      expect(r.decision.placed, `${bx},${by}: placed`).toBe(true)
      expect(r.echoes[0], `${bx},${by}: not pulled`).toMatchObject({ x: r.raw.x, y: r.raw.y })
      expect(r.hint, `${bx},${by}: advice`).toBe(want)
      expect(r.view?.box, `${bx},${by}: the outline stays the mouth`).toEqual(mouthBox)
    }
    // 1 px left of the capture bounds is on the lever (or inside the fillers): a real press there holds the
    // lever and is not a miss; the fillers refuse the seeds outside the slit rows.
    const left = press(CM4_MOUTH_ZONE.x - 1, 126)
    expect(left.decision.placed, 'left 1 px: placed on the lever').toBe(true)
    expect(left.hint, 'on the lever: no miss advice').toBeNull()
  })

  it('one pixel outside each mouth edge is not pulled, and the boss solids refuse a seed inside them', () => {
    const sim = createSim(parseLevel(CLOCKMAKER_ROOMS[4].rows), NO_ASSISTS, clockmakerRules(4)!)
    const solids = bossSolidsInto(sim)
    const at = (bx: number, by: number) => {
      sim.field.airCharges = 1
      sim.field.echoes.length = 0
      const player = { x: bx + (ECHO_W - 12) / 2, y: by - 14, w: 12, h: 14 }
      const decision = echoPlacement(sim.field, player, sim.map, { echoMouths: sim.rules.echoMouths, solids })
      return { decision, box: echoBoxAt(player) }
    }
    // Right, top and bottom one pixel outside: accepted, untouched (not pulled).
    for (const [bx, by] of [
      [CM4_MOUTH_ZONE.x + CM4_MOUTH_ZONE.w + 1, 126],
      [150, CM4_MOUTH_ZONE.y - 1],
      [150, CM4_MOUTH_ZONE.y + CM4_MOUTH_ZONE.h + 1],
    ] as const) {
      const r = at(bx, by)
      expect(r.decision.placed, `${bx},${by}: placed`).toBe(true)
      expect(sim.field.echoes.pop(), `${bx},${by}: not pulled`).toEqual({ ...r.box, prevX: r.box.x, prevY: r.box.y, w: ECHO_W, h: ECHO_H, ghostH: 14, life: 240, maxLife: 240 })
    }
    // Left one pixel outside, inside the bottom filler: the boss solid refuses it.
    const left = at(CM4_MOUTH_ZONE.x - 1, 140)
    expect(left.decision.placed, 'left edge inside the boss solid is refused').toBe(false)
    if (!left.decision.placed) expect(left.decision.refusal.reason).toBe('wall')
    // A real press inside the mouth is pulled and remembers where it was pressed for the wind streaks.
    const pulled = at(150, 126)
    expect(pulled.decision.placed, 'inside the mouth: placed').toBe(true)
    expect(sim.field.echoes.pop(), 'inside the mouth: pulled into the slit with its press point').toMatchObject({
      x: CM4_SLIT.x + CM4_SLIT.w - CM4_MOUTH_INSET,
      y: 126,
      pullFromX: 150,
      pullFromY: 126,
    })
    // The mouth's free-line check reads the boss solids too: a solid in front of the mouth refuses the pull.
    const blockedSim = createSim(parseLevel(CLOCKMAKER_ROOMS[4].rows), NO_ASSISTS, clockmakerRules(4)!)
    const blocker = { x: 146, y: 124, w: 4, h: 13 }
    const blockedSolids = [...bossSolidsInto(blockedSim), blocker]
    const blockedPlayer = { x: 150 + (ECHO_W - 12) / 2, y: 126 - 14, w: 12, h: 14 }
    const blocked = echoPlacement(blockedSim.field, blockedPlayer, blockedSim.map, { echoMouths: blockedSim.rules.echoMouths, solids: blockedSolids })
    expect(blocked.placed, 'blocked line: still placed').toBe(true)
    expect(blockedSim.field.echoes[0], 'blocked line: not pulled (the solid in front stops the line)').toMatchObject({ x: 150, y: 126 })
    const freeSim = createSim(parseLevel(CLOCKMAKER_ROOMS[4].rows), NO_ASSISTS, clockmakerRules(4)!)
    echoPlacement(freeSim.field, blockedPlayer, freeSim.map, { echoMouths: freeSim.rules.echoMouths, solids: bossSolidsInto(freeSim) })
    expect(freeSim.field.echoes[0], 'free line with the same boss solids: pulled').toMatchObject({ x: CM4_SLIT.x + CM4_SLIT.w - CM4_MOUTH_INSET, y: 126 })
  })

  it('standing still on the live floor is hit by every blow; a jump before it clears it, small and big', () => {
    for (const grown of [false, true]) {
      for (const beat of [1, 2, 3] as const) {
        const phase = (beat - 1) * 60
        const stand = startClockmakerRoom(4, grown, phase)
        stand.player.x = 160
        stand.player.y = CM_FLOOR_Y - stand.player.h
        stand.player.vx = 0
        stand.player.vy = 0
        stand.player.grounded = true
        for (let f = 0; f < 60; f++) stepSim(stand, IDLE)
        expect(clockmakerField(stand).state.hitCount, `${grown ? 'big' : 'small'} beat ${beat}: standing still is hit`).toBeGreaterThanOrEqual(1)
        const dodge = startClockmakerRoom(4, grown, phase)
        dodge.player.x = 160
        dodge.player.y = CM_FLOOR_Y - dodge.player.h
        dodge.player.vx = 0
        dodge.player.vy = 0
        dodge.player.grounded = true
        for (let f = 0; f < 60; f++) {
          const jump = f === 28
          stepSim(dodge, key(0, f >= 28 && f < 58, jump))
        }
        expect(clockmakerField(dodge).state.hitCount, `${grown ? 'big' : 'small'} beat ${beat}: a jump clears it`).toBe(0)
      }
    }
  })

  it('striking the key after the ghost is gone stays allowed until 420, small and big', () => {
    for (const grown of [false, true]) {
      const sim = startClockmakerRoom(4, grown, 180)
      const field = clockmakerField(sim)
      sim.field.echoes.push({ x: CM4_LEVER.x + 2, y: CM4_LEVER.y + 1, prevX: CM4_LEVER.x + 2, prevY: CM4_LEVER.y + 1, w: 32, h: 4, life: 2 })
      const p = sim.player
      p.x = CM_ROOM4.key.x + 8
      p.y = CM_ROOM4.key.y - p.h - 14
      p.vx = 0
      p.vy = 1
      p.grounded = false
      let heldFrames = 0
      for (let f = 0; f < 80 && !field.state.roomWon && sim.deaths === 0; f++) {
        stepSim(sim, IDLE)
        if (field.state.leverHeld) heldFrames += 1
      }
      expect(heldFrames, `${grown ? 'big' : 'small'}: the ghost held the lever at first`).toBeGreaterThan(0)
      expect(field.state.leverHeld, `${grown ? 'big' : 'small'}: the ghost is gone`).toBe(false)
      expect(field.state.roomWon, `${grown ? 'big' : 'small'}: the key can still be struck after the ghost is gone`).toBe(true)
      expect(field.state.wonF, `${grown ? 'big' : 'small'}: the stomp runs on from 240 and lands before 420`).toBeGreaterThanOrEqual(CM_KEY_FROM)
      expect(field.state.wonF, `${grown ? 'big' : 'small'}: before the key closes`).toBeLessThan(420)
    }
    expect(clockmakerKeyOpen(419), 'key open on the last frame').toBe(true)
    expect(clockmakerKeyOpen(420), 'key closed at 420').toBe(false)
  })

  it('the corridor practice start carries room 4’s rules: no room 3 warp', () => {
    for (const grown of [false, true]) {
      const sim = startJoinedCorridor(grown)
      expect(simRoomWarp(sim), `${grown ? 'big' : 'small'}: no warp in room 4's corridor`).toBe(false)
      expect(sim.echoRoom, 'room 4 is the current echo room').toBe(4)
      expect(sim.respawn.x, 'the respawn is still room 3’s flag').toBeLessThan(joinedField(sim).originOf(4))
    }
  })

  it('after a respawn the echo room is the room of the claimed flag (only a level with startsAtCol reads this)', () => {
    const corridor = startJoinedCorridor(false)
    const origin = joinedField(corridor).originOf(4)
    expect(corridor.echoRoom, 'in the corridor before the room 4 flag: room 4 rules').toBe(4)
    respawnPlayer(corridor)
    expect(corridor.echoRoom, 'dying before the room 4 flag returns to room 3, the claimed flag').toBe(3)
    expect(simRoomWarp(corridor), 'room 3’s warp is back with its room').toBe(true)
    const atFlag = startJoinedCorridor(false)
    atFlag.respawn = { x: origin + clockmakerRoomSpec(4).spawn.col * TILE, y: clockmakerRoomSpec(4).spawn.row * TILE }
    respawnPlayer(atFlag)
    expect(atFlag.echoRoom, 'dying after claiming room 4’s flag returns to room 4').toBe(4)
    expect(simRoomWarp(atFlag), 'room 4 has no warp').toBe(false)
  })

  it('room 4 begins at its first column in the game: applyRunStart in every corridor column 0..13 gives echoRoom 4 and no warp, and walking in crosses it', () => {
    const origin = joinedField(createSim(joinedMap(), NO_ASSISTS, joinedRules())).originOf(4)
    for (const col of [0, 1, 3, 6, 9, 12, 13]) {
      const sim = createSim(joinedMap(), NO_ASSISTS, joinedRules())
      applyRunStart(sim, joinedMap(), { x: origin + col * TILE, y: CM4_LEDGE.y - 14 })
      expect(sim.echoRoom, `practice start col ${col}: room 4`).toBe(4)
      expect(simRoomWarp(sim), `practice start col ${col}: no warp`).toBe(false)
      for (let f = 0; f < 3; f++) stepSim(sim, IDLE)
      expect(sim.echoRoom, `practice start col ${col}: still room 4 after 3 ticks`).toBe(4)
      expect(simRoomWarp(sim), `practice start col ${col}: still no warp after 3 ticks`).toBe(false)
    }
    // Walking in from room 3: the room switches at room 4's first column, while the respawn stays room 3's flag.
    const walk = createSim(joinedMap(), NO_ASSISTS, joinedRules())
    walk.echoRoom = 3
    const priorFlag = walk.checkpoints[2]!
    walk.respawn = { x: priorFlag.x, y: priorFlag.y }
    walk.player.x = origin - TILE
    walk.player.y = CM4_LEDGE.y - walk.player.h
    walk.player.vx = 0
    walk.player.vy = 0
    walk.player.grounded = true
    expect(walk.echoRoom, 'before room 4: room 3').toBe(3)
    for (let f = 0; f < 20 && walk.echoRoom !== 4; f++) stepSim(walk, key(1))
    expect(walk.echoRoom, 'walking in: room 4 at its first column').toBe(4)
    expect(simRoomWarp(walk), 'walking in: no warp in the corridor').toBe(false)
    expect(walk.respawn.x, 'walking in: the respawn stays room 3’s flag').toBe(priorFlag.x)
  })
})

describe('the room 4 rules are switched on for 5-B and its plain test room only', () => {
  it('echoMouths: only 5-B and test-5-B declare it; the single-room helper declares it for room 4 alone', () => {
    const levels = LEVEL_CATALOGUE.filter((l) => simRulesFor(l.id).echoMouths !== undefined).map((l) => l.id)
    const rooms = TEST_ROOMS.filter((r) => simRulesFor(r.id).echoMouths !== undefined).map((r) => r.id)
    expect(levels, 'the levels that switch the duct mouth on').toEqual(['5-B'])
    expect(rooms, 'the test rooms that switch the duct mouth on').toEqual(['test-5-B'])
    expect(simRulesFor('5-B').echoMouths).toEqual([cm4EchoMouth(joinedRoom4Origin())])
    expect(simRulesFor('test-5-B').echoMouths).toEqual([cm4EchoMouth(joinedRoom4Origin())])
    expect(clockmakerRules(4)!.echoMouths).toEqual([cm4EchoMouth()])
    for (const room of [1, 2, 3] as const) expect(clockmakerRules(room)!.echoMouths, `room ${room}`).toBeUndefined()
  })

  it('the wind slip under Pip: only the Clockmaker room 4 force control sets it; no wind level does', () => {
    const zone = { kind: 'wind' as const, x: 0, y: 0, w: 32, h: 32, dir: -1 as const, phase: 0 }
    for (const id of ['5-B', 'test-5-B']) {
      expect(simRulesFor(id).boss?.forceControl?.windEchoSlipsPip?.(zone), `${id} slips the ghost under Pip`).toBe(true)
    }
    expect(clockmakerRules(4)!.boss?.forceControl?.windEchoSlipsPip?.(zone)).toBe(true)
    for (const room of [1, 2, 3] as const) expect(clockmakerRules(room)!.boss?.forceControl?.windEchoSlipsPip?.(zone), `room ${room}`).toBe(false)
    for (const id of ['4-1', '4-2', '4-3', '4-4', '4-S', '4-B']) {
      const rules = simRulesFor(id)
      expect(rules.echoMouths, `${id}: no duct mouth`).toBeUndefined()
      expect(rules.boss?.forceControl?.windEchoSlipsPip?.(zone), `${id}: the wind still carries Pip with the ghost`).toBeUndefined()
    }
  })
})

/** The joined map's room 4 origin in px (its column in the joined layout). */
function joinedRoom4Origin(): number {
  return CM_JOINED_LAYOUT.rooms.find((r) => r.room === 4)!.col * TILE
}
