// The Clockmaker model: rooms 4 and 1 so far. Fast checks of the clock, the blows, the tells, the
// keys and the scripted clears; the slow proofs (1,500 random runs, 100 standing runs, 10 cycles x 2
// sizes) live in the .slow.test.ts file.

import { describe, expect, it } from 'vitest'
import {
  clockmakerField,
  clockmakerRules,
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
import { cmPlaceGhost, cmSearchStart } from '../../toolkit/clockmaker-search.ts'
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
  CM4_BIRD_START_X,
  CM4_GUST_WIND,
  CM4_STEADY_WIND,
  CM4_WEAK_WIND,
  clockmakerBeat,
  clockmakerBlowWindows,
  CM3_TOUCH_WINDOWS,
  CM3_THROW_WINDOWS,
  CM3_SWEEP_WINDOWS,
  clockmakerKeyOpen,
  clockmakerOutline,
  clockmakerTells,
  cm2GearAim,
  cm3Bob,
  cm4EchoHoldsLever,
} from '../../boss/clockmaker.ts'
import { stepSim } from '../../game/sim.ts'
import { TILE } from '../../physics/constants.ts'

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
        let lastPlaced = -1
        let prevEchoes = 0
        // Early frames (before the show) are acted in cycle 2: he has seen the stool in cycle 1.
        const plan = room1Plan({ actAt: act, actCycle: act < 180 ? 1 : 0 })
        const r = playClockmaker(sim, plan, { cap: 1800, watch: (s) => {
          const fl = clockmakerField(s)
          if (s.field.echoes.length > prevEchoes) lastPlaced = fl.state.cycleF
          prevEchoes = s.field.echoes.length
          if (placed < 0 && s.field.echoes.length > 0) placed = fl.state.cycleF
          if (fl.state.roomWon && placed < 0) placed = lastPlaced
        } })
        // The placement that counts is the ghost alive at the win (the last one placed).
        if (r.won) won.push(lastPlaced >= 0 ? lastPlaced : placed)
        else lost.push(placed)
      }
      console.log(`CLOCKMAKER room 1 (${grown ? 'grown' : 'small'}): placements that win ${Math.min(...won)}..${Math.max(...won)} (${won.length} of ${won.length + lost.length}); lost ${lost.join(',')}`)
      expect(won.length).toBeGreaterThan(0)
      for (const p of [42, 102, 162, 180, 216, 240, 276]) expect(won.some((q) => Math.abs(q - p) <= 20), `a placement near ${p} wins`).toBe(true)
      expect(lost.filter((p) => p >= 0).every((p) => p > 384)).toBe(true)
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
    // It stays until the key retracts at 420, then clears.
    for (let f = 0; f < 200 && fld.state.cycleF < 419; f++) stepSim(sim, plan(sim, f) ?? key(0))
    expect(fld.state.cycleF).toBeGreaterThanOrEqual(419)
    expect(clockmakerOutline(fld.state), 'the outline is still there at 419').not.toBeNull()
    for (let f = 0; f < 10 && fld.state.cycleF < 420; f++) stepSim(sim, plan(sim, f) ?? key(0))
    expect(fld.state.cycleF).toBe(420)
    expect(clockmakerOutline(fld.state), 'the outline clears at retraction (420)').toBeNull()
    // A death clears it too.
    for (let f = 0; f < 400 && sim.deaths === 0; f++) stepSim(sim, key(0))
    expect(sim.deaths).toBeGreaterThan(0)
    expect(clockmakerOutline(fld.state)).toBeNull()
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
      // The wind catches a ghost only from the standing line on: the early placements are the show's
      // last frames (172) and cycle 2; a placement in beats 1 to 3 drifts left of the line and is not
      // caught (the entrance table in the slow proofs).
      for (const [actAt, actCycle] of [[172, 0], [216, 0], [276, 0], [216, 1], [172, 1]] as const) {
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
          expect(travel, 'the ghost reaches the lever in 40 to 80 f (the placement run-up leaves it a few px further right; 48 with a gust, 61 after the beat 4 stutter)').toBeGreaterThanOrEqual(40)
          expect(travel).toBeLessThanOrEqual(80)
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

  it('standing still at the flag loses the room: the first bird hits him no earlier than 60 f after entry', () => {
    for (const grown of [false, true]) {
      const sim = startClockmakerRoom(4, grown)
      let firstHit = -1
      for (let f = 0; f < 260 && sim.deaths === 0; f++) {
        stepSim(sim, key(0))
        const st = clockmakerField(sim).state
        if (firstHit < 0 && (st.hitBy !== null || sim.deaths > 0)) firstHit = f
      }
      expect(firstHit, `${grown ? 'grown' : 'small'} standing still is hit`).toBeGreaterThanOrEqual(60)
      expect(sim.deaths, `${grown ? 'grown' : 'small'} standing still dies`).toBeGreaterThan(0)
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
    // The drawn streaks start exactly at the wind zone's edge (the standing line), so the player sees
    // the border: the tell's first column equals the weak wind zone's column.
    const zones: readonly { col: number; rows: number }[] = (clockmakerRules(4)?.windZones ?? []).filter((z) => z.rows >= 12)
    expect(zones.map((z) => z.col), 'the wind zones that reach the floor').toEqual([1, 14, 22])
    const streakXs = clockmakerTells(4, 10).filter((t) => t.beat === 1).map((t) => t.box.x)
    expect(streakXs, 'the streaks start at the floor zones: left of the platform and right of the roof').toEqual([1 * TILE, 14 * TILE])
    for (let f = 0; f < 42; f++) {
      const xs = clockmakerTells(4, f).filter((t) => t.beat === 1).map((t) => t.box.x)
      expect(xs, `streak starts at frame ${f}`).toEqual([1 * TILE, 14 * TILE])
    }
    // The above-roof zone (cols 10..13, rows 0..8) has no floor streak: no wind under the roof.
    const above = (clockmakerRules(4)?.windZones ?? []).filter((z) => z.col === 10)
    expect(above.map((z) => [z.col, z.cols, z.rows])).toEqual([[10, 4, 9]])
  })

  it('the lamp is behind the standing line, away from the way to the key: the run to the key needs no lamp jump and never recalls the ghost', () => {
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
    let leverAt = -1
    let frozeAt = -1
    let resumeAt = -1
    const runningWhileHeld: number[] = []
    const seen: number[] = []
    let placed = false
    for (let f = 0; f < 700 && !sim.goalReached; f++) {
      // A ghost left just beyond the standing line (its left edge at x 208) at f 100: the wind catches
      // it and carries it to the lever well before the key is out. Pip stands well right of the lamp
      // (x 300) so the lamp's recall never touches the ghost while it is out.
      if (f === 100) {
        cmPlaceGhost(sim, 218, 116)
        sim.player.x = 300
        sim.player.y = CM_FLOOR_Y - sim.player.h
        sim.player.vx = 0
        sim.player.vy = 0
        sim.player.grounded = true
      }
      // Stop under the key (the sprint slide is ~72 px: stop the run at x 340, slide to ~412), short
      // of the boss's body box (x 432): no jump here.
      stepSim(sim, sim.player.x < 340 ? key(1, false, false, true) : key(0))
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
        const r = playClockmaker(sim, room3Plan({ placeAt, warpDelay: placeAt === 322 ? 36 : 0 }), { cap: 1600, watch: (s) => {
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
    expect(CM_ROOM3.key.y - CM3_RIGHT_DROP.y).toBeCloseTo(16, 5)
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
      // The beat 3 sweep lasts to 180 like every blow: hit at 162 and 179, not at 180.
      const st2 = createClockmakerState(3)
      st2.cycleF = 162
      expect(clockmakerHit(st2, 220, CM_FLOOR_Y - 14, 12, 14, true)).toBe('sweep')
      st2.cycleF = 179
      expect(clockmakerHit(st2, 220, CM_FLOOR_Y - 14, 12, 14, true)).toBe('sweep')
      st2.cycleF = 180
      expect(clockmakerHit(st2, 220, CM_FLOOR_Y - 14, 12, 14, true)).toBeNull()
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

describe('watching must mean dodging: every standing place on every surface is attacked within one cycle', () => {
  it('every floor column of every room, small and big, is attacked within 480 f of standing still', () => {
    // Legal standing places: the floor between the walls, the barriers and (room 3) the well wall.
    const surfaces: Record<number, readonly (readonly [number, number])[]> = {
      1: [[1, 26]],
      2: [[1, 7], [26, 31]],
      3: [[1, 19], [21, 25]],
      4: [[10, 27]],
    }
    for (const room of [1, 2, 3, 4] as const) {
      for (const grown of [false, true]) {
        for (const [first, last] of surfaces[room]!) {
          for (let col = first; col <= last; col++) {
            const sim = startClockmakerRoom(room, grown)
            const p = sim.player
            p.x = col * TILE
            p.y = (room === 1 || room === 2 || room === 3 ? 12 : 12) * TILE - p.h
            p.vx = 0
            p.vy = 0
            p.grounded = true
            for (let f = 0; f < 480 && !sim.goalReached; f++) stepSim(sim, key(0))
            const attacked = sim.deaths > 0 || (grown && sim.power === 'small')
            expect(attacked, `room ${room} ${grown ? 'big' : 'small'} col ${col}: attacked within one cycle`).toBe(true)
            expect(clockmakerField(sim).state.roomWon, `room ${room} col ${col}: standing still never wins`).toBe(false)
          }
        }
      }
    }
  })

  it('room 2: a Pip with any part on the bank is aimed at; the shadow is where the gear really lands; a Pip wholly over the pit is not', () => {
    // At the bank's edge (x 126.5, his centre over the pit): aimed at, hit on beat 1.
    expect(cm2GearAim(126.5), 'the edge Pip is aimed at').toEqual({ dir: -1, x: 116 })
    const sim = startClockmakerRoom(2, false)
    const p = sim.player
    p.x = 126.5
    p.y = 12 * TILE - p.h
    p.vx = 0
    p.vy = 0
    p.grounded = true
    const fld = clockmakerField(sim)
    let tellAt41: { x: number; w: number } | null = null
    for (let f = 0; f < 60 && sim.deaths === 0; f++) {
      stepSim(sim, key(0))
      if (fld.state.cycleF === 41) {
        const t = clockmakerTells(2, 41, 126.5).find((m) => m.beat === 1)
        tellAt41 = t === undefined ? null : { x: t.box.x, w: t.box.w }
      }
    }
    expect(tellAt41, 'the shadow shows on beat 1').not.toBeNull()
    expect(tellAt41!.x, 'the shadow is where the gear lands').toBe(116)
    expect(sim.deaths, 'the edge Pip is hit on beat 1').toBeGreaterThan(0)
    // Grown: the coat goes, no respawn, and the gear is in the air at its launch x.
    const g = startClockmakerRoom(2, true)
    g.player.x = 126.5
    g.player.y = 12 * TILE - g.player.h
    g.player.vx = 0
    g.player.vy = 0
    g.player.grounded = true
    const gf = clockmakerField(g)
    let gearAt42: number | null = null
    for (let f = 0; f < 45; f++) {
      stepSim(g, key(0))
      if (gf.state.cycleF === 42) gearAt42 = gf.state.gears[0]?.x ?? null
    }
    expect(gearAt42, 'a gear is launched at 42 at the shadow place').toBe(116)
    // Wholly over the pit: no gear and no shadow.
    expect(cm2GearAim(130)).toBeNull()
  })

  it('room 3: the flag makes Pip big on entry and on respawn; the outline, aim and hold clear', () => {
    const sim = startClockmakerRoom(3, false)
    stepSim(sim, key(0))
    expect(sim.power, 'the flag grants the coat on entry').toBe('super')
    for (let f = 0; f < 3 * 480 && sim.deaths === 0; f++) stepSim(sim, key(0))
    expect(sim.deaths, 'standing still loses the room').toBeGreaterThan(0)
    stepSim(sim, key(0))
    expect(sim.power, 'the flag grants the coat again on respawn').toBe('super')
  })

  it('room 4: the outline shows on beat 4 at the release mark near the standing line, the bird starts there, and the won view is closed and unfrozen', () => {
    expect(CM_ROOM4.mark.x).toBeGreaterThan(CM_ROOM4.spawn.col * 16 - 40)
    expect(CM_ROOM4.mark.x).toBeLessThan(CM_ROOM4.spawn.col * 16 + 16)
    // The birds start beyond the roof's open edge (right of x 224) and fly left through the entrance.
    expect(CM4_BIRD_START_X).toBeGreaterThan(CM_ROOM4.mark.x + CM_ROOM4.mark.w - 8)
    const sim = startClockmakerRoom(4, false)
    const fld = clockmakerField(sim)
    const plan = room4Plan({ actAt: 216 })
    // Room 4's clock starts at 462 on entry: step to the beat 4 show frame (cycle frame 180).
    for (let f = 0; f < 260 && fld.state.cycleF !== 180; f++) stepSim(sim, plan(sim, f) ?? key(0))
    expect(fld.state.cycleF).toBe(180)
    expect(fld.view.outline, 'the outline shows on beat 4').not.toBeNull()
    expect(fld.view.outline!.box.x).toBe(CM_ROOM4.mark.x)
    const win = startClockmakerRoom(4, false)
    const r = playClockmaker(win, room4Plan({ actAt: 216 }), { cap: 2400 })
    expect(r.won).toBe(true)
    const wv = clockmakerField(win).view
    expect([wv.keyOpen, wv.frozen, wv.leverHeld], 'after the win the key is closed and the clock is not frozen').toEqual([false, false, false])
    // A ghost on its last frame does not hold the lever.
    expect(cm4EchoHoldsLever([{ x: 80, y: 120, w: 32, h: 4, life: 1 }])).toBe(false)
    expect(cm4EchoHoldsLever([{ x: 80, y: 120, w: 32, h: 4, life: 2 }])).toBe(true)
  })

  it('without a ghost: sprint-jumps (including coyote-timed ones) never win in rooms 1, 3 and 4', () => {
    for (const room of [1, 3, 4] as const) {
      for (const grown of [false, true]) {
        for (const offset of [0, 3, 5, 9, 14]) {
          const sim = startClockmakerRoom(room, grown)
          for (let f = 0; f < 900 && !sim.goalReached; f++) {
            const jump = f % 24 >= offset && f % 24 < offset + 14
            stepSim(sim, key(1, jump, f % 24 === offset, true))
          }
          expect(sim.goalReached || clockmakerField(sim).state.roomWon, `room ${room} ${grown ? 'big' : 'small'} jump offset ${offset}: no ghostless win`).toBe(false)
        }
      }
    }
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

describe('every attack warns at least 30 frames before it can first hit', () => {
  // The first cycle frame (searching back cyclically, up to a full cycle) where a warning for the
  // attack is visible in the view's tells; the first frame the attack can hit; the difference.
  // How many consecutive frames immediately before the hit frame the warning is visible: that is the
  // time from the first frame any warning shows to the first frame the attack can hit.
  const firstTellBefore = (room: 1 | 2 | 3 | 4, hitF: number, beat: number, pipX = 176): number => {
    let back = 0
    while (back < 480) {
      const f = (((hitF - 1 - back) % 480) + 480) % 480
      if (!clockmakerTells(room, f, pipX).some((t) => t.kind === 'tell' && t.beat === beat)) break
      back += 1
    }
    return back
  }
  it('every attack: first warning frame, first hit frame, difference', () => {
    const rows: string[] = []
    const check = (room: 1 | 2 | 3 | 4, name: string, hitF: number, beat: number, pipX = 176): void => {
      const lead = firstTellBefore(room, hitF, beat, pipX)
      rows.push(`room ${room} ${name}: warning ${((hitF - lead) % 480 + 480) % 480} (${lead} f before), first hit ${hitF}`)
      expect(lead, `room ${room} ${name}: a warning at least 30 f before the first hit frame ${hitF}`).toBeGreaterThanOrEqual(30)
    }
    for (const w of clockmakerBlowWindows(1)) check(1, `wave beat ${w.beat}`, w.landF, w.beat)
    for (const w of clockmakerBlowWindows(2)) check(2, `gear beat ${w.beat}`, w.landF, w.beat, 60)
    for (const w of clockmakerBlowWindows(4)) check(4, `bird beat ${w.beat}`, w.landF, w.beat)
    check(4, 'steady wind after the stutter (206)', 206, 4)
    // Room 3: the bob's touch and throw windows, and the two floor sweeps.
    for (const [a] of CM3_TOUCH_WINDOWS) check(3, `bob touch at ${a}`, a, a < 60 ? 1 : 2)
    for (const [a] of CM3_THROW_WINDOWS) check(3, `bob throw at ${a}`, a, a < 60 ? 1 : a < 120 ? 2 : 3)
    for (const [a] of CM3_SWEEP_WINDOWS) check(3, `sweep at ${a}`, a, a === 322 ? 6 : 3)
    for (const r of rows) console.log('CLOCKMAKER warning', r)
  })
})

describe('a ghost cannot be placed inside a boss room solid (the roof), the same rule as for tiles', () => {
  it('every boss solid refuses a placement that overlaps it: room 4 roof at the jump frames 14 to 18 and on the roof', () => {
    // The player jumps beyond the roof's open edge at x 236: frames 14..18 have the echo box (the
    // player's x - 10, feet, 32 x 4) overlapping the roof (x 160..224, y 136..144); frame 49 is him
    // standing on the roof at feet 136, the echo box inside it. All must be refused.
    for (const grown of [false, true]) {
      for (const j of [14, 15, 16, 17, 18, 49]) {
        const sim = startClockmakerRoom(4, grown)
        sim.lampGhosts[0] = 'carried'
        sim.lampGhost = 'carried'
        sim.echoesLeft = 1
        sim.player.x = 236
        sim.player.y = 192 - sim.player.h
        sim.player.vx = 0
        sim.player.vy = 0
        sim.player.grounded = true
        for (let f = 0; f <= j; f++) {
          const press = f === j && j > 0
          stepSim(sim, key(1, f <= 30, f === 0, false, press))
        }
        expect(sim.field.echoes.length, `${grown ? 'big' : 'small'} jump frame ${j}: no ghost inside the roof`).toBe(0)
        expect(sim.field.airCharges, `${grown ? 'big' : 'small'} jump frame ${j}: the charge is kept`).toBe(1)
      }
    }
  })
})

describe('room 2: the braking ghost over the pit (air-braking placement) — old map wins, the key 8 px further right closes it', () => {
  it('a braking ghost at (214.1, 166.1) vx 0.19 wins on the old key (263..308) on 6 key frames and never on the new key (288..333)', () => {
    for (const old of [true, false]) {
      // The braking placement: big Pip runs to the bank edge, jumps, holds left from frame 20 with the
      // run key held and leaves the ghost at frame 50 (its speed is Pip's 0.19). Placed on the old map:
      // on the new map the low passage's block (176..280, bottom 97) bumps this bank-edge jump.
      const sim = cmSearchStart(2, true, 0, true)
      let f = 0
      while (sim.player.x < 115.5 && f < 200) { stepSim(sim, key(1, false, false, true)); f++ }
      let e: { x: number; y: number; vx?: number } | undefined
      for (let j = 0; j <= 50; j++) {
        stepSim(sim, key(j >= 20 ? -1 : 1, j < 30, j === 0, true, j === 50))
        if (j === 50) e = sim.field.echoes[0] as { x: number; y: number; vx?: number } | undefined
      }
      expect(e, 'the braking ghost is placed').toBeDefined()
      expect(e!.vx, 'its speed is Pip\'s, near zero').toBeLessThanOrEqual(0.25)
      const wins: number[] = []
      for (let k = 240; k < 420; k++) {
        const s2 = old ? cmSearchStart(2, true, 0, true) : startClockmakerRoom(2, true)
        s2.field.echoes.push({ x: e!.x, y: e!.y, prevX: e!.x, prevY: e!.y, w: 32, h: 4, life: 240, maxLife: 240, vx: e!.vx ?? 0 })
        s2.player.x = e!.x + 10
        s2.player.y = e!.y - s2.player.h
        s2.player.vx = 0
        s2.player.vy = 0
        s2.player.grounded = true
        let won = false
        for (let g = 0; g < 480 && !won; g++) {
          const j = g - k
          stepSim(s2, j >= 0 && j < 30 ? key(0, true, j === 0, false) : key(0))
          if (clockmakerField(s2).state.roomWon) won = true
        }
        if (won) wins.push(k)
      }
      console.log(`CLOCKMAKER room 2 braking ghost ${old ? 'old map (key 263..308)' : 'new map (key 288..333)'}: key frames that win ${wins.length} [${wins.join(',')}]`)
      if (old) expect(wins.length, 'the old map: the braking ghost wins').toBeGreaterThanOrEqual(6)
      else expect(wins.length, 'the new map: the braking ghost never wins').toBe(0)
    }
  })
})
