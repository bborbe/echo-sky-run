// Level 2-4 "LAST DEPARTURE": World 2's exam. Nothing in it is new; every beat puts two old things
// together. It is the accepted room `?level=test-2-4` as a shipped level: the same map, the same cargo,
// the same look and the same rules, with its catalogue entry, its medal table, its routes, its replay
// and its tests.
//
//   1. a piston under planks and a net: the lift takes him high enough to catch the net.
//   2. an Echo as a ferry over a yard with Spike-Beetles, slow or fast. Then a pallet that waits for him and
//      lets him down to the dock.
//   3. open water, and a container that waits for him, with a Crate-Crab on its deck.
//   4. an Echo as a messenger: from the ledge it glides over the roof to the switch at its far end, while he
//      drops to the gate below and walks through.
//   5. the practice: the tender casts off as he leaves the dock, slower than a fast Echo. Under her lie
//      shallows, so a miss costs the way back and no life, and she comes home for him.
//   6. the moment: a fast Echo out to a container on a crane, which waits for him and swings him out over the
//      channel; there the ship casts off as he leaps, and a second fast Echo catches her. Open water, with a
//      flag on the pier and one on the mole beside the container, so that a miss costs that half alone. On
//      either Echo it is enough to let go and stand still: a beam over the mole and one before the quay stop
//      the Echo where he has something to drop onto.
//   7. the ride home on her deck, and the goal on the quay.
//
// Nothing here makes him wait or guess. The container goes when he stands on it, stays out as long as he
// stands there, and both ships sail only once he is past the last whole column (with his toes over the last 11 px she already leaves).
//
// One character per tile: '.' empty, '#' solid, '=' one-way plank, 'R' rope net, 'S' spawn, 'F' goal, 'C'
// checkpoint, 'i' sign, '?' block, 'c' Relic Coin, 'p' piston, 'b' Spike-Beetle, 'x' Crate-Crab, 's' Echo
// switch, 'D' gate.
import type { CargoSpec } from '../game/cargo.ts'
import { TILE } from '../physics/constants.ts'
import type { ArtKit } from './art-kit.ts'

export const COLS = 316
export const ROWS = 39

/** The rows of the floors; a floor's row is the row of its solid top. */
export const DOCK_ROW = 26
export const GOODS_ROW = 15
export const YARD_ROW = 20
export const LEDGE_ROW = 22
export const SHALLOWS_ROW = ROWS - 1

/** Beat 1: the lift's planks and the net it leads up to, on the face of the goods. */
export const LIFT = { col: 12, netFromCol: 15, netToCol: 16, netBottom: 19 } as const
/** Beat 2: the beetles' yard between the two stacks of goods, and the pallet down from the second. */
export const YARD = { fromCol: 28, toCol: 41 } as const
export const DOWN = { col: 52, cols: 4 } as const
/** Beat 3: the open water. */
export const WATER = { fromCol: 65, toCol: 84 } as const
/**
 * Beat 4: the ledge's last column, the gate under the roof, the switch over it and the wall that stops the Echo.
 * The warehouse's upper storey reaches out over ledge and well, down to `eaveRow`: five rows are free under it, just
 * what a small Pip's jump needs. It keeps a sprint jump as low, or its Echo would fly over the switch.
 */
export const GATE = { ledgeEnd: 95, eaveFrom: 91, eaveRow: 16, col: 100, switchCol: 104, switchRow: 18, wallCol: 106, wallTo: 113 } as const
/**
 * Both ships' speed. A slow Echo makes 1.25 and falls behind; one left at a run makes 2.25 and one at a sprint
 * 3, and both gain on her. With her stern seven and a half tiles off, the one left at a run is over her deck in under
 * three seconds. A faster ship or a longer gap breaks that; a slower ship or a shorter gap lets slow Echoes
 * through. `test-2-4.slow.test.ts` pins it.
 */
export const SHIP_SPEED = 1.5

/** Beat 5: the dock's last column, the tender's berth and voyage, and the pier she calls at. */
export const PRACTICE = { dockEnd: 130, sternCol: 138.5, cols: 8, tiles: 28.5, pierCol: 175, hatch: { from: 116, to: 118 } } as const
/**
 * Beat 6: the pier's end, the mole with its flag, the container moored at it and how far it swings out, the
 * ship, and the quay she makes for. A tile of water lies between mole and container: it sets off under the
 * first foot on it, faster than he walks, so nobody may walk onto it off the mole. He hops, and lands on it.
 *
 * Two beams come down out of the sky, and each stops an Echo where its rider should get off. The one over the
 * mole's left part ends the first ride: he stands still, the Echo fades, and he drops onto the mole beside its
 * flag, with room to stop on either side of the drop. The mole's right part is open sky, so a full jump from
 * there to the container is free. Without the beam a rider who only stood still flew past mole and container
 * into open sea. The one before the quay does the same for a sprinting Echo that has overtaken the ship: it
 * waits there until her deck has come under it.
 */
export const MOMENT = {
  pierEnd: 191,
  mole: { from: 210, to: 226 },
  /** The beam over the mole's left part. */
  moleBeam: 216,
  boxCol: 228,
  boxCols: 8,
  boxTiles: 20,
  sternCol: 263.5,
  shipCols: 12,
  shipTiles: 30.5,
  /** The beam before the quay. */
  quayBeam: 294,
  quayCol: 306,
} as const
/** Both beams' lowest row: two rows are free under them, enough for a big Pip on foot. */
export const BEAM_ROW = DOCK_ROW - 3

/** The three Relic Coins, by column: in the beetles' yard, on the warehouse roof and over the channel. */
export const COIN_COLS = { yard: 40, roof: GATE.wallCol - 1, channel: 202 } as const

export const CARGO_INDEX = { down: 0, crab: 1, tender: 2, box: 3, ship: 4 } as const

/** The level's moving cargo. Nothing runs on a clock of its own. */
export const CARGO: readonly CargoSpec[] = [
  { look: 'pallet', col: DOWN.col, row: GOODS_ROW, cols: DOWN.cols, rows: 1, path: { axis: 'y', tiles: DOCK_ROW - GOODS_ROW, speed: 2, holdF: 0 }, calls: { by: 'rider' } },
  { look: 'container', finish: 'teal', col: WATER.fromCol + 1, row: DOCK_ROW, cols: 7, rows: 2, path: { axis: 'x', tiles: 11, speed: 1, holdF: 0 }, calls: { by: 'rider' } },
  { look: 'ship', col: PRACTICE.sternCol, row: DOCK_ROW, cols: PRACTICE.cols, rows: 2, voyage: { tiles: PRACTICE.tiles, speed: SHIP_SPEED, markCol: PRACTICE.dockEnd + 1 } },
  { look: 'container', finish: 'timber', col: MOMENT.boxCol, row: DOCK_ROW, cols: MOMENT.boxCols, rows: 2, path: { axis: 'x', tiles: MOMENT.boxTiles, speed: 2, holdF: 0 }, calls: { by: 'rider' } },
  { look: 'ship', col: MOMENT.sternCol, row: DOCK_ROW, cols: MOMENT.shipCols, rows: 2, voyage: { tiles: MOMENT.shipTiles, speed: SHIP_SPEED, markCol: MOMENT.boxCol + MOMENT.boxTiles + MOMENT.boxCols } },
]

/** The flags, each right before a hard spot: the goods, the water, the gate, the practice, the moment. */
export const FLAG = { goods: 22, water: 62, gate: 87, practice: 121, pier: 182, mole: MOMENT.moleBeam - 2 } as const
export const FLAG_COLS: readonly number[] = [FLAG.goods, FLAG.water, FLAG.gate, FLAG.practice, FLAG.pier, FLAG.mole]

function buildRows(): readonly string[] {
  const grid = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => '.'))
  const fill = (fromCol: number, toCol: number, fromRow: number, toRow = fromRow, ch = '#'): void => {
    for (let row = fromRow; row <= toRow; row++) for (let col = fromCol; col <= toCol; col++) grid[row][col] = ch
  }
  const put = (ch: string, col: number, row: number): void => {
    grid[row][col] = ch
  }
  fill(0, 0, 0, ROWS - 1)
  fill(COLS - 1, COLS - 1, 0, ROWS - 1)

  // 1. The dock, the lift in its pit under planks, and the goods with the net on their face.
  fill(1, WATER.fromCol - 1, DOCK_ROW, ROWS - 1)
  fill(LIFT.col, LIFT.col + 1, DOCK_ROW + 1, DOCK_ROW + 2, '.')
  fill(LIFT.col, LIFT.col + 1, DOCK_ROW, DOCK_ROW, '=')
  put('p', LIFT.col, DOCK_ROW + 2)
  fill(LIFT.netToCol + 1, YARD.fromCol - 1, GOODS_ROW, DOCK_ROW - 1)
  fill(LIFT.netFromCol, LIFT.netToCol, GOODS_ROW, LIFT.netBottom, 'R')
  // 2. The beetles' yard, with planks to climb back out on the near side, and the second goods.
  fill(YARD.fromCol, YARD.toCol, YARD_ROW, DOCK_ROW - 1)
  fill(YARD.fromCol, YARD.fromCol + 1, YARD_ROW - 3, YARD_ROW - 3, '=')
  fill(YARD.toCol + 1, DOWN.col - 1, GOODS_ROW, DOCK_ROW - 1)
  // 4. The dock, the ledge, the well and the warehouse with its passage.
  fill(WATER.toCol + 1, PRACTICE.hatch.from - 1, DOCK_ROW, ROWS - 1)
  fill(GATE.ledgeEnd - 6, GATE.ledgeEnd, DOCK_ROW - 2, DOCK_ROW - 1)
  fill(GATE.ledgeEnd - 4, GATE.ledgeEnd, LEDGE_ROW, DOCK_ROW - 1)
  put('=', GATE.ledgeEnd + 1, DOCK_ROW - 2)
  fill(GATE.col, GATE.wallTo, LEDGE_ROW)
  fill(GATE.wallCol, GATE.wallTo, 0, LEDGE_ROW - 1)
  fill(GATE.eaveFrom, GATE.wallTo, 0, GATE.eaveRow)
  // 5. The dock on its piles, the shallows, and the planks that lead back up under the dock.
  fill(PRACTICE.hatch.from, PRACTICE.dockEnd, DOCK_ROW)
  fill(PRACTICE.hatch.from, PRACTICE.pierCol - 1, SHALLOWS_ROW)
  for (const row of [DOCK_ROW, DOCK_ROW + 3, DOCK_ROW + 6, DOCK_ROW + 9]) fill(PRACTICE.hatch.from, PRACTICE.hatch.to, row, row, '=')
  // 6. The pier, the mole and the quay across the channel.
  fill(PRACTICE.pierCol, PRACTICE.pierCol + 1, DOCK_ROW, ROWS - 1)
  fill(PRACTICE.pierCol, MOMENT.pierEnd, DOCK_ROW)
  fill(MOMENT.mole.from, MOMENT.mole.to, DOCK_ROW, ROWS - 1)
  fill(MOMENT.quayCol, COLS - 2, DOCK_ROW)

  fill(MOMENT.moleBeam, MOMENT.moleBeam, 0, BEAM_ROW)
  fill(MOMENT.quayBeam, MOMENT.quayBeam, 0, BEAM_ROW)

  put('S', 3, DOCK_ROW - 1)
  put('C', FLAG.goods, GOODS_ROW - 1)
  put('b', 33, YARD_ROW - 1)
  put('b', 38, YARD_ROW - 1)
  put('c', COIN_COLS.yard, YARD_ROW - 1)
  put('C', FLAG.water, DOCK_ROW - 1)
  put('x', 71, DOCK_ROW - 1)
  put('C', FLAG.gate, DOCK_ROW - 1)
  put('s', GATE.switchCol, GATE.switchRow)
  put('D', GATE.col, DOCK_ROW - 1)
  put('c', COIN_COLS.roof, LEDGE_ROW - 1)
  // Behind the gate, not before it: a big Pip bumps his head under the eave before his Echo is high enough.
  put('?', GATE.wallTo + 2, DOCK_ROW - 4)
  put('C', FLAG.practice, DOCK_ROW - 1)
  put('i', 125, DOCK_ROW - 1)
  put('C', FLAG.pier, DOCK_ROW - 1)
  put('c', COIN_COLS.channel, DOCK_ROW - 8)
  put('C', FLAG.mole, DOCK_ROW - 1)
  put('F', MOMENT.quayCol + 5, DOCK_ROW - 1)
  return grid.map((row) => row.join(''))
}

/** The rows the catalogue loads. Every level module exports this name, so the loader is uniform. */
export const LEVEL_ROWS: readonly string[] = buildRows()
export const LEVEL_2_4_ROWS = LEVEL_ROWS

/** Where the level's sections end, in x pixels: past the water, at the pier before the moment, and on the mole. */
export const LEVEL_2_4_SECTION_BOUNDS: readonly number[] = [FLAG.gate * TILE, FLAG.pier * TILE, FLAG.mole * TILE]

/** The spot the tile view's thumbnail is framed on: the container out over the channel and the last ship beside it. */
export const LEVEL_2_4_HERO = { x: (MOMENT.boxCol + MOMENT.boxTiles + 1) * TILE, y: DOCK_ROW * TILE } as const

const ART_KIT: ArtKit = {
  name: 'brasswater-harbour',
  board: 'ride',
  // The board before the practice: the tender is caught only by the flying Echo (the run key held).
  rideMarks: [{ col: 125, lane: 'fast' }],
  // Late in the day, and the harbour ends here: past its last quay there is only the sea.
  light: 'afternoon',
  horizon: { openSea: true },
  cargo: [
    { fromCol: 17, toCol: 21, fromRow: GOODS_ROW, toRow: DOCK_ROW - 1, finish: 'timber' },
    { fromCol: 22, toCol: 27, fromRow: GOODS_ROW, toRow: DOCK_ROW - 1, finish: 'teal' },
    { fromCol: 42, toCol: 46, fromRow: GOODS_ROW, toRow: DOCK_ROW - 1, finish: 'navy' },
    { fromCol: 47, toCol: 51, fromRow: GOODS_ROW, toRow: DOCK_ROW - 1, finish: 'timber' },
  ],
  // The warehouse over the gate: its upper storey over the ledge, and its wall down to the passage's roof.
  winchHouses: [
    { fromCol: GATE.eaveFrom, toCol: GATE.wallCol - 1, fromRow: 0, toRow: GATE.eaveRow, shafts: [], windows: [93, 101] },
    { fromCol: GATE.wallCol, toCol: GATE.wallTo, fromRow: 0, toRow: LEDGE_ROW, shafts: [], windows: [107, 111] },
  ],
  moles: [{ fromCol: MOMENT.mole.from, toCol: MOMENT.mole.to, fromRow: DOCK_ROW, toRow: ROWS - 1 }],
  beams: [
    { fromCol: MOMENT.moleBeam, toCol: MOMENT.moleBeam, fromRow: 0, toRow: BEAM_ROW },
    { fromCol: MOMENT.quayBeam, toCol: MOMENT.quayBeam, fromRow: 0, toRow: BEAM_ROW },
  ],
  shallows: [{ fromCol: PRACTICE.hatch.from, toCol: PRACTICE.pierCol - 1, row: SHALLOWS_ROW }],
  // Channel buoys, from the pier to the mole: they say where the way goes on while the mole is out
  // of the picture. The last two lead from the container to the ship, which he sees from its right half only.
  buoys: { cols: [195, 199, 203, 207, 258, 261], waterY: (DOCK_ROW + 1) * TILE + 21 },
  // Both ships show that they are about to leave before he leaps: the tender teaches the sign, the steamer uses it.
  departures: [
    { cargo: CARGO_INDEX.tender, build: 'launch', moor: [PRACTICE.dockEnd + 0.7, DOCK_ROW - 0.6] },
    { cargo: CARGO_INDEX.ship, build: 'steamer', moor: [262.1, DOCK_ROW + 1.6] },
  ],
  // High over the pier's flag, so that it is whole in the picture from his first step there; and again on the mole,
  // where a miss brings him back to.
  departureBoards: [
    { col: 178, floorRow: DOCK_ROW, post: 52 },
    { col: 217.3, floorRow: DOCK_ROW },
  ],
  decor: [
    { kind: 'lamp', col: 6, floorRow: DOCK_ROW, height: 34 },
    { kind: 'rope', col: 8.5, floorRow: DOCK_ROW },
    { kind: 'liftpit', col: LIFT.col, floorRow: DOCK_ROW + 3, tiles: 2, height: 2 * TILE },
    { kind: 'lamp', col: 26, floorRow: GOODS_ROW, height: 34 },
    { kind: 'rope', col: 18.5, floorRow: GOODS_ROW },
    { kind: 'bollard', col: 49, floorRow: GOODS_ROW },
    { kind: 'lamp', col: 58, floorRow: DOCK_ROW, height: 34 },
    { kind: 'rope', col: 59.5, floorRow: DOCK_ROW },
    { kind: 'bollard', col: 64, floorRow: DOCK_ROW },
    { kind: 'bollard', col: 85, floorRow: DOCK_ROW },
    { kind: 'rope', col: 97, floorRow: DOCK_ROW },
    { kind: 'lamp', col: 104, floorRow: DOCK_ROW, height: 30 },
    { kind: 'lamp', col: 111, floorRow: DOCK_ROW, height: 30 },
    { kind: 'piles', col: 119, row: DOCK_ROW, tiles: 12 },
    { kind: 'bollard', col: PRACTICE.dockEnd, floorRow: DOCK_ROW },
    { kind: 'piles', col: PRACTICE.pierCol + 2, row: DOCK_ROW, tiles: 15 },
    { kind: 'lamp', col: 180, floorRow: DOCK_ROW, height: 34 },
    { kind: 'bollard', col: 177, floorRow: DOCK_ROW },
    { kind: 'lamp', col: MOMENT.mole.from + 0.3, floorRow: DOCK_ROW, height: 46 },
    { kind: 'lamp', col: MOMENT.mole.to + 0.3, floorRow: DOCK_ROW, height: 46 },
    // The last quay: her flags, and the harbour master's hut at its end.
    { kind: 'piles', col: MOMENT.quayCol, row: DOCK_ROW, tiles: 9 },
    { kind: 'bollard', col: MOMENT.quayCol + 1, floorRow: DOCK_ROW },
    { kind: 'flagpole', col: MOMENT.quayCol + 3, floorRow: DOCK_ROW, height: 62 },
    { kind: 'wheelhouse', col: 312.3, floorRow: DOCK_ROW, tiles: 2.4, height: 40 },
  ],
}

/** Catalogue metadata: the level's id, the name the tile view draws and the set it is grouped under. */
export const LEVEL_META = {
  id: '2-4',
  name: 'LAST DEPARTURE',
  set: 'WORLD 2',
  role: 'twist',
  hero: LEVEL_2_4_HERO,
  sectionBounds: LEVEL_2_4_SECTION_BOUNDS,
  echoMomentum: true,
  echoByRunKey: true,
  wholeGhostPresses: true,
  music: 'last-departure',
  cargo: CARGO,
  artKit: ART_KIT,
} as const
