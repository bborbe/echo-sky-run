/**
 * Level 1-3 "Windmill Rise" — its declarative spec, read by `make level-check`.
 *
 * 1-3 develops Echo PLACEMENT: 1-1 teaches activation (extend a jump) and 1-2 interaction (hold a
 * door), so 1-3's question is *where* the mid-air platform goes, asked four times: up at the first
 * lift, across at the bridge, off a moving platform at the mill — the windmill carries Pip to its
 * crest and the rim above is out of a jump's reach — and into a one-tile slot at the secret niche.
 * The first three are on the main path, each past any jump, and each miss costs a retry, never a
 * death.
 *
 * Coordinates are the built level's (240 columns), not the 150-column plan the eleven Windmill Rise
 * answers were written against; the answers' geometry moved when the length gate forced the wider
 * build.
 */

import { TILE } from '../../physics/constants.ts'
import {
  OLD_LEVEL_1_3_COLS,
  OLD_LEVEL_1_3_NICHE,
  OLD_LEVEL_1_3_SECRET_COL,
  OLD_LEVEL_1_3_SECRET_ROW,
  OLD_LEVEL_1_3_ROWS,
} from './old-level1-3.ts'
import type { LevelSpec } from '../../toolkit/level-spec.ts'

/** The secret-switch niche above the summit: a one-tile slot on a ledge seven tiles above the
 * run-out floor. Its interior is the only Echo-gated target the level still claims. */
const SECRET_POCKET = {
  kind: 'rect',
  x: OLD_LEVEL_1_3_NICHE.firstCol * TILE,
  y: OLD_LEVEL_1_3_SECRET_ROW * TILE,
  w: (OLD_LEVEL_1_3_NICHE.lastCol - OLD_LEVEL_1_3_NICHE.firstCol + 1) * TILE,
  h: TILE,
} as const

export const OLD_LEVEL_1_3_SPEC: LevelSpec = {
  id: '1-3-old-sample',
  name: 'WINDMILL RISE',
  primaryProblem:
    'Place the Echo so its mid-air platform becomes the takeoff for the next lift, not merely to extend a jump.',
  echoRole: 'required',
  echoUses: ['platform'],
  difficulty: {
    precision: 1,
    timing: 1,
    movement: 2,
    echoPlanning: 3,
    spatialReasoning: 1,
    enemyPressure: 1,
  },
  structure: { cols: OLD_LEVEL_1_3_COLS, rows: OLD_LEVEL_1_3_ROWS.length },
  goalNeedsEcho: true,
  beats: [
    {
      id: 'secret-pocket',
      description:
        `the secret switch at (${OLD_LEVEL_1_3_SECRET_COL}, ${OLD_LEVEL_1_3_SECRET_ROW}): its niche ledge is seven ` +
        'tiles above the run-out floor, past the plain jump, so a mid-air Echo is the only way onto it',
      target: SECRET_POCKET,
    },
  ],
  forbiddenSolutions: [
    {
      id: 'reach-secret-without-echo',
      description: 'reach the secret-switch niche with the Echo key never pressed',
      target: SECRET_POCKET,
      echo: false,
      expect: 'blocked',
    },
  ],
  notes: [
    'The main path needs the Echo three times — the first lift (six tiles up), the bridge (ten columns across, three up) and the mill (from the windmill’s crest to a rim 104 px above it) — each past every jump and sprint jump, coyote time included (`old-level1-3.echo-role.test.ts`), and each miss lands on a floor or the wheel’s terrace, so a missed placement is a retry, never a death.',
    'The Echo’s fourth target is the secret-switch niche; the switch is a secret, not the route.',
    'The windmill makes the level prop-bearing, so the reachability search carries the prop phase in its state key and runs: the two with-Echo lines come from the foothold search, and the three no-Echo lines from the climb seal — a static proof that the Echo-free climb cannot leave the lower level, because the first lift is 96 px up against an 85.3 px strongest Echo-free hop.',
    'Difficulty is 1-2 plus one step: echoPlanning 2→3 is the only dimension that rises, per the World Design Guide’s consecutive-level rule.',
  ],
  rows: OLD_LEVEL_1_3_ROWS,
  rules: {},
}
