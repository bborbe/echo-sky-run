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
  room4WayBackInput,
  room4WindProbe,
  ROOM4_PLACE_FRAME,
  startClockmakerRoom,
  standingRun,
  key,
} from './test-clockmaker-player.ts'
import { cmSearchStart } from '../../toolkit/clockmaker-search.ts'
import { createClockmakerField } from '../../boss/clockmaker-field.ts'
import {
  CM3_RIGHT_DROP,
  CM_BLOW_AT,
  CM_LAUGH_FROM,
  CM_SHOW_FROM,
  clockmakerHit,
  createClockmakerState,
  respawnClockmaker,
  stepClockmaker,
  CM_FLOOR_Y,
  CM_KEY_FROM,
  CM_KEY_TO,
  CM_ROOM1,
  CM_ROOM3,
  CM_ROOM4,
  CM4_BIRD_FROM_X,
  CM4_BIRD_STOP_X,
  CM4_ENTRY_CYCLE_F,
  CM4_LEDGE,
  CM4_LEVER,
  CM4_MOUTH_ZONE,
  CM4_SHUTTER,
  CM4_SLIT,
  CM4_TAP_F,
  CM4_WIND,
  CM4_WIND_ZONE,
  clockmakerBeat,
  clockmakerBlowWindows,
  CM3_TOUCH_WINDOWS,
  CM3_THROW_WINDOWS,
  CM3_SWEEP_WINDOWS,
  clockmakerKeyOpen,
  clockmakerOutline,
  clockmakerTells,
  cm2CartX,
  cm2GearAim,
  cm2TrayX,
  CM2_TROLLEY_W,
  CM2_WAIT_X,
  CM_CYCLE_F,
  clockmakerRoomSpec,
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

describe('room 4 The bellows duct', () => {
  it('clears small and big: 10 start phases 48 f apart, acting 0.6 s late (cycle 216), at least 8 of 10; the ghost holds the lever', () => {
    for (const grown of [false, true]) {
      let wins = 0
      let leverTravel = -1
      const fails: string[] = []
      for (let i = 0; i < 10; i++) {
        const phase = 48 * i
        const sim = startClockmakerRoom(4, grown, phase)
        if (phase !== 0) clockmakerField(sim).startAtPhase(phase)
        const fld = clockmakerField(sim)
        let placedF = -1
        let leverF = -1
        const plan = room4Plan({ actAt: 216 })
        for (let f = 0; f < 2400 && !sim.goalReached && sim.deaths === 0; f++) {
          stepSim(sim, plan(sim, f))
          if (placedF < 0 && sim.field.echoes.length > 0) placedF = f
          if (leverF < 0 && fld.state.leverHeld) leverF = f
        }
        if (sim.goalReached && sim.deaths === 0) wins += 1
        else fails.push(`phase ${phase}: won ${sim.goalReached} deaths ${sim.deaths}`)
        if (phase === 0) leverTravel = leverF - placedF
      }
      console.log(`CLOCKMAKER room 4 duct (${grown ? 'big' : 'small'}): ${wins} of 10 phases win${fails.length > 0 ? ' — ' + fails.join('; ') : ''}; ghost placed to lever held ${leverTravel} f`)
      expect(wins, `room 4 ${grown ? 'big' : 'small'}: at least 8 of 10 phases`).toBeGreaterThanOrEqual(8)
      if (!grown) expect(leverTravel, 'the ghost drifts from the slit to the lever in 8 to 30 f').toBeGreaterThanOrEqual(8)
      if (!grown) expect(leverTravel).toBeLessThanOrEqual(30)
    }
  })

  it('the duct wind blows left in the duct only, at 2.25 px/f, and stops while the lever is held; no ghost never stomps', () => {
    expect(clockmakerRules(4)?.windZones).toEqual([CM4_WIND_ZONE])
    expect(CM4_WIND_ZONE).toEqual({ col: 1, row: 7, cols: 8, rows: 2, dir: -1 })
    expect(CM4_WIND).toBe(2.25)
    for (const grown of [false, true]) {
      // Every standing place on the floor and the ledge: hold right, sprint, sprint-jump: never the key.
      const places: { x: number; surface: number }[] = []
      for (let x = 9 * TILE; x <= CM_ROOM4.bossX - 16 - 12; x += 8) places.push({ x, surface: CM_FLOOR_Y })
      for (let x = CM4_LEDGE.x; x < CM4_LEDGE.x + CM4_LEDGE.w - 4; x += 8) places.push({ x, surface: CM4_LEDGE.y })
      for (const place of places) {
        for (const style of ['stand', 'walk', 'sprint', 'sprint-jump'] as const) {
          const sim = startClockmakerRoom(4, grown)
          const p = sim.player
          p.x = place.x
          p.y = place.surface - p.h
          p.vx = 0
          p.vy = 0
          p.grounded = true
          for (let f = 0; f < 960 && !sim.goalReached; f++) {
            let input = key(0)
            if (style === 'walk') input = key(1)
            else if (style === 'sprint') input = key(1, false, false, true)
            else if (style === 'sprint-jump') input = key(1, !p.grounded || f % 24 < 18, f % 24 === 0, true)
            stepSim(sim, input)
          }
          expect(sim.goalReached || clockmakerField(sim).state.roomWon, `${grown ? 'big' : 'small'} x ${place.x} y ${place.surface} ${style}: no ghost, never the key`).toBe(false)
        }
      }
      // A running start at the shutter: sprint-jump from the floor at x 330 never gets past the shutter.
      const r = room4WindProbe(grown, 'sprint-jump', null, 900)
      expect(r.won).toBe(false)
      expect(r.maxX, 'the closed shutter stops him before the key').toBeLessThan(CM_ROOM4.key.x)
      // And the wind never moves Pip: the wind zone is inside the wall block (x 16..144), whose only
      // opening is the 13 px slit, where neither a 14 px small Pip nor a 26 px big one fits.
      expect(CM4_WIND_ZONE.col * TILE).toBeGreaterThanOrEqual(CM4_SLIT.x)
      expect(CM4_WIND_ZONE.col * TILE + CM4_WIND_ZONE.cols * TILE).toBeLessThanOrEqual(CM4_SLIT.x + CM4_SLIT.w)
      expect(CM4_SLIT.h, '13 px slit: smaller than a small Pip (14) and a big one (26)').toBeLessThan(14)
    }
  })

  it('standing still on the ledge is safe (no hit in three cycles); standing still on the floor is hit by the first blow at 42', () => {
    for (const grown of [false, true]) {
      const safe = startClockmakerRoom(4, grown)
      for (let f = 0; f < 3 * 480 && !safe.goalReached; f++) stepSim(safe, key(0))
      expect(clockmakerField(safe).state.hitCount, `${grown ? 'big' : 'small'} on the ledge: never hit`).toBe(0)
      expect(safe.deaths, `${grown ? 'big' : 'small'} on the ledge: never dies`).toBe(0)
      expect(clockmakerField(safe).state.roomWon, 'standing on the ledge never wins').toBe(false)
      const floor = startClockmakerRoom(4, grown)
      floor.player.x = 10 * TILE
      floor.player.y = CM_FLOOR_Y - floor.player.h
      floor.player.vx = 0
      floor.player.vy = 0
      floor.player.grounded = true
      let firstHit = -1
      for (let f = 0; f < 260 && firstHit < 0; f++) {
        stepSim(floor, key(0))
        if (clockmakerField(floor).state.hitCount > 0) firstHit = f + 1
      }
      expect(firstHit, `${grown ? 'big' : 'small'} on the floor is hit by the first blow at 42`).toBe(43)
      if (!grown) expect(floor.deaths, 'small standing still dies').toBeGreaterThan(0)
    }
  })

  it('every blow has its tell for all 42 f before it lands, on the floor only: the ledge is spared and no band is drawn there', () => {
    const windows = clockmakerBlowWindows(4)
    expect(windows.map((w) => w.landF)).toEqual([42, 102, 162])
    for (const w of windows) {
      for (let f = w.tellFrom; f <= w.tellTo; f++) {
        const tells = clockmakerTells(4, f).filter((t) => t.beat === w.beat)
        const floor = tells.find((t) => t.box.y === CM_FLOOR_Y - 8)
        const ledge = tells.find((t) => t.box.x === CM4_LEDGE.x && t.box.y === CM4_LEDGE.y - 8)
        expect(floor, `floor tell at cycle frame ${f}`).toBeDefined()
        expect(ledge, `no ledge tell at cycle frame ${f}`).toBeUndefined()
        expect(tells, `one tell per blow at cycle frame ${f}`).toHaveLength(1)
        expect(floor!.box.x).toBe(9 * TILE)
        expect(floor!.box.x + floor!.box.w).toBe(CM_ROOM4.cols * TILE - TILE)
        // The wave ends before the ledge: its box never overlaps the ledge's own box.
        const b = floor!.box
        expect(b.x + b.w <= CM4_LEDGE.x || b.x >= CM4_LEDGE.x + CM4_LEDGE.w || b.y >= CM4_LEDGE.y + CM4_LEDGE.h || b.y + b.h <= CM4_LEDGE.y).toBe(true)
      }
      expect(clockmakerTells(4, w.landF).some((t) => t.beat === w.beat), `tell gone at ${w.landF}`).toBe(false)
    }
  })

  it('the suction streaks are always visible in the duct and stop while the lever is held', () => {
    const sim = startClockmakerRoom(4, false, 180)
    const fld = clockmakerField(sim)
    const shifts: number[] = []
    for (let f = 0; f < 40; f++) {
      stepSim(sim, key(sim.lampGhost === 'carried' ? -1 : 1))
      shifts.push(fld.view.streakShift)
    }
    // Wind on: the drift advances by 2.25 px a frame.
    expect(shifts[10]).toBeGreaterThan(shifts[0]!)
    // Place the ghost in the slit: the lever is held, the wind stops and the drift with it.
    for (let f = 0; f < 400; f++) {
      const p = sim.player
      if (p.grounded && p.x <= CM4_SLIT.x + CM4_SLIT.w + 0.01 && sim.lampGhost === 'carried' && Math.abs(p.y + p.h - CM_FLOOR_Y) < 0.01) break
      stepSim(sim, key(sim.lampGhost === 'carried' ? -1 : 1))
    }
    for (let f = 0; f <= ROOM4_PLACE_FRAME; f++) stepSim(sim, key(-1, f < 45, f === 0, false, f === ROOM4_PLACE_FRAME))
    let heldAt = -1
    let shiftAtHold = -1
    for (let f = 0; f < 120 && heldAt < 0; f++) {
      stepSim(sim, key(-1, f < 5))
      if (fld.view.leverHeld) {
        heldAt = f
        shiftAtHold = fld.view.streakShift
      }
    }
    expect(heldAt, 'the lever is held').toBeGreaterThanOrEqual(0)
    for (let f = 0; f < 40; f++) {
      stepSim(sim, key(-1))
      expect(fld.view.streakShift, 'the streaks stop while the lever is held').toBe(shiftAtHold)
      expect(fld.view.windSpeed).toBe(0)
    }
  })

  it('the lamp stands on the ledge above the way: the run back underneath needs no jump, never recalls the ghost and survives a blow under the ledge', () => {
    // Geometry: the lamp and the flag stand on the ledge; the key is far to the right of them.
    expect(CM_ROOM4.lamp.row * TILE).toBe(CM4_LEDGE.y)
    expect(CM_ROOM4.lamp.col * TILE).toBeGreaterThanOrEqual(CM4_LEDGE.x)
    expect(CM_ROOM4.lamp.col * TILE + TILE).toBeLessThanOrEqual(CM4_LEDGE.x + CM4_LEDGE.w)
    expect(CM_ROOM4.spawn.col * TILE).toBeGreaterThanOrEqual(CM4_LEDGE.x)
    expect(CM_ROOM4.spawn.col * TILE + TILE).toBeLessThanOrEqual(CM4_LEDGE.x + CM4_LEDGE.w)
    expect(CM_ROOM4.key.x).toBeGreaterThan(CM4_LEDGE.x + CM4_LEDGE.w)
    // The lamp box sits above the highest jump apex under it: a big sprint jump from the floor reaches
    // feet 105, head 79; the lamp's box ends at the ledge top (64).
    expect(CM4_LEDGE.y, 'the lamp box (bottom at the ledge top) is above the big sprint jump head 79').toBeLessThan(79)
    for (const grown of [false, true]) {
      for (const cycleAtJump of [216, 64]) {
        const sim = startClockmakerRoom(4, grown, 180)
        for (let f = 0; f < 400; f++) {
          const p = sim.player
          if (p.grounded && p.x <= CM4_SLIT.x + CM4_SLIT.w + 0.01 && sim.lampGhost === 'carried' && Math.abs(p.y + p.h - CM_FLOOR_Y) < 0.01) break
          stepSim(sim, key(sim.lampGhost === 'carried' ? -1 : 1))
        }
        const fld = clockmakerField(sim)
        fld.startAtPhase(cycleAtJump)
        const st = { jumpAt: -1, holdUntil: -1, jumpDir: 0 as -1 | 0 | 1, kind: 'none' as const }
        let placedAt = -1
        let lampRecalled = false
        let leverHeldAtStomp = false
        let hits = 0
        for (let f = 0; f < 700 && !sim.goalReached; f++) {
          const input = placedAt < 0 ? key(-1, f < 45, f === 0, false, f === ROOM4_PLACE_FRAME) : room4WayBackInput(sim, f, st)
          stepSim(sim, input)
          if (placedAt < 0 && sim.field.echoes.length > 0) placedAt = f
          if (placedAt >= 0) {
            if (sim.lampGhost === 'carried' && fld.state.wonF < 0) lampRecalled = true
            if (fld.state.leverHeld) leverHeldAtStomp = true
            if (fld.state.hitBy !== null) hits += 1
          }
        }
        expect(sim.goalReached, `${grown ? 'big' : 'small'} jump at cycle ${cycleAtJump}: the way back wins`).toBe(true)
        expect(lampRecalled, `${grown ? 'big' : 'small'} jump at cycle ${cycleAtJump}: the lamp is never touched on the way back`).toBe(false)
        expect(leverHeldAtStomp, 'the ghost holds the lever on the way back').toBe(true)
        expect(hits, 'no hit on the way back').toBe(0)
        expect(sim.goalReached && fld.state.wonF - fld.state.cycleF, 'stomped while the key was out').toBeLessThanOrEqual(CM_KEY_TO)
      }
    }
  })

  it('the clock stands at 240 while the lever is held, runs on from 240 when the ghost goes, and the lever opens the shutter and letting it go closes it', () => {
    const sim = startClockmakerRoom(4, false, 180)
    const fld = clockmakerField(sim)
    for (let f = 0; f < 400; f++) {
      const p = sim.player
      if (p.grounded && p.x <= CM4_SLIT.x + CM4_SLIT.w + 0.01 && sim.lampGhost === 'carried' && Math.abs(p.y + p.h - CM_FLOOR_Y) < 0.01) break
      stepSim(sim, key(sim.lampGhost === 'carried' ? -1 : 1))
    }
    for (let f = 0; f <= ROOM4_PLACE_FRAME; f++) stepSim(sim, key(-1, f < 45, f === 0, false, f === ROOM4_PLACE_FRAME))
    let heldAt = -1
    let heldFrames = 0
    let shutterClosedWhileHeld = false
    let releaseCycle = -1
    let lastHeldCycle = -1
    for (let f = 0; f < 600; f++) {
      stepSim(sim, key(-1, f < 5))
      if (fld.view.leverHeld) {
        if (heldAt < 0) heldAt = f
        heldFrames += 1
        // Room 4's exception: while the lever is held the clock stands at 240, no blow runs and the key is out.
        expect(fld.state.cycleF, `cycle at f ${f}`).toBe(CM_KEY_FROM)
        expect(fld.view.keyOpen, 'the key stays out while the clock stands').toBe(true)
        if (fld.barrier() !== null) shutterClosedWhileHeld = true
        expect(fld.view.frozen, 'the view is never frozen').toBe(false)
        lastHeldCycle = fld.state.cycleF
      } else if (heldAt >= 0) {
        releaseCycle = fld.state.cycleF
        break
      }
    }
    expect(heldAt, 'the lever is held').toBeGreaterThanOrEqual(0)
    expect(heldFrames, 'the lever stays held while the ghost lives').toBeGreaterThan(100)
    expect(shutterClosedWhileHeld, 'the shutter is open (no barrier) while the lever is held').toBe(false)
    // The ghost expires (240 f): the lever is let go, the clock runs on from 240, the shutter shuts and the wind returns.
    expect(fld.view.leverHeld, 'the lever is let go when the ghost fades').toBe(false)
    expect(lastHeldCycle, 'the clock stood at 240 on the last held frame').toBe(CM_KEY_FROM)
    expect(releaseCycle, 'the clock runs on from 240 when the ghost goes').toBe(CM_KEY_FROM + 1)
    expect(fld.barrier(), 'the shutter is solid again').toEqual(CM4_SHUTTER)
    expect(fld.view.windSpeed).toBe(CM4_WIND)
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

  it('he waits with the tray through beats 1 to 3, brings it to the mark at 240, lets it glide out at 1.25 px/f and is clear of the key', () => {
    const sim = startClockmakerRoom(2, false)
    const fld = clockmakerField(sim)
    const plan = room2Plan({ actAt: 9999 })
    const run = (from: number, to: number): void => { for (let f = from; f < to; f++) stepSim(sim, plan(sim, f) ?? key(0)) }
    run(0, 1)
    expect([fld.view.trayX, fld.view.cartX]).toEqual([CM2_WAIT_X, CM2_WAIT_X + CM2_TROLLEY_W])
    run(1, 180)
    expect([fld.view.trayX, fld.view.cartX]).toEqual([CM2_WAIT_X, CM2_WAIT_X + CM2_TROLLEY_W])
    run(180, 241)
    expect(fld.view.trayX).toBeCloseTo(8 * 16, 5)
    expect(fld.view.cartX).toBeCloseTo(8 * 16 + CM2_TROLLEY_W, 5)
    run(241, 261)
    expect(fld.view.trayX - 8 * 16).toBeCloseTo(20 * 1.25, 5)
    expect(fld.view.outline, 'the tray outline stays at the mark').not.toBeNull()
    expect(fld.view.outline!.box.x).toBe(8 * 16)
    const { key: k } = clockmakerRoomSpec(2)
    // From the moment the gliding ghost can reach the key, until it goes in, he covers no part of it.
    for (let f = 310; f < 420; f++) expect(cm2CartX(f), `frame ${f}`).toBeGreaterThan(k.x + k.w)
  })

  it('he and the tray never jump: one frame moves them 3 px at most, the turn of the cycle included', () => {
    for (let f = 0; f < CM_CYCLE_F; f++) {
      expect(Math.abs(cm2CartX(f + 1) - cm2CartX(f)), `cart ${f}`).toBeLessThanOrEqual(3)
      expect(Math.abs(cm2TrayX(f + 1) - cm2TrayX(f)), `tray ${f}`).toBeLessThanOrEqual(3)
    }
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

  it('the key strike counts a landing that crosses the key’s top: a ghost under the key stopped the fall; the drift landings win, small and big', () => {
    for (const grown of [false, true]) {
      for (const px of [278, 294, 304, 318, 290, 305, 286]) {
        const sim = startClockmakerRoom(2, grown, 239)
        const p = sim.player
        // The ghost under the key: its top at feet 128.8, the key's top at 128.
        sim.field.echoes.push({ x: 268, y: 128.8, w: 32, h: 4, life: 240 })
        p.x = px
        p.y = 128.8 - p.h - 2
        p.vx = 0
        p.vy = 0
        p.grounded = false
        let won = false
        for (let f = 0; f < 40 && !won; f++) {
          stepSim(sim, key(0))
          won = clockmakerField(sim).state.roomWon
        }
        expect(won, `${grown ? 'big' : 'small'} landing at x ${px} on the ghost under the key wins`).toBe(true)
      }
    }
  })

  it('a rider who never jumps passes the key without a win; a frozen ghost at the mark and no ghost at all do not win either', () => {
    // Riding the ghost under the key at a constant height: the feet never come down across the key's top.
    // He starts left of the key and is carried under its whole width, small and big.
    for (const grown of [false, true]) {
      const ride = startClockmakerRoom(2, grown, 239)
      ride.field.echoes.push({ x: 250, y: 128.8, w: 32, h: 4, life: 400, vx: 1.25 })
      ride.player.x = 260
      ride.player.y = 128.8 - ride.player.h
      ride.player.vx = 0
      ride.player.vy = 0
      ride.player.grounded = true
      ride.player.onPlatform = true
      for (let f = 0; f < 80 && ride.player.x < 334; f++) {
        stepSim(ride, key(0))
        expect(ride.player.y + ride.player.h, `${grown ? 'big' : 'small'} rider stays on the ghost`).toBeCloseTo(128.8, 1)
      }
      expect(ride.player.x, `${grown ? 'big' : 'small'} rider was carried past the key`).toBeGreaterThanOrEqual(334)
      expect(clockmakerField(ride).state.roomWon, `a ${grown ? 'big' : 'small'} rider at a constant height never wins`).toBe(false)
    }
    // A frozen ghost at the mark: the player stands under the mark, far left of the key.
    const frozen = startClockmakerRoom(2, false, 239)
    frozen.field.echoes.push({ x: 128, y: 128, w: 32, h: 4, life: 400 })
    frozen.player.x = 138
    frozen.player.y = 128 - frozen.player.h
    frozen.player.vx = 0
    frozen.player.vy = 0
    frozen.player.grounded = true
    for (let f = 0; f < 60; f++) stepSim(frozen, key(0))
    expect(clockmakerField(frozen).state.roomWon, 'a frozen ghost at the mark never wins').toBe(false)
    // No ghost at all: he walks off the near bank and falls into the pit, far left of the key.
    const none = startClockmakerRoom(2, false, 239)
    let wonNone = false
    for (let f = 0; f < 120 && none.deaths === 0; f++) {
      stepSim(none, key(1))
      if (clockmakerField(none).state.roomWon) wonNone = true
    }
    expect(wonNone, 'no ghost at all never wins').toBe(false)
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

  it('after placing the ghost at the mark the player walks left to the old waiting spot x 161 and waits: the ghost is carried, set down, the warp works and the key is stomped; the way over the well (x 296) too', () => {
    for (const grown of [false, true]) {
      for (const waitX of [161, 296]) {
        const sim = startClockmakerRoom(3, grown)
        const fld = clockmakerField(sim)
        const plan = room3Plan({ placeAt: 242, waitX })
        let placed = -1
        let set = -1
        let warped = -1
        let lampBack = false
        const r = playClockmaker(sim, plan, { cap: 1600, watch: (s) => {
          const fl = clockmakerField(s)
          const e = s.field.echoes[0]
          if (placed < 0 && s.field.echoes.length > 0) placed = fl.state.cycleF
          if (placed >= 0 && set < 0 && e === undefined && !fl.state.roomWon) lampBack = true
          if (set < 0 && e !== undefined && e.pendulumSide === undefined && e.x > 300) set = fl.state.cycleF
          if (warped < 0 && s.warpFired && !s.warpRefused) warped = fl.state.cycleF
        } })
        expect([r.won, r.deaths], `${grown ? 'big' : 'small'} wait x ${waitX}: won with no death`).toEqual([true, 0])
        if (waitX === 161) expect(placed, `${grown ? 'big' : 'small'} wait x 161: placed for the 242 pass`).toBeLessThan(242)
        else expect(placed, `${grown ? 'big' : 'small'} wait x 296: the ghost is placed`).toBeGreaterThanOrEqual(0)
        expect(lampBack, `${grown ? 'big' : 'small'} wait x ${waitX}: the ghost is not taken back by the lamp`).toBe(false)
        expect(set, `${grown ? 'big' : 'small'} wait x ${waitX}: set down at 362`).toBe(362)
        expect(warped, `${grown ? 'big' : 'small'} wait x ${waitX}: warps after the set-down`).toBeGreaterThanOrEqual(set)
        expect(fld.state.roomWon).toBe(true)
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

  it('standing still on the strip loses the room: the bob hurts by touch on beats 1 to 2 and the beat 3 sweep sweeps the strip (the flag at col 7, left of the bob’s throw reach, is the coat’s safe tile)', () => {
    for (const grown of [false, true]) {
      // The strip (x 161, the old waiting spot): the sweeps reach the floor there; the flag's tile is
      // at col 7 (112..128), outside the bob's throw reach (its box at the beat 2 throw is 182..214).
      const sim = startClockmakerRoom(3, grown)
      sim.player.x = 161
      sim.player.y = CM_FLOOR_Y - sim.player.h
      sim.player.vx = 0
      sim.player.vy = 0
      sim.player.grounded = true
      for (let f = 0; f < 3 * 480 && sim.deaths === 0; f++) stepSim(sim, key(0))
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
      4: [[9, 25]],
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
            // Room 3's flag (col 7) is the coat's safe tile: the coat is granted again each frame he is
            // there, so standing still on its tile never dies (the flag is outside the bob's throw
            // reach, whose box at the beat 2 throw is 182..214).
            const safeFlag = room === 3 && col === CM_ROOM3.spawn.col
            if (!safeFlag) expect(attacked, `room ${room} ${grown ? 'big' : 'small'} col ${col}: attacked within one cycle`).toBe(true)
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
    // Standing still on the flag's tile is safe (the coat is granted again each frame he is there):
    // walking off it onto the strip loses the room.
    for (let f = 0; f < 30; f++) stepSim(sim, key(-1))
    for (let f = 0; f < 3 * 480 && sim.deaths === 0; f++) stepSim(sim, key(0))
    expect(sim.deaths, 'standing still off the flag loses the room').toBeGreaterThan(0)
    stepSim(sim, key(0))
    expect(sim.power, 'the flag grants the coat again on respawn').toBe('super')
  })

  it('room 4: the outline shows on beat 4 at the slit mouth, the beat 4 bird is fed into the duct and taps the lever at 188, and the won view is closed with the lever let go', () => {
    expect(CM_ROOM4.mark).toEqual(CM4_MOUTH_ZONE)
    expect(CM4_BIRD_FROM_X).toBe(CM4_SLIT.x + CM4_SLIT.w)
    expect(CM4_BIRD_STOP_X).toBe(CM4_LEVER.x + CM4_LEVER.w)
    const sim = startClockmakerRoom(4, false, 179)
    const fld = clockmakerField(sim)
    // Beat 4 starts at cycle 180: the outline shows and the bird is fed in at the duct mouth.
    stepSim(sim, key(0))
    expect(fld.state.cycleF).toBe(180)
    expect(fld.view.outline, 'the outline shows on beat 4').not.toBeNull()
    expect(fld.view.outline!.box).toEqual(CM_ROOM4.mark)
    expect(fld.view.birds.length, 'the beat 4 bird is in the duct').toBe(1)
    // Launched at the mouth on that step and already 4 px into the duct (the step moves it once).
    expect(fld.view.birds[0]!.x).toBe(CM4_BIRD_FROM_X - 4)
    let tappedAt = -1
    for (let f = 0; f < 30 && tappedAt < 0; f++) {
      stepSim(sim, key(0))
      if (fld.state.cycleF === CM4_TAP_F) {
        tappedAt = f
        expect(fld.view.birds[0]!.x, 'the bird taps the lever at its right edge').toBe(CM4_BIRD_STOP_X)
        expect(fld.view.leverClick, 'the tap shows').toBe(true)
        expect(fld.view.wire?.lit, 'the wire glows under the bird').toBe(true)
        expect(fld.view.shutter?.liftPx, 'the shutter starts to lift').toBeGreaterThan(0)
        expect(fld.view.shutter?.open, 'the tap does not open the shutter').toBe(false)
        expect(fld.view.leverHeld, 'the tap does not hold the lever').toBe(false)
        expect(fld.barrier(), 'the shutter is still solid through the tap').toEqual(CM4_SHUTTER)
      }
    }
    expect(tappedAt, 'the bird taps at cycle 188').toBeGreaterThanOrEqual(0)
    // The tap is drawing only: the simulation with the bird is identical to the one without it.
    const withBird = startClockmakerRoom(4, false, 180)
    const noBird = startClockmakerRoom(4, false, 180)
    const same = (a: ReturnType<typeof startClockmakerRoom>, b: ReturnType<typeof startClockmakerRoom>): boolean => {
      const fa = clockmakerField(a)
      const fb = clockmakerField(b)
      return (
        a.player.x === b.player.x &&
        a.player.y === b.player.y &&
        a.player.vx === b.player.vx &&
        a.player.vy === b.player.vy &&
        a.field.echoes.length === b.field.echoes.length &&
        fa.state.cycleF === fb.state.cycleF &&
        fa.state.leverHeld === fb.state.leverHeld &&
        fa.state.roomWon === fb.state.roomWon &&
        fa.state.windSpeed === fb.state.windSpeed &&
        fa.state.streakShift === fb.state.streakShift &&
        JSON.stringify(fa.barrier()) === JSON.stringify(fb.barrier())
      )
    }
    for (let f = 0; f < 40; f++) {
      stepSim(withBird, key(-1, f < 10))
      stepSim(noBird, key(-1, f < 10))
      noBird.boss !== null && (noBird.boss as ReturnType<typeof clockmakerField>).state.birds.length === 0
      ;(noBird.boss as ReturnType<typeof clockmakerField>).state.birds.length = 0
      expect(same(withBird, noBird), `frame ${f}: the beat 4 bird changes nothing in the simulation`).toBe(true)
    }
    // The won view: the key is closed, the lever is let go and the shutter is shut again.
    const win = startClockmakerRoom(4, false)
    const r = playClockmaker(win, room4Plan({ actAt: 216 }), { cap: 2400 })
    expect(r.won).toBe(true)
    const wv = clockmakerField(win).view
    expect([wv.keyOpen, wv.frozen, wv.leverHeld], 'after the win the key is closed, the clock is not frozen and the lever is let go').toEqual([false, false, false])
    // A ghost on its last frame does not hold the lever.
    expect(cm4EchoHoldsLever([{ x: 100, y: 126, w: 32, h: 4, life: 1 }])).toBe(false)
    expect(cm4EchoHoldsLever([{ x: 100, y: 126, w: 32, h: 4, life: 2 }])).toBe(true)
  })

  it('room 4: the entry hint shows only before the first blow after coming in, and the lever outline only for a living Echo that hangs beside the mouth and misses', () => {
    // The room enters at cycle frame 0 and the first blow lands at 42: the entry hint fills the first wind-up.
    expect(CM4_ENTRY_CYCLE_F).toBe(0)
    const state = createClockmakerState(4)
    expect(state.cycleF).toBe(CM4_ENTRY_CYCLE_F)
    // Step through the whole entry and the first beat: the outline shows for the 42 wind-up frames, then the blow lands at 42.
    const shown: number[] = []
    const hidden: number[] = []
    for (let f = 0; f < 80; f++) {
      stepClockmaker(state, [])
      const out = clockmakerOutline(state)
      if (out === null) hidden.push(state.cycleF)
      else {
        expect(out.box, `frame ${f}: at the slit mouth`).toEqual(CM_ROOM4.mark)
        shown.push(state.cycleF)
      }
    }
    expect(shown).toEqual(Array.from({ length: CM_BLOW_AT }, (_, i) => i))
    expect(shown).toHaveLength(CM_BLOW_AT)
    expect(hidden.slice(0, 1)).toEqual([CM_BLOW_AT])
    // The show's own outline still starts on beat 4 (180), as before.
    for (let f = 0; f < 140 && state.cycleF < CM_SHOW_FROM; f++) stepClockmaker(state, [])
    expect(state.cycleF).toBe(CM_SHOW_FROM)
    expect(clockmakerOutline(state)?.box).toEqual(CM_ROOM4.mark)
    // Later cycles do not bring the entry hint back: after the show's outline clears at 420, the next
    // cycle's first wind-up (0..41) stays dark.
    for (let f = 0; f < 260 && state.cycleF < CM_LAUGH_FROM; f++) stepClockmaker(state, [])
    expect(state.cycleF).toBe(CM_LAUGH_FROM)
    expect(clockmakerOutline(state), 'the show’s outline clears at 420').toBeNull()
    const later: number[] = []
    for (let f = 0; f < 120; f++) {
      stepClockmaker(state, [])
      if (clockmakerOutline(state) !== null) later.push(state.cycleF)
    }
    expect(later, 'the entry hint comes only once, after coming in').toEqual([])
    // A death and a new entry bring the entry hint back before the next first blow.
    respawnClockmaker(state)
    expect(state.cycleF).toBe(CM4_ENTRY_CYCLE_F)
    stepClockmaker(state, [])
    expect(clockmakerOutline(state)?.box).toEqual(CM_ROOM4.mark)
    // The lever outline: a living Echo that hangs still beside the duct mouth (right of the wall face, out of
    // the wind) and misses it.
    const resting = { x: 169, y: 126, w: 10, h: 10, life: 60 }
    const fresh = createClockmakerState(4)
    stepClockmaker(fresh, [])
    expect(clockmakerOutline(fresh)?.box, 'no Echo: the slit mouth').toEqual(CM_ROOM4.mark)
    stepClockmaker(fresh, [resting])
    expect(fresh.echoMiss).toBe(true)
    expect(clockmakerOutline(fresh)?.box, 'the Echo misses: the mouth stays outlined').toEqual(CM_ROOM4.mark)
    // Not while the wind carries it in: moving this step (prevX differs) or its own momentum (vx) — no miss.
    const movingIn = { x: 169, y: 126, w: 10, h: 10, life: 60, prevX: 171.25 }
    stepClockmaker(fresh, [movingIn])
    expect(fresh.echoMiss).toBe(false)
    expect(fresh.leverHeld).toBe(false)
    const flying = { x: 169, y: 126, w: 10, h: 10, life: 60, vx: 2.25 }
    stepClockmaker(fresh, [flying])
    expect(fresh.echoMiss).toBe(false)
    // Not in its last frame: life 1 is gone after the step's ageing, like the lever's own expiry.
    stepClockmaker(fresh, [{ ...resting, life: 1 }])
    expect(fresh.echoMiss).toBe(false)
    // On the lever, the Echo holds it and is not a miss; the outline stays the mouth.
    const onLever = { x: CM4_LEVER.x + 2, y: CM4_LEVER.y + 1, w: 10, h: 10, life: 60 }
    stepClockmaker(fresh, [onLever])
    expect(fresh.leverHeld).toBe(true)
    expect(fresh.echoMiss).toBe(false)
    expect(clockmakerOutline(fresh)?.box).toEqual(CM_ROOM4.mark)
    // Far away (inside the duct left of the lever, or up on the ledge) is not beside the mouth.
    const elsewhere = { x: 40, y: 126, w: 10, h: 10, life: 60 }
    stepClockmaker(fresh, [elsewhere])
    expect(fresh.echoMiss).toBe(false)
    // Neither the entry hint nor the lever outline enters the boss's search key.
    const base = createClockmakerState(4)
    stepClockmaker(base, [])
    const withHint = createClockmakerField(4, { state: base })
    const noHint = createClockmakerField(4, { state: { ...base, entryHint: false, echoMiss: false } })
    expect(noHint.key?.()).toBe(withHint.key?.())
    const withMiss = createClockmakerField(4, { state: { ...base, echoMiss: true } })
    expect(withMiss.key?.()).toBe(withHint.key?.())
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
      // Room 4: waits at the wall under the slit, watches the beat 4 show in cycle 2, acts 0.6 s late.
      {
        const sim = startClockmakerRoom(4, grown)
        const r = playClockmaker(sim, room4Plan({ actAt: 216, actCycle: 1 }), { cap: 2600 })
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
    // The watch-once sum measured 47.8 s (the ways between the rooms are not modelled yet; with them
    // the joined watch run is 70.5 s); the concept's goal is 60 to 90 s including those ways.
    expect(sumBig / 60).toBeGreaterThanOrEqual(45)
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
    for (const w of clockmakerBlowWindows(4)) check(4, `blow beat ${w.beat}`, w.landF, w.beat)
    // Room 3: the bob's touch and throw windows, and the two floor sweeps.
    for (const [a] of CM3_TOUCH_WINDOWS) check(3, `bob touch at ${a}`, a, a < 60 ? 1 : 2)
    for (const [a] of CM3_THROW_WINDOWS) check(3, `bob throw at ${a}`, a, a < 60 ? 1 : a < 120 ? 2 : 3)
    for (const [a] of CM3_SWEEP_WINDOWS) check(3, `sweep at ${a}`, a, a === 322 ? 6 : 3)
    for (const r of rows) console.log('CLOCKMAKER warning', r)
  })
})

describe('a ghost cannot be placed inside a boss room solid (the duct fillers, the shutter), the same rule as for tiles', () => {
  it('the slit is the only open place at the wall: frames outside the slit and the shutter refuse the ghost', () => {
    // Jump at the wall: the echo box (player x - 10, feet, 32 x 4) is in the slit only when its feet
    // are 124..133. Above it overlaps the top filler (y 112..124); below it the wall tiles.
    for (const grown of [false, true]) {
      const accepted: number[] = []
      for (let j = 0; j < 60; j++) {
        const sim = startClockmakerRoom(4, grown, 180)
        for (let f = 0; f < 400; f++) {
          const p = sim.player
          if (p.grounded && p.x <= CM4_SLIT.x + CM4_SLIT.w + 0.01 && sim.lampGhost === 'carried' && Math.abs(p.y + p.h - CM_FLOOR_Y) < 0.01) break
          stepSim(sim, key(sim.lampGhost === 'carried' ? -1 : 1))
        }
        for (let f = 0; f <= j; f++) stepSim(sim, key(-1, f < 45, f === 0, false, f === j))
        if (sim.field.echoes.length > 0) accepted.push(j)
      }
      console.log(`CLOCKMAKER room 4 boss solids (${grown ? 'big' : 'small'}): the slit accepts the ghost at jump frames ${accepted[0]}..${accepted[accepted.length - 1]} (${accepted.length} frames)`)
      expect(accepted[0], 'frames before the mouth reach refuse the ghost (top filler / wall)').toBe(12)
      expect(accepted[accepted.length - 1], 'frames after the mouth reach refuse the ghost').toBe(36)
      for (let j = 0; j < 60; j++) {
        const inMouth = accepted.includes(j)
        if (inMouth) expect(j, 'accepted within 16 px of the slit, up to 24 px in front').toBeGreaterThanOrEqual(12)
        else expect(j < 12 || j > 36, `frame ${j}: refused outside the mouth`).toBe(true)
      }
    }
    // Standing right in front of the closed shutter (x 372): the echo box (362..394) overlaps the
    // shutter (384..400) and is refused; the charge is kept.
    for (const grown of [false, true]) {
      const sim = startClockmakerRoom(4, grown, 180)
      sim.lampGhosts[0] = 'carried'
      sim.lampGhost = 'carried'
      sim.echoesLeft = 1
      sim.player.x = CM4_SHUTTER.x - 12
      sim.player.y = CM_FLOOR_Y - sim.player.h
      sim.player.vx = 0
      sim.player.vy = 0
      sim.player.grounded = true
      stepSim(sim, key(0, true, true))
      stepSim(sim, key(0, true))
      stepSim(sim, key(0, true, false, false, true))
      expect(sim.field.echoes.length, `${grown ? 'big' : 'small'}: no ghost inside the shutter`).toBe(0)
      expect(sim.field.airCharges, `${grown ? 'big' : 'small'}: the charge is kept`).toBe(1)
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
