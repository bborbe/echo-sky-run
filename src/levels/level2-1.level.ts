// Level 2-1 "RUNNING THE PIER": along the harbour, left to right, on an Echo that moves.
//
// What the player sees: a long pier over open water, and a board on it with two riders. They start
// together. One Echo was left with the Echo key alone and drifts; the other with the run key held too, and
// it flies.
// What he learns there: from the bollard behind the board a slow Echo ends over the pier, a fast one goes on
// to the quay. The dry dock under him is empty, so a miss costs a few seconds and the way back up the planks.
// Then the same ride over the first open water, thirteen tiles, with the flag right at the launch: here a jump
// off the Echo far too early costs a life, and nowhere else in the level does a ride.
// Between the rides: a Gust-Wing between two posts beside a coin on the warehouse stack, and behind it a gate whose
// switch hangs too far from it for him to be at both. From a plank he leaves a slow Echo that rolls over the switch while he drops down and
// runs to the gate. A fast one is past the switch before he is there; a miss costs the stairs. Then a flag and the
// beetle yard, where a Spike-Beetle is first seen under planks, then jumped over alone, then told from a
// Gear-Goomba. The crates between the pens are two tiles wide, room to stand and look, and the pens seven and
// eight, room to land beside a beetle that is far off. The yard's flag is the one that makes Pip Super, so the
// mushrooms stand where that helps no more: one on the dock before the stack, and one before the moment, for a
// Pip the yard has hit.
// The moment: he sprints off the pier and leaves his Echo with the run key held. It carries him past a
// row of buoys, each one note higher than the last, to the ship's gangway: six planks that reach out over the
// water to meet him. A sprinting Echo is there early; one left at a run is there 1.3 to 2.2 seconds before it
// fades, so he need not wait for its last moment (operator, 2026-12: "you have to jump in the last second").
// What he fails: a slow Echo, or a jump off too early, ends in the shallows, which nobody sees from the pier.
// He wades back to the planks and tries again.
//
// Why the shallows are no quick way round: the ship's deck and the quay stand eleven tiles over the ground
// before them, and two jumps with an Echo rise less than that. Two Echoes, the second left from the first, do
// get him up: slower than the ride, and only after he has missed it.
//
// One character per tile: '.' empty, '#' solid, '=' one-way, 'S' spawn, 'F' goal, 'C' checkpoint, 'i' sign,
// '?' block, 'c' Relic Coin, 's' Echo switch, 'D' gate, 'g' Gear-Goomba, 'b' Spike-Beetle, 'w' Gust-Wing.
import { TILE } from '../physics/constants.ts'
import type { ArtKit } from './art-kit.ts'

// The top eleven rows are open sky, for the picture: it stops at the map's top row and shows nine rows over
// Pip's feet. So nine are free over every place he can stand, also over an Echo left at the top of a sprint jump
// off the warehouse stack or the crate on the quay. The two posts and the outer walls go up through all of them:
// a wall in the top row goes on above the map, and nobody gets over it.
const ROWS: readonly string[] = [
  '#...................................................................................................................#.......#................................#...........................................................................................#',
  '#...................................................................................................................#.......#................................#...........................................................................................#',
  '#...................................................................................................................#.......#................................#...........................................................................................#',
  '#...................................................................................................................#.......#................................#...........................................................................................#',
  '#...................................................................................................................#.......#................................#...........................................................................................#',
  '#...................................................................................................................#.......#................................#...........................................................................................#',
  '#...................................................................................................................#.......#................................#...........................................................................................#',
  '#...................................................................................................................#.......#................................#...........................................................................................#',
  '#...................................................................................................................#.......#................................#...........................................................................................#',
  '#...................................................................................................................#.......#................................#...........................................................................................#',
  '#...................................................................................................................#.......#..........................s.....#...........................................................................................#',
  '#...................................................................................................................#.......#................................#...........................................................................................#',
  '#...................................................................................................................#..c.w..#................................#...........................................................................................#',
  '#...................................................................................................................#.......#................................#..................c........................................................................#',
  '#......................................................................................................................................==....................#...........................................................................................#',
  '#............................................................#...............................................................................................#........................................................................................F..#',
  '#...................................................##########.....................................................############..............................#...........................................................................======###########',
  '#...................................................##...................................................?.........############......===...###################..................................?..............................................###########',
  '#...................................................##.............................................................############................................................................................................................###########',
  '#...................................................##........###..............................................###################.===.........................................................................................................###########',
  '#.S......i..........................................##........###..#..g.#C.....................................###################.........D....................C........##.....b.##..b..g..#C.................................................###########',
  '######################################..............##........#########################.............#############################################################=======######################################.................................###########',
  '#....................................#..............##..........................................................................................................#....b..#....................................#.................................###########',
  '#....................................#..............##..........................................................................................................#########....................................#.................................###########',
  '#....................................#===...........##.......................................................................................................................................................#===..............................###########',
  '#....................................#..............##.......................................................................................................................................................#.................................###########',
  '#....................................#.........c....##.......................................................................................................................................................#.................................###########',
  '#....................................#################.......................................................................................................................................................#############################################',
]

/** The row the docks lie on, and the one the quay and the ship's deck do, five over it. */
export const DOCK_ROW = 21
export const HIGH_ROW = 16
/** The lowest ground: the dry dock's floor and the shallows. */
export const GROUND_ROW = 27

/**
 * The three rides. He leaves `edgeCol`, the last column of his bank, and has to come down on `landCol` or
 * beyond it, on `landRow`. `gap` is the open tiles between.
 */
export interface Crossing {
  readonly edgeCol: number
  readonly landCol: number
  readonly landRow: number
  readonly gap: number
}
export const DRY_DOCK: Crossing = { edgeCol: 37, landCol: 52, landRow: HIGH_ROW, gap: 14 }
export const FIRST_WATER: Crossing = { edgeCol: 86, landCol: 100, landRow: DOCK_ROW, gap: 13 }
export const MOMENT: Crossing = { edgeCol: 205, landCol: 233, landRow: HIGH_ROW, gap: 27 }
/** The ship's side. From `MOMENT.landCol` to it her gangway reaches out, planks he can also jump up through. */
export const SHIP_COL = 239
/** The bollard both speeds are tried from. */
export const BOLLARD_COL = 14
/** The bell buoys of the moment, by column. A fast rider passes one about every 27 frames. */
export const BUOY_COLS: readonly number[] = [209, 214, 219, 224, 229, 234]
/** The flags, each right before a hard spot: the first water, the beetle yard and the moment. */
export const FLAG = { water: 73, yard: 160, moment: 189 } as const
export const FLAG_COLS: readonly number[] = [FLAG.water, FLAG.yard, FLAG.moment]
/**
 * The rolling switch, between the warehouse stack and the yard's flag: stairs up to the casting plank, a slab with the
 * way in before it, the gear high over the slab, the gate under the slab's near end, where he meets it before he climbs,
 * and the wall at the far end that sends him down there.
 */
export const ROLL = { fromCol: 131, plank: { fromCol: 135, toCol: 136, row: 14 }, mouthCol: 137, slab: { fromCol: 139, toCol: 157, row: 17 }, gear: { col: 151, row: 10 }, spot: { col: 139.5, row: 10.5 }, gateCol: 139, wallCol: 157, toCol: 159 } as const
/**
 * On the slab the view rises until the flag behind the wall is out of it: up there he should want the gate and not the
 * flag. Under the slab the view stays as it is. A piece of its own: without it the level only shows that flag again.
 */
export const SLAB_LOOKS = [
  { fromCol: 142, showCol: ROLL.wallCol + 1, rowOnly: true, belowRow: ROLL.slab.row + 1 },
  { fromCol: 142, showCol: ROLL.wallCol + 1, rowOnly: true, showRow: ROLL.slab.row - 13, bottomMargin: TILE },
] as const
/** The beetle yard: the planks over the first beetle, and the two pens after them. */
export const YARD = { planks: { fromCol: 161, toCol: 167 }, alone: { fromCol: 171, toCol: 177 }, pair: { fromCol: 180, toCol: 187 } } as const
/** The Gust-Wing's two posts. */
export const POST_COLS: readonly number[] = [116, 124]

/** Where the water meets the piles and carries the buoys, in px from the level's top. */
const WATER_Y = 373
const drop = (row: number): number => WATER_Y - (row + 1) * TILE

const ART_KIT: ArtKit = {
  name: 'brasswater-harbour',
  board: 'ride',
  basins: [{ fromCol: 38, toCol: 51, rimRow: 22, floorRow: GROUND_ROW }],
  shallows: [{ fromCol: 206, toCol: SHIP_COL - 1, row: GROUND_ROW }],
  hulls: [{ fromCol: SHIP_COL, toCol: 249, fromRow: HIGH_ROW, toRow: GROUND_ROW }],
  buoys: { cols: BUOY_COLS, waterY: WATER_Y },
  // From the switch through the air over the slab, down beside its near end and to the gate, and where the slow Echo belongs.
  chains: [{ door: { col: ROLL.gateCol, row: DOCK_ROW - 1 }, points: [[ROLL.gear.col + 0.5, ROLL.gear.row + 1], [ROLL.gear.col + 0.5, ROLL.slab.row - 2], [ROLL.gateCol - 0.4, ROLL.slab.row - 2], [ROLL.gateCol - 0.4, ROLL.slab.row + 1.4], [ROLL.gateCol + 0.2, ROLL.slab.row + 1.4]] }],
  echoSpots: [ROLL.spot],
  cargo: [
    // The quay's edge, and the goods below it that pen the Gear-Goomba.
    { fromCol: 61, toCol: 61, fromRow: 15, toRow: 15, finish: 'timber' },
    { fromCol: 62, toCol: 64, fromRow: 19, toRow: 20, finish: 'teal' },
    { fromCol: 67, toCol: 67, fromRow: 20, toRow: 20, finish: 'timber' },
    { fromCol: 72, toCol: 72, fromRow: 20, toRow: 20, finish: 'timber' },
    // The warehouse stack.
    { fromCol: 111, toCol: 114, fromRow: 19, toRow: 20, finish: 'timber' },
    { fromCol: 115, toCol: 118, fromRow: 19, toRow: 20, finish: 'navy' },
    { fromCol: 119, toCol: 122, fromRow: 19, toRow: 20, finish: 'teal' },
    { fromCol: 123, toCol: 126, fromRow: 19, toRow: 20, finish: 'timber' },
    { fromCol: 127, toCol: 129, fromRow: 19, toRow: 20, finish: 'navy' },
    { fromCol: 115, toCol: 118, fromRow: 16, toRow: 18, finish: 'teal' },
    { fromCol: 119, toCol: 122, fromRow: 16, toRow: 18, finish: 'timber' },
    { fromCol: 123, toCol: 126, fromRow: 16, toRow: 18, finish: 'navy' },
    { fromCol: 116, toCol: 116, fromRow: 11, toRow: 13, finish: 'timber' },
    { fromCol: 124, toCol: 124, fromRow: 11, toRow: 13, finish: 'timber' },
    // The posts go on out of the picture, crate on crate.
    ...POST_COLS.flatMap((col) => [
      { fromCol: col, toCol: col, fromRow: 0, toRow: 1, finish: 'navy' } as const,
      { fromCol: col, toCol: col, fromRow: 2, toRow: 4, finish: 'timber' } as const,
      { fromCol: col, toCol: col, fromRow: 5, toRow: 7, finish: 'teal' } as const,
      { fromCol: col, toCol: col, fromRow: 8, toRow: 10, finish: 'navy' } as const,
    ]),
    // The stack at the ship's stern, where the level ends.
    { fromCol: 249, toCol: 249, fromRow: 11, toRow: 15, finish: 'teal' },
    { fromCol: 249, toCol: 249, fromRow: 6, toRow: 10, finish: 'timber' },
    { fromCol: 249, toCol: 249, fromRow: 0, toRow: 5, finish: 'navy' },
    // The pens of the beetle yard.
    { fromCol: 169, toCol: 170, fromRow: 20, toRow: 20, finish: 'timber' },
    { fromCol: 178, toCol: 179, fromRow: 20, toRow: 20, finish: 'timber' },
    { fromCol: 188, toCol: 188, fromRow: 20, toRow: 20, finish: 'timber' },
  ],
  decor: [
    // The long pier.
    { kind: 'piles', col: 1, row: DOCK_ROW, tiles: 36 },
    { kind: 'lamp', col: 4.4, floorRow: DOCK_ROW, height: 34 },
    { kind: 'bollard', col: BOLLARD_COL, floorRow: DOCK_ROW },
    { kind: 'rope', col: 16, floorRow: DOCK_ROW },
    { kind: 'flags', col: 19, floorRow: DOCK_ROW, tiles: 7, height: 42 },
    { kind: 'rope', col: 29, floorRow: DOCK_ROW },
    { kind: 'lamp', col: 33, floorRow: DOCK_ROW, height: 34 },
    { kind: 'bollard', col: 36, floorRow: DOCK_ROW },
    // The quay, and the dock below it.
    { kind: 'piles', col: 54, row: HIGH_ROW, tiles: 8, drop: drop(HIGH_ROW) },
    { kind: 'lamp', col: 53, floorRow: HIGH_ROW, height: 34 },
    { kind: 'rope', col: 56, floorRow: HIGH_ROW },
    { kind: 'bollard', col: 58.4, floorRow: HIGH_ROW },
    { kind: 'piles', col: 62, row: DOCK_ROW, tiles: 25 },
    { kind: 'rope', col: 65.4, floorRow: DOCK_ROW },
    { kind: 'lamp', col: 76, floorRow: DOCK_ROW, height: 34 },
    { kind: 'bollard', col: 79, floorRow: DOCK_ROW, tiles: 3 },
    { kind: 'flagpole', col: 84.4, floorRow: DOCK_ROW, height: 58 },
    { kind: 'bollard', col: 86, floorRow: DOCK_ROW },
    // The cargo dock.
    { kind: 'piles', col: 100, row: DOCK_ROW, tiles: 31 },
    { kind: 'bollard', col: 100.4, floorRow: DOCK_ROW },
    { kind: 'lamp', col: 103, floorRow: DOCK_ROW, height: 34 },
    { kind: 'rope', col: 105, floorRow: DOCK_ROW },
    { kind: 'flags', col: 106.6, floorRow: DOCK_ROW, tiles: 4, height: 38 },
    { kind: 'rope', col: 127.6, floorRow: 19 },
    // The beetle yard.
    { kind: 'piles', col: 169, row: DOCK_ROW, tiles: 36 },
    { kind: 'lamp', col: 168.2, floorRow: DOCK_ROW, height: 34 },
    { kind: 'rope', col: 175, floorRow: DOCK_ROW },
    // The run-up, and her line of flags out to the launch.
    { kind: 'flags', col: 194.4, floorRow: DOCK_ROW, tiles: 6, height: 42 },
    { kind: 'flagpole', col: 203, floorRow: DOCK_ROW, height: 58 },
    { kind: 'bollard', col: 205, floorRow: DOCK_ROW },
    // Aboard.
    { kind: 'bollard', col: 240, floorRow: HIGH_ROW },
    { kind: 'mast', col: 242.4, floorRow: HIGH_ROW, height: 72 },
    { kind: 'wheelhouse', col: 247.2, floorRow: HIGH_ROW, tiles: 1.7, height: 26 },
  ],
}

/** Where the level's sections end, in x pixels: on the quay, over the first water, and at the last flag. */
export const LEVEL_2_1_SECTION_BOUNDS: readonly number[] = [
  DRY_DOCK.landCol * TILE,
  FIRST_WATER.landCol * TILE,
  FLAG.moment * TILE,
]

/** The spot the tile view's thumbnail is framed on: the last buoys, and the ship's side beyond them. */
export const LEVEL_2_1_HERO = { x: 235 * TILE, y: 19.5 * TILE } as const

/** Catalogue metadata: the level's id, the name the tile view draws and the set it is grouped under. */
export const LEVEL_META = {
  id: '2-1',
  name: 'RUNNING THE PIER',
  set: 'WORLD 2',
  // The world's first level: it introduces the Echo that moves, and nothing else but one enemy.
  role: 'intro',
  hero: LEVEL_2_1_HERO,
  sectionBounds: LEVEL_2_1_SECTION_BOUNDS,
  hint: 'your Echo moves now — hold the run key as you leave it with C, and it keeps your speed',
  echoMomentum: true,
  echoByRunKey: true,
  // From the stairs of the rolling switch on he sees all of the switch, on a narrow screen too, and a tile more as soon as
  // he runs up: with that tile already at the plank's back edge the view would leave him behind. The view also goes down,
  // and stays down in his jump, so that the gate's foot and the floor before it are in the same picture as the switch.
  looks: [
    ...SLAB_LOOKS,
    // The later one first: the game takes the first that covers him.
    { fromCol: ROLL.plank.fromCol + 1, showCol: ROLL.gear.col + 2, showRow: ROLL.gear.row - 2, showRowDown: true, inAir: true },
    { fromCol: ROLL.plank.fromCol - 1, showCol: ROLL.gear.col + 1, showRow: ROLL.gear.row - 2, showRowDown: true, inAir: true },
  ],
  music: 'world-2',
  artKit: ART_KIT,
} as const

/** The rows the catalogue loads. Every level module exports this name, so the loader is uniform. */
export const LEVEL_ROWS = ROWS
export const LEVEL_2_1_ROWS = LEVEL_ROWS
