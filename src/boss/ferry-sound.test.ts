import { describe, expect, it } from 'vitest'
import { SoundWatcher } from '../audio/events.ts'
import { EVENT_RECIPE, RECIPES, type SoundEvent } from '../audio/recipes.ts'
import { soundLength } from '../audio/synth.ts'
import { stepSim, type SimState } from '../game/sim.ts'
import { ferrierSim, IDLE, playRoom } from '../levels/test/test-ferrier.runs.ts'
import type { FerryField } from './ferry-field.ts'
import { FERRY_BARREL_WARN_F, FERRY_BERTH_COLS, FERRY_CRATE_WARN_F, FERRY_DECK_Y, FERRY_LAMP_PX, ferryPhase } from './ferry.ts'
import { FERRY_AGROUND_F, FERRY_CRATE_LANDS_F, FERRY_ENTRANCE_F, FERRY_TOOT_F } from './ferry-show.ts'

const bossOf = (sim: SimState): FerryField => sim.boss as FerryField
const secondsOf = (event: SoundEvent): number => soundLength(RECIPES[EVENT_RECIPE[event]])

/** The scripted run heard as the shell hears it: every event with the round and the attack's frame it fell on. */
function hear(): { event: SoundEvent; round: number; attackF: number; frame: number }[] {
  const { inputs } = playRoom()
  const sim = ferrierSim(0, { x: 32 })
  const ears = new SoundWatcher()
  const heard: ReturnType<typeof hear> = []
  for (const input of inputs) {
    ears.before(sim, input)
    stepSim(sim, input)
    for (const event of ears.after(sim, input)) heard.push({ event, round: bossOf(sim).state.round, attackF: bossOf(sim).state.attackF, frame: sim.frames })
  }
  expect(sim.goalReached).toBe(true)
  return heard
}

describe('the sounds of the ferry fight', () => {
  const heard = hear()
  const of = (event: SoundEvent) => heard.filter((h) => h.event === event)

  it('plays none of the Baron’s', () => {
    expect(heard.filter((h) => /^(fists|baron)-/.test(h.event))).toEqual([])
  })

  it('warns of every attack on its first frame, and the warning is over before the danger', () => {
    expect(of('ferry-crate-warn').length).toBeGreaterThan(0)
    expect(of('ferry-barrel-warn').length).toBeGreaterThan(0)
    for (const h of [...of('ferry-crate-warn'), ...of('ferry-barrel-warn')]) expect(h.attackF).toBe(0)
    expect(secondsOf('ferry-crate-warn') * 60).toBeLessThanOrEqual(FERRY_CRATE_WARN_F)
    expect(secondsOf('ferry-barrel-warn') * 60).toBeLessThanOrEqual(FERRY_BARREL_WARN_F)
  })

  it('bursts once for each of the first two hits, and leaves the third one to the fanfare', () => {
    expect(of('ferry-burst').map((h) => h.round)).toEqual([1, 2])
    expect(of('ferry-beaten').map((h) => h.round)).toEqual([3])
    expect(of('goal').map((h) => h.frame)).toEqual(of('ferry-beaten').map((h) => h.frame))
  })

  it('casts off once, in the last round', () => {
    expect(of('ferry-cast-off').map((h) => h.round)).toEqual([2])
  })
})

/** Pip put on her deck and left alone in a round, out of every attack's reach: what he hears in `frames` frames. */
function aboard(round: 0 | 1, frames: number): { event: SoundEvent; attackF: number; phase: string }[] {
  const sim = ferrierSim(round)
  stepSim(sim, IDLE)
  sim.player.x = bossOf(sim).state.x + 20
  sim.player.y = FERRY_DECK_Y - sim.player.h
  const ears = new SoundWatcher()
  const heard: ReturnType<typeof aboard> = []
  for (let f = 0; f < frames; f++) {
    ears.before(sim, IDLE)
    stepSim(sim, IDLE)
    const s = bossOf(sim).state
    for (const event of ears.after(sim, IDLE)) if (event.startsWith('ferry-')) heard.push({ event, attackF: s.attackF, phase: ferryPhase(s) })
  }
  return heard
}

describe('an attack that nobody runs into', () => {
  it('is a crate that is announced and then lands, over and over', () => {
    const heard = aboard(0, 400)
    expect(heard.slice(0, 4).map((h) => [h.event, h.attackF, h.phase])).toEqual([
      ['ferry-crate-warn', 0, 'warn'],
      ['ferry-crate-crash', FERRY_CRATE_LANDS_F, 'live'],
      ['ferry-crate-warn', 0, 'warn'],
      ['ferry-crate-crash', FERRY_CRATE_LANDS_F, 'live'],
    ])
  })

  it('is a barrel that knocks and then rolls', () => {
    expect(aboard(1, 200).slice(0, 2).map((h) => [h.event, h.attackF, h.phase])).toEqual([
      ['ferry-barrel-warn', 0, 'warn'],
      ['ferry-barrel-roll', FERRY_BARREL_WARN_F, 'live'],
    ])
  })
})

describe('the steam flight', () => {
  it('says nothing to the Echo key while the steam carries him', () => {
    const sim = ferrierSim(0, { x: FERRY_BERTH_COLS[0] * 16 + FERRY_LAMP_PX - 6 })
    sim.player.y = FERRY_DECK_Y - 90
    const ears = new SoundWatcher()
    const heard: SoundEvent[] = []
    let carried = 0
    for (let f = 0; f < 240; f++) {
      const carrying = bossOf(sim).status().carrying === true && bossOf(sim).state.flightF >= 0
      const input = carrying ? { ...IDLE, echoPressed: true } : IDLE
      if (carrying) carried += 1
      ears.before(sim, input)
      stepSim(sim, input)
      for (const e of ears.after(sim, input)) heard.push(e)
      if (carried > 0 && bossOf(sim).status().carrying !== true) break
    }
    expect(carried).toBeGreaterThan(60)
    expect(heard).not.toContain('echo-refuse')
  })
})

describe('the entrance and the ending', () => {
  it('blows the whistle once, with the TOOT, and not at all once it is skipped', () => {
    const cues = (skipAt: number): (readonly [number, SoundEvent])[] => {
      const boss = bossOf(ferrierSim(0))
      const out: (readonly [number, SoundEvent])[] = []
      for (let f = 1; f <= FERRY_ENTRANCE_F && boss.status().entrance === true; f++) {
        boss.entranceStep?.(f === skipAt)
        const { cue } = boss.status()
        if (cue) out.push([f, cue])
      }
      return out
    }
    expect(cues(-1)).toEqual([[FERRY_TOOT_F, 'ferry-toot']])
    expect(cues(FERRY_TOOT_F - 1)).toEqual([])
  })

  it('strands, drops the cap and raises the flag, each heard once; a key goes to the stranding, then ends it', () => {
    const cues = (skips: readonly number[]): SoundEvent[] => {
      const boss = bossOf(playRoom(2).sim)
      const out: SoundEvent[] = []
      boss.beginEnding?.()
      let shows = true
      for (let f = 1; shows; f++) {
        shows = boss.stepEnding?.(skips.includes(f)) === true
        const { cue } = boss.status()
        if (cue) out.push(cue)
      }
      return out
    }
    expect(cues([])).toEqual(['ferry-aground', 'ferry-cap', 'ferry-flag'])
    expect(cues([FERRY_AGROUND_F - 10])).toEqual(['ferry-aground', 'ferry-cap', 'ferry-flag'])
    expect(cues([FERRY_AGROUND_F - 10, FERRY_AGROUND_F - 8])).toEqual(['ferry-aground'])
  })
})
