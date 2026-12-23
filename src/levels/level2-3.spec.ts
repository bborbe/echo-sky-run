/**
 * Level 2-3 "Hook and Sail" — its declarative spec, read by `make level-check`.
 *
 * The difficulty values are design estimates (World Design Guide § Difficulty Profile: recalibrate from
 * section sheets and median attempts after each play gate), not measurements.
 */

import { TILE } from '../physics/constants.ts'
import { HATCH, HOP, LEVEL_2_3_ROWS, LEVEL_META, MOMENT, QUAY_ROW, SHIP, SHIP_ROW } from './level2-3.level.ts'
import { level23RouteInputs } from './level2-3.route.ts'
import { profileRules } from './level-rules.ts'
import type { LevelSpec } from '../toolkit/level-spec.ts'
import { stripEnemiesAndItems } from '../toolkit/reachability.ts'

export const LEVEL_2_3_SPEC: LevelSpec = {
  id: '2-3',
  name: 'HOOK AND SAIL',
  primaryProblem: 'Ride a slow Echo out over the sea until the gull locks on to it, and leap into the rigging as it dives.',
  echoRole: 'central',
  echoUses: ['bait', 'momentum-carrier'],
  difficulty: {
    precision: 2,
    timing: 2,
    movement: 3,
    echoPlanning: 2,
    spatialReasoning: 2,
    enemyPressure: 3,
  },
  structure: { cols: LEVEL_2_3_ROWS[0].length, rows: LEVEL_2_3_ROWS.length },
  goalNeedsEcho: true,
  // This check plays the map without its enemies. The first two lures are for an enemy, so without it their way
  // is open and they are no beats here. They are proved with the enemy in place: in `level2-3.test.ts`, and by
  // the search in `test/test-2-3.slow.test.ts`, on the same map.
  beats: [
    {
      id: 'the-moment',
      description: `the ship's deck at col ${SHIP.fromCol}, up the rigging that hangs ${MOMENT.rigging.from - MOMENT.quayEnd} tiles from the quay`,
      target: { kind: 'rect', x: SHIP.fromCol * TILE, y: (SHIP_ROW - 2) * TILE, w: 4 * TILE, h: 2 * TILE },
    },
  ],
  forbiddenSolutions: [],
  notes: [
    `The first gull hovers in the mouth of the hatch at col ${HATCH.col}. It guards its place, so nobody passes it there without a lure.`,
    'Known gap: a sprint jump, an Echo left standing in the air and a second jump off it reach the rigging as well. The moment does not need the moving Echo.',
    'Known gap: the bot can be got past without an Echo by a jump over it, when the lift comes at the right time.',
    `The long leap from the third net falls ${QUAY_ROW - HOP.nets[2].top} rows, and at the net's top the picture ends just under the quay: its floor shows, the five rows below it do not.`,
    'Known gap: at the hatch big Pip has less room than small Pip. The gull hits him when he jumps late out of a run, and Up alone does not draw him into the shaft: he has to hold Right as well.',
    'The sea costs a life, and the last flag stands on the quay before it. The gull knocks a rider who stays on his Echo into it.',
  ],
  // Nets, two clocks and 76 rows: at the default cap one search without an Echo ran for more than twenty minutes.
  maxStates: 20_000,
  route: () => level23RouteInputs(stripEnemiesAndItems(LEVEL_2_3_ROWS)),
  rows: LEVEL_2_3_ROWS,
  rules: profileRules(LEVEL_META),
}
