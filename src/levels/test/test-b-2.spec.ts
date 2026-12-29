/**
 * B-2 "The Sleeping Fountain" — its declarative spec, read by `make level-check`.
 *
 * The difficulty values are design estimates (World Design Guide § Difficulty Profile: recalibrate from
 * section sheets and median attempts after each play gate), not measurements.
 *
 * The beats are the seven steps' Echo crossings: the five gear gates (21, 76, 107, 143, 172), the
 * boat across step 2's twelve-tile stream, and step 7's ghost low in the pit to the far bank. The
 * no-Echo proofs on the populated room are one slow file per step (`test-b-2-no-echo-step-{1..7}.slow.test.ts`),
 * with the small-room controls in `test-b-2-no-echo.slow.test.ts` and step 6's water-back search in
 * `test-b-2-step6-back.slow.test.ts`. The Dream-Eater on the deck is the room's one enemy; the sweep
 * strips it, so on the check's map the searches hit their cap before deciding.
 */

import { TILE } from '../../physics/constants.ts'
import { LEVEL_META, LEVEL_ROWS } from './test-b-2.level.ts'
import { testB2RouteInputs } from './test-b-2.route.ts'
import { profileRules } from '../level-rules.ts'
import type { LevelSpec } from '../../toolkit/level-spec.ts'
import type { ReachTarget } from '../../toolkit/reachability.ts'

/** Standing on a floor: the two rows over it, `cols` wide. */
const over = (col: number, row: number, cols: number): ReachTarget => ({ kind: 'rect', x: col * TILE, y: (row - 2) * TILE, w: cols * TILE, h: 2 * TILE })

export const TEST_B_2_SPEC: LevelSpec = {
  id: 'test-b-2',
  name: 'B-2 THE SLEEPING FOUNTAIN',
  primaryProblem:
    'Two ghost lamps at once and the oldest goes first: leave each ghost where it does the most — on the gear, as the boat, over the stream, as the step up — before the third cast takes the first away.',
  echoRole: 'central',
  echoUses: ['platform', 'switch-holder'],
  difficulty: {
    precision: 2,
    timing: 3,
    movement: 3,
    echoPlanning: 4,
    spatialReasoning: 3,
    enemyPressure: 2,
  },
  structure: { cols: LEVEL_ROWS[0].length, rows: LEVEL_ROWS.length },
  goalNeedsEcho: true,
  beats: [
    { id: 'gate-21', description: 'step 1’s high gate 21, opened by the gear-8 Echo and crossed on the platform Echo', target: over(26, 14, 3) },
    { id: 'boat-stream', description: 'step 2’s boat across the twelve-tile stream 36–47', target: over(49, 14, 4) },
    { id: 'gate-76', description: 'step 3’s gate 76, opened by the gear-61 Echo', target: over(78, 14, 4) },
    { id: 'gate-107', description: 'step 4’s high gate 107, opened by the gear-92 Echo', target: over(113, 14, 3) },
    { id: 'gate-143', description: 'step 5’s gate 143, opened by the gear-134 Echo', target: over(145, 14, 3) },
    { id: 'gate-172', description: 'step 6’s high gate 172, opened by the gear-157 Echo', target: over(179, 14, 3) },
    { id: 'stream-crossing', description: 'step 7’s stream and pit, crossed on the ghost low in the gap to the far bank', target: over(202, 14, 3) },
  ],
  forbiddenSolutions: [],
  notes: [
    'The Dream-Eater on the deck is the room’s one enemy; the no-Echo sweep strips it, so on the check’s map the searches hit their cap before deciding.',
    'Every unverified line above is a capped search on that stripped map (the Dream-Eater is not on it): the slow suite runs the same stripped-map searches (`src/toolkit/level-check.test-b-2.slow.test.ts` pins them), so the room is searched there without its one enemy.',
    'The no-Echo proofs on the populated room (the Dream-Eater alive on its deck): `test/test-b-2-no-echo-step-{1..7}.slow.test.ts` (one per step, zero clears), the controls in `test/test-b-2-no-echo.slow.test.ts` and step 6’s water-back search in `test/test-b-2-step6-back.slow.test.ts`.',
  ],
  // The room's Dream-Eater and its Echo-gated crossings put every search on the stripped map at its cap
  // before it can decide: 1,000 states keeps the check under a minute on the laptop and claims only the
  // structure (the same shape as B-1, 5-1 and 5-4). The populated-room proofs are the slow tests named
  // in the notes.
  maxStates: 1_000,
  route: () => testB2RouteInputs(),
  rows: LEVEL_ROWS,
  rules: profileRules(LEVEL_META),
}
