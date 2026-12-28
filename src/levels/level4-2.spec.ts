/**
 * Level 4-2 "The Spillway" — its declarative spec, read by `make level-check`.
 *
 * The difficulty values are design estimates (World Design Guide § Difficulty Profile: recalibrate from
 * section sheets and median attempts after each play gate), not measurements.
 */

import { TILE } from '../physics/constants.ts'
import { BRINK, DECK, EEL_1, FIRST, GATES, LAST, LEDGE, LEVEL_4_2_ROWS, LEVEL_META, LOFT, WALK } from './level4-2.level.ts'
import { level42RouteInputs } from './level4-2.route.ts'
import { profileRules } from './level-rules.ts'
import type { LevelSpec } from '../toolkit/level-spec.ts'
import { stripEnemiesAndItems, type ReachTarget } from '../toolkit/reachability.ts'

/** Standing on a floor: the two rows over it, `cols` wide. */
const over = (col: number, row: number, cols: number): ReachTarget => ({ kind: 'rect', x: col * TILE, y: (row - 2) * TILE, w: cols * TILE, h: 2 * TILE })

export const LEVEL_4_2_SPEC: LevelSpec = {
  id: '4-2',
  name: 'THE SPILLWAY',
  primaryProblem: 'Leave an Echo in moving water: ride it out, or let it drift alone to a switch he cannot get to himself.',
  echoRole: 'central',
  echoUses: ['platform', 'switch-holder', 'forces'],
  difficulty: {
    precision: 2,
    timing: 3,
    movement: 2,
    echoPlanning: 3,
    spatialReasoning: 3,
    enemyPressure: 1,
  },
  structure: { cols: LEVEL_4_2_ROWS[0].length, rows: LEVEL_4_2_ROWS.length },
  goalNeedsEcho: true,
  beats: [
    { id: 'first-wall', description: 'the wall at the end of the first stream, three tiles over the water', target: over(FIRST.end, DECK, 3) },
    { id: 'pool-gate', description: 'behind the gate over the pool, held open by an Echo the stream and the updraft took to its switch', target: over(GATES[0] + 1, LOFT - 1, 3) },
    { id: 'grating', description: 'the grating over the first eel, reached from an Echo in the water', target: over(EEL_1.walk + 1, WALK, 5) },
    { id: 'pit', description: 'the ledge behind the pit, twelve tiles from the bank and two higher', target: over(BRINK.far, LEDGE, 2) },
    { id: 'last-gate', description: 'behind the last gate, held open by an Echo that slipped past the eel', target: over(GATES[1] + 1, WALK - 1, 4) },
  ],
  forbiddenSolutions: [],
  notes: [
    'Known gap: the grating is also reached from an Echo left in the air, without the stream.',
    'Known gap: with a full sprint a jump, an Echo in the air and a second jump cross the pit without waiting for the fan. At a run they come too short. Without an Echo a sprint jump with the fan behind it ends 0.4 tiles before the ledge.',
    `Known gap: a perfect sprinter swims past the last eel, leaves the Echo at column ${LAST.eel} or behind it, and is back at the gate in time. A walker is not.`,
    'Echo timing margin (check M) reads FAIL, and with it the result: the search wastes a spare Echo in the air over the dry bank, before the first stream, and that one runs out. The one it uses has 93% left. On the level’s own careful route the least is 32%, at the first stream’s Echo; the last gate’s Echo has 39% left (`level4-2.toolkit.test.ts`, M).',
    'The eels and the fan run on the level’s own clock. A mistake costs seconds: every stream but the last eel’s carries him back to a bank.',
  ],
  // Every frame of a wait for an eel or the fan is a state of its own, so no search gets to an end here at any cap that
  // runs in minutes. What must not be possible is searched on the same map in `test/test-4-2.slow.test.ts`.
  maxStates: 10_000,
  route: () => level42RouteInputs(stripEnemiesAndItems(LEVEL_4_2_ROWS)),
  rows: LEVEL_4_2_ROWS,
  rules: profileRules(LEVEL_META),
}
