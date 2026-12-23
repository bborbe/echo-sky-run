/**
 * Level 4-4 "Eye of the Storm" — its declarative spec, read by `make level-check`.
 *
 * The difficulty values are design estimates (World Design Guide § Difficulty Profile: recalibrate from
 * section sheets and median attempts after each play gate), not measurements.
 */

import { TILE } from '../physics/constants.ts'
import { LEVEL_4_4_ROWS, LEVEL_META } from './level4-4.level.ts'
import { level44RouteInputs } from './level4-4.route.ts'
import { profileRules } from './level-rules.ts'
import { FLOOD, FLOOR, HALL, LEDGE, LIFT, LOCH, REST_END, RIM, SHAFT, STAIR, STEPS } from './test/test-4-4.level.ts'
import type { LevelSpec } from '../toolkit/level-spec.ts'
import { stripEnemiesAndItems, type ReachTarget } from '../toolkit/reachability.ts'

/** Standing on a floor: the two rows over it, `cols` wide. */
const over = (col: number, row: number, cols: number): ReachTarget => ({ kind: 'rect', x: col * TILE, y: (row - 2) * TILE, w: cols * TILE, h: 2 * TILE })

export const LEVEL_4_4_SPEC: LevelSpec = {
  id: '4-4',
  name: 'EYE OF THE STORM',
  primaryProblem: 'Hand one Echo from force to force, and let it go on alone down the stream to the switch while you race back through the gate.',
  echoRole: 'central',
  echoUses: ['platform', 'switch-holder', 'forces'],
  difficulty: {
    precision: 2,
    timing: 3,
    movement: 2,
    echoPlanning: 3,
    spatialReasoning: 2,
    enemyPressure: 0,
  },
  structure: { cols: LEVEL_4_4_ROWS[0].length, rows: LEVEL_4_4_ROWS.length },
  goalNeedsEcho: true,
  beats: [
    { id: 'shaft-ledge', description: 'the ledge over the saw’s shaft, ten rows over the floor', target: over(SHAFT.from - 3, FLOOR, 6) },
    { id: 'saw-ledge', description: 'the ledge behind the gap, with the saw, ten rows over the floor', target: over(LIFT.ledge, LEDGE, 9) },
    { id: 'bank', description: 'the bank above the stream’s updraft, six rows over the stream', target: over(LOCH.end, FLOOR, REST_END - LOCH.end) },
    { id: 'hall', description: 'the quiet hall behind the gate, seven rows over the gallery', target: over(STAIR.from, HALL, STEPS.from - STAIR.from) },
    { id: 'rim', description: 'the spillway rim, six rows over the hall', target: over(STEPS.rim, RIM, 4) },
    { id: 'far-bank', description: 'the bank with the flag, past the flood and its eel', target: over(FLOOD.far, RIM, 3) },
  ],
  forbiddenSolutions: [],
  notes: [
    'Step 1’s saw cuts an Echo in the shaft and can also hit Pip who keeps right held as he jumps over the kerb.',
    'The lightning over the flood is scenery and cannot hurt.',
    'Every wait for a saw, a door, a fan or an eel is a state of its own, so no search gets to an end here at the cap; the beats are searched on the same map in `test/test-4-4.slow.test.ts`.',
  ],
  maxStates: 10_000,
  route: () => level44RouteInputs(stripEnemiesAndItems(LEVEL_4_4_ROWS)),
  rows: LEVEL_4_4_ROWS,
  rules: profileRules(LEVEL_META),
}
