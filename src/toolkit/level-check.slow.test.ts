/**
 * Check M's regression guard: measure to the Echo-dependent sequence's end, not to the goal flag.
 *
 * The defect this pins: `levelCheck` used to read the first completion that placed an Echo, and the goal
 * completion is pushed first. Once 1-2's goal route became replayable, that completion placed an Echo at
 * frame 221 and finished at 1809, so check M read 0% — the Echo had expired long before the flag — even
 * though the Echo-dependent beat holds it to the sequence's end. The fix prefers a beat completion, whose
 * inputs stop on the frame its target is reached.
 *
 * Deliberately slow: `levelCheck` runs the 1-2 space to its caps (~18 s), so it lives in the slow tier
 * with `reachability.slow.test.ts` — `npm run test:slow`, `make test-all`, the nightly and release jobs.
 */
import { describe, expect, it } from 'vitest'
import { LEVEL_1_2_SPEC } from '../levels/level1-2.spec.ts'
import { levelCheck } from './level-check.ts'

describe('check M measures the Echo-dependent sequence’s end', () => {
  it('reads the beat completion’s 71%, not the goal completion’s 0%', () => {
    const report = levelCheck(LEVEL_1_2_SPEC)
    const checkM = report.lines.find((line) => line.check === 'Echo timing margin (check M)')
    expect(checkM).toBeDefined()
    expect(checkM?.status).toBe('pass')
    expect(checkM?.detail).toContain('71%')
    expect(checkM?.detail).toContain('beat door-alcove, placed at frame 65, finish at frame 135')
  })
})
