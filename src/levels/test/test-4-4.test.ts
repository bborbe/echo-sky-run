import { describe, expect, it } from 'vitest'
import { createSim } from '../../game/sim.ts'
import { findSaws } from '../../game/saw-blade.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { resolveLevel } from '../resolve.ts'
import { simRulesFor } from '../sim-rules.ts'
import { LEVEL_ROWS } from './test-4-4.level.ts'
import { MAP, Pilot, RULES, playOn, playRoom } from './test-4-4-player.ts'

// Level 4-4's room, played through the real fixed step.

describe('test-4-4', () => {
  it('loads from its debug id, with a plain Echo and nothing in the rules', () => {
    const resolved = resolveLevel('test-4-4')
    if (resolved.kind === 'unknown') throw new Error('did not resolve')
    expect(resolved.kind).toBe('test')
    expect(resolved.rows).toEqual(LEVEL_ROWS)
    expect(simRulesFor('test-4-4')).toEqual({})
    const count = (ch: string): number => LEVEL_ROWS.join('').split(ch).length - 1
    expect([...'SFicCfrsDTZ?'].map((ch) => `${ch}${count(ch)}`).join(' ')).toBe('S1 F1 i1 c3 C3 f1 r1 s1 D1 T1 Z2 ?0')
    expect(findSaws(MAP).map(({ side, fault }) => [side, fault])).toEqual([['right', null]])
  })

  it.each([['careful, never running', false], ['fast', true]] as const)('is cleared by a %s player, with and without the coins', (_, run) => {
    for (const coins of [false, true]) {
      const p = playRoom({ run, coins })
      expect([p.sim.goalReached, p.sim.deaths, p.outOfPicture, p.sim.relicCoins.collected]).toEqual([true, 0, 0, coins ? 3 : 0])
      expect(p.sim.frames / 60).toBeGreaterThan(35)
      expect(p.sim.frames / 60).toBeLessThan(45)
    }
  })

  it('can be finished small: without the flag that makes him Super', () => {
    const p = new Pilot(false, createSim(parseLevel(LEVEL_ROWS.map((row) => row.replace(/[Cf]/g, '.'))), undefined, RULES))
    playOn(p, { run: false, coins: false })
    expect([p.sim.goalReached, p.sim.deaths, p.sim.power]).toEqual([true, 0, 'small'])
  })
})
