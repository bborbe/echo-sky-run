/**
 * Level 3-2 "Closing Time" — its declarative spec, read by `make level-check`.
 *
 * The difficulty values are design estimates (World Design Guide § Difficulty Profile: recalibrate from
 * section sheets and median attempts after each play gate), not measurements.
 */

import { TILE } from '../physics/constants.ts'
import { CLOSING, FLOOR_ROW, LEVEL_3_2_ROWS, LEVEL_META } from './level3-2.level.ts'
import { LEVEL_3_2_PROFILE, level32RouteInputs } from './level3-2.route.ts'
import { profileRules } from './level-rules.ts'
import type { LevelSpec } from '../toolkit/level-spec.ts'
import { stripEnemiesAndItems } from '../toolkit/reachability.ts'

/** A standing spot, `tiles` wide, its top two rows high. */
const bank = (col: number, row: number, tiles = 4) =>
  ({ kind: 'rect', x: col * TILE, y: (row - 2) * TILE, w: tiles * TILE, h: 2 * TILE }) as const

export const LEVEL_3_2_SPEC: LevelSpec = {
  id: '3-2',
  name: 'CLOSING TIME',
  primaryProblem: 'Leave a ghost by the door before the switch, then warp back to it before the three seconds run out.',
  echoRole: 'central',
  echoUses: ['warp', 'bait'],
  difficulty: {
    precision: 2,
    timing: 2,
    movement: 1,
    echoPlanning: 2,
    spatialReasoning: 2,
    enemyPressure: 2,
  },
  structure: { cols: LEVEL_3_2_ROWS[0].length, rows: LEVEL_3_2_ROWS.length },
  goalNeedsEcho: true,
  beats: [
    {
      id: 'door-2',
      description: `through door 2 at col ${CLOSING.door2}, the ghost left beside it and the switch down the hole`,
      target: bank(CLOSING.door2 + 2, FLOOR_ROW),
    },
    {
      id: 'the-first-look',
      description: `the ledge at col ${CLOSING.shaftFirst} over the bat's cave, the ghost left in the shaft as a step`,
      target: bank(CLOSING.lookFirst, CLOSING.lookLedgeRow),
    },
    {
      id: 'the-bat',
      description: `the tunnel behind the Glow-Bat's wall, at col ${CLOSING.downFirst}`,
      target: bank(CLOSING.downFirst, FLOOR_ROW),
    },
    {
      id: 'the-wall',
      description: `past the sweeping crystal wall at col ${CLOSING.sweepLast}, warped across it`,
      target: bank(CLOSING.sweepLast + 2, CLOSING.ledgeRow),
    },
    {
      id: 'door-5',
      description: `through door 5 at col ${CLOSING.door5}, the switch over the bottomless drop`,
      target: bank(CLOSING.door5 + 2, FLOOR_ROW),
    },
  ],
  forbiddenSolutions: [],
  notes: [
    'Steps 2 and 5 are the only two with a door, a switch and a warp back; the bound on foot is `closing-time-bound.ts`.',
    'The moving wall cannot be passed without the warp: `closing-time-wall.ts`.',
    'The first look at the Glow-Bat: the ledge is out of reach from the floor, and the bat cannot reach Pip.',
  ],
  // Twelve searches (the goal and five beats, each with and without the Echo): at the default 300 000-state
  // cap one search ran past ten minutes. 20 000 bounds each search: a beat the search cannot finish reads
  // unverified (inconclusive), never a proof.
  maxStates: 20_000,
  route: () => level32RouteInputs(stripEnemiesAndItems(LEVEL_3_2_ROWS)),
  rows: LEVEL_3_2_ROWS,
  rules: profileRules(LEVEL_META),
}

/** The profile is the spec's route and rules: exported so the toolkit test and `level-check` read one. */
export { LEVEL_3_2_PROFILE }
