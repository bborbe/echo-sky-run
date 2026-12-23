/**
 * Level 3-3 "Reflections" — its declarative spec, read by `make level-check`.
 *
 * The difficulty values are design estimates (World Design Guide § Difficulty Profile: recalibrate from
 * section sheets and median attempts after each play gate), not measurements.
 */

import { TILE } from '../physics/constants.ts'
import { LEVEL_3_3_ROWS, LEVEL_META, REFLECTIONS } from './level3-3.level.ts'
import { LEVEL_3_3_PROFILE, level33RouteInputs } from './level3-3.route.ts'
import { profileRules } from './level-rules.ts'
import type { LevelSpec } from '../toolkit/level-spec.ts'
import { stripEnemiesAndItems } from '../toolkit/reachability.ts'

/** A standing spot, `tiles` wide, its top two rows high. */
const bank = (col: number, row: number, tiles = 4) =>
  ({ kind: 'rect', x: col * TILE, y: (row - 2) * TILE, w: tiles * TILE, h: 2 * TILE }) as const

export const LEVEL_3_3_SPEC: LevelSpec = {
  id: '3-3',
  name: 'REFLECTIONS',
  primaryProblem: 'Leave a ghost before the slimes, warp back, and let them leap to where you were.',
  echoRole: 'central',
  echoUses: ['warp', 'bait'],
  difficulty: {
    precision: 2,
    timing: 2,
    movement: 1,
    echoPlanning: 3,
    spatialReasoning: 2,
    enemyPressure: 2,
  },
  structure: { cols: LEVEL_3_3_ROWS[0].length, rows: LEVEL_3_3_ROWS.length },
  goalNeedsEcho: true,
  beats: [
    {
      id: 'the-tunnel',
      description: `the ledge past the two slimes' tunnel, at col ${REFLECTIONS.out2 + 1}`,
      target: bank(REFLECTIONS.out2 + 1, REFLECTIONS.slabRow),
    },
    {
      id: 'gate-5',
      description: `through gate 5 at col ${REFLECTIONS.gate5.col}, the slime on the plate and the ghost by the gate`,
      target: bank(REFLECTIONS.gate5.col + 2, REFLECTIONS.gate5.row + 1),
    },
  ],
  forbiddenSolutions: [],
  notes: [
    'Step 1 can be left without a ghost: the niche beside the pit is a way out on foot.',
    'Step 4 can be passed without a ghost with keys right to the frame (`reflections-guard.ts`), so it is not claimed as an Echo beat.',
    'Step 2 cannot be passed while both slimes are in the tunnel, and step 5 cannot be passed with the ghost in the slime\'s place (`reflections-tunnel.ts`, `reflections-hole.ts`, `reflections-bound.ts`), as far as those searches tell.',
    'The goal needs the Echo: steps 2 and 5 each need it.',
    'The reachability search is inconclusive at its cap for the goal and both beats (deaths cap): the goal line passes only by replaying the level\'s own scripted route, and no beat or Echo margin is claimed as a proof.',
  ],
  // Six searches, each capped at 20 000 states as in 3-1 and 3-2, where one ran past ten minutes at the
  // default cap: a beat the search cannot finish reads unverified (inconclusive), never a proof.
  maxStates: 20_000,
  route: () => level33RouteInputs(stripEnemiesAndItems(LEVEL_3_3_ROWS)),
  rows: LEVEL_3_3_ROWS,
  rules: profileRules(LEVEL_META),
}

/** The profile is the spec's route and rules: exported so the toolkit test and `level-check` read one. */
export { LEVEL_3_3_PROFILE }
