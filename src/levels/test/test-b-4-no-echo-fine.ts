// B-4's fine no-Echo search, kept out of the nightly: inputs of 1, 2 and 6 frames with the sprint
// meter kept full, run by hand one step and size at a time
// (`npm run no-echo-fine-b4 -- <step> <small|super>`), and stored here with the states, the commit it
// ran on and the checksum of the room's rows and machine fields. The fast test
// test-b-4-no-echo-fine.test.ts fails when the room changes, so whoever changes it runs the fine
// search again and stores the new results.
//
// The nightly tests run the coarser search (6-frame inputs, the same full meter): its numbers live in
// the slow tests and in the nightly log. Steps 2, 4 and 5 Super are too big for the nightly and are
// stored here with their 6-frame results (NIGHTLY_STORED); step 2 Super also passes the fine search's
// 2,000,000 state cap, so its stored proof is the 6-frame result alone (FINE_CAP_RESULTS).
//
// Where the numbers come from: the steps were measured on the laptop on 2026-12-29 on the rows and
// machine fields of b67622a3 (the merged B-2 branch with the B-4 room and its two settings).

import { createHash } from 'node:crypto'
import { flagRules } from '../level-rules.ts'
import { LEVEL_META } from './test-b-4.level.ts'

/** The fine search's move lengths: 1, 2 and 6 frames, so taps and releases off the 6-frame grid exist. */
export const FINE_HOLDS: readonly number[] = [1, 2, 6]

/** The commit the fine results below were measured on. */
export const FINE_COMMIT = 'b67622a3'

/** The rule fields the sim runs on (flagRules minus gateCues, the cable and sound cue only). */
export function machineRules(meta: typeof LEVEL_META): Record<string, unknown> {
  const { gateCues: _gateCues, ...rest } = flagRules(meta as never)
  return rest
}

/** The checksum of the level's rows and machine fields: a change to either needs the fine search run again. */
export function fineChecksum(rows: readonly string[], meta: typeof LEVEL_META): string {
  return createHash('sha256')
    .update(rows.join('\n'))
    .update('\n')
    .update(JSON.stringify(machineRules(meta)))
    .digest('hex')
}

export const FINE_VERDICT = 'frontier empty, nothing found'

export interface FineResult {
  readonly states: number
  readonly verdict: string
  /** The search's own move lengths: 1, 2 and 6 frames (fine) or 6 frames (the coarser nightly search). */
  readonly holds: string
}

/** Steps 2..5, small and Super: frontier empty, nothing found (the 1, 2 and 6 frame search). */
export const FINE_RESULTS: Readonly<Record<string, FineResult>> = {
  'step 2 small': { states: 843251, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 3 small': { states: 860169, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 3 Super': { states: 860169, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 4 small': { states: 558900, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 4 Super': { states: 1280419, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 5 small': { states: 0, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 5 Super': { states: 0, verdict: FINE_VERDICT, holds: '1, 2, 6' },
}

/** The fine search's state cap: a step that passes it stops unfinished, never a pass. */
export const FINE_CAP_STATES = 2_000_000

/** Step 2 Super passes the 2,000,000 state cap in the fine search: its stored proof is the 6-frame search (679,066 states, frontier empty). */
export const FINE_CAP_RESULTS: Readonly<Record<string, FineResult>> = {
  'step 2 Super': { states: 2000001, verdict: 'states cap reached (unfinished at 2,000,000 states)', holds: '1, 2, 6' },
}

/** Steps 2, 4 and 5 Super with the coarser 6-frame search of the nightly: too big for it (679,066 / 359,392 / 394,794 states), stored here instead. */
export const NIGHTLY_STORED: Readonly<Record<string, FineResult>> = {
  'step 2 Super': { states: 679066, verdict: FINE_VERDICT, holds: '6' },
  'step 4 Super': { states: 359392, verdict: FINE_VERDICT, holds: '6' },
  'step 5 Super': { states: 394794, verdict: FINE_VERDICT, holds: '6' },
}

/** The checksum of LEVEL_ROWS and the machine fields the fine results above were measured on. */
export const FINE_CHECKSUM = 'df1797d8276a5bdd016bf658689c7cbd74381e95b9366c1bb9100f976005595a'
