/**
 * The retired level 1-1 "Meadow Ledge" layout, kept as test sample data only.
 *
 * It is not a shipped level: the catalogue glob is `./*.level.ts` and this file lives under
 * `fixtures/` with a non-`.level.ts` name, so it can never enter the catalogue, the map or the
 * bundle's level list. Tests for things that are not about level 1-1 — the general autopilot,
 * checkpoint/jitter/imperfect toolkit controls, rendering and physics samples — point here so they
 * keep testing the same geometry now that `?level=1-1` is First Flight.
 */
import { TILE } from '../../physics/constants.ts'
import type { LevelSpec } from '../../toolkit/level-spec.ts'
import type { LevelToolkitProfile } from '../../toolkit/level.ts'

export const OLD_LEVEL_1_1_ROWS: readonly string[] = [
  '#..............................................................................#',
  '#..............................................................................#',
  '#..............................................................................#',
  '#......................................###.....................................#',
  '#..............................................................................#',
  '#..............................................................................#',
  '#..............................................................................#',
  '#..............................................................................#',
  '#..............................................................................#',
  '#.......................?......................................................#',
  '#..............................................................................#',
  '#S................g........................C..i.............................F..#',
  '############################...###################.............#################',
  '############################...###################.............#################',
]

export const OLD_LEVEL_1_1_COLS = 80
export const OLD_LEVEL_1_1_GAP = { firstCol: 50, lastCol: 62 } as const
export const OLD_LEVEL_1_1_SMALL_GAP = { firstCol: 28, lastCol: 30 } as const
export const OLD_LEVEL_1_1_ECHO_AT_X = (OLD_LEVEL_1_1_GAP.firstCol + 6) * TILE
export const OLD_LEVEL_1_1_CHECKPOINT_COL = 43
export const OLD_LEVEL_1_1_SECTION_BOUNDS: readonly number[] = [
  OLD_LEVEL_1_1_SMALL_GAP.firstCol * TILE,
  OLD_LEVEL_1_1_CHECKPOINT_COL * TILE,
  OLD_LEVEL_1_1_GAP.firstCol * TILE,
]
export const OLD_LEVEL_1_1_HERO = {
  x: ((OLD_LEVEL_1_1_GAP.firstCol + OLD_LEVEL_1_1_GAP.lastCol + 1) / 2) * TILE,
  y: 12 * TILE,
} as const
export const OLD_LEVEL_1_1_PROFILE: LevelToolkitProfile = {
  id: '1-1-old-sample',
  rows: OLD_LEVEL_1_1_ROWS,
  echoAtX: OLD_LEVEL_1_1_ECHO_AT_X,
  sectionBounds: OLD_LEVEL_1_1_SECTION_BOUNDS,
  // A retired layout with no `LEVEL_META` to read; it never declared a rule.
  rules: {},
}

/** The far side of the old 13-tile Echo gap. */
const OLD_GAP_FAR_SIDE = { kind: 'rect', x: 63 * TILE, y: 10 * TILE, w: 12 * TILE, h: 3 * TILE } as const

/** The spec the layout shipped with: a goal no run reaches without the Echo, for the checker's own tests. */
export const OLD_LEVEL_1_1_SPEC: LevelSpec = {
  id: '1-1-old-sample',
  name: 'MEADOW LEDGE',
  primaryProblem: 'Cross a gap wider than a sprint jump by placing an Echo in mid-air and jumping off it.',
  echoRole: 'central',
  echoUses: ['platform'],
  difficulty: { precision: 1, timing: 1, movement: 2, echoPlanning: 1, spatialReasoning: 1, enemyPressure: 1 },
  structure: { cols: OLD_LEVEL_1_1_COLS, rows: OLD_LEVEL_1_1_ROWS.length },
  goalNeedsEcho: true,
  beats: [
    {
      id: 'echo-gap',
      description: 'the 13-tile gap at cols 50-62, crossed only from an Echo placed in mid-air',
      target: OLD_GAP_FAR_SIDE,
    },
  ],
  forbiddenSolutions: [
    {
      id: 'cross-the-gap-without-echo',
      description: 'reach the far side of the Echo gap with the Echo key never pressed',
      target: OLD_GAP_FAR_SIDE,
      echo: false,
      expect: 'blocked',
    },
  ],
  notes: ['The 3-tile gap at cols 28-30 is jumpable by design; only the 13-tile gap is the Echo beat.'],
  rows: OLD_LEVEL_1_1_ROWS,
  rules: {},
}
