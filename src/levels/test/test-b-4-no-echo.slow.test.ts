// B-4 "The Thirteenth Hour": the controls of the no-Echo search (the steps themselves are one slow
// file per step, test-b-4-no-echo-step-*.slow.test.ts), each on a small room so it stays under a
// minute on GitHub:
//
//  - the same search crosses a two-tile gap: a way found when there is one;
//  - a gate Pip opens with his own body and crosses is found by the same search;
//  - the step 2 crop: with the shut gate at 78 (and the lid above it) the frontier empties; with the
//    gate tiles taken out the same crop finds the way over the belt to the flag — the shut gate is
//    what blocks the way without the Echo key;
//  - a blade that has to be waited out: a one-tile blade in a corridor, so the only way across is
//    while it is in — the search finds the way (the review's point 9: no B-4 control waited for a
//    blade; the sprint, tap and held-jump controls are in B-2's file, test-b-2-no-echo.slow.test.ts);
//  - every seed of every step stands clear of solid ground on his floor.
//
// It is a search over sampled inputs and rounded states; an unfinished search fails the test.

import { describe, expect, it } from 'vitest'
import { LEVEL_ROWS } from './test-b-4.level.ts'
import { noEchoWorld, searchNoEcho, startAtPlace } from '../../toolkit/no-echo-ways.ts'
import { expectSeedsClear, rules, world } from './test-b-4-no-echo-shared.ts'

describe('B-4 no-Echo search controls: a search over sampled inputs and rounded states', () => {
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

  it('control: a gate Pip opens with his own body and crosses is found by the same search', () => {
    const rows = ['......#...', '..........', '..........', '.S...sD..F', '##########']
    const ctrl = noEchoWorld(rows, { ...rules, echoRooms: undefined }, [])
    const r = searchNoEcho({
      starts: [startAtPlace(ctrl, { col: 1, row: 4, height: 14 }, 0)],
      target: (s) => s.goalReached,
      maxStates: 200_000,
      maxMs: 60_000,
    })
    expect(r.found, `control body gate: ${JSON.stringify({ found: r.found, unfinished: r.unfinished, states: r.states })}`).toBe(true)
    expect(r.unfinished).toBeNull()
  })

  it('control: the step 2 crop — the shut gate at 78 empties the frontier; with the gate tiles taken out the way over the belt is found', () => {
    // Rows 8..19, cols 73..85 of the room (13 x 12): the belt 75..80, the gate at 78 (rows 12..15)
    // under its lid (cols 73..78, rows 8..11), the floor row 16. S at col 74, F at col 85. With the
    // gate as built the search finds nothing; with the gate's two D tiles taken out it crosses the
    // belt to F.
    const crop = (open: boolean): string[] => {
      const out: string[] = []
      for (let r = 8; r <= 19; r++) out.push(LEVEL_ROWS[r]!.slice(73, 86).replace(/[Cs]/g, '.'))
      const put = (row: number, col: number, ch: string): void => {
        const c = col - 73
        out[row - 8] = out[row - 8]!.slice(0, c) + ch + out[row - 8]!.slice(c + 1)
      }
      put(15, 74, 'S')
      put(15, 85, 'F')
      if (open) {
        for (const r of [12, 13, 14, 15]) put(r, 78, '.')
      }
      return out
    }
    const search = (open: boolean) => {
      const ctrl = noEchoWorld(crop(open), { ...rules, echoRooms: undefined }, [])
      return searchNoEcho({
        starts: [startAtPlace(ctrl, { col: 74 - 73, row: 16 - 8, height: 14 }, 0)],
        target: (s) => s.goalReached,
        keyEnemies: () => false,
        keyMeter: false,
        fullMeter: true,
        holdFrames: [6],
        maxStates: 600_000,
        maxMs: 120_000,
        maxFrames: 300,
      })
    }
    const shut = search(false)
    expect(shut.found, `shut gate: no way (${JSON.stringify({ found: shut.found, unfinished: shut.unfinished, states: shut.states })})`).toBe(false)
    expect(shut.unfinished, `shut gate: unfinished (${shut.unfinished})`).toBeNull()
    expect(shut.exhausted, 'shut gate: the frontier empties').toBe(true)
    const open = search(true)
    expect(open.found, `gate tiles out: the way over the belt is found (${JSON.stringify({ found: open.found, unfinished: open.unfinished, states: open.states })})`).toBe(true)
    expect(open.unfinished).toBeNull()
  })

  it('control: a one-tile blade in a corridor has to be waited out — the same search finds the way while it is in', () => {
    // Start at col 1, the blade at col 5 in the floor row, the flag at col 8: the only crossing is
    // during the blade's in frames (90 of every 180), so the way has to wait for them.
    const rows = ['##########', '..........', '..........', '..........', '.S...z..F.', '##########']
    const ctrl = noEchoWorld(rows, { ...rules, echoRooms: undefined }, [])
    const r = searchNoEcho({
      starts: [startAtPlace(ctrl, { col: 1, row: 5, height: 14 }, 0)],
      target: (s) => s.goalReached,
      keyMeter: false,
      fullMeter: true,
      holdFrames: [6],
      maxStates: 200_000,
      maxMs: 60_000,
      maxFrames: 400,
    })
    expect(r.found, `blade control: the search waits for the blade and crosses (${JSON.stringify({ found: r.found, unfinished: r.unfinished, states: r.states })})`).toBe(true)
    expect(r.unfinished).toBeNull()
  })

  it('every seed of every step stands clear of solid ground on his floor, small and Super', () => {
    for (let room = 2; room <= 5; room++) expectSeedsClear(world, room, `step ${room - 1}`)
  })
})
