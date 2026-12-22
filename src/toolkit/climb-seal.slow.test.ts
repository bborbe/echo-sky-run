/**
 * The three no-Echo lines of the old 1-3, end to end through `make level-check`'s own report.
 *
 * Deliberately in the slow tier: every line runs the exact search to its 300,000-state cap before the
 * seal answers, which is why the seal exists at all. This is the red-before-green witness — disable
 * the `proveClimbSealed` call in `solve()` and all three lines fall back to `unverified`, failing here.
 */

import { describe, expect, it } from 'vitest'
import { OLD_LEVEL_1_3_SPEC } from '../levels/fixtures/old-level1-3.spec.ts'
import { levelCheck } from './level-check.ts'

const NO_ECHO_LINES = [
  'no-Echo goal (spec: unreachable)',
  'beat "secret-pocket" without Echo',
  'forbidden "reach-secret-without-echo" (expect blocked)',
]

describe('level-check of the old 1-3 — the no-Echo lines', () => {
  it('reports a real verdict from the seal for all three, never UNVERIFIED', () => {
    const report = levelCheck(OLD_LEVEL_1_3_SPEC)

    for (const check of NO_ECHO_LINES) {
      const line = report.lines.find((l) => l.check === check)
      expect(line, `missing line: ${check}`).toBeDefined()
      expect(line?.status, check).toBe('pass')
      expect(line?.detail, check).toContain('(static proof)')
    }
  })

  it('leaves the two with-Echo lines passing', () => {
    const report = levelCheck(OLD_LEVEL_1_3_SPEC)
    const withEcho = report.lines.filter((l) => l.check === 'reachable (goal, Echo)' || l.check === 'beat "secret-pocket" with Echo')
    expect(withEcho).toHaveLength(2)
    for (const line of withEcho) expect(line.status, line.check).toBe('pass')
  })
})
