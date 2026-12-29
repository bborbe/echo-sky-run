/**
 * B-4 "The Thirteenth Hour" — its declarative spec, read by `make level-check`.
 *
 * The difficulty values are design estimates (World Design Guide § Difficulty Profile: recalibrate from
 * section sheets and median attempts after each play gate), not measurements.
 *
 * The beats are the four Echo crossings: step 2's gate 78 (the belt-borne Echo on gear 72), step 3's
 * shaft ride to the ledge, step 4's gate 122 (the belt-borne Echo on gear 115) and step 5's gates 143
 * and 145 (the Echo on gear 138). Step 1 is blades only — it has no Echo beat. The no-Echo proofs are the
 * slow tests `test-b-4-no-echo-step-{2,3,4,5}.slow.test.ts` (one per step, zero clears, on the populated
 * room and with all blades removed), the controls in `test-b-4-no-echo.slow.test.ts` and the Echo/warp
 * window sweep in `test-b-4-windows.slow.test.ts`.
 */

import { TILE } from '../../physics/constants.ts'
import { LEVEL_META, LEVEL_ROWS } from './test-b-4.level.ts'
import { testB4RouteInputs } from './test-b-4.route.ts'
import { profileRules } from '../level-rules.ts'
import type { LevelSpec } from '../../toolkit/level-spec.ts'
import type { ReachTarget } from '../../toolkit/reachability.ts'

/** Standing on a floor: the two rows over it, `cols` wide. */
const over = (col: number, row: number, cols: number): ReachTarget => ({ kind: 'rect', x: col * TILE, y: (row - 2) * TILE, w: cols * TILE, h: 2 * TILE })

export const TEST_B_4_SPEC: LevelSpec = {
  id: 'test-b-4',
  name: 'B-4 THE THIRTEENTH HOUR',
  primaryProblem:
    'One Echo, one warp, one beat: send a ghost ahead on the belt or up the shaft, ride or warp back to it, and cross every blade in the beat’s quiet half.',
  echoRole: 'central',
  echoUses: ['platform', 'switch-holder', 'warp'],
  difficulty: {
    precision: 3,
    timing: 4,
    movement: 3,
    echoPlanning: 4,
    spatialReasoning: 3,
    enemyPressure: 3,
  },
  structure: { cols: LEVEL_ROWS[0].length, rows: LEVEL_ROWS.length },
  goalNeedsEcho: true,
  beats: [
    { id: 'gate-78', description: 'step 2’s gate 78, opened by the belt-borne Echo on gear 72', target: over(80, 16, 3) },
    { id: 'shaft-ledge', description: 'step 3’s shaft ride on the Echo platform to the ledge', target: over(95, 5, 3) },
    { id: 'gate-122', description: 'step 4’s gate 122, opened by the belt-borne Echo on gear 115', target: over(124, 16, 3) },
    { id: 'gate-143-145', description: 'step 5’s gates 143 and 145, opened by the Echo on gear 138', target: over(147, 16, 2) },
  ],
  forbiddenSolutions: [],
  notes: [
    'Step 1 is blades only — no Echo beat; the four Echo crossings are steps 2 to 5.',
    'The no-Echo proofs on the populated room: `test/test-b-4-no-echo-step-{2,3,4,5}.slow.test.ts` (one per step, zero clears, also with all blades removed), the controls in `test/test-b-4-no-echo.slow.test.ts` and the Echo/warp window sweep in `test/test-b-4-windows.slow.test.ts`.',
  ],
  // The room's blades and Echo-gated crossings put every search on the stripped map at its cap before
  // it can decide: 1,000 states keeps the check under a minute on the laptop and claims only the
  // structure (the same shape as B-1, B-2, 5-1 and 5-4). The populated-room proofs are the slow tests
  // named in the notes.
  maxStates: 1_000,
  route: () => testB4RouteInputs(),
  rows: LEVEL_ROWS,
  rules: profileRules(LEVEL_META),
}
