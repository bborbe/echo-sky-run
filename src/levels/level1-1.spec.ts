/**
 * Level 1-1 "First Flight" — its declarative spec, read by `make level-check`.
 *
 * The values are design estimates (World Design Guide § Difficulty Profile: recalibrate from section
 * sheets and median attempts after each play gate), not measurements.
 */

import { TILE } from '../physics/constants.ts'
import { LEVEL_1_1_COLS, LEVEL_1_1_ROWS, LEVEL_META, PIT } from './level1-1.level.ts'
import { profileRules } from './level-rules.ts'
import type { LevelSpec } from '../toolkit/level-spec.ts'

/** The first roof home, past the windmill leap: the set piece's landing. */
const ROOF_HOME = { kind: 'rect', x: 46 * TILE, y: 5 * TILE, w: 12 * TILE, h: 2 * TILE } as const

export const LEVEL_1_1_SPEC: LevelSpec = {
  id: '1-1',
  name: 'FIRST FLIGHT',
  primaryProblem: 'Cross the pit and leap through the turning mill on a mid-air Echo, then run home over the roofs.',
  echoRole: 'central',
  echoUses: ['platform'],
  difficulty: {
    precision: 2,
    timing: 2,
    movement: 2,
    echoPlanning: 2,
    spatialReasoning: 2,
    enemyPressure: 1,
  },
  structure: { cols: LEVEL_1_1_COLS, rows: LEVEL_1_1_ROWS.length },
  // A full sprint clears the level without the Echo: over the plank and the pit, then up on a mill plank
  // from the grass. That is an accepted expert route. What the level promises is narrower: a player who
  // never sprints needs the Echo (`level1-1.no-sprint.test.ts` and `level1-1.no-sprint.slow.test.ts`).
  goalNeedsEcho: false,
  // An Echo beat is a stretch that no run at all clears without the Echo. With the sprint, 1-1 has none.
  beats: [],
  forbiddenSolutions: [
    {
      id: 'expert-roof-without-echo',
      description: 'accepted expert route: reach the first roof home past the mill with the Echo key never pressed',
      target: ROOF_HOME,
      echo: false,
      expect: 'found',
    },
  ],
  notes: [
    `The plank at col 23 teaches the Echo and the pit at cols ${PIT.fromCol}-${PIT.toCol} tests it: without a sprint neither is passed without one.`,
    'Accepted expert route: a full sprint jump over the plank and the pit, then a mill plank ridden up from the grass, clears the level without an Echo.',
    'The leap from the launch ledge never carries home without an Echo, at any speed; the plank ride does, sprint or not.',
    'First Flight goes out to the mill and comes back over the roofs; the goal is beside the start.',
  ],
  rows: LEVEL_1_1_ROWS,
  rules: profileRules(LEVEL_META),
}
