/**
 * The 10,000-sessions-per-level fuzz run (rating guide check K, the SC3 measurement).
 *
 * Slow tier on purpose: `AGENTS.md` § Test tiers sends anything over ~2 s to the slow tier, and this
 * is minutes. It runs on `make test-all`, the nightly job and the release job — never in `make test`,
 * so a finding here cannot red the fast gate that a normal commit runs.
 *
 * Sessions come from `FUZZ_SESSIONS` (default 10,000), so a smaller run is one env var away:
 *
 *   FUZZ_SESSIONS=200 npx vitest run --project slow src/levels/fuzz-all.slow.test.ts
 *   npx vitest run --project slow src/levels/fuzz-all.slow.test.ts      # the real 10,000
 *
 * The positive control ships in this file too: a harness that cannot detect the capped well cannot
 * report a clean level either, so the control failing is the first thing to read on a red run.
 */

import { describe, expect, it } from 'vitest'
import { LEVEL_ROWS as LEVEL_1_1_ROWS } from './level1-1.level.ts'
import { LEVEL_ROWS as LEVEL_1_2_ROWS } from './level1-2.level.ts'
import { LEVEL_ROWS as LEVEL_1_3_ROWS } from './level1-3.level.ts'
import { fuzzLevel, WELL_FIXTURE } from '../toolkit/fuzz.ts'

/** Sessions per level. Overridable so a smoke run costs seconds instead of minutes. */
const SESSIONS = Number(process.env.FUZZ_SESSIONS ?? 10_000)

/** Per-level budget: 10,000 sessions is minutes, and the slow project allows 15. */
const TIMEOUT_MS = 900_000

const LEVELS = [
  { id: '1-1', rows: LEVEL_1_1_ROWS },
  { id: '1-2', rows: LEVEL_1_2_ROWS },
  { id: '1-3', rows: LEVEL_1_3_ROWS },
] as const

/**
 * Every level is a plain `it`. The five findings this file once carried as `it.fails` markers
 * (filed 2026-12-01 as [[Fix the Soft-Locks the 10,000-Session Fuzz Found in 1-2 and 1-3]]) are
 * fixed: two were real defects (a door shutting on the player, and 1-3's side-room pit parking a
 * player who missed the far ledge) and three were the freeze check firing on a walker that never
 * picked the one direction that works — the check now confirms a real horizontal trap before it
 * reports. `FROZEN_LIMIT_F`, `FROZEN_SLACK_PX` and the positive control are unchanged, so a clean
 * run here means the same thing it always did.
 */
describe('the long fuzz run', () => {
  it(
    'the detector still fires on the capped well — the control that makes a clean run mean something',
    () => {
      const findings = fuzzLevel(WELL_FIXTURE, { runs: 1, frames: 800, rulesFor: () => ({}) })
      expect(findings.length).toBeGreaterThan(0)
      expect(findings[0].kind).toBe('frozen')
    },
    TIMEOUT_MS,
  )

  for (const level of LEVELS) {
    const run = (): void => {
      const findings = fuzzLevel(level.rows, { runs: SESSIONS, rulesFor: () => ({}) })
      // The summary prints on a clean run too, so `# Progress` can quote what the run swept.
      console.log(`level ${level.id}: ${SESSIONS} sessions, ${findings.length} findings`)
      // The summary goes into the failure message too, so a red run reports what it swept.
      expect(
        findings,
        `level ${level.id}: ${SESSIONS} sessions, ${findings.length} findings — ${JSON.stringify(findings)}`,
      ).toEqual([])
    }
    it(`level ${level.id} survives ${SESSIONS} random-input sessions`, run, TIMEOUT_MS)
  }
})
