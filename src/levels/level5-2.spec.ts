/**
 * Level 5-2 "Minute Hand" — its declarative spec, read by `make level-check`.
 *
 * The difficulty values are design estimates (World Design Guide § Difficulty Profile: recalibrate from
 * section sheets and median attempts after each play gate), not measurements.
 */

import { TILE } from '../physics/constants.ts'
import { LEVEL_5_2_ROWS, LEVEL_META } from './level5-2.level.ts'
import { level52RouteInputs } from './level5-2.route.ts'
import { profileRules } from './level-rules.ts'
import { ROOM_5_2_COLS as C } from './test/test-5-2.level.ts'
import type { LevelSpec } from '../toolkit/level-spec.ts'
import type { ReachTarget } from '../toolkit/reachability.ts'

/** Standing on a floor: the two rows over it, `cols` wide. */
const over = (col: number, row: number, cols: number): ReachTarget => ({ kind: 'rect', x: col * TILE, y: (row - 2) * TILE, w: cols * TILE, h: 2 * TILE })

export const LEVEL_5_2_SPEC: LevelSpec = {
  id: '5-2',
  name: 'MINUTE HAND',
  primaryProblem: 'One ghost per lamp room: hold the Royal Chaser on the plate with it, ride the slow one, hold the hanging plate, sink the lift under him, and throw the last one off the exit.',
  echoRole: 'central',
  echoUses: ['platform', 'switch-holder', 'bait'],
  difficulty: {
    precision: 2,
    timing: 2,
    movement: 2,
    echoPlanning: 4,
    spatialReasoning: 3,
    enemyPressure: 3,
  },
  structure: { cols: LEVEL_5_2_ROWS[0].length, rows: LEVEL_5_2_ROWS.length },
  goalNeedsEcho: true,
  beats: [
    { id: 'far-bank', description: 'the far bank behind the tunnel’s gate, over the crossing', target: over(C.won2First, 21, C.won2Last - C.won2First + 1) },
    { id: 'exit-ledge', description: 'the exit ledge, four tiles over 2b’s lane', target: over(C.exitLedgeFirst, C.exitLedgeRow, C.exitLedgeLast - C.exitLedgeFirst + 1) },
    { id: 'wall-top', description: 'the far wall’s top, six tiles over step 3’s dock', target: over(C.wall3First, C.wall3Top, 5) },
    { id: 'island', description: 'the island, the ride’s landing', target: over(C.islandFirst, C.islandTopRow, C.wall4 - C.islandFirst) },
  ],
  forbiddenSolutions: [],
  notes: [
    'The Royal Chasers, the Royal Beetle, the moving containers and the lift are the mechanism of rooms 0, 1b, 2, 3, 4 and 4b, so the route is only played on the populated map.',
    'What each room must not allow is searched on the same map in `test/test-5-2.slow.test.ts`.',
  ],
  maxStates: 10_000,
  route: () => level52RouteInputs(),
  rows: LEVEL_5_2_ROWS,
  rules: profileRules(LEVEL_META),
}
