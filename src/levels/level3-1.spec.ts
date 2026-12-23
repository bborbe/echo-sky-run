/**
 * Level 3-1 "Leave a Light" — its declarative spec, read by `make level-check`.
 *
 * The difficulty values are design estimates (World Design Guide § Difficulty Profile: recalibrate from
 * section sheets and median attempts after each play gate), not measurements.
 */

import { TILE } from '../physics/constants.ts'
import { CELLS, FLOOR_ROW, LEVEL_3_1_ROWS, LEVEL_META, WELLS } from './level3-1.level.ts'
import { LEVEL_3_1_PROFILE, level31RouteInputs } from './level3-1.route.ts'
import { profileRules } from './level-rules.ts'
import type { LevelSpec } from '../toolkit/level-spec.ts'
import { stripEnemiesAndItems } from '../toolkit/reachability.ts'

/** A standing spot on the path, `tiles` wide, its top two rows high. */
const bank = (col: number, row: number, tiles = 6) =>
  ({ kind: 'rect', x: col * TILE, y: (row - 2) * TILE, w: tiles * TILE, h: 2 * TILE }) as const

export const LEVEL_3_1_SPEC: LevelSpec = {
  id: '3-1',
  name: 'LEAVE A LIGHT',
  primaryProblem: 'Leave a ghost on the rim before every drop, take the light below, and warp back up to it.',
  echoRole: 'central',
  echoUses: ['platform', 'warp'],
  difficulty: {
    precision: 1,
    timing: 1,
    movement: 1,
    echoPlanning: 2,
    spatialReasoning: 2,
    enemyPressure: 1,
  },
  structure: { cols: LEVEL_3_1_ROWS[0].length, rows: LEVEL_3_1_ROWS.length },
  goalNeedsEcho: true,
  beats: [
    { id: 'the-step', description: 'the walk along the rim, six rows above the spawn', target: bank(CELLS[0].first - 2, FLOOR_ROW - 6) },
    {
      id: 'the-shallow-well',
      description: `the glow seed in the shallow well at col ${WELLS[1].seed?.col}, back up to the ghost under the rim`,
      target: bank(CELLS[1].pathEnd + 1, FLOOR_ROW, 4),
    },
    {
      id: 'the-deep-well',
      description: `the Relic Coin in the deep well at col ${WELLS[3].coin?.col}, back up to the ghost under the rim`,
      target: bank(CELLS[3].pathEnd + 1, FLOOR_ROW),
    },
  ],
  forbiddenSolutions: [],
  notes: [
    'The way on foot always works: a chimney of one-way slabs in every well, and the long way round in step 4. `level3-1.test.ts` clears it both ways.',
    'Every gate stays open once its coin or glow seed is taken.',
    'The warp saves about 10 s in step 4.',
  ],
  // Four wells, the light and the warp: at the default 300 000-state cap one search ran past ten minutes.
  // 20 000 bounds each search: a beat the search cannot finish reads unverified (inconclusive), never a proof.
  maxStates: 20_000,
  route: () => level31RouteInputs(stripEnemiesAndItems(LEVEL_3_1_ROWS)),
  rows: LEVEL_3_1_ROWS,
  rules: profileRules(LEVEL_META),
}

/** The profile is the spec\'s route and rules: exported so the toolkit test and `level-check` read one. */
export { LEVEL_3_1_PROFILE }
