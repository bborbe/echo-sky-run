// B-3 "The Clockmaker's Yard": the controls of the no-Echo search, each on a small room, plus the
// step 3 control: with its gate at col 79 taken out the search finds the way through the tunnel to
// the flag at (81,15).
//
//  - the same search crosses a two-tile gap: a way found when there is one;
//  - a crossing that needs a charged sprint: a 10-tile gap, only a take-off with the sprint pressed on
//    the jump frame crosses (a walking run + held jump and a walking take-off with the sprint only in
//    the air fall short);
//  - a crossing from rest found with a short jump: the found way presses jump in a move shorter than 6
//    frames and the replay asserts the release in the air;
//  - a target only a held jump reaches: a ledge 48 px up;
//  - a belt carries a standing player: the room's belt move (step 1, 2, 5, 6);
//  - a one-way board can be jumped up through: the room's board move (step 4, 5);
//  - step 3: with its gate at col 79 taken out the way to the flag at (81,15) is found again;
//  - every seed of every step stands clear of solid ground on his floor.
//
// It is a search over sampled inputs and rounded states; an unfinished search fails the test.

import { describe, expect, it } from 'vitest'
import { stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { TILE } from '../../physics/constants.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import { noEchoWorld, searchNoEcho, startAtPlace, startsAtFlag, type NoEchoWorld } from '../../toolkit/no-echo-ways.ts'
import { LEVEL_ROWS } from './test-b-3.level.ts'
import { BLADE_FREE_ROWS, expectSeedsClear, rules, targetFor, world } from './test-b-3-no-echo-shared.ts'

describe('B-3 no-Echo search controls: a search over sampled inputs and rounded states', () => {
  type Frame = { input: SimInput; grounded: boolean; x: number; feet: number; vx: number; power: string }
  function replay(start: SimState, moves: readonly { hold: number; input: SimInput }[]): { frames: Frame[]; end: SimState } {
    const s = cloneSim(start) as any
    const frames: Frame[] = []
    for (const m of moves) {
      for (let h = 0; h < m.hold; h++) {
        const input = h === 0 ? m.input : { ...m.input, jumpPressed: false }
        stepSim(s, input)
        frames.push({ input, grounded: s.player.grounded, x: s.player.x, feet: s.player.y + s.player.h, vx: s.player.vx, power: s.power })
      }
    }
    return { frames, end: s }
  }

  it('control: the same search crosses a two-tile gap', () => {
    const rows = ['........................', '........................', '........................', 'S......................F', '####..##################']
    const ctrl = noEchoWorld(rows, { ...rules, echoRooms: undefined }, [])
    const r = searchNoEcho({ starts: [startAtPlace(ctrl, { col: 0, row: 4, height: 14 }, 0)], target: (s) => s.goalReached, maxStates: 200_000, maxMs: 60_000 })
    expect(r.found, `control two-tile gap: ${JSON.stringify({ found: r.found, unfinished: r.unfinished, states: r.states })}`).toBe(true)
    expect(r.unfinished).toBeNull()
  })

  it('control: a crossing that needs a charged sprint — a 10-tile gap; only a take-off with the sprint pressed on the jump frame crosses', () => {
    const rows = ['...............', '...............', '...............', '.S...........F.', '###..........##']
    const ctrl = noEchoWorld(rows, { ...rules, echoRooms: undefined }, [])
    const start = startAtPlace(ctrl, { col: 2, row: 4, height: 14 }, 0)
    const r = searchNoEcho({ starts: [start], target: (s) => s.goalReached, keyMeter: false, fullMeter: true, holdFrames: [6], trace: true, maxStates: 600_000, maxMs: 120_000, maxFrames: 200 })
    expect(r.found, `sprint control: ${JSON.stringify({ found: r.found, unfinished: r.unfinished, states: r.states })}`).toBe(true)
    expect(r.unfinished).toBeNull()
    const moves = r.path ?? []
    const pressAt = moves.findIndex((m) => m.input.jumpPressed)
    expect(pressAt, 'the way jumps').toBeGreaterThanOrEqual(0)
    expect(moves[pressAt]!.input.sprint, 'the sprint is pressed on the take-off frame').toBe(true)
    const { end } = replay(start, moves)
    expect(end.goalReached, 'the replay crosses the gap').toBe(true)
    expect(end.deaths, 'the replay crosses without dying').toBe(0)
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
      expect(w.deaths, 'falls into the gap').toBeGreaterThan(0)
    }
  })

  it('control: a crossing from rest found with a short jump — the found way presses jump in a move shorter than 6 frames and releases it in the air', () => {
    const rows = ['#...........', '#...........', '#...........', '#S.F........', '##.#........']
    const ctrl = noEchoWorld(rows, { ...rules, echoRooms: undefined }, [])
    const start = startAtPlace(ctrl, { col: 1, row: 4, height: 14 }, 0)
    const target = (s: SimState): boolean => s.player.grounded && s.player.x < 4 * TILE && s.player.x + 12 > 3 * TILE && s.player.y + s.player.h === 4 * TILE
    const r = searchNoEcho({ starts: [start], target, keyMeter: false, fullMeter: true, holdFrames: [1, 2, 6], trace: true, maxStates: 400_000, maxMs: 60_000, maxFrames: 200 })
    expect(r.found, `tap control: ${JSON.stringify({ found: r.found, unfinished: r.unfinished, states: r.states })}`).toBe(true)
    expect(r.unfinished).toBeNull()
    const moves = r.path ?? []
    const pressAt = moves.findIndex((m) => m.input.jumpPressed)
    expect(pressAt).toBeGreaterThanOrEqual(0)
    expect(moves[pressAt]!.hold, 'the jump is pressed in a move shorter than 6 frames').toBeLessThan(6)
    const { frames, end } = replay(start, moves)
    let pressed = false
    let releasedInAir = false
    for (const f of frames) {
      if (f.input.jumpPressed) pressed = true
      else if (pressed && !f.input.jump && !f.grounded) releasedInAir = true
    }
    expect(releasedInAir, 'the replay releases the jump in the air').toBe(true)
    expect(target(end), 'the replay lands on the platform').toBe(true)
  })

  it('control: a target only a held jump reaches — a ledge 48 px up', () => {
    const rows = ['.........F', '....###...', '....###...', 'S.........', '##########']
    const ctrl = noEchoWorld(rows, { ...rules, echoRooms: undefined }, [])
    const start = startAtPlace(ctrl, { col: 0, row: 4, height: 14 }, 0)
    const onLedge = (s: SimState): boolean => s.player.grounded && s.player.y + s.player.h === 16 && s.player.x + 12 > 4 * TILE && s.player.x < 7 * TILE
    const r = searchNoEcho({ starts: [start], target: onLedge, keyMeter: false, fullMeter: true, holdFrames: [1, 2, 6], trace: true, maxStates: 400_000, maxMs: 60_000, maxFrames: 200 })
    expect(r.found, `held-jump control: ${JSON.stringify({ found: r.found, unfinished: r.unfinished, states: r.states })}`).toBe(true)
    expect(r.unfinished).toBeNull()
    const moves = r.path ?? []
    const pressAt = moves.findIndex((m) => m.input.jumpPressed)
    expect(pressAt).toBeGreaterThanOrEqual(0)
    expect(moves[pressAt + 1]?.input.jump, 'the jump is held after the press block').toBe(true)
    expect(onLedge(replay(start, moves).end), 'the replay reaches the ledge').toBe(true)
    const cut = moves.map((m, i) => (i > pressAt && !m.input.jumpPressed ? { ...m, input: { ...m.input, jump: false } } : m))
    expect(onLedge(replay(start, cut).end), 'a cut hold never reaches the ledge').toBe(false)
  })

  it('control: a belt strip over the pit is crossed — the room\'s belt move, and a standing player is carried right at 1 px/f', () => {
    // A belt strip at cols 3-6 carries a standing player right at 1 px/f to the far floor; the search
    // crosses the strip (found and replayed), and a sim standing still on the belt is carried.
    const rows = ['..............', '..............', '..............', '.S..........F.', '###>>>>#######']
    const ctrl = noEchoWorld(rows, { ...rules, echoRooms: undefined }, [])
    const start = startAtPlace(ctrl, { col: 1, row: 4, height: 14 }, 0)
    const r = searchNoEcho({ starts: [start], target: (s) => s.goalReached, keyMeter: false, fullMeter: true, holdFrames: [6], trace: true, maxStates: 200_000, maxMs: 60_000, maxFrames: 300 })
    expect(r.found, `belt control: ${JSON.stringify({ found: r.found, unfinished: r.unfinished, states: r.states })}`).toBe(true)
    expect(r.unfinished).toBeNull()
    expect(replay(start, r.path ?? []).end.goalReached, 'the replay crosses the belt strip').toBe(true)
    const s = startAtPlace(ctrl, { col: 4, row: 4, height: 14 }, 0) as any
    s.player.x = 4 * TILE + 2
    s.player.y = 4 * TILE - s.player.h
    s.player.vx = 0
    s.player.grounded = true
    const x0 = s.player.x
    for (let i = 0; i < 30; i++) stepSim(s, { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false })
    expect(s.player.x - x0, 'a standing player is carried right at 1 px/f').toBeGreaterThan(20)
  })

  it('control: a one-way board can be jumped up through — the room\'s board move', () => {
    // A board at (2,2): the player jumps up through it from the floor and lands on its top; the goal sits in the tile above the board.
    const rows = ['........', '..F.....', '..=.....', '........', 'S#######']
    const ctrl = noEchoWorld(rows, { ...rules, echoRooms: undefined }, [])
    const r = searchNoEcho({ starts: [startAtPlace(ctrl, { col: 0, row: 4, height: 14 }, 0)], target: (s) => s.goalReached, keyMeter: false, fullMeter: true, holdFrames: [1, 2, 6], trace: true, maxStates: 200_000, maxMs: 60_000, maxFrames: 200 })
    expect(r.found, `board control: ${JSON.stringify({ found: r.found, unfinished: r.unfinished, states: r.states })}`).toBe(true)
    expect(r.unfinished).toBeNull()
  })

  it('control: step 3 with its gate at col 79 taken out is found again by the same search; the at-height flag is claimed from the tunnel floor', () => {
    // On today's rows the tunnel behind the gate at 79 is the only way to the flag at (81,15): the
    // rock at cols 80-81 rows 6-10 closed the old opening over it, so a plain C there is no longer
    // reachable either (the old control of this test found nothing and exhausted). With the gate
    // taken out the same search finds the way again, as step 1's gate 19 in the control below.
    expect(LEVEL_ROWS[15]![79], 'the level carries the gate at col 79').toBe('D')
    expect(LEVEL_ROWS[15]![81], 'the level carries the at-height flag at (81,15)').toBe('f')
    const rows = BLADE_FREE_ROWS.map((r, i) => (i === 15 ? r.slice(0, 79) + '.' + r.slice(80) : r))
    expect(rows[15]![79], 'the gate is taken out').toBe('.')
    expect(rows[15]![81], 'the flag stays as the level has it').toBe('f')
    const w = noEchoWorld(rows, rules, [])
    const next = w.starts[3]!
    const r = searchNoEcho({ starts: startsFor(w, 2, false), target: (s: any) => s.respawn.x >= next * TILE, keyEnemies: () => false, keyMeter: false, fullMeter: true, holdFrames: [6], maxStates: 2_000_000, maxMs: 18 * 60_000, maxFrames: 400 })
    expect(r.found, `step 3 with gate 79 taken out: a way found (${JSON.stringify({ found: r.found, unfinished: r.unfinished, states: r.states })})`).toBe(true)
    expect(r.unfinished).toBeNull()
  }, 20 * 60_000)

  it('control: with its gate taken out each gated step finds its way to the next flag (the target is the next flag, not the bell)', () => {
    // Steps 1, 4 and 5 have a gate (cols 19, 104, 125; step 1 is part 1 variant C); step 3's gate at
    // 79 is its own control above; steps 2 and 6 have none. With the `D` tile removed the same search
    // finds the way: the step target asks the respawn at the next flag.
    for (const [room, gateCol] of [[0, 19], [3, 104], [4, 125]] as const) {
      const rows = BLADE_FREE_ROWS.map((r) => (r[gateCol] === 'D' ? r.slice(0, gateCol) + '.' + r.slice(gateCol + 1) : r))
      const w = noEchoWorld(rows, rules, [])
      const r = searchNoEcho({ starts: startsFor(w, room, false), target: targetFor(w, room), keyEnemies: () => false, keyMeter: false, fullMeter: true, holdFrames: [6], maxStates: 2_000_000, maxMs: 18 * 60_000, maxFrames: 400 })
      expect(r.found, `step ${room + 1} with gate ${gateCol} taken out: a way found (${JSON.stringify({ found: r.found, unfinished: r.unfinished, states: r.states })})`).toBe(true)
      expect(r.unfinished).toBeNull()
    }
  }, 60 * 60_000)

  it('every seed of every step stands clear of solid ground on his floor, small and Super', () => {
    for (let room = 0; room < world.starts.length; room++) expectSeedsClear(world, room, `step ${room + 1}`)
  })
})

function startsFor(w: NoEchoWorld, room: number, big: boolean): SimState[] {
  return startsAtFlag(w, room, big, true)
}
