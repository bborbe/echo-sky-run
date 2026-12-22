import { describe, expect, it } from 'vitest'
import { runStormwrightAutopilot } from './stormwright.autopilot.ts'
import { STORMWRIGHT_HITS_TOTAL } from './stormwright.ts'

// SC5: the autopilot clears the Stormwright with no hits taken, and the passive baseline takes
// damage — a boss that cannot hurt the player fails.

describe('the Stormwright autopilot', () => {
  const run = runStormwrightAutopilot()

  it('clears all three phases with no hits taken', () => {
    expect(run.won).toBe(true)
    expect(run.phases).toEqual([0, 1, 2])
    expect(run.damageTaken).toBe(0)
    expect(run.hits).toBe(STORMWRIGHT_HITS_TOTAL)
  })

  it('is deterministic: the same run twice gives the same frame count', () => {
    expect(runStormwrightAutopilot().frames).toBe(run.frames)
  })

  it('takes damage when the player takes no avoiding action', () => {
    const passive = runStormwrightAutopilot(6000, true)
    expect(passive.won).toBe(false)
    expect(passive.damageTaken).toBeGreaterThan(0)
  })
})
