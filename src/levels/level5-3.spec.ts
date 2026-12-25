/**
 * Level 5-3 "The Pendulum" — its declarative spec, read by `make level-check`.
 *
 * The difficulty values are design estimates (World Design Guide § Difficulty Profile: recalibrate from
 * section sheets and median attempts after each play gate), not measurements.
 */

import { TILE } from '../physics/constants.ts'
import { LEVEL_5_3_ROWS, LEVEL_META } from './level5-3.level.ts'
import { level53RouteInputs } from './level5-3.route.ts'
import { profileRules } from './level-rules.ts'
import { ROOM_5_3_COLS as C } from './test/test-5-3.level.ts'
import type { LevelSpec } from '../toolkit/level-spec.ts'
import type { ReachTarget } from '../toolkit/reachability.ts'

/** Standing on a floor: the two rows over it, `cols` wide. */
const over = (col: number, row: number, cols: number): ReachTarget => ({ kind: 'rect', x: col * TILE, y: (row - 2) * TILE, w: cols * TILE, h: 2 * TILE })

export const LEVEL_5_3_SPEC: LevelSpec = {
  id: '5-3',
  name: 'THE PENDULUM',
  primaryProblem: 'One ghost per lamp room: let the bob carry it through the fence and warp after it, be thrown by the bob, ride the wind, lure the Royal Chaser with the ghost above the deck, then two ghosts in one breath at the last shaft.',
  echoRole: 'central',
  echoUses: ['platform', 'bait', 'warp'],
  difficulty: {
    precision: 3,
    timing: 4,
    movement: 2,
    echoPlanning: 4,
    spatialReasoning: 4,
    enemyPressure: 3,
  },
  structure: { cols: LEVEL_5_3_ROWS[0].length, rows: LEVEL_5_3_ROWS.length },
  goalNeedsEcho: true,
  beats: [
    { id: 'fence-1', description: 'behind step 1’s fence, where the bob sets the ghost down', target: over(15, 48, 12) },
    { id: 'hall-2', description: 'step 2’s hall floor, under the deck', target: over(C.switch2.col, 54, 7) },
    { id: 'ledge-3', description: 'step 3’s ledge, the throw’s landing', target: over(C.ledge3First, C.ledge3Row, 8) },
    { id: 'left-3b', description: '3b’s left chamber floor, the window’s far side', target: over(73, 52, 9) },
    { id: 'right-3b', description: '3b’s right chamber floor, behind the window', target: over(83, 50, 15) },
    { id: 'tunnel-4', description: 'step 4’s tunnel floor, the top of the shaft', target: over(C.tunnelFirst, C.tunnelRow + 1, 9) },
    { id: 'ledge-4b', description: '4b’s exit ledge, the throw’s landing', target: over(C.ledge4bFirst, C.ledge4bRow, C.ledge4bLast - C.ledge4bFirst + 1) },
    { id: 'ledge-5', description: 'step 5’s exit ledge, the wind’s landing', target: over(C.ledge5First, C.ledge5Row, C.ledge5Last - C.ledge5First + 1) },
  ],
  forbiddenSolutions: [],
  notes: [
    'The pendulums, the Royal Chasers, the glow-bats and the glow seed are the mechanism of rooms 0, 1, 2, 3, 4, 5, 6 and 7, so the route is only played on the populated map.',
    'What each room must not allow is searched on the same map in `test/test-5-3-shortcut.slow.test.ts`; step 4 has two correct ways, the warp and the ride.',
  ],
  maxStates: 10_000,
  route: () => level53RouteInputs(),
  rows: LEVEL_5_3_ROWS,
  rules: profileRules(LEVEL_META),
}
