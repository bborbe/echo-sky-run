import { describe, expect, it } from 'vitest'
import { SoundWatcher } from '../audio/events.ts'
import type { SoundEvent } from '../audio/recipes.ts'
import { stepSim, type SimInput } from '../game/sim.ts'
import { OX_LOOK_F, type OxView } from './ox.ts'
import { IDLE, oxField, oxSim, playOx } from './ox-player.ts'

interface Heard { readonly event: SoundEvent; readonly frame: number; readonly was: OxView; readonly now: OxView }

/** A run heard as the shell hears it, each event with his view before and after its step. */
function hear(inputs: readonly SimInput[], options: Parameters<typeof oxSim>[0]): { heard: Heard[]; steps: { was: OxView; now: OxView }[]; sim: ReturnType<typeof oxSim> } {
  const sim = oxSim(options)
  const ears = new SoundWatcher()
  const heard: Heard[] = []
  const steps: { was: OxView; now: OxView }[] = []
  for (const input of inputs) {
    const was = oxField(sim).status().ox!
    ears.before(sim, input)
    stepSim(sim, input)
    const now = oxField(sim).status().ox!
    const events = ears.after(sim, input)
    expect(new Set(events).size, `frame ${sim.frames}`).toBe(events.length)
    for (const event of events) heard.push({ event, frame: sim.frames, was, now })
    steps.push({ was, now })
  }
  return { heard, steps, sim }
}

const START = { x: 150 } as const
const record: SimInput[] = []
const played = playOx({ ...START, fight: true, limit: 12000, record })
const { heard, steps } = hear(record, START)
const of = (event: SoundEvent): Heard[] => heard.filter((h) => h.event === event)

describe('the sounds of the ox’s whole fight', () => {
  it('is won by the scripted player, and plays none of the Baron’s', () => {
    expect(played.won).toBe(true)
    expect(heard.filter((h) => /^(fists|baron)-/.test(h.event))).toEqual([])
  })

  it('growls once at each stare and hauls once at its end, in round 3 only', () => {
    const stares = steps.filter((s) => s.now.looking && !s.was.looking)
    const hauls = steps.filter((s) => s.now.pull === 0)
    expect(hauls.length).toBeGreaterThan(0)
    expect(of('ox-stare')).toHaveLength(stares.length)
    expect(of('ox-haul')).toHaveLength(hauls.length)
    for (const h of of('ox-haul')) {
      expect(h.now.round).toBe(3)
      const stare = of('ox-stare').filter((s) => s.frame < h.frame).at(-1)!
      expect(h.frame - stare.frame).toBe(OX_LOOK_F - 1)
    }
  })

  it('creaks as the clock’s lever leaves and clunks as it arrives, never under the stare or the haul', () => {
    expect(of('ox-creak').length).toBeGreaterThan(5)
    for (const h of of('ox-creak')) expect([h.now.frames % 150, h.now.looking, h.now.pull]).toEqual([60, false, -1])
    for (const h of of('ox-clunk')) expect([h.now.frames % 150, h.now.looking, h.now.pull]).toEqual([120, false, -1])
  })

  it('is struck six times, one sound each', () => {
    expect(of('ox-hit')).toHaveLength(6)
    for (const h of of('ox-hit')) expect(h.now.hitAge).toBe(0)
    expect(of('ox-clang')).toHaveLength(oxField(played.sim).state.clangs)
  })
})

describe('a box struck and landed on again', () => {
  it('moos for the hit, and only knocks for the landing on the box that is dark now', () => {
    // Dropped on the left box while its lid still coasts open; he bounces and comes down on it again.
    const sim = oxSim({})
    const ears = new SoundWatcher()
    const events: SoundEvent[] = []
    sim.player.x = 82
    sim.player.y = 20
    for (let f = 0; f < 40 && oxField(sim).state.clangs === 0; f++) {
      ears.before(sim, IDLE)
      stepSim(sim, IDLE)
      events.push(...ears.after(sim, IDLE))
    }
    expect(oxField(sim).state.clangs).toBe(1)
    expect(events.filter((e) => /^(ox-hit|ox-clang|fists-.*|baron-.*)$/.test(e))).toEqual(['ox-hit', 'ox-clang'])
  })
})
