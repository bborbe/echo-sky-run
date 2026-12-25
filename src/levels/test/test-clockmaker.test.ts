// The Clockmaker model: rooms 4 and 1 so far. Fast checks of the clock, the blows, the tells, the
// keys and the scripted clears; the slow proofs (1,500 random runs, 100 standing runs, 10 cycles x 2
// sizes) live in the .slow.test.ts file.

import { describe, expect, it } from 'vitest'
import {
  clockmakerField,
  playClockmaker,
  room1Plan,
  room2Plan,
  room3Plan,
  room4Plan,
  room4WindProbe,
  startClockmakerRoom,
  standingRun,
  key,
} from './test-clockmaker-player.ts'
import {
  CM3_RIGHT_DROP,
  clockmakerHit,
  createClockmakerState,
  CM_FLOOR_Y,
  CM_KEY_FROM,
  CM_KEY_TO,
  CM_ROOM1,
  CM_ROOM3,
  CM_ROOM4,
  CM4_GUST_WIND,
  CM4_STEADY_WIND,
  CM4_WEAK_WIND,
  clockmakerBeat,
  clockmakerBlowWindows,
  clockmakerKeyOpen,
  clockmakerOutline,
  clockmakerTells,
  cm3Bob,
} from '../../boss/clockmaker.ts'
import { stepSim } from '../../game/sim.ts'

describe('the clock: 8 beats of 60 f, one cycle 8 s', () => {
  it('ticks beat k at cycle frame 60(k-1), the key out on beats 5 to 7 (240-420), and never waits for Pip', () => {
    const sim = startClockmakerRoom(1, false)
    const fld = clockmakerField(sim)
    expect([fld.state.cycleF, fld.state.stepped, clockmakerBeat(0)]).toEqual([0, false, 1])
    // A player who dodges the waves and does not act (actAt far past the cycle): the clock runs its 480.
    const plan = room1Plan({ actAt: 9999 })
    const beats: number[] = []
    for (let f = 0; f < 480; f++) {
      const before = clockmakerBeat(fld.state.cycleF)
      stepSim(sim, plan(sim, f) ?? key(0))
      if (clockmakerBeat(fld.state.cycleF) !== before) beats.push(fld.state.cycleF)
      expect(clockmakerKeyOpen(fld.state.cycleF), `cycle frame ${fld.state.cycleF}`).toBe(fld.state.cycleF >= CM_KEY_FROM && fld.state.cycleF < CM_KEY_TO)
    }
    expect(sim.deaths).toBe(0)
    expect(beats).toEqual([60, 120, 180, 240, 300, 360, 420])
    expect(fld.state.cycleF).toBe(479)
    expect(fld.state.roomWon).toBe(false)
  })

  it('starts the cycle at beat 1 again on a death', () => {
    const sim = startClockmakerRoom(1, false)
    for (let f = 0; f < 300 && sim.deaths === 0; f++) stepSim(sim, key(0))
    expect(sim.deaths).toBe(1)
    expect(clockmakerField(sim).state.cycleF).toBe(0)
  })
})

describe('room 1 The stool', () => {
  it('clears small and grown with the ghost left after the show (180) and 0.6 s late (216)', () => {
    for (const grown of [false, true]) {
      for (const actAt of [180, 216, 240, 276]) {
        const sim = startClockmakerRoom(1, grown)
        const r = playClockmaker(sim, room1Plan({ actAt }), { cap: 1500 })
        expect([r.won, r.deaths], `${grown ? 'grown' : 'small'} actAt ${actAt}`).toEqual([true, 0])
      }
    }
  })

  it('measures the placement frames that win: the early ghost (42-162) and the shown one (180-276) both win', () => {
    for (const grown of [false, true]) {
      const won: number[] = []
      const lost: number[] = []
      for (let act = 0; act <= 440; act += 2) {
        const sim = startClockmakerRoom(1, grown)
        let placed = -1
        // Early frames (before the show) are acted in cycle 2: he has seen the stool in cycle 1.
        const plan = room1Plan({ actAt: act, actCycle: act < 180 ? 1 : 0 })
        const r = playClockmaker(sim, plan, { cap: 1800, watch: (s) => {
          if (placed < 0 && s.field.echoes.length > 0) placed = clockmakerField(s).state.cycleF
        } })
        if (r.won) won.push(placed)
        else lost.push(placed)
      }
      console.log(`CLOCKMAKER room 1 (${grown ? 'grown' : 'small'}): placements that win ${Math.min(...won)}..${Math.max(...won)} (${won.length} of ${won.length + lost.length}); lost ${lost.join(',')}`)
      expect(won.length).toBeGreaterThan(0)
      for (const p of [42, 102, 162, 180, 216, 240, 276]) expect(won.some((q) => Math.abs(q - p) <= 20), `a placement near ${p} wins`).toBe(true)
      expect(lost.every((p) => p > 384)).toBe(true)
    }
  })

  it('standing still loses the room: small on beat 1, grown within a few blows', () => {
    for (const grown of [false, true]) {
      const sim = standingRun(1, grown, 3 * 480)
      expect(clockmakerField(sim).state.roomWon, `${grown ? 'grown' : 'small'} standing still never wins`).toBe(false)
      expect(sim.deaths, `${grown ? 'grown' : 'small'} standing still dies`).toBeGreaterThan(0)
    }
  })

  it('every blow has its tell for all 42 f before it lands, at the floor, and the tell goes with the blow', () => {
    const windows = clockmakerBlowWindows(1)
    expect(windows.map((w) => w.landF)).toEqual([42, 162])
    expect(windows.map((w) => w.beat)).toEqual([1, 3])
    for (const w of windows) {
      for (let f = w.tellFrom; f <= w.tellTo; f++) {
        const tells = clockmakerTells(1, f)
        const tell = tells.find((t) => t.beat === w.beat)
        expect(tell, `tell at cycle frame ${f}`).toBeDefined()
        expect(tell!.kind).toBe('tell')
        expect(tell!.box.h).toBeGreaterThan(0)
        expect(tell!.box.y + tell!.box.h).toBeLessThanOrEqual(CM_FLOOR_Y)
      }
      expect(clockmakerTells(1, w.landF).some((t) => t.beat === w.beat), `tell gone at ${w.landF}`).toBe(false)
    }
    // Beat 2 rests: no blow, no tell.
    for (let f = 60; f < 120; f++) expect(clockmakerTells(1, f)).toEqual([])
  })

  it('the stool show leaves its outline on beat 4 and it stays until the key goes in', () => {
    const sim = startClockmakerRoom(1, false)
    const fld = clockmakerField(sim)
    const plan = room1Plan({ actAt: 9999 })
    for (let f = 0; f < 200 && fld.state.cycleF < 180; f++) stepSim(sim, plan(sim, f) ?? key(0))
    expect(sim.deaths).toBe(0)
    expect(fld.state.cycleF).toBeGreaterThanOrEqual(180)
    expect(clockmakerOutline(fld.state), 'the outline shows on beat 4').not.toBeNull()
    expect(fld.view.stoolTop).toBe(CM_FLOOR_Y - 64)
    for (let f = 0; f < 80 && fld.state.cycleF < 240; f++) stepSim(sim, plan(sim, f) ?? key(0))
    expect(fld.view.stoolTop, 'the stool folds in at 240').toBe(-1)
    expect(clockmakerOutline(fld.state), 'the outline stays after the stool folds in').not.toBeNull()
    // It survives a death: he has shown it.
    for (let f = 0; f < 400 && sim.deaths === 0; f++) stepSim(sim, key(0))
    expect(sim.deaths).toBeGreaterThan(0)
    expect(clockmakerOutline(fld.state)).not.toBeNull()
  })

  it('the way past stays shut until the key is stomped', () => {
    const sim = startClockmakerRoom(1, false)
    const fld = clockmakerField(sim)
    expect(fld.barrier()).not.toBeNull()
    // Walk right against the barrier for a long time: never past it, never the goal.
    for (let f = 0; f < 600; f++) stepSim(sim, key(1, false, false, true))
    expect(sim.goalReached).toBe(false)
    expect(sim.player.x + 12).toBeLessThanOrEqual(CM_ROOM1.barrier.x + 0.01)
    // The scripted clear stomps the key and the way is open (and the room won).
    const win = startClockmakerRoom(1, false)
    const r = playClockmaker(win, room1Plan({ actAt: 216 }), { cap: 1500 })
    expect(r.won).toBe(true)
    expect(clockmakerField(win).barrier()).toBeNull()
  })
})

describe('room 4 The bellows', () => {
  it('clears small and grown: after the show (216), 0.6 s late (276), and in cycle 2', () => {
    for (const grown of [false, true]) {
      for (const [actAt, actCycle] of [[216, 0], [276, 0], [42, 0], [42, 1], [216, 1]] as const) {
        const sim = startClockmakerRoom(4, grown)
        let placedAt = -1
        let leverAt = -1
        const r = playClockmaker(sim, room4Plan({ actAt, actCycle }), { cap: 2400, watch: (s) => {
          const fld = clockmakerField(s)
          if (placedAt < 0 && s.field.echoes.length > 0) placedAt = fld.state.cycleF
          if (leverAt < 0 && fld.state.leverHeld) leverAt = fld.state.cycleF
        } })
        expect([r.won, r.deaths], `${grown ? 'grown' : 'small'} actAt ${actAt} cycle ${actCycle}`).toEqual([true, 0])
        if (actAt === 216 && actCycle === 0) {
          const travel = leverAt - placedAt
          console.log(`CLOCKMAKER room 4 (${grown ? 'grown' : 'small'}): ghost placed ${placedAt}, lever held ${leverAt} (${travel} f)`)
          expect(travel, 'the ghost reaches the lever in 40 to 60 f').toBeGreaterThanOrEqual(40)
          expect(travel).toBeLessThanOrEqual(60)
        }
      }
    }
  })

  it('the two wind zones: a runner holds in the weak zone, the strong zone stops every run, jump and running start; no ghost never stomps', () => {
    console.log(`CLOCKMAKER room 4: weak ${CM4_WEAK_WIND} px/f, strong ${CM4_STEADY_WIND} px/f (gust ${CM4_GUST_WIND}); run 2.25, sprint 3.0`)
    for (const grown of [false, true]) {
      // Every standing place he can get to: the weak zone (cols 10..21) and its boundary (col 22).
      for (const startCol of [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22]) {
        for (const style of ['stand', 'walk', 'sprint', 'sprint-jump'] as const) {
          const r = room4WindProbe(grown, style, startCol, 480)
          expect(r.won, `${grown ? 'grown' : 'small'} col ${startCol} ${style}: no ghost, never the key`).toBe(false)
          if (startCol === 13) console.log(`CLOCKMAKER room 4 (${grown ? 'grown' : 'small'}) from the flag, ${style}: max x ${r.maxX.toFixed(1)}, deaths ${r.deaths}`)
        }
      }
      // A running start out of the weak zone: sprint from col 19..21 with vx 3.0 into the strong zone.
      for (const startCol of [19, 20, 21]) {
        const r = room4WindProbe(grown, 'sprint-jump', startCol, 480, 3.0)
        expect(r.won, `${grown ? 'grown' : 'small'} running start from col ${startCol}: never the key`).toBe(false)
        expect(r.maxX, `${grown ? 'grown' : 'small'} running start from col ${startCol}: stops before the key`).toBeLessThan(CM_ROOM4.key.x)
      }
      // From the flag itself, holding right and sprinting: never reaches the key.
      const r = room4WindProbe(grown, 'sprint-jump', null, 900)
      expect(r.won).toBe(false)
      expect(r.maxX).toBeLessThan(CM_ROOM4.key.x - 32)
    }
  })

  it('standing still loses the room on beat 1: the weak wind carries him off the near edge', () => {
    for (const grown of [false, true]) {
      const sim = startClockmakerRoom(4, grown)
      for (let f = 0; f < 120 && sim.deaths === 0; f++) stepSim(sim, key(0))
      expect(sim.deaths, `${grown ? 'grown' : 'small'} standing still is carried off the near edge`).toBeGreaterThan(0)
      expect(sim.lastDeath).toBe('pit')
      expect(clockmakerField(sim).state.roomWon).toBe(false)
    }
  })

  it('every blow has its tell for all 42 f before it lands, at the floor, and the tell goes with the blow', () => {
    const windows = clockmakerBlowWindows(4)
    expect(windows.map((w) => w.landF)).toEqual([42, 102, 162])
    for (const w of windows) {
      for (let f = w.tellFrom; f <= w.tellTo; f++) {
        const tells = clockmakerTells(4, f)
        const tell = tells.find((t) => t.beat === w.beat)
        expect(tell, `tell at cycle frame ${f}`).toBeDefined()
        expect(tell!.box.w).toBeGreaterThan(0)
        expect(tell!.box.y + tell!.box.h).toBeLessThanOrEqual(CM_FLOOR_Y)
      }
      expect(clockmakerTells(4, w.landF).some((t) => t.beat === w.beat), `tell gone at ${w.landF}`).toBe(false)
    }
  })

  it('the lamp is behind the standing line, away from the way to the key: the run to the key without a jump wins and never recalls the ghost', () => {
    expect(CM_ROOM4.lamp.col * 16 + 16, 'the lamp is left of the flag').toBeLessThanOrEqual(CM_ROOM4.spawn.col * 16)
    expect(CM_ROOM4.key.x, 'the key is to the right of the flag').toBeGreaterThan(CM_ROOM4.spawn.col * 16)
    for (const grown of [false, true]) {
      const sim = startClockmakerRoom(4, grown)
      const fld = clockmakerField(sim)
      const r = playClockmaker(sim, room4Plan({ actAt: 172, noJumpAfterPlace: true }), { cap: 1600 })
      expect([r.won, r.deaths], `${grown ? 'grown' : 'small'} run without a jump`).toEqual([true, 0])
      expect(fld.state.roomWon).toBe(true)
    }
  })

  it('the clock stands still only while the key is out: before that only the wind stops, and the key stays out while held', () => {
    const sim = startClockmakerRoom(4, false)
    const fld = clockmakerField(sim)
    const plan = room4Plan({ actAt: 42, stopAtX: 300 })
    let leverAt = -1
    let frozeAt = -1
    let resumeAt = -1
    const runningWhileHeld: number[] = []
    const seen: number[] = []
    let placed = false
    for (let f = 0; f < 700 && !sim.goalReached; f++) {
      stepSim(sim, plan(sim, f) ?? key(0))
      if (sim.field.echoes.length > 0) placed = true
      if (placed && leverAt < 0 && fld.state.leverHeld) leverAt = fld.state.cycleF
      if (leverAt >= 0 && frozeAt < 0 && fld.state.leverHeld && !fld.view.frozen) runningWhileHeld.push(fld.state.cycleF)
      if (leverAt >= 0 && frozeAt < 0 && fld.view.frozen) frozeAt = fld.state.cycleF
      if (frozeAt >= 0 && resumeAt < 0 && !fld.state.leverHeld) resumeAt = fld.state.cycleF
      if (frozeAt >= 0 && resumeAt < 0) seen.push(fld.state.cycleF)
    }
    expect(runningWhileHeld.length, 'before the key is out the clock runs on with the wind off').toBeGreaterThan(5)
    expect(leverAt).toBeGreaterThan(0)
    expect(leverAt, 'the lever is held before the key is out').toBeLessThan(CM_KEY_FROM)
    expect(frozeAt, 'the clock freezes at the key-out frame (240)').toBe(CM_KEY_FROM)
    expect(seen.length).toBeGreaterThan(5)
    for (const cf of seen) expect(cf).toBe(CM_KEY_FROM)
    expect(resumeAt).toBeGreaterThan(CM_KEY_FROM)
    expect(clockmakerKeyOpen(resumeAt), 'the key was out when it resumed').toBe(true)
  })
})

describe('room 2 The tray', () => {
  it('clears small and grown: the ghost left at the mark at 240 and 0.6 s late (276), and early', () => {
    for (const grown of [false, true]) {
      for (const actAt of [216, 240, 276, 42]) {
        const sim = startClockmakerRoom(2, grown)
        let placed = -1
        const r = playClockmaker(sim, room2Plan({ actAt }), { cap: 1600, watch: (s) => {
          if (placed < 0 && s.field.echoes.length > 0) placed = clockmakerField(s).state.cycleF
        } })
        expect([r.won, r.deaths], `${grown ? 'grown' : 'small'} actAt ${actAt}`).toEqual([true, 0])
        if (actAt === 276) expect(placed, 'placed 0.6 s late').toBeLessThanOrEqual(276 + 16)
      }
    }
  })

  it('the cart rolls back to the mark on beat 4, reaches it at 240 beside the tray, turns, and glides out at 1.25 px/f', () => {
    const sim = startClockmakerRoom(2, false)
    const fld = clockmakerField(sim)
    const plan = room2Plan({ actAt: 9999 })
    for (let f = 0; f < 180; f++) stepSim(sim, plan(sim, f) ?? key(0))
    const at180 = fld.view.cartX
    for (let f = 180; f < 241; f++) stepSim(sim, plan(sim, f) ?? key(0))
    const at240 = fld.view.cartX
    expect(at180).toBeGreaterThan(at240)
    expect(at240).toBeCloseTo(8 * 16, 1)
    expect(fld.view.trayX).toBeCloseTo(fld.view.cartX, 5)
    for (let f = 241; f < 261; f++) stepSim(sim, plan(sim, f) ?? key(0))
    expect(fld.view.cartX - at240).toBeCloseTo(20 * 1.25, 0)
    expect(fld.view.outline, 'the tray outline stays at the mark').not.toBeNull()
    expect(fld.view.outline!.box.x).toBe(8 * 16)
  })

  it('standing still loses the room: the gear is aimed at his lane on beat 1', () => {
    for (const grown of [false, true]) {
      const sim = standingRun(2, grown, 3 * 480)
      expect(clockmakerField(sim).state.roomWon, `${grown ? 'grown' : 'small'} standing still never wins`).toBe(false)
      expect(sim.deaths, `${grown ? 'grown' : 'small'} standing still dies`).toBeGreaterThan(0)
    }
  })

  it('every blow has its tell for all 42 f before it lands, on the bank, and the tell goes with the blow', () => {
    const windows = clockmakerBlowWindows(2)
    expect(windows.map((w) => w.landF)).toEqual([42, 102, 162])
    for (const w of windows) {
      for (let f = w.tellFrom; f <= w.tellTo; f++) {
        const tell = clockmakerTells(2, f, 32).find((t) => t.beat === w.beat)
        expect(tell, `tell at cycle frame ${f}`).toBeDefined()
        expect(tell!.box.y + tell!.box.h).toBeLessThanOrEqual(CM_FLOOR_Y)
      }
      expect(clockmakerTells(2, w.landF, 32).some((t) => t.beat === w.beat), `tell gone at ${w.landF}`).toBe(false)
    }
  })

  it('the way past stays shut until the key is stomped', () => {
    const sim = startClockmakerRoom(2, false)
    const fld = clockmakerField(sim)
    expect(fld.barrier()).not.toBeNull()
    const win = startClockmakerRoom(2, false)
    const r = playClockmaker(win, room2Plan({ actAt: 240 }), { cap: 1600 })
    expect(r.won).toBe(true)
    expect(clockmakerField(win).barrier()).toBeNull()
  })
})

describe('room 3 The parcel', () => {
  it('clears small and grown: on time at the 242 low pass and 0.6 s late at the 322 pass (set down 362, stomp 391)', () => {
    for (const grown of [false, true]) {
      for (const placeAt of [242, 322]) {
        const sim = startClockmakerRoom(3, grown)
        let placed = -1
        let set = -1
        let warped = -1
        const r = playClockmaker(sim, room3Plan({ placeAt }), { cap: 1600, watch: (s) => {
          const fl = clockmakerField(s)
          const e = s.field.echoes[0]
          if (placed < 0 && s.field.echoes.length > 0) placed = fl.state.cycleF
          if (set < 0 && e !== undefined && e.pendulumSide === undefined && e.x > 300) set = fl.state.cycleF
          if (warped < 0 && s.warpFired && !s.warpRefused) warped = fl.state.cycleF
        } })
        expect([r.won, r.deaths], `${grown ? 'grown' : 'small'} placeAt ${placeAt}`).toEqual([true, 0])
        expect(r.wonAt, 'the stomp is before the key closes (420)').toBeLessThan(CM_KEY_TO)
        expect(set, 'set down at the right turning point (362)').toBe(362)
        expect(warped, 'warps after the set-down').toBeGreaterThanOrEqual(set)
        if (placeAt === 242) expect(placed, 'on time: placed for the 242 pass').toBeLessThan(242)
        else expect(placed, 'late: placed after the 242 pass, for the 322 pass').toBeGreaterThan(242)
      }
    }
  })

  it('clears in cycle 2 too (the player watches cycle 1 and acts in the second)', () => {
    for (const grown of [false, true]) {
      const sim = startClockmakerRoom(3, grown)
      const r = playClockmaker(sim, room3Plan({ placeAt: 242, actCycle: 1 }), { cap: 2600 })
      expect([r.won, r.deaths], `${grown ? 'grown' : 'small'} cycle 2`).toEqual([true, 0])
      expect(r.frames).toBeGreaterThan(480)
    }
  })

  it('the bob passes the low point at 162, 242, 322 and 402; the key hangs 3 tiles (48 px) under the set-down place', () => {
    for (const cf of [162, 242, 322, 402]) {
      const bob = cm3Bob(cf)
      expect(bob.x, `bob x at cycle frame ${cf}`).toBeCloseTo(216, 3)
      expect(bob.y, `bob y at cycle frame ${cf}`).toBeCloseTo(152, 3)
    }
    expect(CM_ROOM3.key.y - CM3_RIGHT_DROP.y).toBeCloseTo(48, 5)
  })

  it('standing still loses the room: the bob hurts by touch on beats 1 to 2 and the beat 3 sweep sweeps the strip', () => {
    for (const grown of [false, true]) {
      const sim = standingRun(3, grown, 3 * 480)
      expect(clockmakerField(sim).state.roomWon, `${grown ? 'grown' : 'small'} standing still never wins`).toBe(false)
      expect(sim.deaths, `${grown ? 'grown' : 'small'} standing still dies`).toBeGreaterThan(0)
    }
  })

  it('every blow has its tell for all 42 f before it lands, and the 322 sweep gets its full 42 f tell', () => {
    for (const w of clockmakerBlowWindows(3)) {
      for (let f = w.tellFrom; f <= w.tellTo; f++) {
        const tell = clockmakerTells(3, f, 176).find((t) => t.beat === w.beat)
        expect(tell, `tell at cycle frame ${f} for beat ${w.beat}`).toBeDefined()
        expect(tell!.box.w).toBeGreaterThan(0)
      }
      expect(clockmakerTells(3, w.landF, 176).some((t) => t.beat === w.beat), `tell gone at ${w.landF}`).toBe(false)
    }
    for (let f = 280; f <= 321; f++) {
      const tell = clockmakerTells(3, f, 176).find((t) => t.beat === 6)
      expect(tell, `322 sweep tell at cycle frame ${f}`).toBeDefined()
      expect(tell!.box.y + tell!.box.h).toBeLessThanOrEqual(CM_FLOOR_Y)
      expect(tell!.box.w).toBeGreaterThan(16)
    }
    expect(clockmakerTells(3, 322, 176).some((t) => t.beat === 6)).toBe(false)
  })

  it('the late sweep at 322 hurts a grounded Pip on the strip, and does no harm with sweepLateHurts off; the late clear wins either way', () => {
    for (const hurts of [true, false]) {
      const st = createClockmakerState(3)
      st.cycleF = 322
      st.sweepLateHurts = hurts
      const hit = clockmakerHit(st, 220, CM_FLOOR_Y - 14, 12, 14, true)
      expect(hit, `sweep at 322 hurts: ${hurts}`).toBe(hurts ? 'sweep-late' : null)
      const win = startClockmakerRoom(3, false)
      clockmakerField(win).state.sweepLateHurts = hurts
      const r = playClockmaker(win, room3Plan({ placeAt: 322 }), { cap: 1600 })
      expect([r.won, r.deaths], `late clear, sweep hurts ${hurts}`).toEqual([true, 0])
    }
  })

  it('the way past stays shut until the key is stomped', () => {
    const sim = startClockmakerRoom(3, false)
    expect(clockmakerField(sim).barrier()).not.toBeNull()
    const win = startClockmakerRoom(3, false)
    const r = playClockmaker(win, room3Plan({ placeAt: 242 }), { cap: 1600 })
    expect(r.won).toBe(true)
    expect(clockmakerField(win).barrier()).toBeNull()
  })
})

describe('watching cycle 1 once, then acting in cycle 2', () => {
  it('each room clears in cycle 2, small and big, from the watching place, with the hits left and the clear frame', () => {
    const rows: string[] = []
    let sumBig = 0
    let sumSmall = 0
    for (const grown of [false, true]) {
      const results: Record<number, { frames: number; deaths: number; hits: number; won: boolean }> = {}
      // Room 1: waits at the mark (x 338), jumps the hammer waves on beats 1 and 3.
      {
        const sim = startClockmakerRoom(1, grown)
        const r = playClockmaker(sim, room1Plan({ actAt: 180, actCycle: 1 }), { cap: 2600 })
        results[1] = { frames: r.frames, deaths: r.deaths, hits: r.deaths + (grown && sim.power === 'small' ? 1 : 0), won: r.won }
      }
      // Room 2: waits on the near bank at x 72, jumps the gears aimed at his lane.
      {
        const sim = startClockmakerRoom(2, grown)
        const r = playClockmaker(sim, room2Plan({ actAt: 240, actCycle: 1 }), { cap: 2600 })
        results[2] = { frames: r.frames, deaths: r.deaths, hits: r.deaths + (grown && sim.power === 'small' ? 1 : 0), won: r.won }
      }
      // Room 3: waits off the strip at x 161, jumps the floor sweeps at 162 and 322.
      {
        const sim = startClockmakerRoom(3, grown)
        const r = playClockmaker(sim, room3Plan({ placeAt: 242, actCycle: 1 }), { cap: 2600 })
        results[3] = { frames: r.frames, deaths: r.deaths, hits: r.deaths + (grown && sim.power === 'small' ? 1 : 0), won: r.won }
      }
      // Room 4: waits at the standing line (x 208), holds right, sprints right after gusts, jumps the birds.
      {
        const sim = startClockmakerRoom(4, grown)
        const r = playClockmaker(sim, room4Plan({ actAt: 42, actCycle: 1 }), { cap: 2600 })
        results[4] = { frames: r.frames, deaths: r.deaths, hits: r.deaths + (grown && sim.power === 'small' ? 1 : 0), won: r.won }
      }
      const total = results[1]!.frames + results[2]!.frames + results[3]!.frames + results[4]!.frames
      if (grown) sumBig = total
      else sumSmall = total
      rows.push(`${grown ? 'big' : 'small'}: ` + [1, 2, 3, 4].map((room) => `r${room} ${results[room]!.won ? 'won' : 'LOST'} ${results[room]!.frames}f deaths ${results[room]!.deaths} hits ${results[room]!.hits}`).join(' | ') + ` | total ${total} f = ${(total / 60).toFixed(1)} s`)
      for (const room of [1, 2, 3, 4]) expect([results[room]!.won, results[room]!.deaths], `${grown ? 'big' : 'small'} room ${room} cycle 2`).toEqual([true, 0])
    }
    for (const row of rows) console.log('CLOCKMAKER cycle 2', row)
    console.log(`CLOCKMAKER watch-once fight: small ${sumSmall} f = ${(sumSmall / 60).toFixed(1)} s, big ${sumBig} f = ${(sumBig / 60).toFixed(1)} s`)
    // The watch-once sum measured 53.4 s (the ways between the rooms are not modelled yet); the
    // concept's goal is 60 to 90 s including those ways.
    expect(sumBig / 60).toBeGreaterThanOrEqual(50)
    expect(sumBig / 60).toBeLessThanOrEqual(90)
  })
})

describe('the fight’s time', () => {
  it('room 1 and room 4 clear in about two cycles each', () => {
    for (const grown of [false, true]) {
      for (const [room, plan, cap] of [
        [1, room1Plan({ actAt: 216 }), 1500],
        [4, room4Plan({ actAt: 216 }), 1600],
      ] as const) {
        const sim = startClockmakerRoom(room, grown)
        const r = playClockmaker(sim, plan, { cap })
        const s = r.frames / 60
        console.log(`CLOCKMAKER room ${room} (${grown ? 'grown' : 'small'}): ${r.frames} f = ${s.toFixed(1)} s`)
        expect(s).toBeGreaterThan(4)
        expect(s).toBeLessThan(16)
      }
    }
  })
})
