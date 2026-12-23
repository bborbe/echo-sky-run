import { describe, expect, it } from 'vitest'
import type { FerryField } from '../../boss/ferry-field.ts'
import { FERRY_BARREL_WARN_F, FERRY_CRATE_WARN_F, ferryAttack } from '../../boss/ferry.ts'
import { stepSim, type SimState } from '../../game/sim.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import { arriveAt, carefulFrom, carefulPlayer, cross, crossings, ferrierSim, IDLE, takeOffs, type Crossing, type EchoKind } from './test-ferrier.runs.ts'

// The whole sweeps of the Ferrier's two crossings, on the room's own map.

/** How many of a sweep's crossings come to stand on her deck. */
function arrivals(round: 1 | 2, echo: EchoKind, longEcho = false): { tries: number; ok: number } {
  let tries = 0
  let ok = 0
  for (const p of crossings(round, echo, longEcho)) {
    tries += 1
    if (cross(p, longEcho ? 600 : 480) !== null) ok += 1
  }
  return { tries, ok }
}

describe('round 3, the chase', () => {
  it('is never won without an Echo or with a standing one, also with a full meter, Super and the long Echo', () => {
    expect(arrivals(2, 'none')).toEqual({ tries: 54, ok: 0 })
    expect(arrivals(2, 'standing')).toEqual({ tries: 12852, ok: 0 })
    expect(arrivals(2, 'standing', true)).toEqual({ tries: 12852, ok: 0 })
  })

  it('is as good as never won with a slow Echo', () => {
    for (const long of [false, true]) expect(arrivals(2, 'slow', long).ok).toBeLessThanOrEqual(6)
  })

  it.each([
    ['small, from the flag', { sprint: true, tall: false }, 22],
    ['Super, from the flag', { sprint: true, tall: true }, 22],
    ['small, from five tiles', { sprint: true, tall: false, runUp: 5 }, 18],
    ['Super, from five tiles', { sprint: true, tall: true, runUp: 5 }, 18],
    ['small, run key only for the Echo', { sprint: false, tall: false }, 18],
    ['Super, run key only for the Echo', { sprint: false, tall: true }, 18],
  ] as const)('works for a fast Echo within 180 frames: %s', (_name, base, least) => {
    const good = takeOffs({ round: 2, echo: 'fast', ...base }).filter((t) => t.windowF >= 8)
    expect(good.length).toBeGreaterThanOrEqual(least)
  })
})

describe('round 3, from every arrival a fast Echo can give', () => {
  const HOPS = [0, 2, 6, 14, 24, 36, 48, 60, 72, 84, 96, 108, 120, 135, 150, 170, 190] as const
  function* arrivals(): Generator<Crossing> {
    for (const tall of [false, true]) for (const late of [0, 4, 8]) for (const hold of [8, 16, 40]) for (const echoAt of [8, 14, 20, 26, 32, 38, 44]) for (const hopAt of HOPS) for (const steer of [false, true]) {
      yield { round: 2, echo: 'fast', sprint: true, full: false, tall, late, hold, echoAt, hopAt, steer }
    }
  }
  /** What a player who does nothing after arriving gets. */
  function idle(sim: SimState): { won: boolean; died: boolean; fair: boolean } {
    let warnStart = -1
    let warnKind: string | null = null
    let hurtWarn = -1
    let hurtKind: string | null = null
    for (let f = 0; f < 420; f++) {
      const before = (sim.boss as FerryField).state.damageTaken
      stepSim(sim, IDLE)
      const s = (sim.boss as FerryField).state
      if (s.attackF === 0) {
        warnStart = sim.frames
        warnKind = ferryAttack(s)
      }
      if (s.damageTaken > before && hurtWarn < 0) {
        hurtWarn = warnStart < 0 ? -1 : sim.frames - warnStart
        hurtKind = warnKind
      }
      if (sim.deaths > 0) break
      if (s.hitsLanded > 2) break
    }
    const s = (sim.boss as FerryField).state
    const need = hurtKind === 'barrel' ? FERRY_BARREL_WARN_F : FERRY_CRATE_WARN_F
    return { won: s.hitsLanded > 2, died: sim.deaths > 0, fair: hurtWarn >= need && sim.lastDeath === 'hazard' }
  }

  it('one who does nothing is hit fairly after the full warning or safe, never wins; a careful player survives and wins', () => {
    let n = 0
    let safe = 0
    let died = 0
    for (const p of arrivals()) {
      const a = arriveAt(p)
      if (a === null) continue
      n += 1
      const name = `${JSON.stringify(p)} at frame ${a.frame}`
      const rest = idle(cloneSim(a.sim))
      expect(rest.won, `idle win ${name}`).toBe(false)
      if (rest.died) {
        died += 1
        expect(rest.fair, `unfair ${name}`).toBe(true)
      } else safe += 1
      const sim = a.sim
      const play = carefulFrom(sim)
      for (let f = 0; f < 1500 && !sim.goalReached && sim.deaths === 0; f++) stepSim(sim, play())
      expect([sim.goalReached, sim.deaths], `careful ${name}`).toEqual([true, 0])
    }
    expect(n).toBeGreaterThan(1000)
    expect(safe).toBeGreaterThan(100)
    expect(died).toBeGreaterThan(100)
  })
})

describe('round 2, the glide', () => {
  it('is as good as never won with a standing Echo, and never without one', () => {
    expect(arrivals(1, 'none')).toEqual({ tries: 54, ok: 0 })
    expect(arrivals(1, 'standing').ok).toBeLessThanOrEqual(3)
  })

  it('is seldom won with a fast Echo: it meets the shut load', () => {
    const { tries, ok } = arrivals(1, 'fast')
    expect(ok / tries).toBeLessThan(0.06)
  })

  it.each([false, true])('works for a slow Echo within 180 frames (Super: %s)', (tall) => {
    const good = takeOffs({ round: 1, echo: 'slow', sprint: false, tall })
    expect(good.filter((t) => t.windowF >= 24).length).toBeGreaterThanOrEqual(20)
  })
})

describe('whatever he does before', () => {
  it('ends in a fight that can still be won: 60 bouts of mashed keys, then the careful player', () => {
    for (let seed = 1; seed <= 60; seed++) {
      let r = seed * 7919
      const rnd = (): number => (r = (r * 1103515245 + 12345) % 2147483648) / 2147483648
      const sim = ferrierSim((seed % 3) as 0 | 1 | 2)
      let [right, sprint, jump] = [true, false, 0]
      for (let f = 0; f < 1500 && !sim.goalReached; f++) {
        if (f % 20 === 0) [right, sprint] = [rnd() < 0.7, rnd() < 0.5]
        const press = jump === 0 && rnd() < 0.08
        if (press) jump = 4 + Math.floor(rnd() * 36)
        stepSim(sim, { ...IDLE, right, left: !right, sprint, jump: jump > 0, jumpPressed: press, echoPressed: rnd() < 0.04 })
        if (jump > 0) jump -= 1
        expect(sim.player.y).toBeGreaterThan(-40)
      }
      const mashed = (sim.boss as FerryField).state.hitsLanded
      const player = carefulPlayer(sim)
      for (let f = 0; f < 5000 && !sim.goalReached; f++) stepSim(sim, player())
      expect(sim.goalReached, `seed ${seed}, ${mashed} hits by mashing`).toBe(true)
    }
  })
})
