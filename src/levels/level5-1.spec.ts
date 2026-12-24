/**
 * Level 5-1 "Borrowed Time" — its declarative spec, read by `make level-check`.
 *
 * The difficulty values are design estimates (World Design Guide § Difficulty Profile: recalibrate from
 * section sheets and median attempts after each play gate), not measurements.
 */

import { TILE } from '../physics/constants.ts'
import { LEVEL_5_1_ROWS, LEVEL_META } from './level5-1.level.ts'
import { level51RouteInputs } from './level5-1.route.ts'
import { profileRules } from './level-rules.ts'
import { ROOM_5_1_COLS as C } from './test/test-5-1.level.ts'
import type { LevelSpec } from '../toolkit/level-spec.ts'
import type { ReachTarget } from '../toolkit/reachability.ts'

/** Standing on a floor: the two rows over it, `cols` wide. */
const over = (col: number, row: number, cols: number): ReachTarget => ({ kind: 'rect', x: col * TILE, y: (row - 2) * TILE, w: cols * TILE, h: 2 * TILE })

export const LEVEL_5_1_SPEC: LevelSpec = {
  id: '5-1',
  name: 'BORROWED TIME',
  primaryProblem: 'One ghost per room: decide where it is worth most, because while it is gone the Royal Beetle has his spikes up.',
  echoRole: 'central',
  echoUses: ['platform', 'switch-holder'],
  difficulty: {
    precision: 2,
    timing: 2,
    movement: 2,
    echoPlanning: 4,
    spatialReasoning: 3,
    enemyPressure: 2,
  },
  structure: { cols: LEVEL_5_1_ROWS[0].length, rows: LEVEL_5_1_ROWS.length },
  goalNeedsEcho: true,
  beats: [
    { id: 'first-ledge', description: 'the first ledge, six rows over the floor', target: over(C.ledgeFirst, 12, 6) },
    { id: 'two-jumps', description: 'the ledge behind the switch-started door', target: over(C.doorK + 1, 12, 6) },
    { id: 'gallery', description: 'the golden gallery, six rows over the floor', target: over(C.galleryFirst, 12, 4) },
  ],
  forbiddenSolutions: [],
  notes: [
    'Royal Beetles and the turtle are the mechanism of rooms 3, 4 and 6, so the route is only played on the populated map.',
    'What each room must not allow is searched on the same map in `test/test-5-1-long.slow.test.ts` and `test/test-5-1.slow.test.ts`.',
  ],
  maxStates: 10_000,
  route: () => level51RouteInputs(),
  rows: LEVEL_5_1_ROWS,
  rules: profileRules(LEVEL_META),
}
