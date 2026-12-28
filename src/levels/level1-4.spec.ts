/**
 * Level 1-4 "The Red Mill" — its declarative spec, read by `make level-check`.
 *
 * The difficulty values are design estimates (World Design Guide § Difficulty Profile: recalibrate from
 * section sheets and median attempts after each play gate), not measurements.
 */

import { TILE } from '../physics/constants.ts'
import { BALCONY, GATE, GHOST, LEVEL_1_4_COLS, LEVEL_1_4_ROWS, LEVEL_META, SWITCH, TERRACE } from './level1-4.level.ts'
import { level14RouteInputs } from './level1-4.route.ts'
import { profileRules } from './level-rules.ts'
import type { LevelSpec } from '../toolkit/level-spec.ts'
import { stripEnemiesAndItems } from '../toolkit/reachability.ts'

/** The terrace outside the gate, from its floor to a jump over it. */
const OPEN_AIR = {
  kind: 'rect',
  x: TERRACE.fromCol * TILE,
  y: (TERRACE.row - 4) * TILE,
  w: (BALCONY.fromCol - TERRACE.fromCol) * TILE,
  h: 4 * TILE,
} as const

export const LEVEL_1_4_SPEC: LevelSpec = {
  id: '1-4',
  name: 'THE RED MILL',
  primaryProblem: 'Leave an Echo in the gear that holds the gate up, and ride the piston to it before the Echo fades.',
  echoRole: 'central',
  echoUses: ['platform', 'switch-holder'],
  difficulty: {
    precision: 1,
    timing: 3,
    movement: 2,
    echoPlanning: 2,
    spatialReasoning: 2,
    enemyPressure: 2,
  },
  structure: { cols: LEVEL_1_4_COLS, rows: LEVEL_1_4_ROWS.length },
  // Proved from the geometry: the mill has no way out but the gate, and its gear hangs further from it than Pip
  // is wide, so he cannot hold it up for himself.
  goalNeedsEcho: true,
  beats: [
    {
      id: 'mill-gate',
      description: `the terrace behind the gate at cols ${GATE.fromCol}-${GATE.toCol}, held up from the gear at col ${SWITCH.col}`,
      target: OPEN_AIR,
    },
  ],
  forbiddenSolutions: [],
  notes: [
    `Four places need the Echo: the ghost's storey over the first lift (one Echo at the gear, col ${GHOST.gear.col}, holds the shutter at col ${GHOST.shutter.col} and is the step up to the block he jumps back from), the second lift (a step out of reach even for a sprint jump off its head), the gate, and the bell. All but the gate are proved by the sweeps in \`level1-4.test.ts\`, the storey also by \`level1-4.search.slow.test.ts\`.`,
    'Hardly ever, a spring off the Echo in the gear reaches the gate without the lift. It needs the Echo all the same.',
    'The search does not find the way with the Echo inside its cap. That the level can be finished is the scripted route, replayed here; the time left on its Echoes is read in `level1-4.toolkit.test.ts`.',
  ],
  route: () => level14RouteInputs(stripEnemiesAndItems(LEVEL_1_4_ROWS)),
  rows: LEVEL_1_4_ROWS,
  rules: profileRules(LEVEL_META),
}
