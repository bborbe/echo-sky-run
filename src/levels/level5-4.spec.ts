/**
 * Level 5-4 "The Eleventh Hour" — its declarative spec, read by `make level-check`.
 *
 * The difficulty values are design estimates (World Design Guide § Difficulty Profile: recalibrate from
 * section sheets and median attempts after each play gate), not measurements.
 */

import { TILE } from '../physics/constants.ts'
import { LEVEL_5_4_ROWS, LEVEL_META } from './level5-4.level.ts'
import { level54RouteInputs } from './level5-4.route.ts'
import { profileRules } from './level-rules.ts'
import { ROOM_5_4_COLS as C } from './test/test-5-4.level.ts'
import type { LevelSpec } from '../toolkit/level-spec.ts'
import type { ReachTarget } from '../toolkit/reachability.ts'

/** Standing on a floor: the two rows over it, `cols` wide. */
const over = (col: number, row: number, cols: number): ReachTarget => ({ kind: 'rect', x: col * TILE, y: (row - 2) * TILE, w: cols * TILE, h: 2 * TILE })

export const LEVEL_5_4_SPEC: LevelSpec = {
  id: '5-4',
  name: 'THE ELEVENTH HOUR',
  primaryProblem: 'One ghost per lamp room, its behaviour changing at every flag: the ghost as a step across the wheel’s pit, running ahead to draw the Royal Chaser, warping twice to bring the Mirror-Slime to its plate, kept in hand on 3b’s deck against the Chaser, drifting in the stream past the eel to the gate, then one last ghost in the air off the lip while the crown’s pendulum strikes.',
  echoRole: 'central',
  echoUses: ['platform', 'bait', 'warp'],
  difficulty: {
    precision: 3,
    timing: 4,
    movement: 3,
    echoPlanning: 4,
    spatialReasoning: 3,
    enemyPressure: 3,
  },
  structure: { cols: LEVEL_5_4_ROWS[0].length, rows: LEVEL_5_4_ROWS.length },
  goalNeedsEcho: true,
  beats: [
    { id: 'bank-1', description: 'step 1’s far bank, the landing past the wheel and the pillar', target: over(C.bank1First, 36, C.bank1Last - C.bank1First + 1) },
    { id: 'deck-2', description: 'step 2’s deck, the top of the net', target: over(C.deckFirst, C.deckRow, C.deckLast - C.deckFirst + 1) },
    { id: 'gate-3', description: 'step 3’s floor past the slime’s gate', target: over(C.gate3.col + 1, C.floorRow, 5) },
    { id: 'stair-3b', description: '3b’s stair, the step under the midpoint flag', target: over(C.stairStep3, 19, 3) },
    { id: 'exit-3b', description: '3b’s exit corridor, behind the tunnel', target: over(C.exit3bFirst, C.laneFloorRow, C.exit3bLast - C.exit3bFirst + 1) },
    { id: 'walk-4', description: 'step 4’s walk, the top of the stream', target: over(C.walkFirst, C.walkRow, C.walkLast - C.walkFirst + 1) },
    { id: 'crown-5', description: 'the crown’s plank, the goal', target: over(C.crownFirst, C.crownRow, C.crownLast - C.crownFirst + 1) },
  ],
  forbiddenSolutions: [],
  notes: [
    'The windmill, the Royal Chasers, the Royal Beetles, the Mirror-Slime, the Spark-Eel and the crown’s pendulum are the mechanism of every room, so the route is only played on the populated map.',
    'What each room must not allow is searched on the same map in `test/test-5-4-shortcut.slow.test.ts`; 3b has two correct ways, the warp and the lure.',
  ],
  // The 5-4 state is heavier than 5-3's (the windmill treads, the pendulum and the eel are in the sim): 4,000 states
  // keeps the full check at about 5-3's 15 minutes, and the route (played on the populated map) proves the goal.
  maxStates: 4_000,
  route: () => level54RouteInputs(),
  rows: LEVEL_5_4_ROWS,
  rules: profileRules(LEVEL_META),
}
