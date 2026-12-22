/**
 * Level 1-1 "First Flight" — its declarative spec, read by `make level-check`.
 *
 * The values are design estimates (World Design Guide § Difficulty Profile: recalibrate from section
 * sheets and median attempts after each play gate), not measurements.
 */

import { TILE } from '../physics/constants.ts'
import { LEVEL_1_1_COLS, LEVEL_1_1_ROWS, PIT } from './level1-1.level.ts'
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
  goalNeedsEcho: true,
  beats: [
    {
      id: 'windmill-leap',
      description: 'the leap through the windmill from the launch tower to the first roof home',
      target: ROOF_HOME,
    },
  ],
  forbiddenSolutions: [
    {
      id: 'reach-the-roof-without-echo',
      description: 'reach the first roof home past the mill with the Echo key never pressed',
      target: ROOF_HOME,
      echo: false,
      expect: 'blocked',
    },
  ],
  notes: [
    `The pit at cols ${PIT.fromCol}-${PIT.toCol} is the level's Echo lesson; its far bank stands two tiles higher than the shelf.`,
    'First Flight goes out to the mill and comes back over the roofs; the goal is beside the start.',
  ],
  rows: LEVEL_1_1_ROWS,
}
