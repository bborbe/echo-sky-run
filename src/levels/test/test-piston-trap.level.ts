// Test room "PISTON TRAP" — the grey-box that forces both autopilot behaviours at once. Loads from
// `?level=test-piston-trap`.
//
// Two crush columns sit on the critical path, and a Chaser-Bot starts close enough to stay in range
// once the waits begin. The waits are what let the bot catch up: without them Pip outruns it (3.0 px/f
// against 1.25), which is why the decoy-guard room alone proved nothing. Here the run needs the wait
// to clear the rods and the decoy to hold the bot while it waits.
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
  '#...............#...........#..............#',
  '#..........................................#',
  '#..........................................#',
  '#S..........r...p...........p............F.#',
  '############################################',
  '############################################',
]

/** The room's id and name. */
export const LEVEL_META = { id: 'test-piston-trap', name: 'PISTON TRAP' } as const

/** The rows the test-room loader reads. */
export const LEVEL_ROWS = LEVEL_PISTON_TRAP_ROWS
