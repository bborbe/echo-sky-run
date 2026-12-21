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
}
