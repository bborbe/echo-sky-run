// The shutter's solid reaches far above anything reachable in room 4, and the found over-the-top way
// is closed (red first: the two key sequences win on the old top, not on the new one). The same gap
// is measured read-only in rooms 1 to 3. Run:
//   npx vitest run --project fast src/levels/test/test-clockmaker-duct-shutter.test.ts

import { describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { NO_ASSISTS } from '../../game/assists.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { createClockmakerField, type ClockmakerField } from '../../boss/clockmaker-field.ts'
import { CM4_LEDGE, CM4_SHUTTER, CM_ROOM1, CM_ROOM2, CM_ROOM3, CM_ROOM4, type ClockmakerRoomId } from '../../boss/clockmaker.ts'
import { TILE } from '../../physics/constants.ts'
import { huntClockmaker } from '../../toolkit/clockmaker-search.ts'
import { clockmakerField, clockmakerRules, key, startClockmakerRoom } from './test-clockmaker-player.ts'
import { CLOCKMAKER_ROOMS } from './test-clockmaker.level.ts'

/** The highest feet reachable in a room with one ghost: jump from the highest solid ground (the
 * floor at 192), place the ghost at the jump's apex, land on it, jump again. Sweeps the placement
 * frame. The air charge does not refill on a ghost and the lamp sits on the floor, so a ghost placed
 * from the ground is the highest one; a lamp refill needs solid ground (the floor) again. */
function highestFeet(room: ClockmakerRoomId, grown: boolean): { feet: number; frame: number; sprint: boolean } {
  let best = { feet: 999, frame: -1, sprint: false }
  for (const sprint of [false, true]) {
    for (let j = 0; j < 45; j++) {
      const sim = startClockmakerRoom(room, grown, 180)
      sim.lampGhosts[0] = 'carried'
      sim.lampGhost = 'carried'
      sim.echoesLeft = 1
      const p = sim.player
      const startX = room === 4 ? 272 : room === 3 ? 230 : room === 2 ? 100 : 200 // room 4: the flag, clear of the lamp (288..304)
      const surface = room === 4 ? CM4_LEDGE.y : 192
      p.x = startX
      p.y = surface - p.h
      p.vx = 0
      p.vy = 0
      p.grounded = true
      p.meter = 112
      let placed = false
      let jumpedFromGhost = false
      let minFeet = 999
      for (let f = 0; f < 200; f++) {
        let inp: SimInput
        if (!placed) inp = key(0, f < 40, f === 0, sprint, f === j)
        else if (!jumpedFromGhost) inp = key(0, false, false, sprint)
        else inp = key(0, true, false, sprint)
        stepSim(sim, inp)
        if (!placed && sim.field.echoes.length > 0) placed = true
        minFeet = Math.min(minFeet, sim.player.y + sim.player.h)
        if (placed && !jumpedFromGhost && sim.player.grounded && Math.abs(sim.player.y + sim.player.h - sim.field.echoes[0]!.y) < 0.01) {
          stepSim(sim, key(0, true, true, sprint))
          jumpedFromGhost = true
          minFeet = Math.min(minFeet, sim.player.y + sim.player.h)
        }
        if (jumpedFromGhost && sim.player.grounded && f > 80) break
      }
      if (placed && minFeet < best.feet) best = { feet: minFeet, frame: j, sprint }
    }
  }
  return best
}

/** A field of room 4 whose shutter solid has the old top (-32), for the red-first check. */
function withOldShutter(base: ClockmakerField): ClockmakerField {
  const old = { x: CM4_SHUTTER.x, y: -32, w: CM4_SHUTTER.w, h: 224 }
  const fld: ClockmakerField = {
    ...base,
    state: base.state,
    get view() {
      return base.view
    },
    barrier: () => (base.barrier() === null ? null : old),
    startAtPhase: (c: number) => base.startAtPhase(c),
    step: (e, p) => base.step(e, p),
    hits: (a, b, c, d, e, f) => base.hits(a, b, c, d, e, f),
    strike: (a, b, c, d, e, f, g) => base.strike(a, b, c, d, e, f, g),
    respawn: () => base.respawn(),
    defeated: () => base.defeated(),
    key: () => base.key?.() ?? '',
    status: () => base.status(),
    solidsFor: (pl, out) => {
      const baseSolids = base.solidsFor
      if (baseSolids !== undefined) baseSolids.call(base, pl, out)
      for (let i = out.length - 1; i >= 0; i--) {
        if (out[i]!.x === CM4_SHUTTER.x && out[i]!.w === CM4_SHUTTER.w && out[i]!.h === CM4_SHUTTER.h) {
          out.splice(i, 1)
          out.push(old)
        }
      }
    },
    copy: () => withOldShutter(base.copy?.() as ClockmakerField),
  }
  return fld
}

function oldShutterStart(grown: boolean): SimState {
  const sim = createSim(parseLevel(CLOCKMAKER_ROOMS[4].rows), NO_ASSISTS, { ...clockmakerRules(4), boss: withOldShutter(createClockmakerField(4)) })
  // The old-top hunt starts at the old flag cell (col 17): the lamp (col 15) is the same, so the two
  // found sequences of the old layout replay unchanged.
  sim.player.x = 17 * TILE
  sim.player.y = 3 * TILE
  if (grown) {
    const p = sim.player
    p.h = 26
    p.y = 3 * TILE + 14 - 26
    sim.power = 'super'
  }
  sim.player.meter = 112
  return sim
}

describe('room 4: the shutter solid reaches far above anything reachable; the over-the-top way is closed', () => {
  it('measures the highest feet anyone can reach with a ghost and puts the shutter top at least 64 px above it', () => {
    const measured: string[] = []
    for (const grown of [false, true]) {
      const m = highestFeet(4, grown)
      measured.push(`${grown ? 'big' : 'small'} feet ${m.feet.toFixed(1)} (${m.sprint ? 'sprint' : 'normal'} jump, placement frame ${m.frame})`)
      expect(CM4_SHUTTER.y, `shutter top ${CM4_SHUTTER.y} at least 64 px above the highest feet ${m.feet.toFixed(1)}`).toBeLessThanOrEqual(m.feet - 64)
      expect(CM_ROOM4.barrier, 'the spec barrier is the shutter box').toEqual(CM4_SHUTTER)
    }
    console.log(`SHUTTER room 4 highest feet with a ghost: ${measured.join('; ')}; shutter top ${CM4_SHUTTER.y}, visible 0..192`)
  })

  it('no frame of the opening, closing or the beat 4 tap leaves a gap at the top for one without the lever held', () => {
    // The shutter solid is all or nothing: while the lever is held it is not solid at all; otherwise
    // the full box from its top (-192) down to the floor. Checked over two cycles, with the ghost
    // placed at the slit, the lever held then let go (the ghost fades), and the beat 4 tap frames.
    const sim = startClockmakerRoom(4, false, 180)
    const fld = clockmakerField(sim)
    for (let f = 0; f < 400; f++) {
      const p = sim.player
      if (p.grounded && p.x <= 144.01 && sim.lampGhost === 'carried' && Math.abs(p.y + p.h - 192) < 0.01) break
      stepSim(sim, key(sim.lampGhost === 'carried' ? -1 : 1))
    }
    // Jump at the wall holding the jump key (he bounces off the ghost he just left) and place at 23.
    for (let f = 0; f <= 44; f++) stepSim(sim, key(-1, f < 45, f === 0, false, f === 23))
    const out: { x: number; y: number; w: number; h: number }[] = []
    let heldFrames = 0
    if (sim.field.echoes.length === 0) throw new Error(`no ghost placed at the slit: x ${sim.player.x} feet ${sim.player.y + sim.player.h} lamp ${sim.lampGhost}`)
    let closedFrames = 0
    let tapFrames = 0
    for (let f = 0; f < 1200; f++) {
      stepSim(sim, key(0))
      const v = fld.view
      if (v.leverClick) tapFrames += 1
      out.length = 0
      sim.boss?.solidsFor?.(sim.player, out)
      const shutters = out.filter((b) => b.x === CM4_SHUTTER.x && b.w === CM4_SHUTTER.w)
      if (v.leverHeld) {
        heldFrames += 1
        expect(shutters.length, `f ${f}: held, no shutter solid (no partly open shutter to slip through)`).toBe(0)
        expect(fld.barrier(), `f ${f}: held, barrier open`).toBeNull()
      } else {
        closedFrames += 1
        expect(shutters.length, `f ${f}: closed, the shutter is solid`).toBe(1)
        expect(shutters[0]!.y, `f ${f}: the shutter top is the full height (no gap at the top)`).toBe(CM4_SHUTTER.y)
        expect(shutters[0]!.h).toBe(CM4_SHUTTER.h)
        expect(fld.barrier(), `f ${f}: closed, barrier is the shutter`).toEqual(CM4_SHUTTER)
      }
    }
    // The beat 4 tap: a fresh room at phase 180, no ghost; the tap frames 188..195 leave the shutter
    // closed and the lever not held (drawing only).
    const tapSim = startClockmakerRoom(4, false, 180)
    const tapFld = clockmakerField(tapSim)
    for (let f = 0; f < 30; f++) {
      stepSim(tapSim, key(0))
      const v = tapFld.view
      if (v.leverClick) {
        tapFrames += 1
        expect(v.leverHeld, 'the tap does not hold the lever').toBe(false)
        expect(tapFld.barrier(), 'the tap leaves the shutter shut').toEqual(CM4_SHUTTER)
        out.length = 0
        tapSim.boss?.solidsFor?.(tapSim.player, out)
        const sh = out.filter((b) => b.x === CM4_SHUTTER.x && b.w === CM4_SHUTTER.w)
        expect(sh.length, 'the tap leaves the full shutter solid').toBe(1)
        expect(sh[0]!.y, 'the tap leaves no gap at the top').toBe(CM4_SHUTTER.y)
      }
    }
    console.log(`SHUTTER frames checked: ${heldFrames} held (shutter absent), ${closedFrames} closed (full box top ${CM4_SHUTTER.y}), ${tapFrames} tap frames`)
    expect(heldFrames, 'the lever was held for a while').toBeGreaterThan(100)
    expect(closedFrames, 'the shutter was shut for a while').toBeGreaterThan(100)
    expect(tapFrames, 'the beat 4 tap was seen').toBeGreaterThan(0)
  })

  it('red first: the two found key sequences (small 272 f, big 280 f) win on the old top (-32) and do not on the new one (-192)', () => {
    for (const [grown, seed] of [[false, 7], [true, 15]] as const) {
      const h = huntClockmaker({ room: 4, grown, steps: 20000, maxFrames: 960, seed, echoes: 3, noEcho: false, start: oldShutterStart(grown) })
      expect(h.found, `the old-top wrong way is found again (${grown ? 'big' : 'small'}, seed ${seed})`).toBe(true)
      const path = h.path!
      const oldSim = oldShutterStart(grown)
      for (const inp of path) stepSim(oldSim, inp)
      const newSim = startClockmakerRoom(4, grown)
      for (const inp of path) stepSim(newSim, inp)
      console.log(`SHUTTER red-first ${grown ? 'big' : 'small'}: old-top path ${path.length} frames: old top won ${oldSim.goalReached} (cycle ${clockmakerField(oldSim).state.wonF}), new top won ${newSim.goalReached}, deaths ${newSim.deaths}`)
      expect(oldSim.goalReached, `the old-top sequence wins on the old top (${grown ? 'big' : 'small'})`).toBe(true)
      expect(newSim.goalReached, `the old-top sequence does not win on the new top (${grown ? 'big' : 'small'})`).toBe(false)
    }
  })

  it('rooms 1 to 3 (read only): the highest feet reachable with a ghost against the barrier top', () => {
    for (const room of [1, 2, 3] as const) {
      const spec = room === 1 ? CM_ROOM1 : room === 2 ? CM_ROOM2 : CM_ROOM3
      for (const grown of [false, true]) {
        const m = highestFeet(room, grown)
        const gap = m.feet - spec.barrier.y
        console.log(`SHUTTER room ${room} ${grown ? 'big' : 'small'}: highest feet with a ghost ${m.feet.toFixed(1)} (${m.sprint ? 'sprint' : 'normal'}, frame ${m.frame}); barrier top y ${spec.barrier.y}; feet stay ${gap.toFixed(1)} px BELOW the top (not reachable)`)
        expect(m.feet, `room ${room} ${grown ? 'big' : 'small'}: the barrier top stays above the highest feet`).toBeGreaterThan(spec.barrier.y)
      }
    }
  })
})
