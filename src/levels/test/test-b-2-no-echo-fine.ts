// B-2's fine no-Echo search, kept out of the nightly: inputs of 1, 2 and 6 frames with the sprint
// meter kept full, run by hand one step and size at a time (`npm run no-echo-fine -- <step> <small|super>`),
// and stored here with the checksum of the level's rows and machine fields. The fast test
// test-b-2-no-echo-fine.test.ts fails when the room changes, so whoever changes it runs the fine
// search again and stores the new results.
//
// The nightly tests run the coarser search (6-frame inputs, the same full meter): its numbers live in
// the slow tests and in the nightly log. Step 6 Super is too big for the nightly (535,751 states with
// 6-frame inputs, 1,908,784 fine); both its results are stored here, and the step 6 slow test keeps
// only small and the seeded runs with the Dream-Eater alive.
//
// Where the numbers come from: the 7 steps were measured on the laptop on 2026-12-29 with the rows
// and machine fields of 2f1faf0e (the accepted room, before the look fields artKit, music and
// gateCues were declared). The look fields do not change how the sim runs, the rows are unchanged,
// and the trace repair in no-echo-ways.ts (a traced hit never overwrites the parent of a known key
// and the walk back is bounded) touches the traced search only — the untraced search this command
// runs is unchanged — so those numbers still count. The step 6 water-back starts were measured in
// the same fine config on the same rows (start col 157.2, the water beside the stone).
//
// The checksum covers LEVEL_ROWS and the machine fields the sim runs on: flagRules(LEVEL_META)
// without gateCues, which drives only the plate cable, its flash and the gate-shut sound.

import { createHash } from 'node:crypto'
import { flagRules } from '../level-rules.ts'
import { LEVEL_META } from './test-b-2.level.ts'

/** The fine search's move lengths: 1, 2 and 6 frames, so taps and releases off the 6-frame grid exist. */
export const FINE_HOLDS: readonly number[] = [1, 2, 6]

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
export const BACK_VERDICT = 'found a way back to the bank'

export interface FineResult {
  readonly states: number
  readonly verdict: string
  /** The search's own move lengths: 1, 2 and 6 frames (fine) or 6 frames (the coarser search). */
  readonly holds: string
}

/** The 7 steps, small and Super: frontier empty, nothing found (the 1, 2 and 6 frame search). */
export const FINE_RESULTS: Readonly<Record<string, FineResult>> = {
  'step 1 small': { states: 482375, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 1 Super': { states: 482327, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 2 small': { states: 284549, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 2 Super': { states: 273903, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 3 small': { states: 877215, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 3 Super': { states: 852640, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 4 small': { states: 461672, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 4 Super': { states: 427536, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 5 small': { states: 580947, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 5 Super': { states: 580947, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 6 small': { states: 691536, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 6 Super': { states: 1908784, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 7 small': { states: 191089, verdict: FINE_VERDICT, holds: '1, 2, 6' },
  'step 7 Super': { states: 189330, verdict: FINE_VERDICT, holds: '1, 2, 6' },
}

/** Step 6 Super with the coarser 6-frame search of the nightly: too big for it (535,751 states), stored here instead. */
export const STEP6_SUPER_COARSE: FineResult = { states: 535751, verdict: FINE_VERDICT, holds: '6' }

/** Step 6 from the water right of the stone back to the bank: each start on its own, small and Super (1, 2 and 6 frames). */
export const BACK_RESULTS: Readonly<Record<string, FineResult>> = {
  'col 157.2 small': { states: 79, verdict: BACK_VERDICT, holds: '1, 2, 6' },
  'col 160 small': { states: 155, verdict: BACK_VERDICT, holds: '1, 2, 6' },
  'col 162 small': { states: 560, verdict: BACK_VERDICT, holds: '1, 2, 6' },
  'col 165 small': { states: 8162, verdict: BACK_VERDICT, holds: '1, 2, 6' },
  'col 157.2 Super': { states: 48678, verdict: BACK_VERDICT, holds: '1, 2, 6' },
  'col 160 Super': { states: 417235, verdict: BACK_VERDICT, holds: '1, 2, 6' },
  'col 162 Super': { states: 216106, verdict: BACK_VERDICT, holds: '1, 2, 6' },
  'col 165 Super': { states: 11319, verdict: BACK_VERDICT, holds: '1, 2, 6' },
}

/** The checksum of LEVEL_ROWS and the machine fields the fine results above were measured on. */
export const FINE_CHECKSUM = '55e0f37e77878594299b1c2a93bd66d078c836e93deadcad108cfc384f3730a6'
