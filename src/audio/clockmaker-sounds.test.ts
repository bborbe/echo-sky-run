// Room 4's sounds (version A): the higher tick at 0, 60 and 120, the deep boom at 42, 102 and 162,
// and the wind heard alone through the calm at 180. The standing clock at 240 raises nothing.
import { describe, expect, it } from 'vitest'
import { stepSim, type SimInput } from '../game/sim.ts'
import { SoundWatcher } from './events.ts'
import type { SoundEvent } from './recipes.ts'
import { joinedField, startJoinedRoom } from '../levels/test/test-5-B-player.ts'
import { key } from '../levels/test/test-clockmaker-player.ts'
import { CM4_LEVER } from '../boss/clockmaker.ts'

const IDLE = key(0)

function play(sim: ReturnType<typeof startJoinedRoom>, frames: number, input: (f: number) => SimInput = () => IDLE): SoundEvent[][] {
  const watcher = new SoundWatcher()
  const heard: SoundEvent[][] = []
  for (let f = 0; f < frames; f++) {
    const i = input(f)
    watcher.before(sim, i)
    stepSim(sim, i)
    heard.push([...watcher.after(sim, i)])
  }
  return heard
}

describe('the Clockmaker room 4 sounds', () => {
  it('ticks at 0, 60 and 120, booms at 42, 102 and 162, and winds at 180, in that order', () => {
    const sim = startJoinedRoom(4, false)
    const heard = play(sim, 220)
    const all = heard.flat()
    expect(all).toEqual([
      'clockmaker-tick',
      'clockmaker-blow',
      'clockmaker-tick',
      'clockmaker-blow',
      'clockmaker-tick',
      'clockmaker-blow',
      'clockmaker-wind',
    ])
    // The sounds are on the clock's own frames.
    const at = (e: SoundEvent): number[] => heard.map((h, f) => (h.includes(e) ? f : -1)).filter((f) => f >= 0)
    expect(at('clockmaker-blow')).toHaveLength(3)
    expect(at('clockmaker-tick')).toHaveLength(3)
    expect(at('clockmaker-wind')).toHaveLength(1)
  })

  it('raises no boom or tick while the ghost holds the lever (the clock stands at 240)', () => {
    const sim = startJoinedRoom(4, false)
    const field = joinedField(sim)
    // Start the room and let it reach the wind-up, then put a ghost on the lever.
    play(sim, 2)
    const origin = field.originOf(4)
    sim.field.echoes.push({ x: origin + CM4_LEVER.x + 2, y: CM4_LEVER.y + 1, prevX: origin + CM4_LEVER.x + 2, prevY: CM4_LEVER.y + 1, w: 32, h: 4, life: 200 })
    const heard = play(sim, 120)
    expect(field.stateOf(4)!.cycleF, 'the clock stands at 240').toBe(240)
    expect(heard.flat().filter((e) => e.startsWith('clockmaker-'))).toEqual([])
  })

  it('room 1 raises none of the room 4 sounds', () => {
    const sim = startJoinedRoom(1, false)
    const heard = play(sim, 220)
    expect(heard.flat().filter((e) => e.startsWith('clockmaker-'))).toEqual([])
  })
})
