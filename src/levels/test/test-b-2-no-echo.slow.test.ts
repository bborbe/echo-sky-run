// B-2 "The Sleeping Fountain": the controls of the no-Echo search (the steps themselves are one slow
// file per step, test-b-2-no-echo-step-*.slow.test.ts), each on a small room so it stays under a
// minute on GitHub:
//
//  - the same search crosses a two-tile gap: a way found when there is one;
//  - a crossing that needs a charged sprint: a 10-tile gap that a running start with a held walking
//    jump falls into (and a walking take-off with the sprint pressed only in the air falls short too),
//    crossed only with the sprint pressed on the take-off frame itself (the sprint jump); the replay
//    asserts the take-off is at sprint speed;
//  - a crossing from rest found with a short jump: the found way presses jump in a move shorter than
//    6 frames, and the replay asserts the jump is released in the air (a cut jump, not a held one);
//  - a target only a held jump reaches: a ledge 48 px up (a 1, 2 or 6 frame jump rises 33 to 44 px);
//    the found way holds the jump through the air (a press block followed by a held block), and the
//    same way with the hold cut short never reaches the ledge;
//  - the bed trick of step 2: a small crop of the room around the upper pool (rows 13-19, cols 36-56)
//    with the old bed at (47,16-17) solid — the search finds the way over the brink onto the bed and
//    onto the far bank — and with the built tiles (water at (47,16-17)) the frontier empties;
//  - every seed of every step stands clear of solid ground on his floor.
//
// It is a search over sampled inputs and rounded states; an unfinished search fails the test.

import { describe, expect, it } from 'vitest'
import { stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { TILE } from '../../physics/constants.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import { LEVEL_ROWS } from './test-b-2.level.ts'
import { noEchoWorld, searchNoEcho, startAtPlace, type NoEchoWorld } from '../../toolkit/no-echo-ways.ts'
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

  /** One replayed frame: the input it ran and the player's state after it (snapshotted). */
  type Frame = { input: SimInput; grounded: boolean; x: number; y: number; feet: number; vx: number; power: string }
  /** Replay a found way on a fresh start: each frame's input and the player's state after it, and the final sim. */
  function replay(ctrl: NoEchoWorld, start: SimState, moves: readonly { hold: number; input: SimInput }[]): { frames: Frame[]; end: SimState } {
    void ctrl
    const s = cloneSim(start) as any
    const frames: Frame[] = []
    for (const m of moves) {
      for (let h = 0; h < m.hold; h++) {
        const input = h === 0 ? m.input : { ...m.input, jumpPressed: false }
        stepSim(s, input)
        frames.push({ input, grounded: s.player.grounded, x: s.player.x, y: s.player.y, feet: s.player.y + s.player.h, vx: s.player.vx, power: s.power })
      }
    }
    return { frames, end: s }
  }

  it('control: a crossing that needs a charged sprint — a 10-tile gap; only a take-off at sprint speed crosses, and the replay asserts it', () => {
    // Floor cols 0-2, a 10-tile bottomless gap at 3-12 (160 px), floor from 13; the goal at 13. A
    // running start with a held walking jump reaches 108 px + the 12 px body = 120 px; a walking
    // take-off with the sprint pressed only in the air reaches 140.6 + 12 = 152.6 px — both short of
    // the 160 px gap. A sprint take-off (the sprint pressed on the jump frame: the higher sprint jump
    // and 3 px/f) reaches 171 + 12 = 183 px: the gap needs the sprint on the take-off itself.
    const rows = ['...............', '...............', '...............', '.S...........F.', '###..........##']
    const ctrl = noEchoWorld(rows, { ...rules, echoRooms: undefined }, [])
    const start = startAtPlace(ctrl, { col: 2, row: 4, height: 14 }, 0)
    const r = searchNoEcho({
      starts: [start],
      target: (s) => s.goalReached,
      keyMeter: false,
      fullMeter: true,
      holdFrames: [6],
      trace: true,
      maxStates: 600_000,
      maxMs: 120_000,
      maxFrames: 200,
    })
    expect(r.found, `sprint control: the search crosses the 10-tile gap (${JSON.stringify({ found: r.found, unfinished: r.unfinished, states: r.states })})`).toBe(true)
    expect(r.unfinished).toBeNull()
    const moves = r.path ?? []
    const pressAt = moves.findIndex((m) => m.input.jumpPressed)
    expect(pressAt, 'the way jumps').toBeGreaterThanOrEqual(0)
    expect(moves[pressAt]!.input.sprint, 'the found way sprints on the take-off frame').toBe(true)
    // The replay crosses the gap: the sprint jump (the sprint pressed on the jump frame) carries him over.
    const { end } = replay(ctrl, start, moves)
    expect(end.goalReached, 'the replay crosses the gap').toBe(true)
    expect(end.deaths, 'the replay crosses without dying').toBe(0)
    // The negative controls: a running start from the left end of the floor, the jump pressed at the
    // ledge's edge and held for the whole flight. Walking: he falls in. Sprint only in the air: short.
    for (const airSprint of [false, true]) {
      const w = startAtPlace(ctrl, { col: 0, row: 4, height: 14 }, 0) as any
      w.player.x = 0
      w.player.y = 4 * TILE - w.player.h
      w.player.vx = 0
      w.player.grounded = true
      w.player.meter = 112
      const edge = 3 * TILE - 12
      let started = false
      for (let i = 0; i < 300 && w.deaths === 0 && !w.goalReached; i++) {
        const jump = started || w.player.x >= edge - 0.5
        const pressed = jump && !started
        if (pressed) started = true
        stepSim(w, { left: false, right: true, jump, jumpPressed: pressed, sprint: airSprint && started && !pressed, echoPressed: false })
      }
      expect(w.goalReached, `${airSprint ? 'a walking take-off with the sprint only in the air' : 'a running start with a held walking jump'} does not cross the 10-tile gap`).toBe(false)
      expect(w.deaths, `${airSprint ? 'the walking take-off with the air sprint' : 'the running-start walking jump'} falls into the gap`).toBeGreaterThan(0)
    }
  })

  it('control: a crossing from rest found with a short jump — the found way presses jump in a move shorter than 6 frames, and the replay asserts the release', () => {
    // A 1-tile ledge with a wall on its left (col 0), a 1-tile gap, a 1-tile platform at col 3 and a pit
    // after; the goal tile above the platform. From rest on the ledge, a tap hop (1 or 2 frames held)
    // lands on the platform; the search finds it and its way presses jump in a short move (a 6-frame
    // jump with the direction held off for one block lands at the same distance as a tap from rest:
    // 34.9 px both, so tile geometry cannot force a tap; this control shows the sampled short jump
    // inputs are used and the jump is released in the air, not held through the flight).
    const rows = ['#...........', '#...........', '#...........', '#S.F........', '##.#........']
    const ctrl = noEchoWorld(rows, { ...rules, echoRooms: undefined }, [])
    const start = startAtPlace(ctrl, { col: 1, row: 4, height: 14 }, 0)
    const target = (s: SimState): boolean => s.player.grounded && s.player.x < 4 * TILE && s.player.x + 12 > 3 * TILE && s.player.y + s.player.h === 4 * TILE
    const r = searchNoEcho({
      starts: [start],
      target,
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
    const pressAt = moves.findIndex((m) => m.input.jumpPressed)
    expect(pressAt, 'the way jumps').toBeGreaterThanOrEqual(0)
    expect(moves[pressAt]!.hold, 'the jump is pressed in a move shorter than 6 frames').toBeLessThan(6)
    // The replay: after the press the jump is released in the air (a frame with jump false before landing).
    const { frames, end } = replay(ctrl, start, moves)
    let pressed = false
    let releasedInAir = false
    for (const f of frames) {
      if (f.input.jumpPressed) pressed = true
      else if (pressed && !f.input.jump && !f.grounded) releasedInAir = true
    }
    expect(releasedInAir, `the replay releases the jump in the air (moves ${moves.map((m) => `${m.hold}:${m.input.jumpPressed ? 'J' : m.input.jump ? 'h' : '-'}`).join(' ')})`).toBe(true)
    expect(target(end), 'the replay lands on the platform').toBe(true)
  })

  it('control: a target only a held jump reaches — a ledge 48 px up; the found way holds the jump through the air and a cut hold never reaches it', () => {
    // A 3-tile-high ledge (top 48 px above the floor) at cols 4-6. A 1, 2 or 6 frame jump rises 33 to
    // 44 px; only a held jump (the press block plus at least one held block) rises the 48 px and over.
    // The goal tile sits far right, so the target is standing on the ledge, not a mid-air touch.
    const rows = ['.........F', '....###...', '....###...', 'S.........', '##########']
    const ctrl = noEchoWorld(rows, { ...rules, echoRooms: undefined }, [])
    const start = startAtPlace(ctrl, { col: 0, row: 4, height: 14 }, 0)
    const onLedge = (s: SimState): boolean => s.player.grounded && s.player.y + s.player.h === 16 && s.player.x + 12 > 4 * TILE && s.player.x < 7 * TILE
    const r = searchNoEcho({
      starts: [start],
      target: onLedge,
      keyMeter: false,
      fullMeter: true,
      holdFrames: [1, 2, 6],
      trace: true,
      maxStates: 400_000,
      maxMs: 60_000,
      maxFrames: 200,
    })
    expect(r.found, `held-jump control: the search reaches the ledge (${JSON.stringify({ found: r.found, unfinished: r.unfinished, states: r.states })})`).toBe(true)
    expect(r.unfinished).toBeNull()
    const moves = r.path ?? []
    const pressAt = moves.findIndex((m) => m.input.jumpPressed)
    expect(pressAt, 'the way jumps').toBeGreaterThanOrEqual(0)
    // The held jump: after the press block, an air block with jump still held.
    expect(moves[pressAt + 1]?.input.jump, `the jump is held after the press block (moves ${moves.map((m) => `${m.hold}:${m.input.jumpPressed ? 'J' : m.input.jump ? 'h' : '-'}`).join(' ')})`).toBe(true)
    expect(onLedge(replay(ctrl, start, moves).end), 'the replay reaches the ledge').toBe(true)
    // The same way with the held blocks released: the cut jump never reaches the ledge.
    const cut = moves.map((m, i) => (i > pressAt && !m.input.jumpPressed ? { ...m, input: { ...m.input, jump: false } } : m))
    const cutEnd = replay(ctrl, start, cut).end
    expect(onLedge(cutEnd), 'a cut hold never reaches the ledge').toBe(false)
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
