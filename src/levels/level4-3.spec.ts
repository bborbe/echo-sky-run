/**
 * Level 4-3 "Assembly Required" — its declarative spec, read by `make level-check`.
 *
 * The difficulty values are design estimates (World Design Guide § Difficulty Profile: recalibrate from
 * section sheets and median attempts after each play gate), not measurements.
 */

import { TILE } from '../physics/constants.ts'
import { LEVEL_4_3_ROWS, LEVEL_META } from './level4-3.level.ts'
import { level43RouteInputs } from './level4-3.route.ts'
import { profileRules } from './level-rules.ts'
import { BANK_A, DRAFT_BANK, DRAFT_BANK_ROW, EXIT, EXIT_ROW, LEDGE, LEDGE_COL, WALL_A } from './test/test-4-3.level.ts'
import type { LevelSpec } from '../toolkit/level-spec.ts'
import { stripEnemiesAndItems, type ReachTarget } from '../toolkit/reachability.ts'

/** Standing on a floor: the two rows over it, `cols` wide. */
const over = (col: number, row: number, cols: number): ReachTarget => ({ kind: 'rect', x: col * TILE, y: (row - 2) * TILE, w: cols * TILE, h: 2 * TILE })

export const LEVEL_4_3_SPEC: LevelSpec = {
  id: '4-3',
  name: 'ASSEMBLY REQUIRED',
  primaryProblem: 'Leave an Echo over a belt: ride it, or let it go on alone through a slit he does not fit through and meet it behind.',
  echoRole: 'central',
  echoUses: ['platform', 'forces'],
  difficulty: {
    precision: 2,
    timing: 2,
    movement: 2,
    echoPlanning: 3,
    spatialReasoning: 2,
    enemyPressure: 0,
  },
  structure: { cols: LEVEL_4_3_ROWS[0].length, rows: LEVEL_4_3_ROWS.length },
  goalNeedsEcho: true,
  beats: [
    { id: 'ledge', description: 'the ledge over the lift, reached from an Echo left over its top', target: over(LEDGE_COL + 1, LEDGE, 3) },
    { id: 'draft-bank', description: 'the bank beside the hanging draft, nine tiles over the belt, reached from an Echo the belt takes into the wind', target: over(DRAFT_BANK[0] + 1, DRAFT_BANK_ROW, 3) },
    { id: 'exit', description: 'the exit behind the slit, seven tiles over the belt, reached from an Echo that rests before it', target: over(EXIT + 1, EXIT_ROW, 3) },
    { id: 'last-wall', description: 'the wall at the end of the last ride, six tiles over the belt', target: over(WALL_A + 3, BANK_A, 3) },
  ],
  forbiddenSolutions: [],
  notes: [
    'The first belt and the first saw need no Echo: a jump and a walk do it. The Echo is needed from the lift on.',
    'The expert leaves the Echo from the last tiles of the belt, right into the draft: it saves the ride, and it still needs the Echo.',
    'Nothing in the slit step hurts. Who comes to the post on foot leaves the Echo there, and it fits into the slit.',
  ],
  maxStates: 10_000,
  route: () => level43RouteInputs(stripEnemiesAndItems(LEVEL_4_3_ROWS)),
  rows: LEVEL_4_3_ROWS,
  rules: profileRules(LEVEL_META),
}
