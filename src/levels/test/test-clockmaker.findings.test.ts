// Codex review findings rebuilt as scripted runs: each shows the fault before its fix (red) and the
// fix after (green). Frames are zero-based.

import { describe, expect, it } from 'vitest'
import { stepSim, type SimInput } from '../../game/sim.ts'
import { placeEcho } from '../../echo/echo.ts'
import { clockmakerField, key, playClockmaker, room3Plan, startClockmakerRoom } from './test-clockmaker-player.ts'

function run(room: 1 | 2 | 3 | 4, grown: boolean, frames: number, input: (_sim: ReturnType<typeof startClockmakerRoom>, f: number) => SimInput): { won: boolean; at: number; sim: ReturnType<typeof startClockmakerRoom> } {
  const sim = startClockmakerRoom(room, grown)
  for (let f = 0; f < frames && !sim.goalReached; f++) stepSim(sim, input(sim, f))
  return { won: sim.goalReached || clockmakerField(sim).state.roomWon, at: clockmakerField(sim).state.wonF, sim }
}

describe('Codex findings 1-4 rebuilt as scripted runs', () => {
  it('finding 1, room 1: the ghostless route over the barrier top to the key', () => {
    const route = (_sim: ReturnType<typeof startClockmakerRoom>, f: number): SimInput => {
      const press = f === 80 || f === 169 || f === 250 || f === 290
      const hold = (f >= 80 && f < 92) || (f >= 169 && f < 181) || (f >= 250 && f < 262) || (f >= 290 && f < 302)
      if (f >= 290) return key(-1, hold, press, true)
      if (f >= 240) return key(1, hold, press, true)
      if (f >= 98) return key(0, hold, press, true)
      return key(1, hold, press, true)
    }
    for (const grown of [false, true]) {
      const r = run(1, grown, 420, route)
      console.log(`FINDING 1 room 1 (${grown ? 'grown' : 'small'}): ghostless route ${r.won ? 'WINS' : 'blocked'} at ${r.at} (x ${r.sim.player.x.toFixed(1)})`)
      expect(r.won, `finding 1 reproduced (${grown ? 'grown' : 'small'}): the ghostless route must not win`).toBe(false)
    }
  })

  it('finding 2, room 2: the coyote sprint-jump onto the key', () => {
    const route = (_sim: ReturnType<typeof startClockmakerRoom>, f: number): SimInput => {
      const press = f === 45 || f === 105 || f === 165 || f === 260
      const hold = (f >= 45 && f < 57) || (f >= 105 && f < 117) || (f >= 165 && f < 177) || (f >= 260 && f < 272)
      if (f >= 208) return key(1, hold, press, true)
      return key(0, hold, press, false)
    }
    for (const grown of [false, true]) {
      const r = run(2, grown, 380, route)
      console.log(`FINDING 2 room 2 (${grown ? 'grown' : 'small'}): coyote route ${r.won ? 'WINS' : 'blocked'} at ${r.at} (x ${r.sim.player.x.toFixed(1)})`)
      expect(r.won, `finding 2 reproduced (${grown ? 'grown' : 'small'}): the coyote jump must not win`).toBe(false)
    }
  })

  it('finding 3, room 3: a warp 36 f late (fired at 411) must still stomp by 419', () => {
    for (const grown of [false, true]) {
      const sim = startClockmakerRoom(3, grown)
      const fld = clockmakerField(sim)
      let warpedAt = -1
      let setAt = -1
      let prevSide = false
      const r = playClockmaker(sim, room3Plan({ placeAt: 242, warpDelay: 36 }), { cap: 1600, watch: (s) => {
        const e = s.field.echoes[0]
        if (e !== undefined && e.pendulumSide === undefined && e.x > 300 && setAt < 0) setAt = fld.state.cycleF
        if (e !== undefined && e.pendulumSide !== undefined) prevSide = true
        if (warpedAt < 0 && s.warpFired && !s.warpRefused && s.field.echoes.length === 0) warpedAt = fld.state.cycleF
        void prevSide
      } })
      console.log(`FINDING 3 room 3 (${grown ? 'grown' : 'small'}): set-down cycle ${setAt}, warp cycle ${warpedAt}, won ${r.won} at cycle ${r.wonAt}`)
      expect([r.won, r.deaths], `finding 3 fixed (${grown ? 'grown' : 'small'}): a warp 36 f late stomps by 419`).toEqual([true, 0])
      expect(r.wonAt, 'the stomp is by 419').toBeLessThanOrEqual(419)
    }
  })

  it('second way (the 5-3 rule: the bob takes a ghost anywhere it touches it): a ghost left at the left turning arc (x=120) is carried to the same right drop', () => {
    for (const grown of [false, true]) {
      const sim = startClockmakerRoom(3, grown)
      const fld = clockmakerField(sim)
      const p = sim.player
      p.x = 130
      p.y = 12 * 16 - p.h
      p.vx = 0
      p.vy = 0
      p.grounded = true
      let placed = false
      let jumpF = -1
      let setAt = -1
      let mode: 'wait' | 'hold' = 'wait'
      let holdF = 0
      for (let f = 0; f < 520 && !sim.goalReached; f++) {
        const cf = fld.state.cycleF
        let inp = key(0)
        const sweepComing = (cf >= 156 && cf <= 161) || (cf >= 316 && cf <= 321)
        if (mode === 'wait') {
          if (sweepComing && p.grounded && jumpF < 0) {
            jumpF = f
            inp = key(0, true, true)
          } else if (jumpF >= 0 && !p.grounded) {
            inp = key(0, f - jumpF < 14)
          } else {
            jumpF = -1
            if (!placed && f === 250) {
              placed = placeEcho(sim.field, { x: 130, y: 118.6, w: 12, h: 14 }, sim.map)
            }
            const e = sim.field.echoes[0]
            if (placed && e !== undefined && e.pendulumSide === undefined && e.x > 300) {
              if (setAt < 0) setAt = cf
              mode = 'hold'
              holdF = 1
              inp = key(0, false, false, false, false, 1)
            }
          }
        } else {
          holdF += 1
          inp = key(0, false, false, false, false, holdF)
        }
        stepSim(sim, inp)
      }
      console.log(`FINDING 4 room 3 (${grown ? 'grown' : 'small'}): ghost at x=120 -> set-down cycle ${setAt}, won ${sim.goalReached} at ${fld.state.wonF}`)
      expect(sim.goalReached, `the left-arc ghost is taken and wins (${grown ? 'grown' : 'small'})`).toBe(true)
    }
  })
})
