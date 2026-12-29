/**
 * Level 1-1 "First Flight" — its declarative spec, read by `make level-check`.
 *
 * The values are design estimates (World Design Guide § Difficulty Profile: recalibrate from section
 * sheets and median attempts after each play gate), not measurements.
 */

import { TILE } from '../physics/constants.ts'
import { LEVEL_1_1_COLS, LEVEL_1_1_ROWS, LEVEL_META, PIT, WELL } from './level1-1.level.ts'
import { profileRules } from './level-rules.ts'
import { level11RouteInputs } from './level1-1.route.ts'
import type { LevelSpec } from '../toolkit/level-spec.ts'
import { stripEnemiesAndItems } from '../toolkit/reachability.ts'

/** On the plank out of the well. */
const WELL_PLANK = { kind: 'rect', x: WELL.plankCol * TILE, y: (WELL.plankRow - 1) * TILE, w: (WELL.toCol - WELL.plankCol + 1) * TILE, h: TILE } as const

export const LEVEL_1_1_SPEC: LevelSpec = {
  id: '1-1',
  name: 'FIRST FLIGHT',
  primaryProblem: 'Climb out of the well, cross the pit and leap through the turning mill on a mid-air Echo, then run home over the roofs.',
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
  // The well before the pit has no way out without an Echo, at any speed (`level1-1.well.slow.test.ts`). A
  // full sprint still beats the first plank and the pit, but no longer the level. A player who never
  // sprints needs the Echo at those two as well (`level1-1.no-sprint.test.ts` and its slow twin).
  goalNeedsEcho: true,
  beats: [{ id: 'the-well', description: 'up out of the well onto the plank before the pit', target: WELL_PLANK }],
  forbiddenSolutions: [],
  notes: [
    `The plank at col 23 teaches the Echo and the pit at cols ${PIT.fromCol}-${PIT.toCol} tests it: without a sprint neither is passed without one.`,
    'The well between them needs an Echo at any speed: left in the fall off the perch, or at the top of a jump from the grass.',
    'Accepted expert moves: a full sprint jump over the first plank and over the pit, and a mill plank ridden up from the grass.',
    'The leap from the launch ledge carries home without an Echo only where a rising board catches it (one full-sprint Super leap in the sweep, at one wheel timing); the plank ride does, sprint or not.',
    'First Flight goes out to the mill and comes back over the roofs; the goal is beside the start.',
  ],
  route: () => level11RouteInputs(stripEnemiesAndItems(LEVEL_1_1_ROWS)),
  rows: LEVEL_1_1_ROWS,
  rules: profileRules(LEVEL_META),
}
