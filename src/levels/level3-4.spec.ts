/**
 * Level 3-4 "Shattered Cathedral" — its declarative spec, read by `make level-check`.
 *
 * The difficulty values are design estimates (World Design Guide § Difficulty Profile: recalibrate from
 * section sheets and median attempts after each play gate), not measurements.
 */

import { TILE } from '../physics/constants.ts'
import { CATHEDRAL, LEVEL_3_4_ROWS, LEVEL_META } from './level3-4.level.ts'
import { LEVEL_3_4_PROFILE, level34RouteInputs } from './level3-4.route.ts'
import { profileRules } from './level-rules.ts'
import type { LevelSpec } from '../toolkit/level-spec.ts'
import { stripEnemiesAndItems } from '../toolkit/reachability.ts'

/** A standing spot, `tiles` wide, its top two rows high. */
const bank = (col: number, row: number, tiles = 4) =>
  ({ kind: 'rect', x: col * TILE, y: (row - 2) * TILE, w: tiles * TILE, h: 2 * TILE }) as const

export const LEVEL_3_4_SPEC: LevelSpec = {
  id: '3-4',
  name: 'SHATTERED CATHEDRAL',
  primaryProblem: 'Warp past the moving wall and pull its slime out of the gap, draw the two bats down with one ghost, then hold the last door open from its switch.',
  echoRole: 'central',
  echoUses: ['warp', 'bait'],
  difficulty: {
    precision: 2,
    timing: 3,
    movement: 1,
    echoPlanning: 3,
    spatialReasoning: 2,
    enemyPressure: 2,
  },
  structure: { cols: LEVEL_3_4_ROWS[0].length, rows: LEVEL_3_4_ROWS.length },
  goalNeedsEcho: true,
  beats: [
    {
      id: 'the-wall',
      description: `past the moving wall's lane at col ${CATHEDRAL.roomFirst}, warped across it`,
      target: bank(CATHEDRAL.roomFirst, CATHEDRAL.floor2),
    },
    {
      id: 'the-bats',
      description: `the ledge past the two bats' room, at col ${CATHEDRAL.roomLast + 1}`,
      target: bank(CATHEDRAL.roomLast + 1, CATHEDRAL.ledge),
    },
  ],
  forbiddenSolutions: [],
  notes: [
    'Step 1 can be climbed without the pistons, with the warp and a full meter (`cathedral-room.test.ts`): a known way, so it is not claimed as an Echo beat.',
    'Step 4 can be passed without a ghost and without the warp, by keys right to the frame (`cathedral-door.ts`), so it is not claimed as an Echo beat.',
    'The moving wall cannot be passed without the warp (`closing-time-wall.ts`, `searchToTheEnd`), as far as that search tells.',
    'The goal needs the Echo: the wall needs the warp. The two bats need a ghost to draw them down too, as far as the searches tell.',
    'The reachability search is inconclusive at its cap (20 000 states) for the no-Echo goal and both beats: the goal line passes only by replaying the level\'s own scripted route (1683 f), no beat is claimed as a proof, and the Echo margin (check M) reads unverified because the search found no completion that places an Echo.',
  ],
  maxStates: 20_000,
  route: () => level34RouteInputs(stripEnemiesAndItems(LEVEL_3_4_ROWS)),
  rows: LEVEL_3_4_ROWS,
  rules: profileRules(LEVEL_META),
}

/** The profile is the spec's route and rules: exported so the toolkit test and `level-check` read one. */
export { LEVEL_3_4_PROFILE }
