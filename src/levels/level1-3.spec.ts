/**
 * Level 1-3 "Rooftop Ruse" — its declarative spec, read by `make level-check`.
 *
 * The difficulty values are design estimates (World Design Guide § Difficulty Profile: recalibrate from
 * section sheets and median attempts after each play gate), not measurements.
 */

import { TILE } from '../physics/constants.ts'
import { AWNINGS, COURT, GLASSHOUSE, HATCH, LEVEL_1_3_COLS, LEVEL_1_3_ROWS, LEVEL_META, TERRACE_ROW } from './level1-3.level.ts'
import { level13RouteInputs } from './level1-3.route.ts'
import { profileRules } from './level-rules.ts'
import type { LevelSpec } from '../toolkit/level-spec.ts'
import { stripEnemiesAndItems } from '../toolkit/reachability.ts'

/** On the glass, over the caged bot. */
const ON_THE_GLASS = {
  kind: 'rect',
  x: (GLASSHOUSE.fromCol + 1) * TILE,
  y: (GLASSHOUSE.roofRow - 1) * TILE,
  w: (GLASSHOUSE.toCol - GLASSHOUSE.fromCol) * TILE,
  h: TILE,
} as const

export const LEVEL_1_3_SPEC: LevelSpec = {
  id: '1-3',
  name: 'ROOFTOP RUSE',
  primaryProblem: 'Leave an Echo where the Chaser-Bot runs to it, and slip past while the bot stands there.',
  echoRole: 'central',
  echoUses: ['bait', 'platform'],
  difficulty: {
    precision: 1,
    timing: 2,
    movement: 2,
    echoPlanning: 2,
    spatialReasoning: 2,
    enemyPressure: 3,
  },
  structure: { cols: LEVEL_1_3_COLS, rows: LEVEL_1_3_ROWS.length },
  // This check plays the map without its enemies, and what the Echo is for here is an enemy: with no bot
  // over the hatch the way is open. The glasshouse, five up, is a full sprint jump. So the search does reach
  // the flag without an Echo. That the bot needs the lure is proved with the bot in place, by the sweeps in
  // `level1-3.test.ts` and the search in `level1-3.search.slow.test.ts`.
  goalNeedsEcho: false,
  beats: [],
  forbiddenSolutions: [
    {
      id: 'sprint-onto-the-glasshouse',
      description: `accepted expert route: a full sprint jump from the terrace (row ${TERRACE_ROW}) onto the glass (row ${GLASSHOUSE.roofRow}) with the Echo key never pressed`,
      target: ON_THE_GLASS,
      echo: false,
      expect: 'found',
    },
  ],
  notes: [
    `The lure: the bot stands over the hatch at cols ${HATCH.fromCol}-${HATCH.toCol} until an Echo in the cellar draws it to the far end of its floor, at col ${COURT.stepCol - 1}. He needs the time from there to the balcony, row ${AWNINGS[0].row}.`,
    'Accepted expert routes: a full sprint jump onto the glasshouse, and for small Pip a climb past the bot at exactly the right frame. Super Pip has no way past the bot at a run.',
    'The time left on both Echoes of the route is read in `level1-3.toolkit.test.ts`.',
  ],
  route: () => level13RouteInputs(stripEnemiesAndItems(LEVEL_1_3_ROWS)),
  rows: LEVEL_1_3_ROWS,
  rules: profileRules(LEVEL_META),
}
