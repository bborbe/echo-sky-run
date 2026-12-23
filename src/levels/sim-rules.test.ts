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

  it('turns the warp on for a test room that declares it', () => {
    expect(findTestRoom('test-warp')?.warp).toBe(true)
    expect(simRulesFor('test-warp')).toEqual({ warp: true })
  })

  it('turns the warp and the Echo limit on for the fair-warp room, and no other test room', () => {
    expect(findTestRoom('test-fair-warp')?.warp).toBe(true)
    expect(findTestRoom('test-fair-warp')?.echoLimit).toBe(2)
    expect(simRulesFor('test-fair-warp')).toEqual({ warp: true, echoLimit: 2 })
    for (const room of ['test-warp', 'test-momentum-echo', 'test-echo-gym', 'test-piston-gym']) {
      expect(simRulesFor(room).echoLimit, room).toBeUndefined()
    }
  })

  it('gives no shipped level the Echo limit', () => {
    for (const level of LEVEL_CATALOGUE) {
      expect(simRulesFor(level.id).echoLimit, level.id).toBeUndefined()
    }
  })

  it('gives a test room that declares nothing no rules', () => {
    expect(findTestRoom('test-echo-gym')?.echoMomentum).toBeUndefined()
    expect(simRulesFor('test-echo-gym')).toEqual({})
  })

  it('wires each level’s own declared rules, and nothing else', () => {
    // The flag has to travel from a level module's metadata to the sim the browser builds, and it has
    // to travel ONLY for the level that declares it: DoD3 of the momentum task keeps the momentum Echo
    // off every world 1 level, and this is the code-level half of that check — the greps prove no level
    // *declares* it, this proves none is *wired* with it. Each flag is asserted independently against
    // the level's own metadata, so a rule that leaked into a level which did not declare it fails here
    // even when the rest of the object happens to match.
    for (const level of LEVEL_CATALOGUE) {
      const rules = simRulesFor(level.id)
      expect(rules.momentumEcho === true, `${level.id} momentum`).toBe(level.echoMomentum === true)
      expect(rules.boss !== undefined, `${level.id} boss`).toBe(level.boss === true)
      if (level.goggles !== undefined) {
        expect({ echoBudget: rules.echoBudget, echoLifeF: rules.echoLifeF }, level.id).toEqual({
          echoBudget: level.goggles.maxEchoes,
          echoLifeF: level.goggles.lifeF,
        })
      } else {
        expect(rules.echoBudget, `${level.id} echo budget`).toBeUndefined()
      }
      if (level.boss === true) {
        // A fresh hook per call: a fight is state, and a retry must start from phase 1.
        expect(simRulesFor(level.id).boss, level.id).not.toBe(rules.boss)
      }
      expect(rules.warp === true, `${level.id} warp`).toBe(level.warp === true)
      expect(rules.oneEcho === true, `${level.id} one Echo`).toBe(level.oneEcho === true)
      expect(rules.wells, `${level.id} wells`).toEqual(level.wells)
      if (level.goggles === undefined && level.echoMomentum !== true && level.boss !== true && level.warp !== true && level.oneEcho !== true && level.wells === undefined) {
        expect(rules, level.id).toEqual({})
      }
    }
  })

  it('gives an unknown id no rules', () => {
    expect(simRulesFor('no-such-level')).toEqual({})
    expect(simRulesFor('test-momentum-echo-does-not-exist')).toEqual({})
  })
})
