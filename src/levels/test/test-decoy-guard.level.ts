// Test room "DECOY GUARD" — grey-box proof of the 1-4 idea: a Chaser-Bot that follows Pip from
// behind, and a piston crush-gate he must wait at, so the Echo is the only way to hold the bot while
// he waits. Loads from `?level=test-decoy-guard`; never appears on the map or in the catalogue.
//
// The geometry the paper playtest settled: a Chaser-Bot is 1.25 px/f against Pip's 2.25 run, so it can
// never catch a moving Pip — it is only a threat while Pip is forced to stand still. The piston gives
// that wait: the rod rises from the floor over the first second (crushing anyone still standing in its
// column) and is walkable-under only once it is high enough. Pip runs past the bot, reaches the gate
// as the rod is low, must wait, and the bot closes from behind. Placing the Echo at his feet makes the
// Echo the nearer target; the bot stops against it (an Echo is a wall to enemies), and Pip crosses.
//
// One character per tile: '.' empty, '#' solid, 'S' spawn, 'F' goal, 'r' Chaser-Bot, 'p' piston.
// Both edges are closed full height. The ceiling over the gate stops an Echo-jump clearing the gate.

export const LEVEL_DECOY_GUARD_ROWS: readonly string[] = [
  '#..........................................#',
  '#..........................................#',
  '#..........................................#',
  '#..........................................#',
  '#..........................................#',
  '#..........................................#',
  '#..........................................#',
  '#..........................................#',
  '#..........................................#',
  '#...................######.................#',
  '#..........................................#',
  '#S....r.....................p............F.#',
  '############################################',
  '############################################',
]

/** The room's id and name. A test room's metadata is lighter than a level's. */
export const LEVEL_META = { id: 'test-decoy-guard', name: 'DECOY GUARD' } as const

/** The rows the test-room loader reads. Every test room module exports this name. */
export const LEVEL_ROWS = LEVEL_DECOY_GUARD_ROWS
