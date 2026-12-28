/**
 * Level 2-1 "Running the Pier" — its declarative spec, read by `make level-check`.
 *
 * The difficulty values are design estimates (World Design Guide § Difficulty Profile: recalibrate from
 * section sheets and median attempts after each play gate), not measurements.
 */

import { TILE } from '../physics/constants.ts'
import { DRY_DOCK, FIRST_WATER, GROUND_ROW, HIGH_ROW, LEVEL_2_1_ROWS, LEVEL_META, MOMENT, ROLL, DOCK_ROW, type Crossing } from './level2-1.level.ts'
import { level21OnFootInputs } from './level2-1.route.ts'
import { profileRules } from './level-rules.ts'
import type { LevelSpec } from '../toolkit/level-spec.ts'
import { stripEnemiesAndItems } from '../toolkit/reachability.ts'

/** Standing on the first tiles of the bank a ride has to reach. */
const bank = (to: Crossing) => ({ kind: 'rect', x: to.landCol * TILE, y: (to.landRow - 2) * TILE, w: 6 * TILE, h: 2 * TILE }) as const

export const LEVEL_2_1_SPEC: LevelSpec = {
  id: '2-1',
  name: 'RUNNING THE PIER',
  primaryProblem: 'Leave an Echo at a run, ride it over the gap, and jump off it onto the far bank.',
  echoRole: 'central',
  echoUses: ['momentum-carrier', 'platform', 'switch-holder'],
  difficulty: {
    precision: 1,
    timing: 2,
    movement: 2,
    echoPlanning: 2,
    spatialReasoning: 1,
    enemyPressure: 2,
  },
  structure: { cols: LEVEL_2_1_ROWS[0].length, rows: LEVEL_2_1_ROWS.length },
  goalNeedsEcho: true,
  beats: [
    { id: 'dry-dock', description: `the quay at col ${DRY_DOCK.landCol}, ${DRY_DOCK.gap} tiles over the empty dock and five up`, target: bank(DRY_DOCK) },
    { id: 'first-water', description: `the dock at col ${FIRST_WATER.landCol}, ${FIRST_WATER.gap} tiles over open water`, target: bank(FIRST_WATER) },
    { id: 'rolling-switch', description: `the way out at col ${ROLL.wallCol + 1}, behind the gate an Echo from the stack opens when it has rolled to the switch`, target: { kind: 'rect', x: (ROLL.wallCol + 1) * TILE, y: (DOCK_ROW - 2) * TILE, w: 2 * TILE, h: 2 * TILE } },
    { id: 'the-moment', description: `the ship's gangway at col ${MOMENT.landCol}, ${MOMENT.gap} tiles over the shallows and five up`, target: bank(MOMENT) },
  ],
  forbiddenSolutions: [],
  notes: [
    `The ground under the dry dock and under the moment lies ${GROUND_ROW - HIGH_ROW} tiles under the far bank, more than a sprint jump, an Echo and a second jump rise. \`level2-1.test.ts\` measures it.`,
    'Slower way round: from that ground up with two Echoes, the second left from the first. `level2-1.test.ts` times it.',
    'The gap of the first water is the one place where a ride can cost a life: a jump off a slow Echo far too early. The flag stands at its launch. Accepted by design.',
    'Accepted expert route: the run key held all the way: a fast Echo left on the way up beside the stack is at the switch before him, and another carries him over the whole beetle yard.',
    'A fast Echo left at the top of a full sprint jump flies over the far bank instead of stopping at its wall.',
  ],
  route: () => level21OnFootInputs(stripEnemiesAndItems(LEVEL_2_1_ROWS)),
  rows: LEVEL_2_1_ROWS,
  rules: profileRules(LEVEL_META),
}
