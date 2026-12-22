// Test room "MIRROR-SLIME" — world 3's Mirror-Slime beside the warp, loaded from
// `?level=test-mirror-slime`. The room runs with `warp: true` so the slime can be lured by a warp.
//
// Two beats, left to right:
//
//   (a) WATCH — a slime rests on the floating platform. Jump on the floor, tap C mid-air to place an
//       Echo, then climb the two steps onto the platform and hold C: Pip warps back to the Echo and
//       the slime leaps across the platform to the spot he warped away from. Pip is on the floor far
//       below, so the leap is free to watch; the slime then sits on the platform, out of the way.
//   (b) THE PLATE — a second slime rests on a low ledge beside a plate. The plate sits in a one-tile
//       niche under a roof, so Pip cannot jump on it and an Echo cannot be placed on it. Jump right
//       of the niche and tap C mid-air to place an Echo, walk back under the roof onto the plate, and
//       hold C: Pip warps back to the Echo, the slime leaps off its ledge and lands on the plate,
//       pressing it, and the gate opens. Walk through the gate to the goal. The gate is the only way
//       to the goal: its corridor is roofed and the gate fills it floor to ceiling. The ceiling dips
//       to a one-tile passage either side of the gate (cols 41-42 and 44-45), so Pip cannot jump
//       beside the gate: without the slime there is no spot an Echo could be left to warp into the
//       doorway while Pip himself holds the plate.
//
// Nothing is a dead end: the floor is unbroken, the slime re-forms at its home if stomped, and a
// death or a missed warp leaves the room ready to try again. A warp from within range of a slime
// moves it, so warping again from near the plate would lift the slime off it and shut the gate.
//
// The exact columns are exported in `MIRROR_SLIME_ROOM_COLS` so the room's own test and the browser
// probe read the same map the level draws.

const COLS = 60
const ROWS = 14
/** The row of the floor's top surface. */
const FLOOR_ROW = 11
/** The two steps up to the watch platform: columns and top row. */
const STEP = { first: 8, last: 9, top: 9 } as const
/** The floating watch platform the first slime rests on and leaps along. */
const WATCH_PLATFORM = { first: 10, last: 20, top: 7 } as const
/** The first slime's home on the watch platform. */
const WATCH_SLIME_COL = 18
const WATCH_SLIME_ROW = 6
/** The low ledge the second slime rests on, above the floor path. */
const SLIME_LEDGE = { first: 27, last: 30, top: 8 } as const
const PLATE_SLIME_COL = 28
const PLATE_SLIME_ROW = 7
/** The one-tile roof over the plate: it stops Pip jumping on the plate (and so an Echo holding it). */
const PLATE_ROOF = { first: 33, last: 35, top: 9 } as const
const PLATE_COL = 34
/** The gate corridor: a roof block from the ceiling down to the corridor, the gate, and the goal. */
const CORRIDOR_FIRST = 40
const CORRIDOR_CEILING_TOP = 0
const CORRIDOR_CEILING_BOTTOM = 7
const GATE_COL = 43
/**
 * The lowered ceiling either side of the gate: two one-tile passages that stop Pip jumping anywhere
 * an Echo could overlap the gate's box (the Echo is 32 px wide, so it can overlap the gate from as
 * far as two tiles away). The gate's own column keeps its full three-tile height.
 */
const GATE_SLOT_LOW = [
  { first: 41, last: 42 },
  { first: 44, last: 45 },
] as const
const GATE_SLOT_LOW_TOP = 8
const GATE_SLOT_LOW_BOTTOM = 9
const GOAL_COL = 52
const SPAWN_COL = 3

function blank(): string[][] {
  return Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => '.'))
}

function put(grid: string[][], col: number, row: number, ch: string): void {
  grid[row][col] = ch
}

function fillSolid(grid: string[][], firstCol: number, lastCol: number, firstRow: number, lastRow: number): void {
  for (let row = firstRow; row <= lastRow; row++) {
    for (let col = firstCol; col <= lastCol; col++) grid[row][col] = '#'
  }
}

function buildRows(): readonly string[] {
  const grid = blank()

  // The floor and both closed edges, so the room has no way out but the goal.
  fillSolid(grid, 0, COLS - 1, FLOOR_ROW, ROWS - 1)
  fillSolid(grid, 0, 0, 0, ROWS - 1)
  fillSolid(grid, COLS - 1, COLS - 1, 0, ROWS - 1)

  // Beat (a): the steps and the floating watch platform.
  fillSolid(grid, STEP.first, STEP.last, STEP.top, FLOOR_ROW - 1)
  fillSolid(grid, WATCH_PLATFORM.first, WATCH_PLATFORM.last, WATCH_PLATFORM.top, WATCH_PLATFORM.top)
  put(grid, WATCH_SLIME_COL, WATCH_SLIME_ROW, 'M')

  // Beat (b): the slime's ledge, the roofed plate niche and the roofed gate corridor.
  fillSolid(grid, SLIME_LEDGE.first, SLIME_LEDGE.last, SLIME_LEDGE.top, SLIME_LEDGE.top)
  put(grid, PLATE_SLIME_COL, PLATE_SLIME_ROW, 'M')
  fillSolid(grid, PLATE_ROOF.first, PLATE_ROOF.last, PLATE_ROOF.top, PLATE_ROOF.top)
  put(grid, PLATE_COL, FLOOR_ROW - 1, 's')
  fillSolid(grid, CORRIDOR_FIRST, COLS - 2, CORRIDOR_CEILING_TOP, CORRIDOR_CEILING_BOTTOM)
  for (const slot of GATE_SLOT_LOW) {
    fillSolid(grid, slot.first, slot.last, GATE_SLOT_LOW_TOP, GATE_SLOT_LOW_BOTTOM)
  }
  put(grid, GATE_COL, FLOOR_ROW - 1, 'D')
  put(grid, GOAL_COL, FLOOR_ROW - 1, 'F')

  put(grid, SPAWN_COL, FLOOR_ROW - 1, 'S')

  return grid.map((row) => row.join(''))
}

/** The room's id and name, and the flag that turns the warp on for it. */
export const LEVEL_META = { id: 'test-mirror-slime', name: 'MIRROR-SLIME', warp: true } as const

/** The columns and rows the beats stand in, in reading order — the room's own map for a probe. */
export const MIRROR_SLIME_ROOM_COLS = {
  spawn: SPAWN_COL,
  stepFirst: STEP.first,
  stepLast: STEP.last,
  stepTopRow: STEP.top,
  watchPlatformFirst: WATCH_PLATFORM.first,
  watchPlatformLast: WATCH_PLATFORM.last,
  watchPlatformTopRow: WATCH_PLATFORM.top,
  watchSlime: WATCH_SLIME_COL,
  slimeLedgeFirst: SLIME_LEDGE.first,
  slimeLedgeLast: SLIME_LEDGE.last,
  slimeLedgeTopRow: SLIME_LEDGE.top,
  plateSlime: PLATE_SLIME_COL,
  plateRoofFirst: PLATE_ROOF.first,
  plateRoofLast: PLATE_ROOF.last,
  plateRoofTopRow: PLATE_ROOF.top,
  plate: PLATE_COL,
  corridorFirst: CORRIDOR_FIRST,
  corridorCeilingBottomRow: CORRIDOR_CEILING_BOTTOM,
  // The two one-tile passages either side of the gate column, named apart so neither reads as one
  // span across the gate itself.
  gateSlotLowLeftFirst: GATE_SLOT_LOW[0].first,
  gateSlotLowLeftLast: GATE_SLOT_LOW[0].last,
  gateSlotLowRightFirst: GATE_SLOT_LOW[1].first,
  gateSlotLowRightLast: GATE_SLOT_LOW[1].last,
  gateSlotLowTopRow: GATE_SLOT_LOW_TOP,
  gateSlotLowBottomRow: GATE_SLOT_LOW_BOTTOM,
  gate: GATE_COL,
  goal: GOAL_COL,
  floorRow: FLOOR_ROW,
} as const

/** The rows the test-room loader reads. */
export const LEVEL_ROWS = buildRows()
