// B-2 "The Sleeping Fountain": the controls of the no-Echo search (the steps themselves are one slow
// file per step, test-b-2-no-echo-step-*.slow.test.ts):
//
//  - the same search crosses a two-tile gap: a way found when there is one;
//  - the bed trick step 2 had before the water at (47,16-17) is found on the old tiles (rows 16 and 17,
//    col 47 '#') while the built tiles empty the frontier;
//  - every seed of every step stands clear of solid ground on his floor.
//
// It is a search over rounded states, not a proof; an unfinished search fails the test.

import { describe, expect, it } from 'vitest'
import { LEVEL_ROWS } from './test-b-2.level.ts'
import { noEchoWorld, searchNoEcho, startAtPlace } from '../../toolkit/no-echo-ways.ts'
import { expectSeedsClear, rules, stepSearch, world } from './test-b-2-no-echo-shared.ts'

describe('B-2 no-Echo search controls: a search over rounded states', () => {
  it('control: the same search crosses a two-tile gap (a way found when there is one)', () => {
    const rows = ['........................', '........................', '........................', 'S......................F', '####..##################']
    const ctrl = noEchoWorld(rows, { ...rules, echoRooms: undefined }, [])
    const r = searchNoEcho({
      starts: [startAtPlace(ctrl, { col: 0, row: 4, height: 14 }, 0)],
      target: (s) => s.goalReached,
      maxStates: 200_000,
      maxMs: 60_000,
    })
    expect(r.found, `control two-tile gap: ${JSON.stringify({ found: r.found, unfinished: r.unfinished, states: r.states })}`).toBe(true)
    expect(r.unfinished).toBeNull()
  })

  it('control: the bed trick of step 2 before the water at (47,16-17) is found on the old tiles; the built tiles empty the frontier', () => {
    const oldRows = LEVEL_ROWS.map((r, i) => (i === 16 || i === 17 ? r.slice(0, 47) + '#' + r.slice(48) : r))
    for (const big of [false, true]) {
      const old = noEchoWorld(oldRows, rules, [])
      const found = stepSearch(old, 1, big)
      expect(found.found, `old tiles (bed at 47,16-17) ${big ? 'Super' : 'small'}: the bed trick is found (${JSON.stringify({ found: found.found, unfinished: found.unfinished, states: found.states })})`).toBe(true)
      expect(found.unfinished).toBeNull()
      const built = stepSearch(world, 1, big)
      expect(built.found, `built tiles ${big ? 'Super' : 'small'}: the bed trick is closed`).toBe(false)
      expect(built.unfinished, `built tiles ${big ? 'Super' : 'small'}: unfinished (${built.unfinished}) after ${built.states} states`).toBeNull()
      expect(built.exhausted).toBe(true)
    }
  }, 20 * 60_000)

  it('every seed of every step stands clear of solid ground on his floor, small and Super', () => {
    for (let room = 0; room < world.starts.length; room++) expectSeedsClear(world, room, `step ${room + 1}`)
  })
})
