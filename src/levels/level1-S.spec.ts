/**
 * Level 1-S "Relic Vault" — its declarative spec, read by `make level-check`.
 *
 * 1-S is the secret branch off 1-3, and the only level that grants the Echo Goggles: two live Echoes
 * at once and a 6 s (360 f) lifetime instead of the shipped 4 s. Its one question is whether a player
 * can chain Echo bridges across two wide gaps, where each placement is the take-off for the next jump
 * and the goggles' longer life keeps the first Echo alive across the vault.
 *
 * Both gaps are thirteen tiles (208 px), past a sprint jump's measured 171 px reach, so neither can be
 * crossed without the Echo — the same beat twice, at opposite ends of the vault.
 */

import { TILE } from '../physics/constants.ts'
import { LEVEL_1_S_GAP_A, LEVEL_1_S_GAP_B, LEVEL_1_S_GOAL_COL, LEVEL_META, LEVEL_ROWS } from './level1-S.level.ts'
import { profileRules } from './level-rules.ts'
import type { LevelSpec } from '../toolkit/level-spec.ts'

/** The landing past the first gap: the far side the first Echo bridge reaches. */
const FIRST_LANDING = {
  kind: 'rect',
  x: (LEVEL_1_S_GAP_A.lastCol + 1) * TILE,
  y: 11 * TILE,
  w: 3 * TILE,
  h: TILE,
} as const

/** The goal, past the second gap: reachable only across both Echo bridges. */
const GOAL = {
  kind: 'rect',
  x: LEVEL_1_S_GOAL_COL * TILE,
  y: 11 * TILE,
  w: TILE,
  h: TILE,
} as const

export const LEVEL_1_S_SPEC: LevelSpec = {
  id: '1-S',
  name: 'RELIC VAULT',
  primaryProblem:
    'Chain Echo bridges across two gaps wider than any jump, using the goggles’ second Echo and 6 s life.',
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
  structure: { cols: 340, rows: LEVEL_ROWS.length },
  goalNeedsEcho: true,
  beats: [
    {
      id: 'first-bridge',
      description:
        `the first gap (cols ${LEVEL_1_S_GAP_A.firstCol}-${LEVEL_1_S_GAP_A.lastCol}): thirteen tiles, past ` +
        'a sprint jump, so a mid-air Echo is the only way onto the far landing',
      target: FIRST_LANDING,
    },
    {
      id: 'second-bridge',
      description:
        `the second gap (cols ${LEVEL_1_S_GAP_B.firstCol}-${LEVEL_1_S_GAP_B.lastCol}): the same beat at the ` +
        'far end, crossed the same way, and the goggles’ 6 s life is what keeps the first Echo of the run alive',
      target: GOAL,
    },
  ],
  forbiddenSolutions: [
    {
      id: 'cross-first-gap-without-echo',
      description: 'reach the first landing with the Echo key never pressed',
      target: FIRST_LANDING,
      echo: false,
      expect: 'blocked',
    },
    {
      id: 'reach-goal-without-echo',
      description: 'reach the goal with the Echo key never pressed',
      target: GOAL,
      echo: false,
      expect: 'blocked',
    },
  ],
  notes: [
    'The level grants the Echo Goggles (`LevelMeta.goggles`): a budget of two live Echoes and a 360 f lifetime, scoped to 1-S alone — `simRulesFor` reads the level’s own metadata, so 1-1 to 1-4 keep the shipped 240 f, one-at-a-time rules.',
    'Both gaps are Echo beats: a walker is penned on each landing so the run is not a sprint-only corridor, and two checkpoints keep every respawn gap under the rating guide’s 45 s.',
    'It is drawn with World 1’s art kit, as the old aqueduct behind the clock town: the gaps are its broken spans, over a valley in mist.',
  ],
  rows: LEVEL_ROWS,
  rules: profileRules(LEVEL_META),
}
