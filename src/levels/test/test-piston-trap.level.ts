// Test room "PISTON TRAP" — grey-box proof of the 1-4 idea's second half: two crush-gates in series,
// so the wait-and-bait beat repeats and the timing tightens. Loads from `?level=test-piston-trap`.
//
// Same mechanic as test-decoy-guard, doubled: a bot follows from behind, two pistons force two waits,
// and the Echo must hold the bot at each. The second gate's ceiling is lower and its piston is placed
// so a player who mistimes the first gate arrives at the second with no margin.
//
// One character per tile: '.' empty, '#' solid, 'S' spawn, 'F' goal, 'r' Chaser-Bot, 'p' piston.
// Both edges are closed full height.

export const LEVEL_PISTON_TRAP_ROWS: readonly string[] = [
  '#..........................................#',
  '#..........................................#',
  '#..........................................#',
  '#..........................................#',
  '#..........................................#',
  '#..........................................#',
  '#..........................................#',
  '#..........................................#',
  '#..................#####...................#',
  '#..........................######..........#',
  '#..........................................#',
  '#S....r............p............p........F.#',
  '############################################',
  '############################################',
]

/** The room's id and name. */
export const LEVEL_META = { id: 'test-piston-trap', name: 'PISTON TRAP' } as const

/** The rows the test-room loader reads. */
export const LEVEL_ROWS = LEVEL_PISTON_TRAP_ROWS
