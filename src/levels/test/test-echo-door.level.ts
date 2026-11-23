// Test room "ECHO DOOR" — a grey-box proof of the idea "the Echo holds an Echo door open".
//
// A test room is where a level idea is proven fun before it is built (Platformer World Design Guide
// § Idea Pool and Test Rooms). It loads from a debug URL — `?level=test-echo-door` — and never
// appears on the overworld map or in the level catalogue. It is deliberately grey-box: the tiles
// below are the shipped set, and the room adds no art and no music.
//
// The lesson: a 48 px corridor runs from the entrance to the goal, with the door at its middle and
// the switch before it. The switch opens the door only while it is pressed, and it is nine tiles
// from the door — walking off it closes the door before Pip arrives. The Echo is what holds it: a
// mid-air placement over the switch keeps pressing for its 240-frame life, long enough to walk
// through. The corridor's roof sits exactly on the door's top edge, so a jump cannot clear the door,
// and the corridor's right wall means the goal cannot be reached from behind.
//
// One character per tile: '.' empty, '#' solid, 'S' spawn, 'F' goal, 's' Echo switch, 'D' Echo door
// (feet-anchored, three tiles tall — only the bottom cell is written). Both edges are closed full
// height, like every level: an open edge lets the player walk out of the world.
//
// Size: 40 tiles wide (about one and a half screens at the default framing) and 14 rows — the same
// height as every level. A clean run is well under the 30 s a test room is allowed.

export const LEVEL_ECHO_DOOR_ROWS: readonly string[] = [
  '#......................................#',
  '#......................................#',
  '#......................................#',
  '#......................................#',
  '#......................................#',
  '#......................................#',
  '#......................................#',
  '#......................................#',
  '#.....#########################........#',
  '#.............................#........#',
  '#.............................#........#',
  '#S........s........D........F.#........#',
  '########################################',
  '########################################',
]

/**
 * The room's id and the name a reader can recognise. A test room's metadata is deliberately lighter
 * than a level's: it has no set and no hero spot, because it is never drawn on the map or in the
 * catalogue. Growing it into a level adds those beside the room's rows.
 */
export const LEVEL_META = { id: 'test-echo-door', name: 'ECHO DOOR' } as const

/** The rows the test-room loader reads. Every test room module exports this name, so it is uniform. */
export const LEVEL_ROWS = LEVEL_ECHO_DOOR_ROWS
