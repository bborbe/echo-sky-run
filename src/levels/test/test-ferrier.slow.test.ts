import { describe, expect, it } from 'vitest'
import type { FerryField } from '../../boss/ferry-field.ts'
import { stepSim } from '../../game/sim.ts'
import { carefulPlayer, cross, crossings, ferrierSim, IDLE, takeOffs, type EchoKind } from './test-ferrier.runs.ts'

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
