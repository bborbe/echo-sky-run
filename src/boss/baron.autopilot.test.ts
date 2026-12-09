import { describe, expect, it } from 'vitest'
import { runBaronAutopilot } from './baron.autopilot.ts'

/**
 * The scripted player's state today. It clears phase 1 and lands hits in phase 2 through the real
 * jam, but it cannot yet survive phase 2's attacks — it dies, the checkpoint restores the phase's
 * three hits, and the fight stalls. This file pins what is true rather than a win the policy cannot
 * reach; the full-fight and no-damage runs land when the survival policy does.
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

  it('takes real damage, so the run is a fight and not a no-op', () => {
    const run = runBaronAutopilot(1200)
    expect(run.damageTaken).toBeGreaterThan(0)
  })
})
