import { describe, expect, it } from 'vitest'
import { SPRINT_MAX, WALK_MAX } from '../physics/constants.ts'
import { NO_INPUT } from '../physics/player.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { createSim, stepSim, type SimInput, type SimRules } from './sim.ts'

// In a level with `echoByRunKey` the run key picks a momentum Echo's speed: held at the press, the Echo
// keeps Pip's; not held, it moves at a walk at most. Driven through the real step with real inputs.

const IDLE: SimInput = { ...NO_INPUT, echoPressed: false }
const MAP = parseLevel([...Array.from({ length: 11 }, () => '.'.repeat(60)), 'S' + '.'.repeat(58) + 'F', '#'.repeat(60)])
const BY_KEY: SimRules = { momentumEcho: true, echoByRunKey: true }

/** Run `frames` frames one way, jump, and press Echo in the air. The Echo's speed, and Pip's then. */
function echoAfter(rules: SimRules, keys: Partial<SimInput>, frames: number, runAtPress: boolean): { echo: number; pip: number } {
  const sim = createSim(MAP, undefined, rules)
  sim.player.x = 400
  for (let f = 0; f < 5; f++) stepSim(sim, IDLE)
  for (let f = 0; f < frames; f++) stepSim(sim, { ...IDLE, ...keys })
  for (let t = 0; t < 8; t++) stepSim(sim, { ...IDLE, ...keys, jump: true, jumpPressed: t === 0 })
  const pip = sim.player.vx
  stepSim(sim, { ...IDLE, ...keys, jump: true, sprint: runAtPress, echoPressed: true })
  return { echo: sim.field.echoes[0].vx ?? 0, pip }
}

describe('the run key picks the Echo’s speed', () => {
  it('not held, the Echo walks, however fast Pip is and whichever way he goes', () => {
    const right = echoAfter(BY_KEY, { right: true, sprint: true }, 100, false)
    expect(right.pip).toBe(SPRINT_MAX)
    expect(right.echo).toBe(WALK_MAX)
    const left = echoAfter(BY_KEY, { left: true }, 40, false)
    expect(left.pip).toBeLessThan(-WALK_MAX)
    expect(left.echo).toBe(-WALK_MAX)
  })

  it('not held, a Pip slower than a walk leaves an Echo as slow as he is, and a standing one a standing Echo', () => {
    const slow = echoAfter(BY_KEY, { right: true }, 1, false)
    expect(slow.pip).toBeGreaterThan(0)
    expect(slow.pip).toBeLessThan(WALK_MAX)
    expect(slow.echo).toBe(slow.pip)
    expect(echoAfter(BY_KEY, {}, 0, false).echo).toBe(0)
    expect(echoAfter(BY_KEY, {}, 0, true).echo).toBe(0)
  })

  it('held, the Echo keeps Pip’s speed', () => {
    const fast = echoAfter(BY_KEY, { right: true, sprint: true }, 100, true)
    expect(fast.echo).toBe(SPRINT_MAX)
    const run = echoAfter(BY_KEY, { right: true }, 40, true)
    expect(run.echo).toBe(run.pip)
    expect(run.echo).toBeGreaterThan(WALK_MAX)
  })

  it('without the flag a momentum Echo keeps his speed with or without the key', () => {
    for (const held of [true, false]) {
      const outcome = echoAfter({ momentumEcho: true }, { right: true, sprint: true }, 100, held)
      expect(outcome.echo).toBe(SPRINT_MAX)
    }
  })

  it('without a momentum Echo the flag does nothing: the Echo stands', () => {
    const sim = createSim(MAP, undefined, { echoByRunKey: true })
    for (let f = 0; f < 30; f++) stepSim(sim, { ...IDLE, right: true })
    for (let t = 0; t < 9; t++) stepSim(sim, { ...IDLE, right: true, jump: true, jumpPressed: t === 0, echoPressed: t === 8 })
    expect(sim.field.echoes[0].vx).toBeUndefined()
  })
})
