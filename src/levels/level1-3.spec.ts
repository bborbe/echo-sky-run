/**
 * Level 1-3 "Windmill Rise" — its declarative spec, read by `make level-check`.
 *
 * 1-3 develops Echo PLACEMENT: 1-1 teaches activation (extend a jump) and 1-2 interaction (hold a
 * door), so 1-3's question is *where* the mid-air platform goes. The Echo is a foothold on the main
 * path, not a gate: the first lift's mid-height ledge leaves a plain-jump route up, and the Echo
 * buys the one-hop line instead of the two-hop one. The one place the Echo is the only way in is the
 * secret-switch niche above the summit.
 *
 * Reworded 2026-12-02 on the operator's decision: the goal's SC2 now reads "1-3 the Echo as a
 * main-path foothold with the switch demoted to a secret", replacing "a switch out of normal reach".
 * That is why this spec declares no Echo-required main-path beat — the lift is deliberately passable
 * without one.
 *
 * Coordinates are the built level's (240 columns), not the 150-column plan the eleven Windmill Rise
 * answers were written against; the answers' geometry moved when the length gate forced the wider
 * build.
 */

import { TILE } from '../physics/constants.ts'
import {
  LEVEL_1_3_COLS,
  LEVEL_1_3_NICHE,
  LEVEL_1_3_SECRET_COL,
  LEVEL_1_3_SECRET_ROW,
  LEVEL_ROWS,
} from './level1-3.level.ts'
import type { LevelSpec } from '../toolkit/level-spec.ts'

/** The secret-switch niche above the summit: a one-tile slot on a ledge seven tiles above the
 * run-out floor. Its interior is the only Echo-gated target the level still claims. */
const SECRET_POCKET = {
  kind: 'rect',
  x: LEVEL_1_3_NICHE.firstCol * TILE,
  y: LEVEL_1_3_SECRET_ROW * TILE,
  w: (LEVEL_1_3_NICHE.lastCol - LEVEL_1_3_NICHE.firstCol + 1) * TILE,
  h: TILE,
} as const

export const LEVEL_1_3_SPEC: LevelSpec = {
  id: '1-3',
  name: 'WINDMILL RISE',
  primaryProblem:
    'Place the Echo so its mid-air platform becomes the takeoff for the next lift, not merely to extend a jump.',
  echoRole: 'optional',
  echoUses: ['platform'],
  difficulty: {
    precision: 1,
    timing: 1,
    movement: 2,
    echoPlanning: 3,
    spatialReasoning: 1,
    enemyPressure: 1,
  },
  structure: { cols: LEVEL_1_3_COLS, rows: LEVEL_ROWS.length },
  goalNeedsEcho: false,
  beats: [
    {
      id: 'secret-pocket',
      description:
        `the secret switch at (${LEVEL_1_3_SECRET_COL}, ${LEVEL_1_3_SECRET_ROW}): its niche ledge is seven ` +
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
    'The goal is on the main path and the main path does not need the Echo: the first lift has a mid-height ledge that a plain jump reaches, and the Echo only shortens the climb (measured 599 f with it, 601 f without).',
    'The Echo’s one exclusive target is the secret-switch niche; the switch is a secret, not the route.',
    'The windmill prop makes the reachability search unsupported (frame-dependent geometry is not in the state key), so every reachability line below reads UNVERIFIED while the prop is on the level — the structure check is the only line that can pass on the shipped level.',
    'Difficulty is 1-2 plus one step: echoPlanning 2→3 is the only dimension that rises, per the World Design Guide’s consecutive-level rule.',
  ],
  rows: LEVEL_ROWS,
}
