import { describe, expect, it } from 'vitest'
import { LEVEL_CATALOGUE } from './catalogue.ts'
import { simRulesFor } from './sim-rules.ts'
import { findTestRoom } from './test-rooms.ts'

// The flag has to travel from a level module's metadata to the sim the browser builds. `main.ts` is a
// DOM entry and cannot be imported by the node test suite, so the read lives in `simRulesFor` and this
// file is the seam: it goes red the moment the helper stops consulting test rooms, which is exactly
// the defect that would ship a static Echo in a room whose own flag says otherwise.

describe('simRulesFor', () => {
  it('turns the momentum Echo on for a test room that declares it', () => {
    // The room really declares it — a helper returning `{ momentumEcho: true }` for every id would
    // pass the line below without the flag existing at all.
    expect(findTestRoom('test-momentum-echo')?.echoMomentum).toBe(true)
    expect(simRulesFor('test-momentum-echo')).toEqual({ momentumEcho: true })
  })

  it('gives a test room that declares nothing no rules', () => {
    expect(findTestRoom('test-echo-gym')?.echoMomentum).toBeUndefined()
    expect(simRulesFor('test-echo-gym')).toEqual({})
  })

  it('gives every shipped level the static Echo world 1 plays, except the secret level’s goggles', () => {
    // DoD3 of the momentum task keeps the flag off on every world 1 level, and this is the code-level
    // half of that check: the greps prove no level *declares* it, this proves none is *wired* with it.
    // 1-S is the one deliberate exception: it declares the Echo Goggles, and this proves that rule is
    // scoped to it rather than leaking into the linear levels.
    for (const level of LEVEL_CATALOGUE) {
      if (level.goggles !== undefined) {
        expect(simRulesFor(level.id), level.id).toEqual({
          echoBudget: level.goggles.maxEchoes,
          echoLifeF: level.goggles.lifeF,
        })
      } else if (level.boss === true) {
        // The arena declares a boss, so its sim gets one — a fresh hook per call, since a fight is
        // state and a retry must start from phase 1.
        const rules = simRulesFor(level.id)
        expect(rules.boss, level.id).toBeDefined()
        expect(simRulesFor(level.id).boss).not.toBe(rules.boss)
      } else if (level.echoMomentum === true) {
        // A world 2 level opts into the momentum Echo. The flag is per level, so this is where a
        // world 1 level accidentally declaring it would fail: it would lose the static Echo the
        // golden replays were recorded against.
        expect(simRulesFor(level.id), level.id).toEqual({ momentumEcho: true })
      } else {
        expect(simRulesFor(level.id), level.id).toEqual({})
      }
    }
  })

  it('gives an unknown id no rules', () => {
    expect(simRulesFor('no-such-level')).toEqual({})
    expect(simRulesFor('test-momentum-echo-does-not-exist')).toEqual({})
  })
})
