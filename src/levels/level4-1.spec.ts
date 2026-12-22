/**
 * Level 4-1 "Gale Crossing" — its declarative spec, read by `make level-check`.
 *
 * World 4's intro: the one question is whether Pip can ride a momentum Echo the wind carries across
 * the chasm. The spec declares the momentum rule so the solver steps the level the way the game does.
 */

import { TILE } from '../physics/constants.ts'
import { LEVEL_4_1_COLS, LEVEL_4_1_GAP, LEVEL_4_1_ROWS_COUNT, LEVEL_META, LEVEL_ROWS } from './level4-1.level.ts'
import { profileRules } from './level-rules.ts'
import type { LevelSpec } from '../toolkit/level-spec.ts'

/** The far side of the chasm: past it, the level is crossable to the goal. */
const FAR_SIDE = { kind: 'rect', x: (LEVEL_4_1_GAP.lastCol + 1) * TILE, y: 10 * TILE, w: 2 * TILE, h: 4 * TILE } as const

export const LEVEL_4_1_SPEC: LevelSpec = {
  id: '4-1',
  name: 'GALE CROSSING',
  primaryProblem: 'Cross a chasm wider than a sprint jump by riding a momentum Echo the wind carries across.',
  echoRole: 'central',
  echoUses: ['momentum-carrier', 'platform'],
  difficulty: {
    precision: 1,
    timing: 1,
    movement: 2,
    echoPlanning: 3,
    spatialReasoning: 1,
    enemyPressure: 1,
  },
  structure: { cols: LEVEL_4_1_COLS, rows: LEVEL_4_1_ROWS_COUNT },
  goalNeedsEcho: true,
  beats: [
    {
      id: 'wind-ride',
      description: 'the 65-tile chasm at cols 31-95, crossed only on a momentum Echo the wind carries',
      target: FAR_SIDE,
    },
  ],
  forbiddenSolutions: [
    {
      id: 'cross-the-chasm-without-echo',
      description: 'reach the far side of the chasm with the Echo key never pressed',
      target: FAR_SIDE,
      echo: false,
      expect: 'blocked',
    },
  ],
  notes: [
    'The chasm is 65 tiles; a sprint jump covers about 10, so the far side is reachable only on the Echo.',
    'The wind zone starts at col 50: the Echo is placed at col 38, Pip lands on it, and the wind accelerates both from col 50 on.',
  ],
  rows: LEVEL_ROWS,
  rules: profileRules(LEVEL_META),
}
