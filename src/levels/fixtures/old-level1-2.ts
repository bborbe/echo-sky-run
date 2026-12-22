/**
 * The retired level 1-2 "Gear Garden" layout, kept as test sample data only.
 *
 * It is not a shipped level: the catalogue glob is `./*.level.ts` and this file lives under
 * `fixtures/` with a non-`.level.ts` name, so it can never enter the catalogue, the map or the
 * bundle's level list. Tests of things that are not about level 1-2 (the solver, check M, the power-up
 * report, the assists, the latching door, the browser's death recorder) point here, so they keep testing
 * the same geometry now that `?level=1-2` is The Millrace. `?level=test-old-1-2` loads it.
 */
import { TILE } from '../../physics/constants.ts'
import type { LevelSpec } from '../../toolkit/level-spec.ts'
import type { LevelToolkitProfile } from '../../toolkit/level.ts'

export const OLD_LEVEL_1_2_ROWS: readonly string[] = [
  '#........................................................................................................###....................................................................................................###.........................................................................#',
  '#........................................................................................................###....................................................................................................###.........................................................................#',
  '#........................................................................................................###....................................................................................................###.........................................................................#',
  '#........................................................................................................###....................................................................................................###.........................................................................#',
  '#........................................................................................................###................................................................................................................................................................................#',
  '#........................................................................................................###......?.........................................................................................................................................................................#',
  '#................................................................................................................................................................................................................D..........................................................................#',
  '#..............................................................................................................................................................................................................##################...........................................................#',
  '#.................#########...............................................................................D.................................................................................................................................................................................#',
  '#.....############........#.............................................................................#########################...........................................................................................................................................................#',
  '#......................?..#...................................................................................................................................................................s............................................................................................F#',
  '#.........s...............#..........................................................................................................?...........................................................####......................................................................##################',
  '#................d......n.#......................................................................s.###.....................................................................................................................................................................##################',
  '#.....#####################........................................................................................................................................................................................................................................##########################',
  '#....................................###.............................##################............................C........................................................C.............#############################################...g....####................##########################',
  '#S..H................................###......t.........g...g...g....##################...................##########################################......................#########################################################################......####################################',
  '##################################...##################################################......#######################################################............#t..g.#.g.#########################################################################......####################################',
  '##################################...##############################################################################################################################################################################################################......####################################',
]

export const OLD_LEVEL_1_2_COLS = 285
/** The Echo-switch corridor: its ledge, the roof on the door's top edge, its switch and its latching door. */
export const OLD_LEVEL_1_2_LEDGE = { firstCol: 6, lastCol: 26, row: 13 } as const
export const OLD_LEVEL_1_2_CEILING = { firstCol: 6, lastCol: 26, row: 9 } as const
export const OLD_LEVEL_1_2_SWITCH_COL = 10
export const OLD_LEVEL_1_2_SWITCH_ROW = 11
export const OLD_LEVEL_1_2_DOOR_COL = 17
/** The shell lane: one turtle ahead of three walkers, in a walled dip. */
export const OLD_LEVEL_1_2_SHELL_LANE = { firstCol: 37, lastCol: 68, turtleCol: 46 } as const

export const OLD_LEVEL_1_2_PROFILE: LevelToolkitProfile = {
  id: '1-2-old-sample',
  rows: OLD_LEVEL_1_2_ROWS,
  echoAtX: null,
  rules: {},
}

/** The switch cell at the roof-capped top of the corridor — the first leg of the beat's route is a
 * jump that puts the Echo's 4 px box here. A player standing at this rect would be on the ledge
 * below (row 12), not in the cell. */
const ON_THE_SWITCH = {
  kind: 'rect',
  x: OLD_LEVEL_1_2_SWITCH_COL * TILE,
  y: OLD_LEVEL_1_2_SWITCH_ROW * TILE,
  w: TILE,
  h: TILE,
} as const

/** The sealed corridor behind the door: the interior rows under the roof — the reward only the Echo reaches. */
const ALCOVE = {
  kind: 'rect',
  x: (OLD_LEVEL_1_2_DOOR_COL + 1) * TILE,
  y: (OLD_LEVEL_1_2_CEILING.row + 1) * TILE,
  w: 8 * TILE,
  h: 3 * TILE,
} as const

/** The spec the layout shipped with: a goal on the running line and one beat behind an Echo door, for the checker's own tests. */
export const OLD_LEVEL_1_2_SPEC: LevelSpec = {
  id: '1-2-old-sample',
  name: 'GEAR GARDEN',
  primaryProblem: 'Hold the Echo door open with an Echo on its switch while Pip walks through.',
  echoRole: 'required',
  echoUses: ['switch-holder'],
  difficulty: {
    precision: 1,
    timing: 1,
    movement: 2,
    echoPlanning: 2,
    spatialReasoning: 1,
    enemyPressure: 1,
  },
  structure: { cols: OLD_LEVEL_1_2_COLS, rows: OLD_LEVEL_1_2_ROWS.length },
  goalNeedsEcho: false,
  beats: [
    {
      id: 'door-alcove',
      description: `the sealed corridor behind the door at col ${OLD_LEVEL_1_2_DOOR_COL}, entered only while an Echo holds the switch`,
      target: ALCOVE,
      via: [ON_THE_SWITCH],
    },
  ],
  forbiddenSolutions: [
    {
      id: 'pass-the-door-without-echo',
      description: 'reach the corridor behind the door with the Echo key never pressed',
      target: ALCOVE,
      echo: false,
      expect: 'blocked',
    },
  ],
  notes: [
    'The goal is reachable without the Echo by design: the ledge sits above the running line, so a player who never climbs still finishes. Echo necessity is claimed for the beat, not the flag.',
    'The Echo must be placed MID-AIR over the switch: a placement while standing on the corridor floor is refused (the Echo box would sit inside the floor tile), so the switch cannot be held by a ground placement.',
  ],
  rows: OLD_LEVEL_1_2_ROWS,
  rules: {},
}
