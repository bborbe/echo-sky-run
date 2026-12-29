// B-2 "The Sleeping Fountain": the controls of the no-Echo search (the steps themselves are one slow
// file per step, test-b-2-no-echo-step-*.slow.test.ts), each on a small room so it stays under a
// minute on GitHub:
//
//  - the same search crosses a two-tile gap: a way found when there is one;
//  - a crossing that needs a charged sprint: an 8-tile gap that a running start with a held walking
//    jump falls into, crossed with the sprint meter kept full (the search's sprint);
//  - a crossing from rest found with a short jump: the found way presses jump in a move shorter than
//    6 frames (the 1, 2 and 6 frame inputs of the fine search);
//  - the bed trick of step 2: a small crop of the room around the upper pool (rows 13-19, cols 36-56)
//    with the old bed at (47,16-17) solid — the search finds the way over the brink onto the bed and
//    onto the far bank — and with the built tiles (water at (47,16-17)) the frontier empties;
//  - every seed of every step stands clear of solid ground on his floor.
//
// It is a search over sampled inputs and rounded states; an unfinished search fails the test.

import { describe, expect, it } from 'vitest'
import { stepSim } from '../../game/sim.ts'
import { TILE } from '../../physics/constants.ts'
import { LEVEL_ROWS } from './test-b-2.level.ts'
import { noEchoWorld, searchNoEcho, startAtPlace } from '../../toolkit/no-echo-ways.ts'
import { expectSeedsClear, rules, world } from './test-b-2-no-echo-shared.ts'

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

  it('control: a crossing that needs a charged sprint — the search crosses an 8-tile gap with the meter kept full; a running start with a held walking jump falls in', () => {
    // Floor cols 0-2, an 8-tile bottomless gap at 3-10, floor from 11; the goal at 12. A walking jump
    // from the ledge edge, held the whole flight, reaches 108 px + the 12 px body = 120 px (7.5 tiles)
    // at most — short of the 128 px gap — while a sprint jump reaches 162.5 px + 12 = 174 px: the gap
    // needs the charged sprint.
    const rows = ['..............', '..............', '..............', '.S..........F.', '###........###']
    const ctrl = noEchoWorld(rows, { ...rules, echoRooms: undefined }, [])
    const r = searchNoEcho({
      starts: [startAtPlace(ctrl, { col: 2, row: 4, height: 14 }, 0)],
      target: (s) => s.goalReached,
      keyMeter: false,
      fullMeter: true,
      holdFrames: [6],
      trace: true,
      maxStates: 600_000,
      maxMs: 120_000,
      maxFrames: 200,
    })
    expect(r.found, `sprint control: the search crosses the 8-tile gap (${JSON.stringify({ found: r.found, unfinished: r.unfinished, states: r.states })})`).toBe(true)
    expect(r.unfinished).toBeNull()
    expect(r.path?.some((m) => m.input.sprint), 'the found way sprints').toBe(true)
    // The negative control: a running start from the left end of the floor, the jump pressed at the
    // ledge's edge and held for the whole flight, no sprint. He lands in the gap.
    const w = startAtPlace(ctrl, { col: 0, row: 4, height: 14 }, 0) as any
    w.player.x = 0
    w.player.y = 4 * TILE - w.player.h
    w.player.vx = 0
    w.player.grounded = true
    w.player.meter = 112
    const edge = 3 * TILE - 12
    let started = false
    for (let i = 0; i < 200 && w.deaths === 0 && !w.goalReached; i++) {
      const jump = started || w.player.x >= edge - 0.5
      const pressed = jump && !started
      if (pressed) started = true
      stepSim(w, { left: false, right: true, jump, jumpPressed: pressed, sprint: false, echoPressed: false })
    }
    expect(w.goalReached, 'a running start with a held walking jump does not cross the 8-tile gap').toBe(false)
    expect(w.deaths, 'the running-start walking jump falls into the gap').toBeGreaterThan(0)
  })

  it('control: a crossing from rest found with a short jump — the found way presses jump in a move shorter than 6 frames', () => {
    // A 1-tile ledge with a wall on its left (col 0), a 1-tile gap, a 1-tile platform at col 3 and a pit
    // after; the goal tile above the platform. From rest on the ledge, a tap hop (1 or 2 frames held)
    // lands on the platform; the search finds it and its way presses jump in a short move (a 6-frame
    // jump with the direction held off for one block lands at the same distance as a tap from rest:
    // 34.9 px both, so tile geometry cannot force a tap; this control shows the sampled short jump
    // inputs are used).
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
    const moves = r.path ?? []
    const shortJump = moves.filter((m) => m.input.jumpPressed && m.hold < 6)
    expect(shortJump.length, `the found way presses jump in a move shorter than 6 frames (moves ${moves.map((m) => `${m.hold}:${m.input.jumpPressed ? 'J' : '-'}`).join(' ')})`).toBeGreaterThan(0)
  })

  it('control: the bed trick of step 2 is found on the old bed tiles at (47,16-17) and the built water empties the frontier', () => {
    // The small crop of the room around the upper pool and the far bank: rows 13-19, cols 36-56 (21 x 7).
    // The pool water rows 14-15, its bed rows 16-17; the far bank from col 54. On the old tiles col 47
    // rows 16-17 is the bed's last solid tile: the player drops beside the brink onto it and a full jump
    // reaches the bank. On the built tiles it is water (a small waterfall): nothing is found.
    const crop = (old: boolean): string[] => {
      const rows = LEVEL_ROWS.map((r, i) => (old && (i === 16 || i === 17) ? r.slice(0, 47) + '#' + r.slice(48) : r))
      const out: string[] = []
      for (let i = 13; i <= 19; i++) out.push(rows[i].slice(36, 57).replace(/[Cs]/g, '.'))
      const put = (row: number, col: number, ch: string): void => {
        out[row] = out[row].slice(0, col) + ch + out[row].slice(col + 1)
      }
      put(0, 46 - 36, 'S')
      put(0, 54 - 36, 'F')
      return out
    }
    const search = (old: boolean) => {
      const ctrl = noEchoWorld(crop(old), { ...rules, echoRooms: undefined }, [])
      return searchNoEcho({
        starts: [startAtPlace(ctrl, { col: 47 - 36, row: 14 - 13, height: 14 }, 0)],
        target: (s) => s.goalReached,
        keyMeter: false,
        fullMeter: true,
        holdFrames: [6],
        maxStates: 600_000,
        maxMs: 120_000,
        maxFrames: 300,
      })
    }
    const old = search(true)
    expect(old.found, `old tiles (bed at 47,16-17): the bed trick is found (${JSON.stringify({ found: old.found, unfinished: old.unfinished, states: old.states })})`).toBe(true)
    expect(old.unfinished).toBeNull()
    const built = search(false)
    expect(built.found, `built tiles: the bed trick is closed (${JSON.stringify({ found: built.found, unfinished: built.unfinished, states: built.states })})`).toBe(false)
    expect(built.unfinished, `built tiles: unfinished (${built.unfinished}) after ${built.states} states`).toBeNull()
    expect(built.exhausted).toBe(true)
  })

  it('every seed of every step stands clear of solid ground on his floor, small and Super', () => {
    for (let room = 0; room < world.starts.length; room++) expectSeedsClear(world, room, `step ${room + 1}`)
  })
})
