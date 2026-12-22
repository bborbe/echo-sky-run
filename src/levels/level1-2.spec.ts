/**
 * Level 1-2 "The Millrace" — its declarative spec, read by `make level-check`.
 *
 * The difficulty values are design estimates (World Design Guide § Difficulty Profile: recalibrate from
 * section sheets and median attempts after each play gate), not measurements.
 */

import { TILE } from '../physics/constants.ts'
import { GATE, LEVEL_1_2_COLS, LEVEL_1_2_ROWS, LEVEL_META, SWITCH } from './level1-2.level.ts'
import { profileRules } from './level-rules.ts'
import { level12RouteInputs } from './level1-2.route.ts'
import type { LevelSpec } from '../toolkit/level-spec.ts'
import { stripEnemiesAndItems } from '../toolkit/reachability.ts'

/** The first bay of the long cellar, right behind the second gate. */
const LONG_CELLAR = {
  kind: 'rect',
  x: (GATE.cellar.toCol + 1) * TILE,
  y: 19 * TILE,
  w: 5 * TILE,
  h: 9 * TILE,
} as const

/** The flag's chamber, behind the big sluice. */
const FLAG_CHAMBER = { kind: 'rect', x: 24 * TILE, y: 14 * TILE, w: (GATE.race.fromCol - 24) * TILE, h: 3 * TILE } as const

/** The hoist shaft, past the first gate. */
const SHAFT = { kind: 'rect', x: TILE, y: 17 * TILE, w: 7 * TILE, h: 11 * TILE } as const

export const LEVEL_1_2_SPEC: LevelSpec = {
  id: '1-2',
  name: 'THE MILLRACE',
  primaryProblem: 'Leave an Echo in the gear that holds the gate up, and run under it before the Echo fades.',
  echoRole: 'central',
  echoUses: ['switch-holder', 'platform'],
  difficulty: {
    precision: 1,
    timing: 2,
    movement: 2,
    echoPlanning: 2,
    spatialReasoning: 2,
    enemyPressure: 2,
  },
  structure: { cols: LEVEL_1_2_COLS, rows: LEVEL_1_2_ROWS.length },
  // Proved from the geometry: the flag's chamber has no way in but the sluice, and the sluice's gear hangs
  // further from it than Pip is wide, so he cannot hold it up for himself (`level1-2.test.ts`).
  goalNeedsEcho: true,
  beats: [
    {
      id: 'cellar-gate',
      description: `the long cellar behind the gate at col ${GATE.cellar.fromCol}, held up from the gear at col ${SWITCH.cellar.col}`,
      target: LONG_CELLAR,
    },
    {
      id: 'big-sluice',
      description: `the flag's chamber behind the sluice at cols ${GATE.race.fromCol}-${GATE.race.toCol}, held up from the gear at col ${SWITCH.race.col}`,
      target: FLAG_CHAMBER,
    },
  ],
  forbiddenSolutions: [
    {
      id: 'sprint-over-the-first-gate',
      description: 'accepted expert route: past the first gate with the Echo key never pressed, by a full sprint jump through the granary hatch and down from the attic',
      target: SHAFT,
      echo: false,
      expect: 'found',
    },
  ],
  notes: [
    'Two of the three gates need the Echo from everyone: the cellar gate and the big sluice. The first one, where the gear is learned, does not: a full sprint jump clears the hatch into the attic, which comes down behind it.',
    'The first ledge of the wheel pit hangs six tiles up, more than a jump. A full sprint jump off the last step behind the pen reaches it without an Echo.',
    'The search does not find the way with the Echo inside its cap. That the level can be finished is the scripted route, replayed here; the time left at each gate is read in `level1-2.toolkit.test.ts`.',
  ],
  route: () => level12RouteInputs(stripEnemiesAndItems(LEVEL_1_2_ROWS)),
  rows: LEVEL_1_2_ROWS,
  rules: profileRules(LEVEL_META),
}
