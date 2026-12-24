import { describe, expect, it } from 'vitest'
import { BARON_EVENTS, CATHEDRAL_EVENTS, CLOCK_EVENTS, EVENT_RECIPE, FERRY_EVENTS, FISTS_EVENTS, GAME_EVENTS, HARBOUR_EVENTS, LAMP_EVENTS, LATER_RECIPES, RECIPE_IDS, RECIPES, REFLECTION_EVENTS, SEED_EVENTS, WAY_EVENTS, WORLD1_EVENTS, WORLD3_EVENTS, WORLD5_EVENTS } from './recipes.ts'
import { distinct, fingerprint, peak, renderSound, rms } from './synth.ts'
import { EFFECT_SAMPLE_RATE } from './bank.ts'

const rendered = new Map(RECIPE_IDS.map((id) => [id, renderSound(RECIPES[id], EFFECT_SAMPLE_RATE)]))
const prints = new Map(RECIPE_IDS.map((id) => [id, fingerprint(rendered.get(id)!, EFFECT_SAMPLE_RATE)]))

describe('effect recipes, measured from their rendered samples', () => {
  it('covers the 17 events of 1-1, the nine world-1 entity events, the three Baron sounds, the eighteen FISTS sounds, the eleven of the Ferrier, the two of world 3, the two of a glow seed, the five of World 3’s clocks, the seven of the mirror slime, the six of the cathedral, the four harbour sounds, the sound of a guarded way, the Royal Beetle spikes, the two lamp sounds and spin, coin and switch', () => {
    expect(GAME_EVENTS).toHaveLength(17)
    expect(WORLD1_EVENTS).toHaveLength(9)
    expect(BARON_EVENTS).toHaveLength(3)
    expect(FISTS_EVENTS).toHaveLength(18)
    expect(FERRY_EVENTS).toHaveLength(11)
    expect(WORLD3_EVENTS).toHaveLength(2)
    expect(SEED_EVENTS).toHaveLength(2)
    expect(CLOCK_EVENTS).toHaveLength(5)
    expect(REFLECTION_EVENTS).toHaveLength(7)
    expect(CATHEDRAL_EVENTS).toHaveLength(6)
    expect(HARBOUR_EVENTS).toHaveLength(4)
    expect(WAY_EVENTS).toHaveLength(1)
    expect(WORLD5_EVENTS).toHaveLength(1)
    expect(LAMP_EVENTS).toHaveLength(2)
    expect([...LATER_RECIPES]).toEqual(['spin', 'coin', 'switch'])
    expect(RECIPE_IDS).toHaveLength(90)
    for (const id of RECIPE_IDS) expect(RECIPES[id].length, id).toBeGreaterThan(0)
  })

  it.each(RECIPE_IDS)('%s is audible: peak ≥ 0.1 and RMS ≥ 0.02', (id) => {
    const samples = rendered.get(id)!
    expect(peak(samples)).toBeGreaterThanOrEqual(0.1)
    expect(rms(samples, 0, Math.round(prints.get(id)!.length * EFFECT_SAMPLE_RATE))).toBeGreaterThanOrEqual(0.02)
  })

  it.each(RECIPE_IDS)('%s lasts at least 40 ms and within its cap', (id) => {
    const { length } = prints.get(id)!
    // The two fanfares are as long as a phrase.
    const cap = id === 'goal' || id === 'fists-win' ? 2.5 : 0.8
    expect(length).toBeGreaterThanOrEqual(0.04)
    expect(length).toBeLessThanOrEqual(cap)
  })

  it('keeps the Ferrier’s sounds as loud as the effects beside them, and his ending under the fanfare', () => {
    const level = (id: (typeof RECIPE_IDS)[number]): number => rms(rendered.get(id)!, 0, Math.round(prints.get(id)!.length * EFFECT_SAMPLE_RATE))
    const others = RECIPE_IDS.filter((id) => !id.startsWith('ferry-')).map(level)
    for (const id of FERRY_EVENTS) {
      expect(level(id), id).toBeGreaterThanOrEqual(Math.min(...others) * 0.9)
      expect(level(id), id).toBeLessThanOrEqual(Math.max(...others))
    }
    // The fanfare sounds from the winning frame on; these four are played into it.
    for (const id of ['ferry-beaten', 'ferry-aground', 'ferry-cap', 'ferry-flag'] as const) {
      expect(peak(rendered.get(id)!), id).toBeLessThan(peak(rendered.get('goal')!) * 0.45)
    }
  })

  it('never clips on its own', () => {
    for (const id of RECIPE_IDS) expect(peak(rendered.get(id)!), id).toBeLessThan(1)
  })

  it('every pair of recipes differs by ≥ 15 % in length, start pitch, end pitch or brightness', () => {
    const alike: string[] = []
    for (let i = 0; i < RECIPE_IDS.length; i++) {
      for (let j = i + 1; j < RECIPE_IDS.length; j++) {
        const a = RECIPE_IDS[i]
        const b = RECIPE_IDS[j]
        if (!distinct(prints.get(a)!, prints.get(b)!, 0.15)) alike.push(`${a} ~ ${b}`)
      }
    }
    expect(alike).toEqual([])
  })

  it('the fingerprint can tell two sounds apart, and cannot tell a sound from itself', () => {
    // A known positive and a known negative, so an empty "alike" list above means something.
    const jump = prints.get('jump')!
    expect(distinct(jump, jump)).toBe(false)
    expect(distinct(prints.get('ui-open')!, prints.get('ui-close')!)).toBe(true)
  })

  it('maps every event to a distinct recipe (the Echo switch reuses `switch`)', () => {
    const targets = [...GAME_EVENTS, ...WORLD1_EVENTS, ...FISTS_EVENTS, ...FERRY_EVENTS, ...WORLD3_EVENTS, ...SEED_EVENTS, ...CLOCK_EVENTS, ...CATHEDRAL_EVENTS, ...HARBOUR_EVENTS, ...WAY_EVENTS, ...WORLD5_EVENTS, ...LAMP_EVENTS].map((e) => EVENT_RECIPE[e])
    expect(new Set(targets).size).toBe(78)
    for (const later of LATER_RECIPES) {
      if (later === 'switch') expect(targets).toContain('switch')
      else expect(targets).not.toContain(later)
    }
  })

  it('renders deterministically: the same recipe gives the same samples twice', () => {
    const again = renderSound(RECIPES['echo-refuse'], EFFECT_SAMPLE_RATE)
    expect(Array.from(again)).toEqual(Array.from(rendered.get('echo-refuse')!))
  })
})
