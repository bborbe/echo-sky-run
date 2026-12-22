/**
 * The solver on a level that places a prop.
 *
 * Before this, `solve()` refused any level carrying a prop: it returned
 * `inconclusive — unsupported: level has props (frame-dependent geometry), and \`frames\` is not in the
 * state key`, so every reachability line on 1-3 and 1-4 read `unverified` and `make level-check`
 * proved nothing on exactly the levels the game is about. These tests pin the replacement: the solver
 * searches, its completion replays, and the prop phase is in the exact key.
 *
 * The key assertions are the load-bearing half. The exact search is what is allowed to say
 * `unreachable`, so an incomplete key there would turn a missed completion into a false verdict — the
 * one output this tool must never produce. `stateKey` is asserted directly rather than only through a
 * search, because the foothold finder is frame-blind by design and succeeds on every small room, so a
 * solver-level comparison would never reach the key under test.
 */

import { describe, expect, it } from 'vitest'
import { createSim, stepSim } from '../game/sim.ts'
import { LEVEL_ROWS as PISTON_GYM } from '../levels/test/test-piston-gym.level.ts'
import { LEVEL_ROWS as PISTON_TRAP } from '../levels/test/test-piston-trap.level.ts'
import { LEVEL_ROWS as PROPS } from '../levels/test/test-props.level.ts'
import { LEVEL_ROWS as WINDMILL_GYM } from '../levels/test/test-windmill-gym.level.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { PROP_PHASE_F, solve, stateKey } from './reachability.ts'

/** A prop-free room, so the "frames stay out of the key" half has something to assert against. */
const PROP_FREE = ['########', '#......#', '#S....F#', '########'] as const

function goalResult(rows: readonly string[], frameBlind?: boolean) {
  return solve({ rows, target: { kind: 'goal' }, echo: false, strip: true, frameBlind, rules: {} })
}

describe('solve() on a level that places a prop', () => {
  it('searches a windmill level instead of refusing it as unsupported', () => {
    const result = goalResult(WINDMILL_GYM)
    // The defect this replaces: `inconclusive` with an `unsupported:` reason and 0 states searched.
    expect(result.reason ?? '').not.toContain('unsupported')
    expect(result.verdict).toBe('reachable')
    expect(result.stats.visited).toBeGreaterThan(0)
  })

  it.each([['trap', PISTON_TRAP], ['gym', PISTON_GYM], ['props', PROPS]] as const)('searches the piston level %s instead of refusing it as unsupported', (_, rows) => {
    const result = goalResult(rows)
    expect(result.reason ?? '').not.toContain('unsupported')
    expect(result.verdict).toBe('reachable')
  })

  it('returns a completion the replay reproduces, so `reachable` is a proof', () => {
    const result = goalResult(WINDMILL_GYM)
    expect(result.inputs).not.toBeNull()
    const sim = createSim(parseLevel(WINDMILL_GYM))
    for (const input of result.inputs ?? []) stepSim(sim, input)
    expect(sim.goalReached).toBe(true)
    expect(sim.deaths).toBe(0)
  })
})

describe('the exact state key on a prop-bearing level', () => {
  /** A prop level's sim with its clock moved, leaving every other field untouched. */
  function atFrame(rows: readonly string[], frames: number) {
    const sim = createSim(parseLevel(rows))
    sim.frames = frames
    return sim
  }

  it('carries the prop cycle phase, so two states the cycle tells apart are two states', () => {
    const base = stateKey(atFrame(WINDMILL_GYM, 0))
    // A whole cycle later is the same prop geometry, so the same key.
    expect(stateKey(atFrame(WINDMILL_GYM, PROP_PHASE_F))).toBe(base)
    // One frame on is not: a windmill tread has moved.
    expect(stateKey(atFrame(WINDMILL_GYM, 1))).not.toBe(base)
  })

  it('keys the phase only when the level actually carries a prop', () => {
    // Prop-free: the frame must not enter the key, or dedup collapses.
    expect(stateKey(atFrame(PROP_FREE, 0))).toBe(stateKey(atFrame(PROP_FREE, 1)))
    expect(stateKey(atFrame(PROP_FREE, 0))).toBe(stateKey(atFrame(PROP_FREE, PROP_PHASE_F - 1)))
  })

  it('leaves the frame out when asked to, which is what the frame-blind control runs on', () => {
    // The test seam SC7's negative control needs: the same sim at two phases collapses to one key.
    const a = stateKey(atFrame(WINDMILL_GYM, 0), false)
    const b = stateKey(atFrame(WINDMILL_GYM, 1), false)
    expect(b).toBe(a)
    // …and the sound key does not collapse them, which is the whole point.
    expect(stateKey(atFrame(WINDMILL_GYM, 1))).not.toBe(stateKey(atFrame(WINDMILL_GYM, 0)))
  })

  it('does not let the phase leak into a prop-free key even when the flag is on', () => {
    const sim = atFrame(PROP_FREE, 0)
    sim.frames = 1
    expect(stateKey(sim)).toBe(stateKey(atFrame(PROP_FREE, 0)))
  })

  it('encodes a piston-carried y, which is off the 1/32 lattice', () => {
    // A piston carries its rider PISTON_EXTEND_PX / PISTON_HALF_F = 48/60 = 4/5 px per frame, so after
    // three carried frames Pip's y is x.4 — off the 1/32 lattice. Before the key moved to lcm(32,5) = 160
    // the exact search threw on the first ride it generated, so it could not search a piston room at all.
    const carried = atFrame(PISTON_GYM, 0)
    carried.player.y = 143.2
    expect(() => stateKey(carried)).not.toThrow()
    expect(() => stateKey(carried, false)).not.toThrow()
  })

  it('still separates two carried states by phase under the sound key, and merges them blind', () => {
    const a = atFrame(PISTON_GYM, 0)
    a.player.y = 143.2
    const b = atFrame(PISTON_GYM, 1)
    b.player.y = 143.2
    expect(stateKey(a)).not.toBe(stateKey(b))
    expect(stateKey(a, false)).toBe(stateKey(b, false))
  })
})

describe('PROP_PHASE_F', () => {
  it('is the joint period of both prop cycles', () => {
    // 120 and 300: neither divides the other, so the joint period is their LCM, not their max.
    expect(PROP_PHASE_F).toBe(600)
    expect(PROP_PHASE_F % 120).toBe(0)
    expect(PROP_PHASE_F % 300).toBe(0)
  })
})
