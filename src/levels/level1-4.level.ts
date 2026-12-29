// Level 1-4 "The Red Mill": up through the mill. The last level before the Clockwork Baron: here he learns
// what a piston does, how to ride it and when to keep out from under it.
//
// What the player sees: a great red windmill beyond the fields, with a golden bell on its balcony. It grows
// with every step, and the way leads in at its foot. Inside it is cut open like the village of 1-2: four storeys of gearing.
// What he learns: the piston. The first one works under a trapdoor of planks and only ever lifts him.
// Over its landing a shut shutter, and a gear beside a block too high to jump on. One Echo at the gear does two
// things: it holds the shutter open, and it is the step up to the block. From there he turns and jumps back over
// his own ghost, through the shutter.
// Then two presses: red stamps with teeth that hang from a frame and come down on striped plates. He runs
// under each while it goes up. The second lift takes him to where his Echo can take him the rest of the way up.
// The moment: a blue gear, a lift, and a gate high up in the wall with the morning behind it. He leaves
// an Echo on the gear, rides up and jumps out of the mill into the open air. A broad balcony, the
// meadows far below, the bell tower before him. One more Echo under the bell, a spring, and it rings.
// What he fails: the press costs a hit, with the flag three steps back. Everything else costs a climb.
//
// Three rules of the engine shape the machinery:
// - A piston's head is 32 px high and rises 48. One whose foot stands three tiles under a floor of planks
//   never lifts its underside over that floor, so nobody can get beneath it: that is a LIFT, and it is
//   harmless, and it has the yellow head. One that stands on the floor itself comes down on whoever is
//   under it: that is a PRESS, drawn as a stamp (`stamps` in the art kit) so nobody takes it for a lift.
// - Nothing but the level's own tiles stops a lifted rider: a lift would carry him into a shut gate.
//   So the gate stands beside the lift's top, not over it.
// - Checkpoints are claimed from left to right. The way winds, so the flags inside are `f`.
//
// One character per tile: '.' empty, '#' solid, '=' one-way, 'S' spawn, 'F' the bell, 'f'/'C' checkpoint,
// 't' Steam-Turtle, 'b' Spike-Beetle, '?' ? block, 'X' secret switch, 's' Echo switch, 'D' Echo door,
// 'p' piston.
import { TILE } from '../physics/constants.ts'
import type { ArtKit } from './art-kit.ts'

const COLS = 82
const ROWS = 57
/** How much deeper the mill goes for the ghost's storey: everything under the presses lies so many rows lower. */
const STOREY = 15

/** The field, and the floor of the mill's ground storey. */
export const GROUND_ROW = 52
/** The landing of the first lift: the floor of the ghost's storey. */
export const LANDING_ROW = 41
export const PRESS_ROW = 26
export const GEAR_ROW = 17
/** The mill, walls and all: two tiles of brick either side. */
export const MILL = { fromCol: 34, toCol: 58 } as const
/** The turtle's bed in the field. */
export const PEN = { fromCol: 18, toCol: 26 } as const
/** The lifts: two columns of planks, the head one tile under them at rest and two over them at the top. */
export const LIFTS = {
  first: { col: 52, row: GROUND_ROW },
  second: { col: 38, row: PRESS_ROW },
  last: { col: 55, row: GEAR_ROW },
} as const
/** What the first lift lifts him onto, five up. */
export const BLOCK = { fromCol: 54, toCol: 56, row: GROUND_ROW - 5 } as const
/** The step the second lift and an Echo take him to, eight up. */
export const STEP = { fromCol: 42, toCol: 43, row: 18 } as const
/** The two presses, half a turn apart, with room to stand between them, and the frame five over the floor. */
export const PRESS = { cols: [50, 45], frame: { fromCol: 44, toCol: 53, fromRow: 18, toRow: 20 } } as const
/**
 * The ghost's storey, between the first lift's landing and the presses. An Echo at the top of a jump under the gear
 * holds the shutter open for its four seconds and carries him up to the block on the left, seven over the floor. From
 * there he jumps back right over it, on to the ledge behind the shutter: two over the block, nine over the floor.
 * The sill under the shutter is solid: through a plank there half the full sprints got straight up from the Echo in the gear.
 */
export const GHOST = {
  fromCol: 44,
  toCol: 56,
  gear: { col: 47, row: 37 },
  block: { fromCol: 44, toCol: 45, row: 34 },
  /**
   * The block hangs over a niche beside the gear, two tiles deep. The Echo is ten pixels wider than Pip on either side:
   * against a wall down to the floor it would be refused right where he stops running. The low step stops him there.
   * It also takes him one tile higher, which is why the block is seven over the floor: at six a sprint gets up from it.
   */
  niche: { fromCol: 44, toCol: 45, fromRow: 36, toRow: 39 },
  /** Two over the block and nine over the floor: from an Echo in the gear a jump straight up misses it by a whole tile. */
  ledge: { fromCol: 48, toCol: 56, row: 32 },
  /** The brick hangs down over its top tile: the doorway is two high, and the whole of it is in the picture from the floor. */
  shutter: { col: 48, row: 31, topRow: 30 },
  planks: { fromCol: 54, toCol: 56, row: 30 },
} as const
/** The sack loft over the ground storey: the beetle's bed and the alcove behind it. */
export const LOFT = { fromCol: 41, toCol: 50, row: GROUND_ROW - 5, kerbs: [44, 48] } as const
/**
 * The gear, four over its floor. The ceiling stays low from there to a step before the lift: it keeps him
 * from springing off the Echo on the gear straight to the gate. And the gate it lifts, five over the lift's
 * planks.
 */
export const SWITCH = { col: 50, row: 13, ceilingTo: 53 } as const
export const GATE = { fromCol: 57, toCol: 58, fromRow: 9, toRow: 11 } as const
export const TERRACE = { fromCol: 59, toCol: 62, row: 12 } as const
export const BALCONY = { fromCol: 63, toCol: 76, row: 15 } as const
export const TOWER = { fromCol: 77, toCol: 81, topRow: 3 } as const
/** The bell's cell. It rings from its bottom edge to two tiles over it. */
export const BELL = { col: 74, row: 7 } as const
export const FLAG = {
  field: { col: 16, row: GROUND_ROW - 3 },
  hall: { col: 37, row: GROUND_ROW - 1 },
  press: { col: 53, row: PRESS_ROW - 1 },
  terrace: { col: 60, row: TERRACE.row - 1 },
} as const

type Grid = string[][]

function buildRows(): readonly string[] {
  const g: Grid = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => '.'))
  const fill = (c0: number, c1: number, r0: number, r1: number, ch = '#'): void => {
    for (let row = r0; row <= r1; row++) for (let col = c0; col <= c1; col++) g[row][col] = ch
  }
  const dig = (c0: number, c1: number, r0: number, r1: number): void => fill(c0, c1, r0, r1, '.')

  // --- the fields
  fill(0, 0, 0, ROWS - 1)
  fill(1, COLS - 1, GROUND_ROW, ROWS - 1)
  const ground = GROUND_ROW - 1
  fill(8, 11, ground, ground)
  fill(12, PEN.fromCol - 1, ground - 1, ground)
  // The kerb over the turtle's bed keeps the mushroom up here.
  fill(PEN.fromCol - 1, PEN.fromCol - 1, ground - 2, ground - 2)
  g[ground - 5][14] = '?'
  fill(PEN.toCol + 1, 29, ground, ground)
  fill(20, 22, ground - 2, ground - 2, '=')
  g[GROUND_ROW - 1][24] = 't'

  // --- the mill: one block of brick, dug out
  fill(MILL.fromCol, MILL.toCol, 0, GROUND_ROW - 1)
  const inside = { from: MILL.fromCol + 2, to: MILL.toCol - 2 }
  dig(MILL.fromCol, MILL.fromCol + 1, ground - 2, ground)

  // Ground storey: the hall, the sack loft over it, the first lift and the way up from its block.
  dig(inside.from, inside.to, LANDING_ROW + 1, ground)
  // The brick under the ghost's storey hangs down into the hall here.
  fill(LIFTS.second.col - 1, LIFTS.second.col + 2, LANDING_ROW + 1, LANDING_ROW + 3)
  fill(LOFT.fromCol, LOFT.toCol, LOFT.row, LOFT.row)
  for (const col of LOFT.kerbs) fill(col, col, LOFT.row - 1, LOFT.row - 1)
  fill(LOFT.fromCol - 1, LOFT.fromCol - 1, LOFT.row - 2, LOFT.row)
  g[LOFT.row - 1][46] = 'b'
  g[LOFT.row - 1][LOFT.fromCol] = 'X'
  fill(43, 46, GROUND_ROW - 1, GROUND_ROW - 1)
  fill(BLOCK.fromCol, BLOCK.toCol, BLOCK.row, GROUND_ROW - 1)
  fill(55, 56, LANDING_ROW + 3, LANDING_ROW + 3, '=')
  fill(BLOCK.fromCol, BLOCK.toCol, LANDING_ROW, LANDING_ROW, '=')

  // The ghost's storey: the gear by its block, the shutter over it, the ledge and the planks up to the presses.
  const { block, niche, ledge, shutter, planks, gear } = GHOST
  dig(GHOST.fromCol, GHOST.toCol, PRESS_ROW + 1, LANDING_ROW - 1)
  fill(block.fromCol, block.toCol, block.row, LANDING_ROW - 1)
  dig(niche.fromCol, niche.toCol, niche.fromRow, niche.toRow)
  fill(ledge.fromCol, ledge.toCol, ledge.row, ledge.row)
  fill(shutter.col, shutter.col, PRESS_ROW + 1, shutter.topRow - 1)
  fill(planks.fromCol, planks.toCol, planks.row, planks.row, '=')
  fill(BLOCK.fromCol, BLOCK.toCol, PRESS_ROW, PRESS_ROW, '=')
  g[gear.row][gear.col] = 's'
  g[shutter.row][shutter.col] = 'D'

  // The press storey, right to left: the landing, the press in its frame, the second lift.
  dig(inside.from, inside.to, GEAR_ROW + 1, PRESS_ROW - 1)
  fill(PRESS.frame.fromCol, PRESS.frame.toCol, PRESS.frame.fromRow, PRESS.frame.toRow)
  g[PRESS_ROW - 1][PRESS.cols[0]] = 'p'
  g[PRESS_ROW - 1][PRESS.cols[1]] = 'q'

  // The gear storey, left to right: up out of the shaft, the gear under its low ceiling, the lift, the gate.
  dig(inside.from, inside.to, 11, GEAR_ROW - 1)
  dig(SWITCH.ceilingTo + 1, inside.to, 9, 10)
  dig(inside.from, STEP.fromCol - 1, GEAR_ROW, GEAR_ROW)
  dig(STEP.fromCol, STEP.toCol, GEAR_ROW, GEAR_ROW)
  fill(STEP.fromCol, STEP.toCol, STEP.row, STEP.row)
  g[SWITCH.row][SWITCH.col] = 's'
  dig(GATE.fromCol, GATE.toCol, GATE.fromRow, GATE.toRow)
  for (let col = GATE.fromCol; col <= GATE.toCol; col++) g[GATE.toRow][col] = 'D'

  // The attic with the sails' own gearing: seen from the balcony, never entered.
  dig(inside.from, inside.to, 1, 6)

  // The lifts, each in a pit of its own; the upper two hang in a box under their floor.
  for (const { col, row } of Object.values(LIFTS)) {
    if (row !== GROUND_ROW) fill(col - 1, Math.min(col + 2, MILL.toCol), row + 1, row + 3)
    dig(col, col + 1, row + 1, row + 2)
    fill(col, col + 1, row, row, '=')
    g[row + 2][col] = 'p'
  }

  // --- the open air: the terrace before the gate, the balcony, the bell tower
  fill(TERRACE.fromCol, TERRACE.toCol, TERRACE.row, BALCONY.row + 1)
  fill(BALCONY.fromCol, BALCONY.toCol, BALCONY.row, BALCONY.row + 1)
  fill(TOWER.fromCol, TOWER.toCol, TOWER.topRow, GROUND_ROW - 1)

  g[GROUND_ROW - 1][3] = 'S'
  g[BELL.row][BELL.col] = 'F'
  g[FLAG.field.row][FLAG.field.col] = 'C'
  g[FLAG.hall.row][FLAG.hall.col] = 'f'
  g[FLAG.press.row][FLAG.press.col] = 'f'
  g[FLAG.terrace.row][FLAG.terrace.col] = 'C'
  return g.map((row) => row.join(''))
}

const ART_KIT: ArtKit = {
  name: 'windmill-meadows',
  horizon: {
    shift: -215,
    // Little of it: from the balcony the hills lie just over its rail.
    sink: 0.05,
    // And none for the rows dug for the ghost's storey: the hills stay where they were.
    rise: STOREY * TILE * 0.05,
    approach: { footRow: GROUND_ROW + 0.4, fromCol: 19.8, toCol: 40.5, fromScale: 0.82, toScale: 2.3, over: 22, wallCol: MILL.fromCol, bell: true },
    sails: { col: 46.5, row: 4, reach: 300 },
  },
  bell: true,
  brick: [
    { fromCol: 34, toCol: 35, fromRow: 0, toRow: GROUND_ROW - 1 },
    { fromCol: 57, toCol: 58, fromRow: 0, toRow: GROUND_ROW - 1 },
    { fromCol: 36, toCol: 56, fromRow: 0, toRow: 10 },
    { fromCol: 36, toCol: 56, fromRow: 17, toRow: 17 },
    { fromCol: 42, toCol: 43, fromRow: 18, toRow: 18 },
    { fromCol: 54, toCol: 56, fromRow: 18, toRow: 20 },
    // From the presses' floor down to the hall's ceiling.
    // But the block over the gear is of the pale stone the steps and kerbs outside are of: it is a place to stand on, not wall.
    { fromCol: 36, toCol: 56, fromRow: PRESS_ROW, toRow: GHOST.block.row - 1 },
    { fromCol: 36, toCol: GHOST.block.fromCol - 1, fromRow: GHOST.block.row, toRow: GHOST.niche.fromRow - 1 },
    { fromCol: GHOST.block.toCol + 1, toCol: 56, fromRow: GHOST.block.row, toRow: GHOST.niche.fromRow - 1 },
    { fromCol: 36, toCol: 56, fromRow: GHOST.niche.fromRow, toRow: LANDING_ROW + 3 },
  ],
  stone: [
    { fromCol: 0, toCol: 0, fromRow: 0, toRow: 45 },
    { fromCol: 34, toCol: 81, fromRow: 0, toRow: 55 },
  ],
  roofs: [{ fromCol: 77, toCol: 81, fromRow: 3, toRow: 4, colour: 'red' }],
  clocks: [{ col: 79.4, row: 7.6, reach: 20 }],
  chains: [
    { door: { col: GHOST.shutter.col, row: GHOST.shutter.row }, points: [[47.5, 37], [47.5, 27.5], [48.5, 27.5], [48.5, 30]] },
    { door: { col: 57, row: 11 }, points: [[50.5, 13], [50.5, 8.4], [58, 8.4], [58, 9]] },
  ],
  gateGuide: { door: { col: 57, row: 11 }, lift: { col: LIFTS.last.col, row: GEAR_ROW }, lightFromCol: 52 },
  stamps: PRESS.cols.map((col) => ({ col, row: PRESS_ROW - 1, frameRow: PRESS.frame.toRow + 1 })),
  // The first hangs beside its place, not at it: the cable from the gear to the shutter and the Echo itself stay in full view.
  // It is the two-Echo picture: the ghost in the gear and a second ghost platform above it, each with its own C key,
  // so a player sees that two Echoes may be alive at once before the first step that wants the second one.
  echoSpots: [{ col: 52.4, row: 37.2, gear: true, twoEchoes: true }, { col: 39, row: 20.8 }, { col: 74.5, row: 11.2 }],
  cogs: [
    // The attic, seen from the balcony: the sails' own wheel and what it drives.
    { col: 49.2, row: 4, reach: 40, turns: 'left' },
    { col: 53.5, row: 4.6, reach: 30, turns: 'right' },
    // The gear storey: the great spur wheel on the axle.
    { col: 48, row: 13.6, reach: 34, turns: 'right' },
    { col: 44.6, row: 14.6, reach: 22, turns: 'left' },
    // Over the second lift, and over the first.
    { col: 40.2, row: 14.2, reach: 26, turns: 'left' },
    { col: 52.4, row: 45, reach: 26, turns: 'left' },
  ],
  decor: [
    // Inside. Every storey has a back wall; the shaft of the second lift is one tall room.
    { kind: 'room', col: 36, floorRow: 7, tiles: 21, height: 96, style: 'plaster' },
    { kind: 'room', col: 42, floorRow: 17, tiles: 15, height: 128, style: 'calm' },
    { kind: 'room', col: 42, floorRow: 26, tiles: 15, height: 144, style: 'plaster' },
    { kind: 'room', col: 36, floorRow: 26, tiles: 6, height: 256, style: 'plaster' },
    { kind: 'room', col: 44, floorRow: 41, tiles: 13, height: 224, style: 'calm' },
    { kind: 'room', col: 36, floorRow: 52, tiles: 21, height: 176, style: 'plaster' },
    // The axle, in the hall and from the presses up. Not in the ghost's storey: behind gear, cable and shutter it made
    // them look like pipes.
    { kind: 'axle', col: 48, floorRow: 52, height: 160 },
    { kind: 'axle', col: 48, floorRow: 26, height: 400 },
    { kind: 'pit', col: 52, floorRow: 55, tiles: 2, height: 48 },
    { kind: 'pit', col: 38, floorRow: 29, tiles: 2, height: 48 },
    { kind: 'pit', col: 55, floorRow: 20, tiles: 2, height: 48 },
    { kind: 'press', col: 50, floorRow: 26, tiles: 2, height: 80 },
    { kind: 'press', col: 45, floorRow: 26, tiles: 2, height: 80 },
    { kind: 'millstones', col: 43.5, floorRow: 51 },
    { kind: 'hoist', col: 36.9, floorRow: 26, height: 240 },
    { kind: 'sacks', col: 38.6, floorRow: 52, count: 3 },
    { kind: 'barrels', col: 49, floorRow: 52, count: 2 },
    { kind: 'sacks', col: 48, floorRow: 26, count: 1 },
    { kind: 'sacks', col: 51.4, floorRow: 32, count: 2 },
    { kind: 'sacks', col: 45.6, floorRow: 17, count: 2 },
    { kind: 'barrels', col: 42.2, floorRow: 26, count: 1 },
    { kind: 'sacks', col: 49, floorRow: 47, count: 1 },
    // The fields.
    { kind: 'poppies', col: 1.3, floorRow: 52, count: 2 },
    { kind: 'poppies', col: 4.8, floorRow: 52, count: 4 },
    { kind: 'fence', col: 8.4, floorRow: 51, tiles: 2.8 },
    { kind: 'pinwheel', col: 12.5, floorRow: 50, height: 26 },
    { kind: 'poppies', col: 15.4, floorRow: 50, count: 3 },
    { kind: 'buttercups', col: 20, floorRow: 52, count: 3 },
    { kind: 'poppies', col: 24.6, floorRow: 52, count: 2 },
    { kind: 'signpost', col: 28.4, floorRow: 51, points: 'right' },
    { kind: 'poppies', col: 30.2, floorRow: 52, count: 3 },
    { kind: 'porch', col: 34, floorRow: 52 },
    // The open air, and the meadow far below it.
    { kind: 'arch', col: 59, tiles: 9, row: 16, rightFloor: GROUND_ROW },
    { kind: 'arch', col: 68, tiles: 9, row: 16, leftFloor: GROUND_ROW },
    { kind: 'poppies', col: 60, floorRow: 52, count: 5 },
    { kind: 'planter', col: 61.2, floorRow: 12, tiles: 1.5 },
    { kind: 'railing', col: 63.1, floorRow: 15, tiles: 8.3 },
    { kind: 'belfry', col: 72.25, floorRow: 15, tiles: 4.5, height: 143 },
  ],
}

/** Width of the level in tiles, asserted by the level's own test. */
export const LEVEL_1_4_COLS = COLS

/**
 * Where the level's sections end, in x pixels and in play order: the mill's door, the block the first lift
 * takes him onto, the gate. The storeys of the presses and the gear share one section: the way through them
 * runs left and back right over the same columns, and a bound counts from the left only, so one between them
 * would also count for a step back under the presses.
 */
export const LEVEL_1_4_SECTION_BOUNDS: readonly number[] = [
  MILL.fromCol * TILE,
  BLOCK.fromCol * TILE,
  TERRACE.fromCol * TILE,
]

/** The spot the tile view's thumbnail is framed on: the gear, the lift under it and the gate high in the wall. */
export const LEVEL_1_4_HERO = {
  x: LIFTS.last.col * TILE,
  y: SWITCH.row * TILE,
} as const

/** Catalogue metadata: the level's id, the name the tile view draws and the set it is grouped under. */
export const LEVEL_META = {
  id: '1-4',
  name: 'THE RED MILL',
  set: 'WORLD 1',
  // Twist: the Echo as a step (1-1) and in a gear (1-2), now off and beside moving pistons.
  role: 'twist',
  hero: LEVEL_1_4_HERO,
  sectionBounds: LEVEL_1_4_SECTION_BOUNDS,
  // For a sign (`i`), of which the level has none: it teaches by framed pictures of the Echo. Without this
  // line a sign put here would teach 1-1's platform.
  // The shutter hangs two rows over the view as it rests on the landing: it has to be seen before he presses C.
  // Under the landing the same columns are the hall, where the view rests as it does anywhere.
  looks: [
    { fromCol: GHOST.fromCol, showCol: MILL.toCol, rowOnly: true, belowRow: LANDING_ROW + 1 },
    { fromCol: GHOST.fromCol, showCol: MILL.toCol, showRow: GHOST.shutter.topRow, rowOnly: true, belowRow: GHOST.ledge.row },
  ],
  hint: 'leave an Echo in the gear with {echo} to hold the gate up — then ride the lift and jump through',
  // A ghost seen covering a gear presses it.
  wholeGhostPresses: true,
  artKit: ART_KIT,
} as const

/** The rows the catalogue loads. Every level module exports this name, so the loader is uniform. */
export const LEVEL_ROWS = buildRows()
export const LEVEL_1_4_ROWS = LEVEL_ROWS
