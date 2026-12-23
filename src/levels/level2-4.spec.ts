/**
 * Level 2-4 "Last Departure" — its declarative spec, read by `make level-check`.
 *
 * The difficulty values are design estimates (World Design Guide § Difficulty Profile: recalibrate from
 * section sheets and median attempts after each play gate), not measurements.
 */

import { TILE } from '../physics/constants.ts'
import { DOCK_ROW, GATE, LEVEL_2_4_ROWS, LEVEL_META, MOMENT } from './level2-4.level.ts'
import { level24RouteInputs } from './level2-4.route.ts'
import { profileRules } from './level-rules.ts'
import type { LevelSpec } from '../toolkit/level-spec.ts'
import { stripEnemiesAndItems } from '../toolkit/reachability.ts'

/** Standing on the first tiles of a floor a ride has to reach. */
const floor = (col: number, tiles: number) =>
  ({ kind: 'rect', x: col * TILE, y: (DOCK_ROW - 2) * TILE, w: tiles * TILE, h: 2 * TILE }) as const

export const LEVEL_2_4_SPEC: LevelSpec = {
  id: '2-4',
  name: 'LAST DEPARTURE',
  primaryProblem: 'Leave a fast Echo at the edge, ride it over the channel and step off onto the ship that leaves as you jump; then again from the container to the last ship.',
  echoRole: 'central',
  echoUses: ['momentum-carrier', 'platform', 'switch-holder'],
  difficulty: {
    precision: 2,
    timing: 2,
    movement: 3,
    echoPlanning: 3,
    spatialReasoning: 2,
    enemyPressure: 3,
  },
  structure: { cols: LEVEL_2_4_ROWS[0].length, rows: LEVEL_2_4_ROWS.length },
  goalNeedsEcho: true,
  // This check plays the map without its enemies. The ferry, the crab and the beetles are enemies' work, so
  // without them the yard can be crossed on foot (its planks lead out) and they are no beats here. They are
  // proved with the enemy in place: in `level2-4.test.ts`, and by the room's own slow test, on the same map.
  beats: [
    {
      id: 'the-gate',
      description: `the dock behind the gate at col ${GATE.col + 1}, held open from the switch at col ${GATE.switchCol} by one Echo`,
      target: floor(GATE.col + 1, 3),
    },
    {
      id: 'the-way-out',
      description: `the mole at col ${MOMENT.mole.from}, ${MOMENT.mole.from - MOMENT.pierEnd - 1} tiles over open water from the pier`,
      target: { kind: 'rect', x: MOMENT.mole.from * TILE, y: (DOCK_ROW - 2) * TILE, w: (MOMENT.mole.to - MOMENT.mole.from + 1) * TILE, h: 2 * TILE },
    },
    {
      id: 'the-last-departure',
      description: `the quay at col ${MOMENT.quayCol}, across the channel from the container and the ship that makes for it`,
      target: floor(MOMENT.quayCol, 8),
    },
  ],
  forbiddenSolutions: [],
  notes: [
    'Known gap: a standing Echo does not reach the ship, but 23 of 384 quick jumps off a slow Echo do. `level2-4.test.ts` pins both.',
    'Known gap: the crab of the water is stomped by the route; it guards nothing the Echo is needed for.',
    'The two Echoes that carry Pip onto a ship end their sequence on her deck, which check M counts as a platform, so it reads them to the pier and the quay instead and finds no life left. See `level2-4.toolkit.test.ts` and `level-check.2-4.slow.test.ts`.',
    'The sea of the channel costs a life; the flags stand on the pier and on the mole, so a miss costs that half alone.',
  ],
  // 316 columns with called cargo and two ships: each state costs about three times what a state of 2-3's
  // net level does, so 2-3's cap of 20 000 would run for a quarter of an hour. At 2 000 the check takes
  // about a minute and a half and decides nothing, exactly as it would at 20 000.
  maxStates: 2_000,
  route: () => level24RouteInputs(stripEnemiesAndItems(LEVEL_2_4_ROWS)),
  rows: LEVEL_2_4_ROWS,
  rules: profileRules(LEVEL_META),
}
