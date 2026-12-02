/**
 * Level 1-3 "Windmill Rise" — its declarative spec, read by `make level-check`.
 *
 * 1-3 teaches Echo PLACEMENT: 1-1 teaches activation (extend a jump) and 1-2 interaction (hold a
 * door), so 1-3's question is *where* the mid-air platform goes — its column decides the next
 * takeoff. The main path's first lift is the mandatory Echo, an 8-tile rise above the 6.4-tile
 * stomp-bounce peak and inside the 11-tile Echo reach, and the fast fork's saving comes from a
 * placement the safe route does not use.
 *
 * The coordinates below are the ones the eleven Windmill Rise answers cite (task file `# Progress`);
 * they describe the seven-beat rebuild, not the 264-column tower still on disk. Until the rebuild
 * lands the structure check reports the mismatch — that is the intended red gate, not a defect.
 *
 * The values are design estimates (World Design Guide § Difficulty Profile), not measurements.
 */

import { TILE } from '../physics/constants.ts'
import { LEVEL_1_3_COLS, LEVEL_ROWS } from './level1-3.level.ts'
import type { LevelSpec } from '../toolkit/level-spec.ts'

/** The first lift's landing ledge: the main path's mandatory Echo, an 8-tile rise from the takeoff
 * lip at col 39. Reachable only from an Echo placed at (46, 68) — the answer to Q2. */
const FIRST_LIFT_LEDGE = { kind: 'rect', x: 40 * TILE, y: 64 * TILE, w: 15 * TILE, h: 3 * TILE } as const

/** The mill balcony behind the checkpoint: the fast fork reaches it in one Echo from the perch at
 * (82, 58), the safe route needs two landings — the answer to Q6. */
const MILL_BALCONY = { kind: 'rect', x: 85 * TILE, y: 52 * TILE, w: 20 * TILE, h: 3 * TILE } as const

/** The secret switch's pocket above the balcony, glimpsed from the fork at (95, 44) and entered
 * only from a mid-air Echo — the answer to Q10. */
const SECRET_POCKET = { kind: 'rect', x: 95 * TILE, y: 44 * TILE, w: 5 * TILE, h: 2 * TILE } as const

export const LEVEL_1_3_SPEC: LevelSpec = {
  id: '1-3',
  name: 'WINDMILL RISE',
  primaryProblem:
    'Place the Echo so its mid-air platform becomes the takeoff for the next lift, not merely to extend a jump.',
  echoRole: 'required',
  echoUses: ['platform', 'out-of-reach-weight'],
  difficulty: {
    precision: 1,
    timing: 1,
    movement: 2,
    echoPlanning: 3,
    spatialReasoning: 1,
    enemyPressure: 1,
  },
  structure: { cols: LEVEL_1_3_COLS, rows: LEVEL_ROWS.length },
  goalNeedsEcho: true,
  beats: [
    {
      id: 'first-lift',
      description:
        'the 8-tile rise from col 39 to the ledge at cols 40-54, above the stomp-bounce peak and reachable only from a mid-air Echo at (46, 68)',
      target: FIRST_LIFT_LEDGE,
    },
    {
      id: 'mill-balcony',
      description:
        'the balcony at cols 85-104 behind the checkpoint, reached in one Echo from the fork perch at (82, 58)',
      target: MILL_BALCONY,
    },
    {
      id: 'secret-pocket',
      description:
        'the switch pocket at (95, 44), entered only from an Echo placed at (95, 47) after the fork shows the gap',
      target: SECRET_POCKET,
    },
  ],
  forbiddenSolutions: [
    {
      id: 'reach-first-lift-without-echo',
      description: 'reach the first lift ledge at cols 40-54 with the Echo key never pressed',
      target: FIRST_LIFT_LEDGE,
      echo: false,
      expect: 'blocked',
    },
    {
      id: 'reach-secret-without-echo',
      description: 'reach the secret pocket at (95, 44) with the Echo key never pressed',
      target: SECRET_POCKET,
      echo: false,
      expect: 'blocked',
    },
  ],
  notes: [
    'The eleven Windmill Rise answers live in the task file `# Progress`; every coordinate here is one of them.',
    'The rebuild cuts the level from 264 to ~150 columns. Until it lands, the structure check reports a width mismatch — the intended red gate.',
    'The goal is on the main path and the main path needs the first lift, so `goalNeedsEcho` is true: the first lift is the level’s one mandatory Echo.',
    'Difficulty is 1-2 plus one step: echoPlanning 2→3 is the only dimension that rises, per the World Design Guide’s consecutive-level rule.',
  ],
  rows: LEVEL_ROWS,
}
