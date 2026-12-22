/**
 * The fuzz check (the rating guide's check K) for level 1-3 — the shared driver in
 * `src/toolkit/fuzz.ts`, which all three world-1 levels now run.
 *
 * This file used to carry its own copy of the driver. The copy had drifted in two ways the shared
 * one had already fixed: it drew one shared random value for every input flag, which made `left`
 * and `right` mutually exclusive so the fuzz never moved Pip left — the input shape a soft-lock
 * hides in — and it had no goal guard, so a run that cleared the goal froze by design and the
 * detector reported the finish as a stuck state. Extending the copy would have built the 10,000-run
 * on the buggy generator, so 1-3 joins 1-1 and 1-2 on the shared driver instead.
 *
 * The long run lives in `fuzz-all.slow.test.ts`, gated on `FUZZ_SESSIONS`.
 */

import { describe, expect, it } from 'vitest'
import { LEVEL_ROWS, LEVEL_META } from './level1-3.level.ts'
import { profileRules } from './level-rules.ts'
import { fuzzLevel, WELL_FIXTURE } from '../toolkit/fuzz.ts'

describe('level 1-3 survives random input', () => {
  it('finds no soft-lock, no overlap with a solid, and no crash across seeded runs', () => {
    const findings = fuzzLevel(LEVEL_ROWS, { rulesFor: () => profileRules(LEVEL_META) })
    expect(findings, JSON.stringify(findings)).toEqual([])
  })

  it('has a fuzz check that actually fires: a capped well is reported as a freeze', () => {
    const findings = fuzzLevel(WELL_FIXTURE, { runs: 1, frames: 800, rulesFor: () => profileRules(LEVEL_META) })
    expect(findings.length).toBeGreaterThan(0)
    expect(findings[0].kind).toBe('frozen')
  })
})
