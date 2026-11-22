// Test room "PROPS" — a grey-box proof that a level can place a piston and a windmill and that both
// are drawn and stepped. It exists because no shipped level places either yet: 1-3 "Windmill Rise"
// shipped before the `m` character existed, and 1-4 Piston Works is not built. Loading it from
// `?level=test-props` is how the wiring is checked by eye in a browser, not only by a test.
//
// A test room is where a level idea is proven before it is built (Platformer World Design Guide
// § Idea Pool and Test Rooms). It loads from a debug URL and never appears on the overworld map or in
// the level catalogue.
//
// The room: two pistons and two windmills on a flat floor, spaced so their cycles are visible side by
// side. The sim reads both: a piston is solid at full extension, crushes on contact while it extends,
// and a windmill hub is solid — `?level=test-props` is how that wiring is checked by eye in a browser,
// not only by a test.
//
// One character per tile: '.' empty, '#' solid, 'S' spawn, 'F' goal, 'p' piston, 'm' windmill. Both
// edges are closed full height, like every level.
//
// Size: 40 tiles wide and 14 rows — the same shape as the sample room.

export const LEVEL_PROPS_ROWS: readonly string[] = [
  '#......................................#',
  '#......................................#',
  '#......................................#',
  '#......................................#',
  '#......................................#',
  '#......................................#',
  '#......................................#',
  '#......................................#',
  '#......................................#',
  '#......................................#',
  '#......................................#',
  '#S......p.......m.......p.....m.......F#',
  '########################################',
  '########################################',
]

/** The room's id and name. A test room's metadata is lighter than a level's: no set, no hero spot. */
export const LEVEL_META = { id: 'test-props', name: 'PROPS' } as const

/** The rows the test-room loader reads. Every test room module exports this name. */
export const LEVEL_ROWS = LEVEL_PROPS_ROWS
