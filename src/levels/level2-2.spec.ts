/**
 * Level 2-2 "Heavy Lifting" — its declarative spec, read by `make level-check`.
 *
 * The difficulty values are design estimates (World Design Guide § Difficulty Profile: recalibrate from
 * section sheets and median attempts after each play gate), not measurements.
 */

import { TILE } from '../physics/constants.ts'
import { DOCK_ROW, GOODS_ROW, HIGH_ROW, LEVEL_2_2_ROWS, LEVEL_META, MOMENT } from './level2-2.level.ts'
import { LEVEL_2_2_PROFILE, LEVEL_2_2_ROUTE } from './level2-2.route.ts'
import { profileRules } from './level-rules.ts'
import type { LevelSpec } from '../toolkit/level-spec.ts'
import { scriptedRouteInputs } from './scripted-route.ts'
import { stripEnemiesAndItems } from '../toolkit/reachability.ts'

/** Standing on the first tiles of a bank a ride has to reach. */
const bank = (col: number, row: number, tiles = 6) =>
  ({ kind: 'rect', x: col * TILE, y: (row - 2) * TILE, w: tiles * TILE, h: 2 * TILE }) as const

export const LEVEL_2_2_SPEC: LevelSpec = {
  id: '2-2',
  name: 'HEAVY LIFTING',
  primaryProblem: 'Ride the lift up, jump and leave a slow Echo at the top, and glide under the crane’s stack as it lifts clear.',
  echoRole: 'central',
  echoUses: ['momentum-carrier', 'switch-holder', 'platform'],
  difficulty: {
    precision: 1,
    timing: 2,
    movement: 2,
    echoPlanning: 2,
    spatialReasoning: 2,
    enemyPressure: 2,
  },
  structure: { cols: LEVEL_2_2_ROWS[0].length, rows: LEVEL_2_2_ROWS.length },
  goalNeedsEcho: true,
  beats: [
    {
      id: 'the-switch',
      description: `the dock behind the gate at col 104, held open from the switch at col 91 by one Echo`,
      target: bank(105, DOCK_ROW, 4),
    },
    {
      id: 'the-practice-ride',
      description: `the goods at col 134, thirteen tiles over the dock from the raised practice lift`,
      target: bank(134, GOODS_ROW, 4),
    },
    {
      id: 'the-moment',
      description: `the far dock at col ${MOMENT.farDock.from}, twelve tiles from the raised lift and under the rising stack`,
      target: bank(MOMENT.farDock.from, HIGH_ROW),
    },
  ],
  forbiddenSolutions: [],
  notes: [
    `The far dock lies ${DOCK_ROW - HIGH_ROW} tiles over the yard, more than a jump and one Echo rise. Two Echoes, one above the other, do reach it from below: the slower way round, accepted as in 2-1. \`level2-2.test.ts\` measures it.`,
    'The gap of the water is the one place where a ride can cost a life: a jump off the shuttle, or off the dock edge, short of the far side. The flag stands at the dock before it.',
    'Accepted expert route: the run key held from the first step, no wait for the pen crab, and a slow Echo at the moment alone.',
    'A fast Echo left at the moment arrives at the stack before it lifts clear, stops at it and drops him to the dock, where the lift comes back for him.',
  ],
  route: () => scriptedRouteInputs(LEVEL_2_2_ROUTE, stripEnemiesAndItems(LEVEL_2_2_ROWS), LEVEL_2_2_PROFILE.rules),
  rows: LEVEL_2_2_ROWS,
  rules: profileRules(LEVEL_META),
}
