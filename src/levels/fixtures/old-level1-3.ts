/**
 * The retired level 1-3 "Windmill Rise" layout, kept as test sample data only.
 *
 * It is not a shipped level: the catalogue glob is `./*.level.ts` and this file lives under `fixtures/` with
 * a non-`.level.ts` name, so it can never enter the catalogue, the map or the bundle's level list. It is the
 * one layout with a windmill to ride, three Echoes in a row and a view-high climb, so the tests of the
 * engine and the tools that were measured on it (the climb seal, check M, the checkpoint gaps, the assists,
 * the live preview, the browser's windmill ride) point here and keep their numbers, now that `?level=1-3` is
 * Rooftop Ruse. `?level=test-old-1-3` loads it.
 */
// Level 1-3 "Windmill Rise". Seven beats — base, wind lesson, first lift, bridge, mill balcony
// (checkpoint), mill wall, summit + secret — over a 240-column climb of 55 tiles.
//
// One character per tile: '.' empty, '#' solid, '=' one-way, 'S' spawn, 'F' goal, 'g' Gear-Goomba,
// 't' Steam-Turtle, 'b' Spike-Beetle, 'w' Gust-Wing, 'r' Chaser-Bot, '?' ? block, 'C' checkpoint,
// 'i' sign, 'n' Nimbus, 's' Echo switch, 'D' Echo door (feet-anchored, three tiles tall), 'X' secret
// switch, 'm' windmill.
//
// The climb is built from a terrace list rather than 76 hand-written strings. Each beat owns one wide
// landing (>= 6 columns, so it counts as a major landing) and the narrow three-column steps between
// landings carry the rest of the height.
//
// The level's question is where the Echo goes, and it asks it four times, each a new direction:
//   - the first lift, UP: from the step at cols 84-86 (row 57) the landing (cols 90-93, row 51) is six
//     tiles up, past any jump;
//   - the bridge, ACROSS: a ten-column gap on the fork (cols 99-108) from row 49 to a far side
//     three tiles higher, past every sprint jump;
//   - the mill, OFF A MOVING PLATFORM: the windmill's treads carry Pip up the mill wall, but the rim
//     (row 20) stands six and a half tiles above the wheel's crest — past a jump and a sprint jump —
//     so he rides to the top of the wheel, jumps off the tread and places the Echo to reach it;
//   - the secret niche, PRECISE: a one-tile slot seven tiles above the run-out, off the main path.
// Jump, place the Echo in the air, land on it, jump again. Every main-path miss lands on a catch floor
// a hop or two from the takeoff, so the price of a wrong placement is one more try, never a death.
//
// The level is 240 columns and 55 tiles of ascent because the toolkit's length check reads the walked
// path, not the width: 140-160 columns measured 39-43 s, under the 60-90 s bar. The length is bought
// with content-bearing terraces, not one flat corridor.

import { TILE } from '../../physics/constants.ts'

/** One flat run of the climb, then a riser of `rise` tiles to the next terrace. */
export interface Terrace {
  readonly cols: number
  readonly rise: number
}

/**
 * The climb: wide landings separated by three-column steps. The rises alternate so no three
 * consecutive height-deltas are identical. The fork is the widest landing (34 columns) because it
 * carries the lift's landing and the bridge; the mill wall's approach is the shortest (18) because the
 * windmill is what happens there.
 */
const CLIMB: readonly Terrace[] = [
  { cols: 26, rise: 4 }, // T0  base          0-25   @75
  { cols: 3, rise: 3 }, //  T1  step         26-28   @71
  { cols: 26, rise: 4 }, // T2  wind lesson  29-54   @68
  { cols: 3, rise: 3 }, //  T3  step         55-57   @64
  { cols: 26, rise: 4 }, // T4  first lift   58-83   @61
  { cols: 3, rise: 8 }, //  T5  step         84-86   @57  <- the lift's takeoff
  { cols: 22, rise: 3 }, // T6  fork         87-108  @49  <- the lift's landing, then the bridge
  { cols: 15, rise: 4 }, // T7  far side    109-123  @46  <- the bridge's landing
  { cols: 26, rise: 4 }, // T8  mill balcony 124-149 @42
  { cols: 3, rise: 3 }, //  T9  step        150-152  @38
  { cols: 18, rise: 15 }, // T10 mill wall  153-170  @35  <- the windmill, and the rim above it
  { cols: 32, rise: 0 }, // T11 rim + summit 171-202 @20  <- the climb's top, flat into the run-out
]

/** The terraces, in climb order — read by the variety test so its assertion is over the real list. */
export const OLD_LEVEL_1_3_TERRACES: readonly Terrace[] = CLIMB

/** A terrace's shape: its width and rise together. Two terraces with the same key are one shape. */
export function terraceShape(terrace: Terrace): string {
  return `${terrace.cols}x${terrace.rise}`
}

/** The run-out at the top: flat ground for the goal, the niche and the summit. */
const RUN_OUT_COLS = 37

/** Rows in the level. Row 75 is the bottom floor; the top terrace's floor is row 20 (75 − 55). */
export const OLD_LEVEL_1_3_ROWS_TOTAL = 76
/** The bottom floor's row — the terrace every other one is measured up from. */
export const OLD_LEVEL_1_3_BOTTOM_ROW = 75

/** The terrace layout flattened to one entry per column: the floor row under that column. */
function floorRows(): number[] {
  const rows: number[] = []
  let row = OLD_LEVEL_1_3_BOTTOM_ROW
  for (const terrace of CLIMB) {
    for (let c = 0; c < terrace.cols; c++) rows.push(row)
    row -= terrace.rise
  }
  for (let c = 0; c < RUN_OUT_COLS; c++) rows.push(row)
  return rows
}

const FLOOR_ROWS = floorRows()
/** The level's width in tiles, asserted by the level's own test. */
export const OLD_LEVEL_1_3_COLS = FLOOR_ROWS.length

/** One flat run of the climb, for the variety measures: its columns and its floor row. */
export interface GroundRun {
  readonly firstCol: number
  readonly lastCol: number
  readonly row: number
}

/** The climb as ground runs, one per terrace plus the run-out — read by the height-delta test. */
export const OLD_LEVEL_1_3_GROUND: readonly GroundRun[] = (() => {
  const runs: GroundRun[] = []
  let first = 0
  let row = OLD_LEVEL_1_3_BOTTOM_ROW
  for (const terrace of CLIMB) {
    runs.push({ firstCol: first, lastCol: first + terrace.cols - 1, row })
    first += terrace.cols
    row -= terrace.rise
  }
  runs.push({ firstCol: first, lastCol: first + RUN_OUT_COLS - 1, row })
  return runs
})()

/** One beat: the stretch of columns it owns and the idea it teaches there. */
export interface Segment {
  readonly firstCol: number
  readonly lastCol: number
  readonly label: string
}

/**
 * The level's seven beats, in climb order, covering every column. One label per beat, so the
 * idea-count test reads seven distinct ideas rather than one shape repeated.
 */
export const OLD_LEVEL_1_3_SEGMENTS: readonly Segment[] = [
  { firstCol: 0, lastCol: 28, label: 'base' },
  { firstCol: 29, lastCol: 57, label: 'wind-lesson' },
  { firstCol: 58, lastCol: 93, label: 'first-lift' },
  { firstCol: 94, lastCol: 123, label: 'bridge' },
  { firstCol: 124, lastCol: 152, label: 'mill-balcony' },
  { firstCol: 153, lastCol: 173, label: 'mill-wall' },
  { firstCol: 174, lastCol: OLD_LEVEL_1_3_COLS - 1, label: 'summit-secret' },
]

/**
 * The x boundaries the results screen splits 1-3's run at, in pixels: the start of each beat after
 * the opening.
 */
export const OLD_LEVEL_1_3_SECTION_BOUNDS: readonly number[] = OLD_LEVEL_1_3_SEGMENTS.slice(1).map(
  (segment) => segment.firstCol * TILE,
)

/** A mutable grid the builder writes into, then freezes into rows. */
function blankGrid(): string[][] {
  return Array.from({ length: OLD_LEVEL_1_3_ROWS_TOTAL }, () => Array.from({ length: OLD_LEVEL_1_3_COLS }, () => '.'))
}

function fillSolid(grid: string[][], firstCol: number, lastCol: number, firstRow: number, lastRow: number): void {
  for (let row = firstRow; row <= lastRow; row++) {
    for (let col = firstCol; col <= lastCol; col++) grid[row][col] = '#'
  }
}

function put(grid: string[][], col: number, row: number, ch: string): void {
  grid[row][col] = ch
}

/** The column a terrace starts at, given its index in `CLIMB`. */
export function terraceFirstCol(index: number): number {
  return CLIMB.slice(0, index).reduce((n, t) => n + t.cols, 0)
}

/** The floor row of the terrace at `index`; `index === CLIMB.length` is the run-out. */
export function terraceFloorRow(index: number): number {
  return OLD_LEVEL_1_3_BOTTOM_ROW - CLIMB.slice(0, index).reduce((n, t) => n + t.rise, 0)
}

/**
 * The windmill's hub cell: three columns short of the rim's face, four and a half tiles up. The gap
 * between the crest and the rim is what lets the Echo be placed at the top of a dismount: an Echo is
 * ten pixels wider than Pip on each side, and one placed against a wall is refused.
 */
export const OLD_LEVEL_1_3_MILL_COL = terraceFirstCol(11) - 3
export const OLD_LEVEL_1_3_MILL_ROW = terraceFloorRow(10) - 5
/**
 * The mill's Echo slot opens within the wheel's reach, six tiles short of the hub — past where the
 * hop onto the mill's terrace lands — and the dismount's apex places it.
 */
export const OLD_LEVEL_1_3_MILL_ECHO_FROM_X = (OLD_LEVEL_1_3_MILL_COL - 6) * TILE

/**
 * The rim's lip: a one-way ledge jutting two columns left from the rim, over the wheel's crest. A rider
 * who boarded on a tread's left edge dismounts that far from the rim's face, and without the lip his
 * Echo jump peaks above the rim but has fallen below it by the time he reaches the face.
 */
export const OLD_LEVEL_1_3_RIM_LIP = { firstCol: terraceFirstCol(11) - 2, lastCol: terraceFirstCol(11) - 1, row: terraceFloorRow(11) } as const

/** Where the spawn sits: the first terrace, two columns in. */
export const OLD_LEVEL_1_3_SPAWN_COL = 2

/** The run-out terrace's floor row — the top of the climb. */
export const OLD_LEVEL_1_3_TOP_ROW = terraceFloorRow(CLIMB.length)

/**
 * The first lift: the takeoff step (T5), the open gap the Echo is placed over, the catch floor a miss
 * lands on, and the landing the second jump reaches. The landing is seven tiles above the step — past
 * a jump's 4.2 tiles and a sprint jump's reach, inside an Echo double-jump's 8.4.
 */
export const OLD_LEVEL_1_3_FIRST_LIFT = {
  takeoffCol: terraceFirstCol(5),
  takeoffRow: terraceFloorRow(5),
  /** The gap: open air from the fork's height down to the catch floor. */
  gapFirstCol: terraceFirstCol(6),
  gapLastCol: terraceFirstCol(6) + 2,
  /** The catch floor, four tiles below the step: a miss lands here, alive. */
  catchRow: terraceFloorRow(5) + 4,
  /** The return step against the takeoff step's face: two tiles up from the catch floor, two below the step. */
  returnCol: terraceFirstCol(6),
  returnRow: terraceFloorRow(5) + 2,
  /** The landing: four columns, two tiles below the fork's floor, so it steps up into the fork. */
  landingCol: terraceFirstCol(6) + 3,
  landingLastCol: terraceFirstCol(6) + 6,
  landingRow: terraceFloorRow(6) + 2,
  /** Where the autopilot places its Echo: over the gap. Measured — x 1406 to 1416 clears at every speed. */
  echoCol: terraceFirstCol(6) + 1,
  echoOffsetPx: 4,
} as const

/** The x the autopilot's Echo is placed at on the first lift. */
export const OLD_LEVEL_1_3_ECHO_X = OLD_LEVEL_1_3_FIRST_LIFT.echoCol * TILE + OLD_LEVEL_1_3_FIRST_LIFT.echoOffsetPx

/**
 * The bridge: a ten-column gap across the fork to a far side three tiles higher. Measured over every
 * takeoff frame, coyote time included: a sprint jump clears nine and none clears ten, while a
 * runner's Echo double-jump clears it on presses 22 to 50 frames after the jump, from any takeoff
 * between 28 px before the edge and the end of coyote time. The far side is higher because a
 * sprinter's jump off the Echo then lands inside the view it was made from. A miss lands on a catch floor six tiles down — past a
 * sprint jump's 5.5-tile reach, so the far side cannot be jumped to from below — and two return steps
 * against the takeoff's face lead back up in two-tile hops.
 */
const BRIDGE_GAP_COLS = 10

export const OLD_LEVEL_1_3_BRIDGE = {
  takeoffCol: terraceFirstCol(7) - BRIDGE_GAP_COLS - 1,
  gapFirstCol: terraceFirstCol(7) - BRIDGE_GAP_COLS,
  gapLastCol: terraceFirstCol(7) - 1,
  row: terraceFloorRow(6),
  catchRow: terraceFloorRow(6) + 6,
  /** The return steps: the higher against the takeoff's face, the lower one column further in. */
  upperStepCol: terraceFirstCol(7) - BRIDGE_GAP_COLS,
  upperStepRow: terraceFloorRow(6) + 2,
  lowerStepCol: terraceFirstCol(7) - BRIDGE_GAP_COLS + 1,
  lowerStepRow: terraceFloorRow(6) + 4,
  farCol: terraceFirstCol(7),
  farRow: terraceFloorRow(7),
} as const



/**
 * Every Echo the main path needs, in the order the climb meets them — the first lift, the bridge, the
 * mill — for each speed the autopilot plays at. A sprinter covers more ground before the jump peaks,
 * so his bridge placement sits further on. The mill's slot is a threshold, not a spot: above a wheel
 * the autopilot places the Echo at the apex of its dismount (`autopilotDecision`).
 */
export const OLD_LEVEL_1_3_ECHO_PLACEMENTS = {
  noSprint: [OLD_LEVEL_1_3_ECHO_X, 1656, OLD_LEVEL_1_3_MILL_ECHO_FROM_X],
  sprint: [OLD_LEVEL_1_3_ECHO_X, 1684, OLD_LEVEL_1_3_MILL_ECHO_FROM_X],
} as const

/**
 * The secret-switch niche. Its ledge is solid at `row`, its interior is the two rows above, and its
 * roof is solid above those — a two-tile-tall slot, because the checkpoint makes a Small Pip Super
 * (26 px tall) and a one-tile slot would shut him out of the secret for the rest of the run. The
 * ledge top is seven tiles above the run-out floor: three tiles above a walk jump's 4.2-tile reach,
 * and past the 6.4-tile stomp bounce.
 */
export const OLD_LEVEL_1_3_NICHE = {
  firstCol: OLD_LEVEL_1_3_COLS - 30,
  lastCol: OLD_LEVEL_1_3_COLS - 20,
  ledgeRow: OLD_LEVEL_1_3_TOP_ROW - 7,
} as const

/** The secret switch's column, three tiles in from the niche's mouth. */
export const OLD_LEVEL_1_3_SECRET_COL = OLD_LEVEL_1_3_NICHE.firstCol + 3
/** The secret switch's row — the niche's interior, one row above its ledge. */
export const OLD_LEVEL_1_3_SECRET_ROW = OLD_LEVEL_1_3_NICHE.ledgeRow - 1

/** The goal's column: the far end of the run-out. */
export const OLD_LEVEL_1_3_GOAL_COL = OLD_LEVEL_1_3_COLS - 2

/**
 * The checkpoint, on the mill balcony (T8) — the beat the consultation calls the rest and landmark.
 */
export const OLD_LEVEL_1_3_CHECKPOINT_TERRACE = 8
/**
 * Four columns into the balcony, on the safe side of its walker: the first flat ground after the
 * bridge, and the walked path's midpoint, so it is the flag that grants Super (the engine's rule is
 * the first checkpoint at or past the level's middle).
 */
export const OLD_LEVEL_1_3_CHECKPOINT_COL = terraceFirstCol(OLD_LEVEL_1_3_CHECKPOINT_TERRACE) + 4

/**
 * The two further respawn points the rating guide's checkpoint gap asks for. Its 5-anchor is no
 * stretch longer than 30 s between respawn points, and the balcony flag alone left the climb as two
 * ~40 s halves; one extra anchor inside either half cannot reach it, because the other half is still
 * 40 s. One on the lift approach and one on the summit rim give four respawn points and three gaps,
 * the longest 25.6 s est. on the walked route. Neither is at or past the midpoint, so neither takes
 * the Super grant away from the balcony flag.
 */
export const OLD_LEVEL_1_3_LIFT_CHECKPOINT_COL = 69
export const OLD_LEVEL_1_3_RIM_CHECKPOINT_COL = 175

/** A Gust-Wing chamber: a walled room the climb passes through, with doorways at floor level. */
interface Chamber {
  readonly firstCol: number
  readonly lastCol: number
  readonly heightTiles: number
}

/**
 * The Gust-Wing chamber on the wind lesson (T2). One wing, caged by side walls with a two-tile
 * doorway at floor level, so it bounces between the walls instead of flying out of the level.
 */
const CHAMBERS: readonly Chamber[] = [
  { firstCol: terraceFirstCol(2) + 4, lastCol: terraceFirstCol(2) + 14, heightTiles: 12 },
]

/**
 * The Gust-Wing's side room, off the chamber's left doorway: a pit in the wind-lesson floor with the
 * wing inside it and a far ledge the wing's stomp bounce alone reaches.
 *
 * The pit's mouth is a hole in the walkway at `entranceCol` (col 31). The autopilot jumps it — its
 * `enemyAhead` sees the wing on x alone — so the main route and its frame counts are untouched (the
 * clears stay 2023 / 2218 / 2125). A player who does not jump drops in, and the far ledge, five tiles
 * above the pit floor (past a plain jump's ~4.2-tile peak and inside a stomp's ~7.5-tile reach), is
 * reachable only by stomping the wing mid-air. That is the decision this wing teaches: where Pip
 * takes off, not whether he waits. The pit is deep enough that a plain jump from its floor cannot
 * reach the ledge, so the wing is the only way up — a shallow catch shelf would make it walkable.
 * This is the side-room shape the operator approved on 2026-12-02.
 */
export const OLD_LEVEL_1_3_SIDE_ROOM = {
  firstCol: 30,
  lastCol: 32,
  firstRow: 69,
  lastRow: 74,
  entranceCol: 31,
  entranceRow: 68,
  wingCol: 31,
  wingRow: 72,
  farLedgeCol: 30,
  farLedgeRow: 70,
} as const

/**
 * Where each beat's enemies stand, with the kerb that pens them: `[kerbCol, kerbRow, tile, columns]`.
 */
const ENEMY_PENS: readonly (readonly [number, number, string, readonly number[]])[] = [
  // base: one walker in the opening basin, far enough in that a late jump still clears it
  [10, 74, 'g', [16]],
  // wind lesson: one walker past the chamber
  [36, 67, 'g', [45]],
  // first-lift approach: one walker in the first half, penned on both sides, so the run-up to the
  // lift's step is clear
  [58, 60, 'g', [64]],
  // fork: a turtle and a walker past the bridge, behind a kerb, so the landing is clear
  [114, 45, 't', [117]],
  [114, 45, 'g', [121]],
  // mill balcony: one walker past the checkpoint
  [134, 41, 'g', [139]],
  // summit: one walker on the climb's top, penned on both sides, a breath after the mill's climax
  [176, 19, 'g', [180]],
]

/** The right-hand kerbs that close a pen whose right side is not a wall: `[col, row]`. */
const PEN_RIGHT_KERBS: readonly (readonly [number, number])[] = [
  [70, 60],
  [184, 19],
]

function buildRows(): readonly string[] {
  const grid = blankGrid()

  // The terraces: solid from each column's floor row to the bottom.
  for (let col = 0; col < OLD_LEVEL_1_3_COLS; col++) {
    fillSolid(grid, col, col, FLOOR_ROWS[col], OLD_LEVEL_1_3_ROWS_TOTAL - 1)
  }

  // Both edges are closed full height: an open edge lets the player walk out of the world.
  fillSolid(grid, 0, 0, 0, OLD_LEVEL_1_3_ROWS_TOTAL - 1)
  fillSolid(grid, OLD_LEVEL_1_3_COLS - 1, OLD_LEVEL_1_3_COLS - 1, 0, OLD_LEVEL_1_3_ROWS_TOTAL - 1)

  // The first lift: open the gap from the fork's height down to the catch floor, so the Echo has air
  // to sit in and a miss has somewhere safe to land; stand the return step against the takeoff step;
  // lower the landing one tile so it reads as a ledge and steps up into the fork.
  const lift = OLD_LEVEL_1_3_FIRST_LIFT
  for (let col = lift.gapFirstCol; col <= lift.gapLastCol; col++) {
    for (let row = terraceFloorRow(6); row < lift.catchRow; row++) grid[row][col] = '.'
  }
  fillSolid(grid, lift.returnCol, lift.returnCol, lift.returnRow, lift.catchRow - 1)
  for (let col = lift.landingCol; col <= lift.landingLastCol; col++) {
    for (let row = terraceFloorRow(6); row < lift.landingRow; row++) put(grid, col, row, '.')
  }

  // The bridge: open the fork from its floor down to the catch floor, then stand the two return steps.
  const bridge = OLD_LEVEL_1_3_BRIDGE
  for (let col = bridge.gapFirstCol; col <= bridge.gapLastCol; col++) {
    for (let row = bridge.row; row < bridge.catchRow; row++) grid[row][col] = '.'
  }
  fillSolid(grid, bridge.upperStepCol, bridge.upperStepCol, bridge.upperStepRow, bridge.catchRow - 1)
  fillSolid(grid, bridge.lowerStepCol, bridge.lowerStepCol, bridge.lowerStepRow, bridge.catchRow - 1)

  // The Gust-Wing chamber: walls on both sides, a roof, and a two-tile doorway at floor level. The
  // wing itself lives in the side room below (see `OLD_LEVEL_1_3_SIDE_ROOM`), not in this cage.
  for (const chamber of CHAMBERS) {
    const floor = FLOOR_ROWS[chamber.firstCol]
    fillSolid(grid, chamber.firstCol, chamber.firstCol, floor - chamber.heightTiles, floor - 1)
    fillSolid(grid, chamber.lastCol, chamber.lastCol, floor - chamber.heightTiles, floor - 1)
    fillSolid(grid, chamber.firstCol, chamber.lastCol, floor - chamber.heightTiles, floor - chamber.heightTiles)
    for (const col of [chamber.firstCol, chamber.lastCol]) {
      for (let row = floor - 2; row <= floor - 1; row++) grid[row][col] = '.'
    }
  }

  // The Gust-Wing's side room: a pit off the chamber's left doorway, holding the wing and a far ledge.
  const room = OLD_LEVEL_1_3_SIDE_ROOM
  for (let col = room.firstCol; col <= room.lastCol; col++) {
    for (let row = room.firstRow; row <= room.lastRow; row++) grid[row][col] = '.'
  }
  put(grid, room.entranceCol, room.entranceRow, '.')
  put(grid, room.farLedgeCol, room.farLedgeRow, '#')
  put(grid, room.wingCol, room.wingRow, 'w')
  // The pit's right column has no bottom floor: a player who drops in and walks right runs out of the
  // room and falls, which respawns him at the checkpoint instead of parking him in the bottom-right
  // corner against the terrace wall — the spot the 10,000-session fuzz reported as a soft-lock. The
  // wing and the far ledge are untouched, so the stomp route up to the ledge is unchanged, and the
  // entrance column keeps its floor so the room is still entered and escaped the way it is drawn.
  grid[OLD_LEVEL_1_3_ROWS_TOTAL - 1][room.lastCol] = '.'

  // The secret-switch niche: a solid ledge, an open interior row, a solid roof.
  const niche = OLD_LEVEL_1_3_NICHE
  fillSolid(grid, niche.firstCol, niche.lastCol, niche.ledgeRow, niche.ledgeRow)
  fillSolid(grid, niche.firstCol, niche.lastCol, niche.ledgeRow - 3, niche.ledgeRow - 3)
  put(grid, OLD_LEVEL_1_3_SECRET_COL, OLD_LEVEL_1_3_SECRET_ROW, 'X')

  // The beats' enemies, each penned on its terrace by a one-tile kerb at the terrace's left edge.
  for (const [kerbCol, kerbRow, kind, cols] of ENEMY_PENS) {
    fillSolid(grid, kerbCol, kerbCol, kerbRow, kerbRow)
    for (const col of cols) put(grid, col, kerbRow, kind)
  }
  for (const [col, row] of PEN_RIGHT_KERBS) fillSolid(grid, col, col, row, row)

  // The Gust-Wing's teaching encounter: one wing over the base's open floor, nine tiles up, where a
  // running player passes under it and only a deliberate jump touches it. It is met before the side
  // room's lethal pit wing, so the mechanic is introduced safely (rating guide criterion 6) and the
  // side room is its develop use. `enemyAhead` ignores a wing whose band never enters Pip's body, so
  // the autopilot's clears are untouched.
  put(grid, 20, 66, 'w')

  // The windmill is the mill wall's lift. The wall is eight tiles — twice a jump — and the wheel's
  // four level treads carry the player up it: the low tread sweeps a half tile above the terrace, so
  // boarding is a hop, the left side rises, and the crest crosses the top of the wall, where the
  // tread sinks behind the ledge and sets the rider down. Nothing on the wheel hurts; a miss drops
  // back to the terrace. The hub sits one column short of the wall, four and a half tiles up.
  put(grid, OLD_LEVEL_1_3_MILL_COL, OLD_LEVEL_1_3_MILL_ROW, 'm')
  for (let col = OLD_LEVEL_1_3_RIM_LIP.firstCol; col <= OLD_LEVEL_1_3_RIM_LIP.lastCol; col++) put(grid, col, OLD_LEVEL_1_3_RIM_LIP.row, '=')

  // The spawn, the checkpoints and the goal. The balcony flag is the midpoint one (it grants Super);
  // the lift approach and the summit rim are pure respawns that keep every walked gap under 30 s.
  put(grid, OLD_LEVEL_1_3_SPAWN_COL, FLOOR_ROWS[OLD_LEVEL_1_3_SPAWN_COL] - 1, 'S')
  put(grid, OLD_LEVEL_1_3_LIFT_CHECKPOINT_COL, FLOOR_ROWS[OLD_LEVEL_1_3_LIFT_CHECKPOINT_COL] - 1, 'C')
  put(grid, OLD_LEVEL_1_3_CHECKPOINT_COL, FLOOR_ROWS[OLD_LEVEL_1_3_CHECKPOINT_COL] - 1, 'C')
  put(grid, OLD_LEVEL_1_3_RIM_CHECKPOINT_COL, FLOOR_ROWS[OLD_LEVEL_1_3_RIM_CHECKPOINT_COL] - 1, 'C')
  put(grid, OLD_LEVEL_1_3_GOAL_COL, FLOOR_ROWS[OLD_LEVEL_1_3_GOAL_COL] - 1, 'F')

  return grid.map((row) => row.join(''))
}

/** The rows, exactly as the level shipped them. */
export const OLD_LEVEL_1_3_ROWS: readonly string[] = buildRows()

/**
 * The walked path length in pixels: every terrace's flat run plus every riser, which is what a
 * climbing player actually traverses. A spawn-to-goal horizontal delta would read ~0 for a tower.
 */
export const OLD_LEVEL_1_3_PATH_PX: number = (() => {
  let px = 0
  for (const terrace of CLIMB) px += terrace.cols * TILE + terrace.rise * TILE
  px += RUN_OUT_COLS * TILE
  return px
})()

/**
 * The spot the tile view's thumbnail is framed on: the secret-switch niche, so a tile shows the
 * level's own question rather than the patch of ground every level opens on.
 */
export const OLD_LEVEL_1_3_HERO = {
  x: OLD_LEVEL_1_3_SECRET_COL * TILE,
  y: OLD_LEVEL_1_3_NICHE.ledgeRow * TILE,
} as const
