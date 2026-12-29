// The no-Echo search's trace: the way it returns from a seed to a found target. A hit whose rounded
// key is already known — even its own predecessor's key — never overwrites a parent, the walk back is
// bounded, and the way ends at the target when replayed on the real simulation.

import { describe, expect, it } from 'vitest'
import { stepSim } from '../game/sim.ts'
import { noEchoWorld, searchNoEcho, startAtPlace } from './no-echo-ways.ts'

const rules = { echoRooms: undefined } as never

describe('searchNoEcho trace', () => {
  it('a hit that rounds to its own predecessor key returns a finite way whose replay reaches the target', () => {
    // On the flat floor the first steps move under 0.5 px: the target is met while the rounded x key
    // (x / 2) is still the seed's own key, so the hit's key equals its predecessor's.
    const rows = ['........', '........', '........', 'S......F', '########']
    const world = noEchoWorld(rows, rules, [])
    const start = startAtPlace(world, { col: 0, row: 4, height: 14 }, 0)
    const x0 = start.player.x
    const target = (s: { player: { x: number } }): boolean => s.player.x > x0 + 0.2
    const r = searchNoEcho({ starts: [start], target, trace: true, maxStates: 50_000, maxMs: 30_000 })
    expect(r.found, 'the target is reached').toBe(true)
    expect(r.path, 'a traced way is returned').not.toBeNull()
    expect(r.path!.length, 'the way is finite and short').toBeGreaterThan(0)
    expect(r.path!.length).toBeLessThanOrEqual(4)
    // Replay the way on the real simulation: it reaches the target.
    const replay = startAtPlace(world, { col: 0, row: 4, height: 14 }, 0)
    for (const move of r.path!) {
      stepSim(replay, move.input)
      for (let h = 1; h < move.hold; h++) stepSim(replay, { ...move.input, jumpPressed: false })
    }
    expect(target(replay), 'the replayed way ends at the target').toBe(true)
  })

  it('a longer traced way over a two-tile gap replays to the goal', () => {
    const rows = ['........................', '........................', '........................', 'S......................F', '####..##################']
    const world = noEchoWorld(rows, rules, [])
    const start = startAtPlace(world, { col: 0, row: 4, height: 14 }, 0)
    const r = searchNoEcho({ starts: [start], target: (s) => s.goalReached, trace: true, maxStates: 200_000, maxMs: 60_000 })
    expect(r.found, 'the gap is crossed').toBe(true)
    expect(r.unfinished).toBeNull()
    const replay = startAtPlace(world, { col: 0, row: 4, height: 14 }, 0)
    for (const move of r.path!) {
      stepSim(replay, move.input)
      for (let h = 1; h < move.hold; h++) stepSim(replay, { ...move.input, jumpPressed: false })
    }
    expect(replay.goalReached, 'the replayed way reaches the goal').toBe(true)
  })
})
