import { describe, expect, it } from 'vitest'
import { runBaronAutopilot } from './baron.autopilot.ts'

/**
 * The scripted player's state today. Phase 1 clears; the phase-2 jam beat does not yet land, so this
 * file pins what is true — determinism and a real phase-1 clear through `stepSim` — rather than a
 * win the policy cannot reach. The full-fight test lands with the jam beat.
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

  it('takes real damage, so the run is a fight and not a no-op', () => {
    const run = runBaronAutopilot(1200)
    expect(run.damageTaken).toBeGreaterThan(0)
  })
})
