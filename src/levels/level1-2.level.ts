// Level 1-2 "Gear Garden". Seven beats, each a different thing to read and decide, rather than one
// staircase played for the length of the level: the Echo door, a shell lane, a speed trough, a
// held-door climb, a walker dip, a hold-and-bridge fork, and a pit guarded by a penned walker.
//
// One character per tile: '.' empty, '#' solid, '=' one-way, 'S' spawn, 'F' goal, 'g' Gear-Goomba,
// 't' Steam-Turtle, '?' ? block, 'C' checkpoint, 'i' sign, 'n' Nimbus, 's' Echo switch, 'D' Echo
// door (feet-anchored, three tiles tall).
// Both edges are closed full height at column 0 and the last column: an open edge lets the player
// walk out of the world, and a wall shorter than the jump arc is not a wall.
//
// The Echo-switch lesson sits in a walled corridor at columns 6-26, in the enemy-free opening. The
// door at 17 stands on the corridor floor under a roof at row 9 that sits directly on the door's
// top edge, so the corridor is 48 px tall — exactly the door's height. That is what makes the door
// mean something: a plain jump peaks at ~67 px, which would clear a free-standing 48 px door and
// walk around it on an open ledge, but the roof caps the rise at the door's own top. The switch at
// 10 sits at row 11 — the highest cell the roof allows the Echo's 4 px box to overlap — not on the
// ledge floor: the box rides at Pip's feet, so a floor cell gives it only ~5 frames at take-off,
// while at row 11 the box dwells under the roof cap for a first-time-readable ~15 frames. The door
// is solid while no switch is pressed and opens on the frame one is, and it is seven tiles from the
// switch, so a momentary press is not enough. It also latches: once the player is past it and the
// switch releases, it stays open until the player is fully clear of it again — so a player who steps
// through, collects the reward and outlasts the Echo can walk back out instead of being sealed in.
// The Echo is what holds it: jump and place it mid-air
// so its thin 4 px box overlaps the plate, and it keeps the switch pressed for its 240-frame life,
// long enough to walk through. Placing it from the floor does not work: the Echo box sits at Pip's
// feet and lands inside the floor tile, which the placement check refuses. A ? block and the
// level's Nimbus sit behind the door as the reward.
//
// The ground is built from a short list of plateaus rather than typed as 18 hand-written strings.
// The first third carries three ideas — the door, the shell lane and the speed trough — so the
// level is not one set piece followed by a metronome. Past the second door the route rises through
// the walker dip and the fork to the checkpoint, and the last beat is a six-wide pit with a walker
// penned on the near lip: carry speed, or bounce, then two rises to the flag.

import { TILE } from '../physics/constants.ts'

/** Rows in the level; row 17 is the bottom, and the running floor moves between rows 17 and 11. */
const ROWS = 18
/** The level's width in tiles. */
const COLS = 285
const BOTTOM_ROW = ROWS - 1

/**
 * The midpoint flag's column. It is the checkpoint that grants Super: the first `C` at or past the
 * level's midpoint (285 / 2 = 142), so the second half is played with the tier the first half earned.
 */
export const LEVEL_1_2_CHECKPOINT_COL = 172

/**
 * The early respawn point. The stretch from the spawn to the midpoint flag is 44.9 s on the rating
 * guide's walk time base — inside the 45 s gate, past the 30 s the 5-anchor allows — and the route
 * passes this column at 29.6 s, so one more `C` here splits it into 29.6 + 15.3 s. It stands before
 * the midpoint, so it is a pure respawn: it grants no Super, and the `?` at 133 still earns its
 * Mushroom (criterion 14).
 */
export const LEVEL_1_2_EARLY_CHECKPOINT_COL = 115

/** The raised ledge carrying the Echo-switch lesson, its switch and its door: three rows above the
 * ground at the opening, so a plain jump onto it teaches the Echo with nothing to fall from. */
export const LEVEL_1_2_LEDGE = { firstCol: 6, lastCol: 26, row: 13 } as const
/** The corridor's roof, which sits on the door's top edge so the door cannot be jumped over. */
export const LEVEL_1_2_CEILING = { firstCol: 6, lastCol: 26, row: 9 } as const
export const LEVEL_1_2_SWITCH_COL = 10
/**
 * The lesson switch's row. The roof caps Pip's head in row 10; the Echo's 4 px box rides at his feet,
 * one row lower, so row 11 is the highest cell the box overlaps — and it overlaps it across the whole
 * roof-capped dwell, not for the ~5 frames a cell on the ledge floor would give. Derived from the
 * roof so the two cannot drift apart.
 */
export const LEVEL_1_2_SWITCH_ROW = LEVEL_1_2_CEILING.row + 2
export const LEVEL_1_2_DOOR_COL = 17

/**
 * Beat 4's plate and the row it sits on. The floor beneath is row 16, and a standing jump's 4 px
 * foot box dwells longest at row 12 (22 frames, measured through `stepSim`) — not at the feet-point
 * apex, row 11, where it lingers only 3 frames. A plate on the floor gives the box the same ~2-frame
 * take-off the lesson plate had before it was raised, so the Echo could be placed there only by a
 * player who already knew the window.
 */
export const LEVEL_1_2_SWITCH_97_COL = 97
export const LEVEL_1_2_SWITCH_97_ROW = 12

/**
 * Beat 6's plate and its row. The floor beneath is row 14, and the longest-dwell cell is row 10
 * (22 frames, measured); the feet-point apex at row 9 holds only 3. The two columns have different
 * floors, so the rows differ by two — one constant cannot serve both.
 */
export const LEVEL_1_2_SWITCH_190_COL = 190
export const LEVEL_1_2_SWITCH_190_ROW = 10

/** One stretch of ground: its columns and the row its top surface sits on. */
export interface Ground {
  readonly firstCol: number
  readonly lastCol: number
  readonly row: number
}

/**
 * The running floor, left to right. Columns not covered are pits. Each stretch is a flat landing; a
 * height change is a step the player (and the autopilot) must act on. The two gaps left uncovered
 * are the level's two pits — a three-tile jump at one height early, and a six-tile jump at the end
 * that only a sprint jump or a stomp bounce crosses. The climb stops at row 11 so a Super Pip's
 * jump from the top terrace still stays inside the world.
 */
export const LEVEL_1_2_GROUND: readonly Ground[] = [
  { firstCol: 0, lastCol: 33, row: 16 },
  { firstCol: 37, lastCol: 39, row: 14 },
  { firstCol: 40, lastCol: 68, row: 16 },
  { firstCol: 69, lastCol: 86, row: 14 },
  { firstCol: 87, lastCol: 92, row: 17 },
  { firstCol: 93, lastCol: 105, row: 16 },
  { firstCol: 106, lastCol: 147, row: 15 },
  { firstCol: 148, lastCol: 159, row: 17 },
  { firstCol: 160, lastCol: 160, row: 16 },
  { firstCol: 161, lastCol: 165, row: 17 },
  { firstCol: 166, lastCol: 166, row: 16 },
  { firstCol: 167, lastCol: 169, row: 17 },
  { firstCol: 170, lastCol: 185, row: 15 },
  { firstCol: 186, lastCol: 230, row: 14 },
  { firstCol: 231, lastCol: 238, row: 15 },
  { firstCol: 239, lastCol: 242, row: 14 },
  { firstCol: 249, lastCol: 258, row: 15 },
  { firstCol: 259, lastCol: 266, row: 13 },
  { firstCol: 267, lastCol: 284, row: 11 },
]

/** The two pits. They are deliberately not the same jump: the first is three tiles at one height, the
 * second six tiles at the end, so it is a different action — carry speed or bounce. Neither is wider
 * than a sprint jump, so neither is an Echo beat — the level's Echo requirement is the door, not a
 * gap.
 */
export const LEVEL_1_2_PITS = [
  { firstCol: 34, lastCol: 36 },
  { firstCol: 243, lastCol: 248 },
] as const

/** One beat: the stretch of columns it owns, and the idea it teaches there. The idea-count test reads
 * this, so a beat that becomes a second copy of another shows up as a repeated label rather than as a
 * feeling. */
export interface Segment {
  readonly firstCol: number
  readonly lastCol: number
  readonly label: string
}

/** The level's beats, in order, covering every column. Seven distinct ideas, each used once. */
export const LEVEL_1_2_SEGMENTS: readonly Segment[] = [
  { firstCol: 0, lastCol: 33, label: 'echo-door' },
  { firstCol: 37, lastCol: 68, label: 'shell-lane' },
  { firstCol: 69, lastCol: 92, label: 'speed-trough' },
  { firstCol: 93, lastCol: 147, label: 'held-door-climb' },
  { firstCol: 148, lastCol: 169, label: 'walker-dip' },
  { firstCol: 170, lastCol: 230, label: 'hold-and-bridge' },
  { firstCol: 231, lastCol: 284, label: 'flag-run' },
]

/** A mutable grid the builder writes into, then freezes into rows. */
function blankGrid(): string[][] {
  return Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => '.'))
}

function fillSolid(grid: string[][], firstCol: number, lastCol: number, firstRow: number, lastRow: number): void {
  for (let row = firstRow; row <= lastRow; row++) {
    for (let col = firstCol; col <= lastCol; col++) grid[row][col] = '#'
  }
}

function put(grid: string[][], col: number, row: number, ch: string): void {
  grid[row][col] = ch
}

/** The floor row under `col`, or null when the column is a pit. Used to place entities on the ground. */
function floorRow(col: number): number | null {
  for (const ground of LEVEL_1_2_GROUND) if (col >= ground.firstCol && col <= ground.lastCol) return ground.row
  return null
}

/** An entity's row: one above the floor it stands on. */
function standRow(col: number): number {
  const row = floorRow(col)
  if (row === null) throw new Error(`col ${col} has no floor to stand on`)
  return row - 1
}

function buildRows(): readonly string[] {
  const grid = blankGrid()

  // The running floor: each stretch solid from its surface row to the bottom.
  for (const ground of LEVEL_1_2_GROUND) fillSolid(grid, ground.firstCol, ground.lastCol, ground.row, BOTTOM_ROW)

  // The Echo-switch corridor: a ledge at row 13, a roof at row 9 sitting on the door's top edge, and
  // a far wall at the ledge's end so the door is the only way through. The near end is open — that is
  // the entrance — and the running floor passes underneath, so the lesson is off the critical path.
  fillSolid(grid, LEVEL_1_2_LEDGE.firstCol, LEVEL_1_2_LEDGE.lastCol, LEVEL_1_2_LEDGE.row, LEVEL_1_2_LEDGE.row)
  fillSolid(grid, LEVEL_1_2_CEILING.firstCol, LEVEL_1_2_CEILING.lastCol, LEVEL_1_2_CEILING.row, LEVEL_1_2_CEILING.row)
  fillSolid(grid, LEVEL_1_2_LEDGE.lastCol, LEVEL_1_2_LEDGE.lastCol, LEVEL_1_2_CEILING.row + 1, LEVEL_1_2_LEDGE.row - 1)
  put(grid, LEVEL_1_2_SWITCH_COL, LEVEL_1_2_SWITCH_ROW, 's')
  // The corridor door latches open once the player is past it, so the reward pocket behind it is
  // escapable without a reset (see `Door.latches` in `src/game/switches.ts`). The two fork doors
  // stay plain `D`: they exit onto shelves and need no latch.
  put(grid, LEVEL_1_2_DOOR_COL, LEVEL_1_2_LEDGE.row - 1, 'd')
  // Behind the door the pocket's roof steps up one row, so the pocket is four rows tall where the
  // corridor is three: the door keeps its roof cap at its own column, while the ? can hang two rows
  // above the ledge floor — bumped by any jump, its Mushroom spawning into the open row above it
  // rather than into the roof, and a Super Pip walking underneath. A ? on the floor itself could
  // never be bumped (check O). The corner the two roofs meet at is diagonal, so it is not a gap.
  for (let col = LEVEL_1_2_DOOR_COL + 1; col < LEVEL_1_2_LEDGE.lastCol; col++) put(grid, col, LEVEL_1_2_CEILING.row, '.')
  fillSolid(grid, LEVEL_1_2_DOOR_COL + 1, LEVEL_1_2_LEDGE.lastCol, LEVEL_1_2_CEILING.row - 1, LEVEL_1_2_CEILING.row - 1)
  put(grid, LEVEL_1_2_LEDGE.lastCol, LEVEL_1_2_CEILING.row, '#')
  put(grid, 23, LEVEL_1_2_LEDGE.row - 3, '?')
  put(grid, 24, LEVEL_1_2_LEDGE.row - 1, 'n')

  // Beat 4's second door: the plate above the lower floor — raised to row 12, where a standing
  // jump's 4 px foot box dwells longest, so an Echo can be left on it without a mid-jump press —
  // three floating steps up to a shelf seven above, and a door on the shelf. The pillar caps the
  // door so the shelf cannot be entered around it. The floor runs on underneath with a ? block, so
  // staying low is a real option.
  put(grid, LEVEL_1_2_SWITCH_97_COL, LEVEL_1_2_SWITCH_97_ROW, 's')
  fillSolid(grid, 99, 101, 12, 12)
  fillSolid(grid, 104, 105, 9, 9)
  fillSolid(grid, 106, 128, 9, 9)
  put(grid, 106, 8, 'D')
  fillSolid(grid, 105, 107, 0, 5)
  put(grid, 114, 5, '?')
  put(grid, 133, 11, '?')

  // Beat 6's second plate: the plate above the lower floor, raised to row 10 — the longest-dwell
  // cell of a standing jump from the row-14 floor — under the low ledge, with U1 as the first
  // foothold and U2 as the doored lane across the gap. Two Echoes are needed and two fit: the air
  // charge refills only on tile ground, and U1 is solid.
  put(grid, LEVEL_1_2_SWITCH_190_COL, LEVEL_1_2_SWITCH_190_ROW, 's')
  fillSolid(grid, 193, 196, 11, 11)
  fillSolid(grid, 207, 224, 7, 7)
  put(grid, 209, 6, 'D')
  fillSolid(grid, 208, 210, 0, 3)
  // The two late `?` blocks that sat at 218 (this shelf) and 252 (the flag-run terrace) are removed:
  // both are past the checkpoint, where Pip is Super, so on the casual route they granted nothing —
  // 218 always, 252 except on a hit (rating guide criterion 14, check O). The level's three power-ups
  // all sit before the checkpoint, where Pip can still be Small, so each is earned.

  // The spawn, the hint stone that introduces the plate (jumped at, not walked past), the midpoint
  // checkpoint and the goal.
  put(grid, 1, standRow(1), 'S')
  put(grid, 4, standRow(4), 'H')
  put(grid, LEVEL_1_2_EARLY_CHECKPOINT_COL, standRow(LEVEL_1_2_EARLY_CHECKPOINT_COL), 'C')
  put(grid, LEVEL_1_2_CHECKPOINT_COL, standRow(LEVEL_1_2_CHECKPOINT_COL), 'C')
  put(grid, 283, standRow(283), 'F')

  // Beat 2's shell lane: one turtle in front of three walkers, in the walled dip.
  put(grid, 46, standRow(46), 't')
  put(grid, 56, standRow(56), 'g')
  put(grid, 60, standRow(60), 'g')
  put(grid, 64, standRow(64), 'g')

  // Beat 5's dip: a turtle and two walkers, so dropping in means making a shell rather than repeating
  // beat 3's speed decision.
  put(grid, 161, standRow(161), 't')
  put(grid, 164, standRow(164), 'g')
  put(grid, 168, standRow(168), 'g')

  // Beat 7: a walker penned on the near lip by the dip's two walls. It paces between them, so it is
  // still there when a slow player arrives, and clearing the pit is a decision rather than a walk.
  put(grid, 234, standRow(234), 'g')

  // Both edges are closed full height: an open edge lets the player walk out of the world.
  fillSolid(grid, 0, 0, 0, BOTTOM_ROW)
  fillSolid(grid, COLS - 1, COLS - 1, 0, BOTTOM_ROW)

  return grid.map((row) => row.join(''))
}

/** The rows the catalogue loads. Every level module exports this name, so the loader is uniform. */
export const LEVEL_1_2_ROWS: readonly string[] = buildRows()

/**
 * The x boundaries the results screen splits 1-2's run at, in pixels: the start of each beat after
 * the opening. Derived from the beat table rather than typed again, so a re-cut beat moves its split
 * with it — and the results screen reports per-beat durations, which is what the section sheet in
 * [[Echo Sky Run - Improve a Level]] is filled from.
 */
export const LEVEL_1_2_SECTION_BOUNDS: readonly number[] = LEVEL_1_2_SEGMENTS.slice(1).map(
  (segment) => segment.firstCol * TILE,
)

/** Width of the level in tiles, asserted by the level's own test. */
export const LEVEL_1_2_COLS = COLS

/**
 * The spot the tile view's thumbnail is framed on: the switch ledge, so a tile shows the level's
 * lesson rather than the patch of ground every level opens on.
 */
export const LEVEL_1_2_HERO = {
  x: LEVEL_1_2_SWITCH_COL * TILE,
  y: LEVEL_1_2_LEDGE.row * TILE,
} as const

/** Catalogue metadata: the level's id, the name the tile view draws and the set it is grouped under. */
export const LEVEL_META = {
  id: '1-2',
  name: 'GEAR GARDEN',
  set: 'WORLD 1',
  // Develop: the world's second Echo use (an Echo on a switch holds a door open) — a new element on
  // top of 1-1's mid-air Echo, per [[Platformer World Design Guide]] § World Structure.
  role: 'develop',
  hero: LEVEL_1_2_HERO,
  sectionBounds: LEVEL_1_2_SECTION_BOUNDS,
  // The sign teaches this level's Echo use, not 1-1's platform: the plate holds the door, and only an
  // Echo left standing on it keeps it open while Pip walks through.
  hint: 'the plate opens the door — jump, press C to leave the Echo on it, then walk through',
} as const

/** The rows the catalogue loads. Every level module exports this name, so the loader is uniform. */
export const LEVEL_ROWS = LEVEL_1_2_ROWS
