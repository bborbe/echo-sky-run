import { describe, expect, it } from 'vitest'
import { SoundWatcher } from '../audio/events.ts'
import { restartOxRoom, skipOxEnding } from '../audio/ox-sounds.ts'
import { OX_EVENTS, RECIPES, type SoundEvent } from '../audio/recipes.ts'
import { soundLength } from '../audio/synth.ts'
import { stepSim, type SimInput } from '../game/sim.ts'
import { OX_LOOK_F, type OxView } from './ox.ts'
import { createOxField } from './ox-field.ts'
import { IDLE, oxField, oxSim, playOx } from './ox-player.ts'
import { OX_ENDING } from './ox-show.ts'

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
  it('is won by the scripted player, and plays none of the Baron’s own sounds but the two reused for the fist', () => {
    expect(played.won).toBe(true)
    // The aimed fist slam reuses two existing recipes (no new ones): the fist winding up
    // (`fists-fist-up`) and the heavy blow (`fists-slam`). Nothing else of the Baron's plays.
    expect(heard.filter((h) => /^(fists|baron)-/.test(h.event) && h.event !== 'fists-slam' && h.event !== 'fists-fist-up')).toEqual([])
  })

  it('raises the wind-up sound once per floor wind-up and the heavy blow once per blow, floor and steam', () => {
    const windups = steps.filter((s) => s.now.slam === 'windup' && s.was.slam !== 'windup')
    const blows = steps.filter((s) => s.now.slam === 'blow' && s.was.slam !== 'blow')
    const steams = steps.filter((s) => s.now.strip === 'blow' && s.was.strip !== 'blow')
    expect(windups.length).toBeGreaterThan(0)
    expect(of('fists-fist-up')).toHaveLength(windups.length)
    for (const h of of('fists-fist-up')) expect(h.now.slam).toBe('windup')
    // The heavy blow sounds once for each floor blow and once for each steam blow — one per blow,
    // never two in the same frame.
    expect(blows.length + steams.length).toBeGreaterThan(0)
    expect(of('fists-slam')).toHaveLength(blows.length + steams.length)
    for (const h of of('fists-slam')) expect(h.now.slam === 'blow' || h.now.strip === 'blow').toBe(true)
    // Round 3's steam wind-up is the stare the fight already plays; its blow is the same heavy blow.
    for (const h of steams) expect(h.now.round).toBe(3)
    for (const h of of('fists-slam').filter((x) => x.now.strip === 'blow')) {
      expect(h.was.strip).toBe('warn')
      expect(h.now.pull).toBe(24)
    }
    for (const h of of('fists-slam').filter((x) => x.now.slam === 'blow')) expect(h.now.slamPlace).toBeGreaterThan(0)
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

describe('rounds 2 and 3, and the ending', () => {
  it('turns the belts round once a round 2, and hears every change of the blades', () => {
    for (const [event, from, to] of [['ox-blade-warn', 'in', 'warning'], ['ox-blade-out', 'warning', 'out'], ['ox-blade-in', 'out', 'in']] as const) {
      const changes = steps.filter((s) => s.was.blade === from && s.now.blade === to)
      expect(changes.length, event).toBeGreaterThan(0)
      expect(of(event), event).toHaveLength(changes.length)
    }
    expect(of('ox-belts')).toHaveLength(1 + played.deaths)
    expect(soundLength(RECIPES['ox-blade-warn']) * 60).toBeLessThanOrEqual(45)
  })

  it('spits and takes hold once, before round 3', () => {
    for (const event of ['ox-spit', 'ox-grip'] as const) expect(of(event).map((h) => [h.now.pausing, h.now.roundsWon]), event).toEqual([[true, 2]])
  })

  it('hears the wind stop and come back, and never turn once the fight is won', () => {
    expect(of('ox-fans-up').length).toBeGreaterThan(5)
    for (const h of of('ox-fans-down')) expect([h.was.wind !== 0, h.now.wind, h.now.defeated]).toEqual([true, 0, false])
    for (const h of of('ox-fans-up')) expect([h.now.wind !== 0, h.now.wind !== h.was.wind]).toEqual([true, true])
  })

  it('leaves the win to the morning: no fanfare over the breaking lever', () => {
    expect(heard.at(-1)!.now.defeated).toBe(true)
    expect(of('goal')).toEqual([])
  })

  it('plays its entrance in order, each once; a key ends it without a sound', () => {
    const cues = (skipAt: number): SoundEvent[] => {
      const fresh = createOxField()
      const out: SoundEvent[] = []
      for (let f = 1; fresh.status().entrance === true; f++) {
        fresh.entranceStep?.(f === skipAt)
        const { cue, entrance } = fresh.status()
        if (entrance === true && cue) out.push(cue)
      }
      return out
    }
    expect(cues(-1)).toEqual(['ox-snore', 'ox-wake', 'ox-haul', 'ox-fans-up'])
    expect(cues(60)).toEqual(['ox-snore', 'ox-wake'])
  })

  it('plays its ending in order, each once; a key goes straight to the snore', () => {
    const cues = (skipAt: number): SoundEvent[] => {
      const boss = oxField(hear(record, START).sim)
      const out: SoundEvent[] = []
      boss.beginEnding?.()
      for (let f = 1, shows = true; shows; f++) {
        shows = boss.stepEnding?.(f === skipAt) === true
        const { cue } = boss.status()
        if (cue) out.push(cue)
      }
      return out
    }
    expect(cues(-1)).toEqual(['ox-rundown', 'ox-snap', 'ox-lamps-out', 'ox-morning', 'ox-yawn', 'ox-snore'])
    expect(cues(30)).toEqual(['ox-rundown', 'ox-snap', 'ox-snore'])
  })
})

describe('a skip and a restart silence what still sounds of his', () => {
  interface Call { readonly kind: 'play' | 'stop'; readonly event?: SoundEvent; readonly events?: readonly SoundEvent[] }
  const fake = () => {
    const calls: Call[] = []
    return {
      calls,
      play(event: SoundEvent) {
        calls.push({ kind: 'play', event })
      },
      stopEvents(events: readonly SoundEvent[]) {
        calls.push({ kind: 'stop', events })
      },
    }
  }

  it('a skip during the yawn stops his sounds and then plays only the snore', () => {
    const boss = oxField(hear(record, START).sim)
    const audio = fake()
    boss.beginEnding?.()
    let skipped = false
    for (let f = 1, shows = true; shows; f++) {
      const at = boss.status().endingFrame ?? -1
      const skip = !skipped && at >= OX_ENDING.yawn[0] + 4 && at < OX_ENDING.yawn[1]
      shows = boss.stepEnding?.(skip) === true
      const { cue } = boss.status()
      if (skip) {
        skipped = true
        skipOxEnding(audio, cue)
      } else if (cue) audio.play(cue)
    }
    expect(skipped).toBe(true)
    const at = audio.calls.findIndex((c) => c.kind === 'stop')
    expect(at).toBeGreaterThanOrEqual(0)
    expect(audio.calls.slice(at)).toEqual([{ kind: 'stop', events: OX_EVENTS }, { kind: 'play', event: 'ox-snore' }])
  })

  it('no ox sound starts after a restart until the next event', () => {
    const audio = fake()
    audio.play('ox-haul') // a haul still sounding when R is pressed
    restartOxRoom(audio)
    expect(audio.calls).toEqual([{ kind: 'play', event: 'ox-haul' }, { kind: 'stop', events: OX_EVENTS }])
    // The fresh room, entrance skipped: the watcher raises nothing for the first 50 frames.
    const sim = oxSim({ keepSpawn: true })
    oxField(sim).entranceStep?.(true)
    const ears = new SoundWatcher()
    for (let f = 0; f < 50; f++) {
      ears.before(sim, IDLE)
      stepSim(sim, IDLE)
      for (const event of ears.after(sim, IDLE)) audio.play(event)
    }
    expect(audio.calls).toHaveLength(2)
    // The next event plays.
    for (let f = 0; f < 20; f++) {
      ears.before(sim, IDLE)
      stepSim(sim, IDLE)
      for (const event of ears.after(sim, IDLE)) audio.play(event)
    }
    expect(audio.calls.at(-1)).toEqual({ kind: 'play', event: 'ox-creak' })
  })
})

describe('R in the ox room silences the reused fist sounds, active and queued', () => {
  it('a restart from the ox room stops fists-fist-up and fists-slam too; from another room it leaves them', () => {
    const sounding = new Set<SoundEvent>(['fists-fist-up'])
    const queued = new Set<SoundEvent>(['fists-slam'])
    const stopped: (readonly SoundEvent[])[] = []
    const audio = {
      play(event: SoundEvent) {
        queued.add(event)
      },
      stopEvents(events: readonly SoundEvent[]) {
        stopped.push(events)
        for (const e of events) {
          sounding.delete(e)
          queued.delete(e)
        }
      },
    }
    // The Baron plays the same two: a restart from any other room leaves them alone.
    restartOxRoom(audio, false)
    expect(sounding.has('fists-fist-up')).toBe(true)
    expect(queued.has('fists-slam')).toBe(true)
    expect(stopped.at(-1)).toEqual(OX_EVENTS)
    // From the ox's own room both are stopped, active and queued, and his own sounds with them.
    restartOxRoom(audio, true)
    expect(sounding.has('fists-fist-up')).toBe(false)
    expect(queued.has('fists-slam')).toBe(false)
    expect(stopped.at(-1)).toContain('fists-fist-up')
    expect(stopped.at(-1)).toContain('fists-slam')
    for (const e of OX_EVENTS) expect(stopped.at(-1)).toContain(e)
  })

  it('R during a wind-up and during a blow silences the fist sound, active and queued', () => {
    for (const at of ['windup', 'blow'] as const) {
      const sim = oxSim({ keepSpawn: true, round: 1 })
      const ears = new SoundWatcher()
      const active = new Set<SoundEvent>()
      const queued = new Set<SoundEvent>()
      const audio = {
        play(event: SoundEvent) {
          queued.add(event)
        },
        stopEvents(events: readonly SoundEvent[]) {
          for (const e of events) {
            active.delete(e)
            queued.delete(e)
          }
        },
      }
      // Play the room (idle small Pip at the spawn) until the wind-up or the blow is heard; the same
      // sound is both still sounding and still queued when R is pressed.
      let heard = false
      for (let f = 0; f < 360 && !heard; f++) {
        ears.before(sim, IDLE)
        stepSim(sim, IDLE)
        const want = at === 'windup' ? 'fists-fist-up' : 'fists-slam'
        for (const e of ears.after(sim, IDLE)) {
          if (e === want) {
            heard = true
            active.add(e)
            queued.add(e)
          }
        }
      }
      expect(heard, at).toBe(true)
      restartOxRoom(audio, true)
      expect([...active], at).toEqual([])
      expect([...queued], at).toEqual([])
    }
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
