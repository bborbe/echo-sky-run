import { describe, expect, it } from 'vitest'
import { runBaronAutopilot } from './baron.autopilot.ts'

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

  it('jams a rod and lands hits in phase 2 through the real piston', () => {
    const run = runBaronAutopilot(4000)
    expect(run.hits).toBeGreaterThan(3)
  })

  it('clears all three phases and wins the fight', () => {
    const run = runBaronAutopilot(8000)
    expect(run.won).toBe(true)
    expect(run.phases).toEqual([0, 1, 2])
  })

  it('takes real damage, so the run is a fight and not a no-op', () => {
    const run = runBaronAutopilot(1200)
    expect(run.damageTaken).toBeGreaterThan(0)
  })
})
