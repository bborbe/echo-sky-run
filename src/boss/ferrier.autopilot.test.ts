import { describe, expect, it } from 'vitest'
import { runFerrierAutopilot } from './ferrier.autopilot.ts'
import { FERRIER_HITS_TOTAL } from './ferrier.ts'

// SC5: the autopilot clears the Ferrier with no hits. The bar is not "survivable" but "readable" — a
// fight that can only be finished by taking damage fails, and the counter is the fight's own
// `damageTaken`, not a test-local variable.

describe('the Ferrier autopilot', () => {
  const run = runFerrierAutopilot()

  it('clears all three phases', () => {
    expect(run.won).toBe(true)
    expect(run.phases).toEqual([0, 1, 2])
  })

  it('lands every hit the fight needs', () => {
    expect(run.hits).toBe(FERRIER_HITS_TOTAL)
  })

  it('takes no hits at all', () => {
    expect(run.damageTaken).toBe(0)
  })

  it('is deterministic: the same run twice gives the same frame count', () => {
    expect(runFerrierAutopilot().frames).toBe(run.frames)
  })

  it('cannot finish the fight with world 1’s static Echo', () => {
    // SC3's failing variant, driven through the same scripted player and the same level: with the
    // momentum rule off the Echo never leaves where it was placed, so the pit is uncrossable and not
    // one hit lands. Without this the passing run above would prove only that the bot can play.
    const staticRun = runFerrierAutopilot(12000, false)
    expect(staticRun.won).toBe(false)
    expect(staticRun.hits).toBe(0)
  })
})
