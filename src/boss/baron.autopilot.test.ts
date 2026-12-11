import { describe, expect, it } from 'vitest'
import { bossInput, createBaronSim, runBaronAutopilot } from './baron.autopilot.ts'
import { stepSim } from '../game/sim.ts'

/**
 * The scripted player beats the Clockwork Baron through the real `stepSim`: three phases, nine hits,
 * every one an Echo use. The run is deterministic, so a failure is reproducible from the policy
 * alone. The no-damage bar (`damageTaken === 0`) is not met yet — the run takes a few contact frames
 * and one death — so that clause is asserted as a reading, not as a pass.
 */
describe('the boss autopilot', () => {
  it('is deterministic: the same run twice gives the same result', () => {
    const a = runBaronAutopilot(900)
    const b = runBaronAutopilot(900)
    expect(a).toEqual(b)
  })

  it('clears phase 1 through the real step, three hits on the gear', () => {
    const run = runBaronAutopilot(1200)
    expect(run.hits).toBeGreaterThanOrEqual(3)
    expect(run.phases).toContain(0)
    // It reached phase 2, which only happens on the third phase-1 hit.
    expect(run.phases).toContain(1)
  })

  it('reaches phase 2 through the real piston', () => {
    const run = runBaronAutopilot(4000)
    // Phase 2 is reached — that is the third phase-1 hit. Landing phase-2 hits is still open.
    expect(run.phases).toContain(1)
  })

  it('clears all three phases and wins the fight without taking damage', () => {
    const run = runBaronAutopilot(8000)
    // SC6's bar: 9 hits landed, `damageTaken === 0`, and the 9th-hit hand-off reached.
    expect(run.won).toBe(true)
    expect(run.hits).toBe(9)
    expect(run.damageTaken).toBe(0)
    expect(run.phases).toEqual([0, 1, 2])
    // The defeat → goalReached hand-off runs in the real `stepSim`: the 9th hit sets the flag the
    // finish path reads. A regression there would leave the fight won but the level unfinished.
    expect(run.goalReached).toBe(true)
  })

  it('clears phase 1 without taking damage', () => {
    const run = runBaronAutopilot(400)
    // The hop is timed to the wave's telegraph, so the first phase is a clean clear.
    expect(run.phases).toContain(1)
    expect(run.damageTaken).toBe(0)
  })
})

describe('the Echo-free and intro windows, driven through the real step', () => {
  it('loses no boss hp with the Echo key masked, for the full 1800-frame window', () => {
    const { sim, field } = createBaronSim()
    const scratch = { x: 0, y: 0, w: 0, h: 0 }
    for (let f = 0; f < 1800; f += 1) {
      const input = bossInput(sim, field.state, scratch)
      // Mask the Echo key: the player never places one, so no phase can be hurt.
      stepSim(sim, { ...input, echoPressed: false })
    }
    expect(field.status().hitsLanded).toBe(0)
  })

  it('takes no damage through the phase-2 intro, driven with a passive player', () => {
    const { sim, field } = createBaronSim()
    const scratch = { x: 0, y: 0, w: 0, h: 0 }
    // Reach phase 2, where the intro stage runs, then stand still through it.
    let guard = 0
    while (field.status().phase === 0 && guard < 6000) {
      stepSim(sim, bossInput(sim, field.state, scratch))
      guard += 1
    }
    expect(field.status().phase).toBe(1)
    expect(field.status().intro).toBe(true)
    const still = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
    for (let f = 0; f < 700 && field.status().intro; f += 1) stepSim(sim, still)
    expect(field.status().damageTaken).toBe(0)
  })
})
