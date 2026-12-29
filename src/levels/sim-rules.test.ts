import { describe, expect, it } from 'vitest'
import { BOSS_IDS, LEVEL_CATALOGUE, findLevel } from './catalogue.ts'
import { createBossFor, simRulesFor } from './sim-rules.ts'
import { TEST_ROOMS, findTestRoom } from './test-rooms.ts'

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

  it('turns the wall sign on the ground on for the ox’s room, 4-B, 5-3 and the bonus levels B-1 to B-4 alone, and for no other catalogue level', () => {
    expect(findTestRoom('test-stormwright')?.wallSignOnGround).toBe(true)
    expect(simRulesFor('test-stormwright').wallSignOnGround).toBe(true)
    expect(simRulesFor('4-B').wallSignOnGround).toBe(true)
    expect(simRulesFor('5-3').wallSignOnGround).toBe(true)
    // B-1 to B-4 are their accepted rooms as levels, and all four rooms declare it: a refused cast on the
    // ground beside a full wall is the wall's doing there too.
    expect(simRulesFor('B-1').wallSignOnGround).toBe(true)
    expect(simRulesFor('B-2').wallSignOnGround).toBe(true)
    expect(simRulesFor('B-3').wallSignOnGround).toBe(true)
    expect(simRulesFor('B-4').wallSignOnGround).toBe(true)
    for (const level of LEVEL_CATALOGUE) {
      if (level.id === '4-B' || level.id === '5-3' || level.id === 'B-1' || level.id === 'B-2' || level.id === 'B-3' || level.id === 'B-4') continue
      expect(simRulesFor(level.id).wallSignOnGround, level.id).toBeUndefined()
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
      expect(rules.cargo, `${level.id} cargo`).toEqual(level.cargo)
      expect(rules.echoRooms, `${level.id} echo rooms`).toEqual(level.echoRooms)
      expect(rules.wallSignOnGround === true, `${level.id} wall sign on ground`).toBe(level.wallSignOnGround === true)
      expect(rules.superFlagCol, `${level.id} Super flag`).toBe(level.superFlagCol)
      // World 1's levels with a gear, 2-1's one switch, the gears of 2-2 and 2-4, 4-2's two and the
      // bonus levels B-2's and B-3's (their accepted rooms declare `wholeGhostPresses`), and no other,
      // let the whole ghost press it.
      expect(rules.wholeGhostPresses, `${level.id} whole ghost`).toBe(['1-2', '1-3', '1-4', '2-1', '2-2', '2-4', '4-2', 'B-2', 'B-3'].includes(level.id) ? true : undefined)
      if (level.goggles === undefined && level.echoMomentum !== true && level.boss !== true && level.warp !== true && level.oneEcho !== true && level.wells === undefined && level.cargo === undefined && level.echoRooms === undefined && level.superFlagCol === undefined) {
        expect(rules, level.id).toEqual(level.wholeGhostPresses === true ? { wholeGhostPresses: true } : {})
      }
    }
  })

  it('names the boss of every boss level and room, and refuses an unnamed one with a clear error', () => {
    for (const level of [...LEVEL_CATALOGUE, ...TEST_ROOMS]) {
      if (level.boss !== true) continue
      expect(level.bossId, level.id).toBeDefined()
      expect(BOSS_IDS, level.id).toContain(level.bossId)
    }
    // 1-B is FISTS, 2-B the ferry (the Ferrier), 4-B the ox (the Stormwright).
    expect(simRulesFor('1-B').boss?.status().ownHitSound).toBe(true)
    expect(simRulesFor('2-B').boss?.status().sprites?.[0]?.name).toBe('ferry-hull')
    expect(simRulesFor('4-B').boss?.status().ox).toBeDefined()
    const level = findLevel('4-B')!
    const room = findTestRoom('test-stormwright')!
    expect([level.bossId, level.wallSignOnGround]).toEqual([room.bossId, room.wallSignOnGround])
    expect([level.bossId, level.wallSignOnGround]).toEqual(['ox', true])
    expect(simRulesFor('4-B').boss?.status()).toEqual(simRulesFor('test-stormwright').boss?.status())
    expect(() => createBossFor({ id: 'test-unnamed', boss: true })).toThrow(/boss: true but names no bossId/)
    expect(createBossFor({ id: 'test-none' })).toBeUndefined()
  })

  it('gives an unknown id no rules', () => {
    expect(simRulesFor('no-such-level')).toEqual({})
    expect(simRulesFor('test-momentum-echo-does-not-exist')).toEqual({})
  })
})
