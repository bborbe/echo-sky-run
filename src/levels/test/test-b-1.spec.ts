/**
 * B-1 "The Bell Stair" — its declarative spec, read by `make level-check`.
 *
 * The difficulty values are design estimates (World Design Guide § Difficulty Profile: recalibrate from
 * section sheets and median attempts after each play gate), not measurements.
 *
 * The beats are the designer's paper targets (`~/.local/share/echo-sky-run-plain-rooms/b-1/result.md`),
 * less step 2's chain ledge: the no-Echo sweep strips the enemies, and the Royal Chaser is what closes
 * that lane, so on the check's map the lane is open without an Echo. The two Chaser lanes (step 2 and
 * the first half of step 5) are proven on the populated room in `test-b-1-chaser.slow.test.ts`; the
 * other steps' no-Echo proofs are `test-b-1-no-echo-step-{1a,1b,3,4,6}.slow.test.ts` and the
 * never-stuck witness `test-b-1-never-stuck.slow.test.ts`.
 */

import { TILE } from '../../physics/constants.ts'
import { LEVEL_META, LEVEL_ROWS } from './test-b-1.level.ts'
import { testB1RouteInputs } from './test-b-1.route.ts'
import { profileRules } from '../level-rules.ts'
import type { LevelSpec } from '../../toolkit/level-spec.ts'
import type { ReachTarget } from '../../toolkit/reachability.ts'

/** Standing on a floor: the two rows over it, `cols` wide. */
const over = (col: number, row: number, cols: number): ReachTarget => ({ kind: 'rect', x: col * TILE, y: (row - 2) * TILE, w: cols * TILE, h: 2 * TILE })

export const TEST_B_1_SPEC: LevelSpec = {
  id: 'test-b-1',
  name: 'B-1 THE BELL STAIR',
  primaryProblem:
    'One or two ghost lamps per room: leave each ghost where it does the most — on the gear, over the chain, as a step, or in the beetle’s path — before the last lamp goes dark.',
  echoRole: 'central',
  echoUses: ['platform', 'switch-holder', 'forces'],
  difficulty: {
    precision: 2,
    timing: 3,
    movement: 2,
    echoPlanning: 4,
    spatialReasoning: 3,
    enemyPressure: 3,
  },
  structure: { cols: LEVEL_ROWS[0].length, rows: LEVEL_ROWS.length },
  goalNeedsEcho: true,
  beats: [
    { id: 'trough-gate', description: 'step 1a’s gate 23, opened by a ghost high on gear 15', target: over(24, 14, 4) },
    { id: 'eater-gate', description: 'step 1b’s gate 45, opened by a ghost low on gear 37', target: over(46, 14, 4) },
    { id: 'under-gate', description: 'step 3’s low corridor past gate 88, opened by a ghost on gear 90', target: over(89, 22, 4) },
    { id: 'shelf', description: 'step 4’s shelf, six tiles over the floor, reached off the first ghost', target: over(111, 8, 6) },
    { id: 'both-dark-gate', description: 'step 4’s gate 123, opened by the raised Royal Beetle under the glass case', target: over(124, 14, 4) },
    { id: 'far-lamp-gate', description: 'step 5’s gate 157, opened by the raised Royal Beetle under the second glass case', target: over(158, 14, 3) },
    { id: 'race-gate', description: 'step 6’s far side of gate 178, opened by a ghost on gear 171', target: over(180, 14, 4) },
  ],
  forbiddenSolutions: [],
  notes: [
    'The Royal Beetles, the Royal Chasers and the Dream-Eaters are the mechanism of the room: the beetles press the glass-case plates, the Chasers close steps 2 and 5’s lanes, so the no-Echo sweep on the stripped map cannot decide every beat.',
    'The no-Echo proofs on the populated room: `test/test-b-1-no-echo-step-{1a,1b,3,4,6}.slow.test.ts`, `test/test-b-1-chaser.slow.test.ts` (steps 2 and 5), and `test/test-b-1-never-stuck.slow.test.ts` (every standing place has a witness).',
    'Step 2’s chain ledge is not a beat here: the sweep strips the Chaser, and without him the lane is open.',
  ],
  // The room's enemies are its mechanism, so every search on the stripped map hits its cap before it can
  // decide: 1,000 states keeps the check under a minute on the laptop and claims only the structure (the
  // same shape as 5-1 and 5-4). The populated-room proofs are the slow tests named in the notes.
  maxStates: 1_000,
  route: () => testB1RouteInputs(),
  rows: LEVEL_ROWS,
  rules: profileRules(LEVEL_META),
}
