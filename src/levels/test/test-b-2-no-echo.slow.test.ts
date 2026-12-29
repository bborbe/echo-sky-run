// B-2 "The Sleeping Fountain": the controls of the no-Echo search (the steps themselves are one slow
// file per step, test-b-2-no-echo-step-*.slow.test.ts):
//
//  - the same search crosses a two-tile gap: a way found when there is one;
//  - the bed trick step 2 had before the water at (47,16-17) is found on the old tiles (rows 16 and 17,
//    col 47 '#') while the built tiles empty the frontier;
//  - every seed of every step stands clear of solid ground on his floor.
//
// It is a search over sampled inputs and rounded states; an unfinished search fails the test.

import { describe, expect, it } from 'vitest'
import { stepSim } from '../../game/sim.ts'
import { TILE } from '../../physics/constants.ts'
import { LEVEL_ROWS } from './test-b-2.level.ts'
import { noEchoWorld, searchNoEcho, startAtPlace } from '../../toolkit/no-echo-ways.ts'
import { expectSeedsClear, rules, stepSearch, world } from './test-b-2-no-echo-shared.ts'

describe('B-2 no-Echo search controls: a search over sampled inputs and rounded states', () => {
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

  it('control: a crossing that needs a charged sprint — the search crosses a 5-tile gap with the meter kept full; a walking jump falls in', () => {
    // Floor cols 0-2, a 5-tile bottomless gap at 3-7, floor from 8; the goal at 10. A walk jump reaches
    // 4.64 tiles at most (hold 6), a sprint jump 7.13: the gap needs the charged sprint.
    const rows = ['............', '............', '............', '.S........F.', '###.....####']
    const ctrl = noEchoWorld(rows, { ...rules, echoRooms: undefined }, [])
    const r = searchNoEcho({
      starts: [startAtPlace(ctrl, { col: 1, row: 4, height: 14 }, 0)],
      target: (s) => s.goalReached,
      keyMeter: false,
      fullMeter: true,
      holdFrames: [1, 2, 6],
      trace: true,
      maxStates: 400_000,
      maxMs: 60_000,
      maxFrames: 200,
    })
    expect(r.found, `sprint control: the search crosses the 5-tile gap (${JSON.stringify({ found: r.found, unfinished: r.unfinished, states: r.states })})`).toBe(true)
    expect(r.unfinished).toBeNull()
    expect(r.path?.some((m) => m.input.sprint), 'the found way sprints').toBe(true)
    // A scripted walk-only attempt from the ledge edge (no sprint) falls into the gap.
    const w = startAtPlace(ctrl, { col: 2, row: 4, height: 14 }, 0) as any
    w.player.x = 3 * TILE - 12 - 1
    w.player.y = 4 * TILE - w.player.h
    w.player.vx = 0
    w.player.grounded = true
    w.player.meter = 112
    // A walking jump held 6 frames (the longest hold the search offers): 4.64 tiles, short of the gap.
    for (let i = 0; i < 120 && w.deaths === 0 && !w.goalReached; i++) {
      stepSim(w, { left: false, right: true, jump: i < 6, jumpPressed: i === 0, sprint: false, echoPressed: false })
    }
    expect(w.goalReached, 'a walking jump (hold 6) does not cross the 5-tile gap').toBe(false)
    expect(w.deaths, 'the walking jump falls into the gap').toBeGreaterThan(0)
  })

  it('control: a crossing from rest found with a tap — the found way uses 1- and 2-frame moves off the 6-frame grid', () => {
    // A 1-tile ledge with a wall on its left (col 0), a 1-tile gap, a 1-tile platform at col 3 and a pit
    // after; the goal tile above the platform. From rest on the ledge, a tap hop (1 or 2 frames held)
    // lands on the platform; the search finds it and its way uses short moves (a 6-frame jump with the
    // direction held off for one block lands at the same distance as a tap from rest: 34.9 px both, so
    // tile geometry cannot force a tap; this control shows the sampled short inputs are used).
    const rows = ['#...........', '#...........', '#...........', '#S.F........', '##.#........']
    const ctrl = noEchoWorld(rows, { ...rules, echoRooms: undefined }, [])
    const r = searchNoEcho({
      starts: [startAtPlace(ctrl, { col: 1, row: 4, height: 14 }, 0)],
      target: (s) => s.player.grounded && s.player.x < 4 * TILE && s.player.x + 12 > 3 * TILE && s.player.y + s.player.h === 4 * TILE,
      keyMeter: false,
      fullMeter: true,
      holdFrames: [1, 2, 6],
      trace: true,
      maxStates: 400_000,
      maxMs: 60_000,
      maxFrames: 200,
    })
    expect(r.found, `tap control: the search lands on the platform (${JSON.stringify({ found: r.found, unfinished: r.unfinished, states: r.states })})`).toBe(true)
    expect(r.unfinished).toBeNull()
    const holds = r.path?.map((m) => m.hold) ?? []
    expect(holds.some((h) => h < 6), `the found way uses a move shorter than 6 frames (holds ${holds.join(',')})`).toBe(true)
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
