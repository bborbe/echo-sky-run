/**
 * Level 4-1 "Updraft" — its declarative spec, read by `make level-check`.
 *
 * The difficulty values are design estimates (World Design Guide § Difficulty Profile: recalibrate from
 * section sheets and median attempts after each play gate), not measurements.
 */

import { TILE } from '../physics/constants.ts'
import { FAN_GROUND, HALL_BANK, HANG, LEFT_LEDGE, LEVEL_4_1_ROWS, LEVEL_META, LOOP, RIGHT_LEDGE, SHAFT_TOP } from './level4-1.level.ts'
import { level41RouteInputs } from './level4-1.route.ts'
import { profileRules } from './level-rules.ts'
import type { LevelSpec } from '../toolkit/level-spec.ts'
import { stripEnemiesAndItems, type ReachTarget } from '../toolkit/reachability.ts'

/** Standing on a ledge: the two rows over it, `cols` wide. */
const over = (col: number, row: number, cols: number): ReachTarget => ({ kind: 'rect', x: col * TILE, y: (row - 2) * TILE, w: cols * TILE, h: 2 * TILE })

export const LEVEL_4_1_SPEC: LevelSpec = {
  id: '4-1',
  name: 'UPDRAFT',
  primaryProblem: 'Leave an Echo in moving air and ride it: up in a shaft, across with a fan, and back with it when it turns.',
  echoRole: 'central',
  echoUses: ['platform', 'forces'],
  difficulty: {
    precision: 2,
    timing: 3,
    movement: 2,
    echoPlanning: 3,
    spatialReasoning: 3,
    enemyPressure: 1,
  },
  structure: { cols: LEVEL_4_1_ROWS[0].length, rows: LEVEL_4_1_ROWS.length },
  goalNeedsEcho: true,
  beats: [
    { id: 'left-ledge', description: 'the tower’s left ledge, seven tiles over its foot', target: over(44, LEFT_LEDGE, 3) },
    { id: 'tower', description: 'the top of the tower, nine tiles over the left ledge', target: over(49, RIGHT_LEDGE, 5) },
    { id: 'hanging-wind', description: 'the bank beside the wind that hangs in the air, sixteen tiles over the floor and twelve over the lip', target: over(HANG.bank.fromCol + 1, HANG.bank.row, 3) },
    { id: 'hall', description: 'the bank of the fan’s hall, thirteen tiles over its floor', target: over(104, HALL_BANK, 3) },
    { id: 'pit', description: `the ledge ${FAN_GROUND - LOOP.ledge} tiles over the edge of the pit, reached as the fan turns`, target: over(LOOP.edge - 2, LOOP.ledge, 2) },
    { id: 'shaft', description: 'the top of the tall shaft, eleven tiles over its foot', target: over(160, SHAFT_TOP, 5) },
  ],
  forbiddenSolutions: [],
  notes: [
    'Known gap: in the hall two Echoes do it without the fan: back onto the first with a fresh charge, and the second out of a jump into the far wind.',
    'Known gap: at the pit two quick sprint jumps, with an Echo as a step between them, reach the ledge without the fan. A walker cannot.',
    'The fan runs on the level’s own clock. An Echo left at the wrong moment comes back; in the hall that costs seconds, over the pit it can cost a life.',
    'From the edge of the pit the ledge over it stands at the top of the picture.',
  ],
  // Every frame of a wait for the fan is a state of its own, so no search gets to an end here at any cap that runs
  // in minutes. The beats are searched on the same map in `test/test-4-1.slow.test.ts`.
  maxStates: 10_000,
  route: () => level41RouteInputs(stripEnemiesAndItems(LEVEL_4_1_ROWS)),
  rows: LEVEL_4_1_ROWS,
  rules: profileRules(LEVEL_META),
}
