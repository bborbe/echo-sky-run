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

/**
 * The first tile of the bank beside the well's plank — the target of the well beat. From inside the well
 * his box cannot reach it: the bank's wall stops it at the wall's face. Whoever stands on the plank just
 * walks two steps right onto the bank.
 */
export const WELL_BANK = { kind: 'rect', x: (WELL.toCol + 1) * TILE, y: (WELL.plankRow - 1) * TILE, w: TILE, h: TILE } as const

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
  // The well before the pit has no way out without an Echo for ordinary play: left in the fall off the
  // perch, or at the top of a jump from the grass (`level1-1.well.slow.test.ts` holds keys for 2 to 4
  // frames and is no proof). One frame-exact expert trick passes it without one: a small fox with a full
  // run meter, a sprint jump from the grass, slips over the perch's edge and jumps again in the last
  // coyote frame (9 hits of 84,370 searched runs before the repair, 3 after). A full sprint still beats
  // the first plank and the pit, but no longer the level. A player who never sprints needs the Echo at
  // those two as well (`level1-1.no-sprint.test.ts` and its slow twin).
  goalNeedsEcho: true,
  beats: [{ id: 'the-well', description: 'up out of the well onto the plank and the bank before the pit', target: WELL_BANK }],
  forbiddenSolutions: [],
  notes: [
    `The plank at col 23 teaches the Echo and the pit at cols ${PIT.fromCol}-${PIT.toCol} tests it: without a sprint neither is passed without one.`,
    'The well between them needs an Echo for ordinary play: left in the fall off the perch, or at the top of a jump from the grass. One frame-exact expert trick passes it without one: a small fox with a full run meter, a sprint jump from the grass, slips over the perch\'s edge and jumps again in the last coyote frame (9 hits of 84,370 searched runs before the repair, 3 after); the well search holds keys for 2 to 4 frames and is no proof.',
    'Accepted expert moves: a full sprint jump over the first plank and over the pit, and a mill plank ridden up from the grass.',
    'The leap from the launch ledge carries home without an Echo only where a rising board catches it (one full-sprint Super leap in the sweep, at one wheel timing); the plank ride does, sprint or not.',
    'First Flight goes out to the mill and comes back over the roofs; the goal is beside the start.',
  ],
  route: () => level11RouteInputs(stripEnemiesAndItems(LEVEL_1_1_ROWS)),
  rows: LEVEL_1_1_ROWS,
  rules: profileRules(LEVEL_META),
}
