/**
 * B-3 "The Clockmaker's Yard" — its declarative spec, read by `make level-check`.
 *
 * The difficulty values are design estimates (World Design Guide § Difficulty Profile: recalibrate from
 * section sheets and median attempts after each play gate), not measurements.
 *
 * The beats are the seven Echo crossings: the four gear gates (19, 79, 104, 125 — each held by a still
 * Echo riding a belt to its gear, or a running Echo shot at it), step 2's belt ride and step 3's ride
 * over the water, and step 6's last ride to the bell. The no-Echo proofs on the populated room are the
 * slow tests `test-b-3-no-echo-step-{2,5,6}-*.slow.test.ts`, the controls in
 * `test-b-3-no-echo.slow.test.ts`, and the fine search by hand (`npm run no-echo-fine-b3`) stored in
 * `test-b-3-no-echo-fine.ts`. The Dream-Eater in step 4 is the room's one enemy; the sweep strips it,
 * so on the check's map the searches hit their cap before deciding.
 */

import { TILE } from '../../physics/constants.ts'
import { LEVEL_META, LEVEL_ROWS } from './test-b-3.level.ts'
import { testB3RouteInputs } from './test-b-3.route.ts'
import { profileRules } from '../level-rules.ts'
import type { LevelSpec } from '../../toolkit/level-spec.ts'
import type { ReachTarget } from '../../toolkit/reachability.ts'

/** Standing on a floor: the two rows over it, `cols` wide. */
const over = (col: number, row: number, cols: number): ReachTarget => ({ kind: 'rect', x: col * TILE, y: (row - 2) * TILE, w: cols * TILE, h: 2 * TILE })

export const TEST_B_3_SPEC: LevelSpec = {
  id: 'test-b-3',
  name: "B-3 THE CLOCKMAKER'S YARD",
  primaryProblem:
    'Two speeds, two ghosts: leave a still ghost on a belt to ride to a gear and hold the gate, and send a running ghost ahead as the platform — before the third cast takes the first away.',
  echoRole: 'central',
  echoUses: ['platform', 'switch-holder', 'momentum-carrier'],
  difficulty: {
    precision: 3,
    timing: 3,
    movement: 3,
    echoPlanning: 4,
    spatialReasoning: 3,
    enemyPressure: 2,
  },
  structure: { cols: LEVEL_ROWS[0].length, rows: LEVEL_ROWS.length },
  goalNeedsEcho: true,
  beats: [
    { id: 'gate-19', description: 'step 1’s gate 19, opened by the still Echo riding the belt to gear 18', target: over(21, 9, 3) },
    { id: 'ride-2', description: 'step 2’s belt ride on the running Echo to the wall and up to flag 55', target: over(53, 9, 3) },
    { id: 'gate-79', description: 'step 3’s gate 79, opened by the still Echo riding the belt to gear 78', target: over(81, 16, 3) },
    { id: 'ride-3', description: 'step 3’s ride on the running Echo over the water to the dry bank', target: over(76, 16, 2) },
    { id: 'gate-104', description: 'step 4’s gate 104, opened by the running Echo shot at gear 103', target: over(106, 12, 3) },
    { id: 'gate-125', description: 'step 5’s gate 125, opened by the still Echo on gear 120 and the running Echo shot at it', target: over(126, 9, 3) },
    { id: 'ride-6', description: 'step 6’s last ride on the running Echo to the bell', target: over(160, 9, 3) },
  ],
  forbiddenSolutions: [],
  notes: [
    'The Dream-Eater in step 4 is the room’s one enemy; the no-Echo sweep strips it, so on the check’s map the searches hit their cap before deciding.',
    'Every unverified line above is a capped search on that stripped map (the Dream-Eater is not on it): the slow suite runs the same stripped-map searches (`src/toolkit/level-check.test-b-3.slow.test.ts` pins them), so the room is searched there without its one enemy.',
    'The no-Echo proofs on the populated room (the Dream-Eater alive on its run-up): `test/test-b-3-no-echo-step-{2,5,6}-*.slow.test.ts`, the controls in `test/test-b-3-no-echo.slow.test.ts` and the fine search by hand stored in `test/test-b-3-no-echo-fine.ts`.',
  ],
  // The room's Echo-gated crossings put every search on the stripped map at its cap before it can
  // decide: 1,000 states keeps the check under a minute on the laptop and claims only the structure
  // (the same shape as B-1, B-2 and B-4). The populated-room proofs are the slow tests named in the notes.
  maxStates: 1_000,
  route: () => testB3RouteInputs(),
  rows: LEVEL_ROWS,
  rules: profileRules(LEVEL_META),
}
