// Level 2-3 "HOOK AND SAIL": the way climbs from a low dock to an airship, by nets, cargo and three lures. It is
// the accepted room `?level=test-2-3` as a shipped level: the same map, the same cargo, the same look and the
// same rule for its gulls, with its catalogue entry, its medal table, its routes, its replay and its tests.
//
//   1. a low net onto a stack of goods too high for a jump: hold Up to climb.
//   2. a net up to a container that goes to and fro, and from it a second net: change between net and cargo.
//   3. a Hook-Gull hovers in the mouth of a hatch, where the net goes up through the deck overhead: lure it
//      away with a gliding Echo, to the right.
//   4. a Chaser-Bot on a wide deck, and a lift at its end: send the Echo back to the left to draw the bot off.
//   5. from net to net, in a zigzag: a short leap right, one back left and higher, and a long one right and down
//      onto the quay: let go and catch in the air. A miss lands on the ledge, which leads to the first net. No Echo.
//   6. the moment: from the quay he rides a slow Echo out over the sea, the gull ahead locks on to it, and he
//      leaps off into the ship's rigging while the gull plunges through the ghost; then the long climb.
//   7. the airship's deck, with the goal.
//
// The gull guards its place here and in no other shipped level (`gullGuards`): touching it hovering hurts and
// throws Pip down, and it cannot be stomped. In beat 3 the guarded way is one column wide with the gull in it, so
// there is no side of the gull to pass on. Both gulls hover seven rows over the floor he jumps from, so that he
// sees them.
//
// One character per tile: '.' empty, '#' solid, '=' one-way plank, 'R' rope net, 'S' spawn, 'F' goal, 'C' checkpoint, 'f' checkpoint that
// a way underneath does not claim, 'H' hint
// stone, '?' block, 'c' Relic Coin, 'r' Chaser-Bot, 'k' Hook-Gull, 'Y' Hook-Gull in front of a net (a net cell
// too), 'n' Nimbus.
import type { CargoSpec } from '../game/cargo.ts'
import { TILE } from '../physics/constants.ts'
import type { ArtKit } from './art-kit.ts'

export const COLS = 174
export const ROWS = 76

/** The rows of the floors, from the lowest up. A floor's row is the row of its solid top. */
export const DOCK_ROW = 72
export const STACK_ROW = DOCK_ROW - 7
export const GULL_DOCK_ROW = 61
export const BOT_DECK_ROW = 50
export const NET_DECK_ROW = 39
export const QUAY_ROW = 33
export const SHIP_ROW = 12

/** Beat 3: the hatch, its net and the gull in its mouth, under a deck that reaches down to them. */
export const HATCH = { netFromCol: 55, netToCol: 56, col: 60, stripRow: GULL_DOCK_ROW - 6, gullRow: GULL_DOCK_ROW - 7, fromCol: 50, toCol: 80 } as const
/** Beat 4: the bot, the lift at the deck's end and the net over it. */
export const BOT = { col: 80, liftCol: 86, netCol: 90 } as const
/**
 * Beat 5: three leaps, no two alike. From the first net right to the second, a short level one; from the second
 * back LEFT and up to the third; and from high up on the third a long one to the right, down onto the quay. The
 * ledge under them all leads back to the first net, the only one that reaches down to it.
 */
export const HOP = {
  nets: [
    { col: 104, top: 38, bottom: 42 },
    { col: 108, top: 33, bottom: 36 },
    { col: 105, top: 23, bottom: 31 },
  ],
  ledgeRow: 43,
  quayFromCol: 116,
} as const
/** Beat 6: the quay's end, the gull over the water and the ship's rigging, sixteen tiles of sea away. */
export const MOMENT = { quayEnd: 133, gullCol: 146, gullRow: QUAY_ROW - 7, rigging: { from: 150, to: 156, bottom: QUAY_ROW + 2 } } as const
export const SHIP = { fromCol: 157, goalCol: 169 } as const

export const CARGO_INDEX = { container: 0, lift: 1 } as const

/** The level's moving cargo, both on their own clock. */
export const CARGO: readonly CargoSpec[] = [
  { look: 'container', finish: 'teal', col: 25, row: STACK_ROW, cols: 4, rows: 2, path: { axis: 'x', tiles: 8, speed: 1, holdF: 60 } },
  { look: 'pallet', col: BOT.liftCol, row: BOT_DECK_ROW, cols: 4, rows: 1, path: { axis: 'y', tiles: -6, speed: 2, holdF: 30 } },
]

/** The flags, each right before a hard spot: the riding container, the hatch, the bot, the zigzag, the moment. */
export const FLAG = { container: 16, hatch: 45, bot: 63, nets: 94, moment: 123 } as const
export const FLAG_COLS: readonly number[] = [FLAG.container, FLAG.hatch, FLAG.bot, FLAG.nets, FLAG.moment]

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

  // 1. The dock and the first stack.
  fill(1, 37, DOCK_ROW, ROWS - 1)
  fill(12, 19, STACK_ROW, DOCK_ROW - 1)
  // 3. The gull's dock, the deck over it down to the hatch's mouth, and the wall that closes the space under it.
  fill(38, HATCH.toCol, GULL_DOCK_ROW, ROWS - 1)
  fill(HATCH.fromCol, HATCH.toCol, BOT_DECK_ROW, HATCH.gullRow - 1)
  fill(HATCH.toCol, HATCH.toCol, BOT_DECK_ROW, GULL_DOCK_ROW - 1)
  // A notch in the deck's underside left of the hatch: big Pip is taller than the row under the deck, and only with
  // his head in it are his feet above the strip, so that Up alone draws him into the hatch as well.
  fill(HATCH.col - 1, HATCH.col - 1, HATCH.gullRow - 1, HATCH.gullRow - 1, '.')
  // 4. The deck runs on to the lift, and under the net.
  fill(HATCH.toCol + 1, BOT.netCol, BOT_DECK_ROW, ROWS - 1)
  // 5. The goods the lift leads up to, and the ledge under the nets.
  fill(BOT.netCol + 1, HOP.nets[0].col - 1, NET_DECK_ROW, ROWS - 1)
  fill(HOP.nets[0].col, HOP.quayFromCol - 1, HOP.ledgeRow)
  // 6. The quay, and the ship.
  fill(HOP.quayFromCol, MOMENT.quayEnd - 1, QUAY_ROW, ROWS - 1)
  // The quay ends in a plank over the water: the gull's dive passes under it, and ends in the sea and on no wall.
  put('=', MOMENT.quayEnd, QUAY_ROW)
  fill(SHIP.fromCol, COLS - 2, SHIP_ROW, SHIP_ROW + 2)

  // The nets.
  fill(11, 11, STACK_ROW, DOCK_ROW - 1, 'R')
  fill(24, 24, STACK_ROW, DOCK_ROW - 1, 'R')
  fill(37, 37, GULL_DOCK_ROW, STACK_ROW + 2, 'R')
  // The net hangs left of the hatch, with a strip that leads across to it: whoever climbs is three tiles clear of
  // the gull's place, which its dive does not reach before it is below him. The strip hangs a row under the deck, and
  // only the hatch's own net goes on up from there: so whoever holds Up with a corner of him under the hatch is
  // drawn into it. With the strip against the deck he had to be under it to four pixels.
  fill(HATCH.netFromCol, HATCH.netToCol, HATCH.stripRow, GULL_DOCK_ROW - 1, 'R')
  fill(HATCH.netToCol + 1, HATCH.col, HATCH.stripRow, HATCH.stripRow, 'R')
  fill(HATCH.col, HATCH.col, BOT_DECK_ROW, HATCH.gullRow - 1, 'R')
  fill(BOT.netCol, BOT.netCol, NET_DECK_ROW, NET_DECK_ROW + 4, 'R')
  for (const net of HOP.nets) fill(net.col, net.col, net.top, net.bottom, 'R')
  fill(MOMENT.rigging.from, MOMENT.rigging.to, SHIP_ROW, MOMENT.rigging.bottom, 'R')

  put('S', 3, DOCK_ROW - 1)
  put('H', 8, DOCK_ROW - 1)
  put('C', FLAG.container, STACK_ROW - 1)
  put('c', 31, STACK_ROW - 4)
  put('?', 41, GULL_DOCK_ROW - 4)
  put('C', FLAG.hatch, GULL_DOCK_ROW - 1)
  put('Y', HATCH.col, HATCH.gullRow)
  // The gull's dock runs on under this one: it claims on the deck only, or he would come back past the gull.
  put('f', FLAG.bot, BOT_DECK_ROW - 1)
  put('r', BOT.col, BOT_DECK_ROW - 1)
  put('C', FLAG.nets, NET_DECK_ROW - 1)
  put('c', 53, BOT_DECK_ROW - 1)
  put('C', FLAG.moment, QUAY_ROW - 1)
  put('k', MOMENT.gullCol, MOMENT.gullRow)
  put('c', 148, 19)
  put('n', 162, SHIP_ROW - 1)
  put('F', SHIP.goalCol, SHIP_ROW - 1)
  return grid.map((row) => row.join(''))
}

/** The rows the catalogue loads. Every level module exports this name, so the loader is uniform. */
export const LEVEL_ROWS: readonly string[] = buildRows()
export const LEVEL_2_3_ROWS = LEVEL_ROWS

/** Where the level's sections end, in x pixels: at the flags past the hatch and past the lift, and at the last one. */
export const LEVEL_2_3_SECTION_BOUNDS: readonly number[] = [FLAG.bot * TILE, FLAG.nets * TILE, FLAG.moment * TILE]

/** The spot the tile view's thumbnail is framed on: the gull's nest over the sea, and the sails beside it. */
export const LEVEL_2_3_HERO = { x: (MOMENT.gullCol + 3) * TILE, y: MOMENT.gullRow * TILE } as const

const ART_KIT: ArtKit = {
  name: 'brasswater-harbour',
  cargo: [
    { fromCol: 12, toCol: 15, fromRow: STACK_ROW, toRow: DOCK_ROW - 1, finish: 'timber' },
    { fromCol: 16, toCol: 19, fromRow: STACK_ROW, toRow: DOCK_ROW - 1, finish: 'teal' },
    { fromCol: HATCH.toCol, toCol: HATCH.toCol, fromRow: BOT_DECK_ROW + 2, toRow: GULL_DOCK_ROW - 1, finish: 'navy' },
    // The goods the lift goes up beside: two courses of them, down to the bot's deck.
    { fromCol: BOT.netCol + 1, toCol: 94, fromRow: NET_DECK_ROW, toRow: 43, finish: 'teal' },
    { fromCol: 95, toCol: 99, fromRow: NET_DECK_ROW, toRow: 43, finish: 'timber' },
    { fromCol: 100, toCol: HOP.nets[0].col - 1, fromRow: NET_DECK_ROW, toRow: 43, finish: 'navy' },
    { fromCol: BOT.netCol + 1, toCol: 96, fromRow: 44, toRow: BOT_DECK_ROW - 1, finish: 'timber' },
    { fromCol: 97, toCol: HOP.nets[0].col - 1, fromRow: 44, toRow: BOT_DECK_ROW - 1, finish: 'teal' },
  ],
  hulls: [{ fromCol: SHIP.fromCol, toCol: COLS - 2, fromRow: SHIP_ROW, toRow: SHIP_ROW + 2 }],
  // The airship that carries the rigging: her gas bag over the deck, her keel under it, and the spars and ropes
  // that hold her sails. The boom over the water carries the pennants and the gull's nest, and shows from the quay.
  aloft: [
    { kind: 'envelope', nose: [144.5, -1.5], middleCol: 166, keelRow: 7 },
    { kind: 'stay', from: [SHIP.fromCol + 0.5, SHIP_ROW], to: [155, 6.05] },
    { kind: 'stay', from: [SHIP.fromCol + 0.5, SHIP_ROW], to: [159, 6.2] },
    { kind: 'stay', from: [160.5, SHIP_ROW], to: [159, 6.2] },
    { kind: 'stay', from: [160.5, SHIP_ROW], to: [162.5, 6.8] },
    { kind: 'stay', from: [163.5, SHIP_ROW], to: [162.5, 6.8] },
    { kind: 'stay', from: [168.5, SHIP_ROW], to: [170, 6.8] },
    { kind: 'stay', from: [172, SHIP_ROW], to: [170, 6.8] },
    { kind: 'keel', fromCol: SHIP.fromCol, row: SHIP_ROW + 3, height: 34, engineCol: 164.5 },
    { kind: 'stay', from: [158.6, SHIP_ROW + 5], to: [158.6, 17.6] },
    { kind: 'stay', from: [162.2, SHIP_ROW + 5], to: [162.2, 17.6] },
    { kind: 'spar', from: [157.8, 17.6], to: [163, 17.6] },
    { kind: 'stay', from: [144.3, 8.3], to: [148, 3] },
    { kind: 'stay', from: [150, 11.7], to: [150.5, 4.5] },
    { kind: 'spar', from: [144, 8.2], to: [150.3, 11.8] },
    { kind: 'stay', from: [144.2, 8.3], to: [142.8, MOMENT.gullRow + 0.4] },
    { kind: 'spar', from: [142.6, MOMENT.gullRow + 0.4], to: [150.2, MOMENT.gullRow + 1] },
    { kind: 'stay', from: [130.6, QUAY_ROW - 0.6], to: [142.6, MOMENT.gullRow + 0.6], sag: 14 },
    { kind: 'nest', at: [MOMENT.gullCol + 0.5, MOMENT.gullRow + 0.75] },
    // What the strip at the hatch hangs from: short ropes under the deck.
    { kind: 'stay', from: [HATCH.netFromCol + 0.5, HATCH.gullRow], to: [HATCH.netFromCol + 0.5, HATCH.stripRow] },
    { kind: 'stay', from: [HATCH.netToCol + 0.5, HATCH.gullRow], to: [HATCH.netToCol + 0.5, HATCH.stripRow] },
    { kind: 'stay', from: [HATCH.col - 1.5, HATCH.gullRow], to: [HATCH.col - 1.5, HATCH.stripRow] },
    { kind: 'nest', at: [HATCH.col + 1.8, HATCH.gullRow + 0.8], under: HATCH.gullRow - 1 },
  ],
  sails: [
    { head: [[144.4, 8.6], [149.9, 11.8]], foot: [[147.7, MOMENT.gullRow + 0.4], [149.9, MOMENT.gullRow + 0.7]], belly: 9, cloth: 'cream' },
    { head: [[MOMENT.rigging.from + 0.3, SHIP_ROW + 0.3], [MOMENT.rigging.to + 0.7, SHIP_ROW + 0.3]], foot: [[MOMENT.rigging.from - 0.2, 25.6], [MOMENT.rigging.to + 0.4, 26]], belly: 14, cloth: 'blue' },
    { head: [[158.2, 17.7], [162.6, 17.7]], foot: [[157.8, 26], [163, 25.4]], belly: 16, cloth: 'cream' },
  ],
  // Between the flag and the first gull: it goes for a ghost that flies, and lets one that stands alone.
  lureBoards: [{ col: 46.25, floorRow: GULL_DOCK_ROW }],
  gullSea: { fromCol: MOMENT.quayEnd, toCol: MOMENT.rigging.from, waterY: (QUAY_ROW - 2) * 16 },
  decor: [
    { kind: 'piles', col: 1, row: DOCK_ROW, tiles: 37 },
    { kind: 'lamp', col: 5, floorRow: DOCK_ROW, height: 34 },
    { kind: 'rope', col: 9, floorRow: DOCK_ROW },
    { kind: 'bollard', col: 21, floorRow: DOCK_ROW },
    // What each net hangs from that is not lashed to a deck.
    { kind: 'davit', col: 22.9, floorRow: DOCK_ROW, height: 134, reach: 26, netRow: STACK_ROW },
    { kind: 'sheerlegs', col: HATCH.col, floorRow: BOT_DECK_ROW, height: 46 },
    { kind: 'davit', col: 102.9, floorRow: NET_DECK_ROW, height: 38, reach: 26, netRow: HOP.nets[0].top },
    {
      kind: 'crane', col: 98.5, floorRow: NET_DECK_ROW, height: 200, jib: [113, 17.5],
      falls: [[HOP.nets[1].col, HOP.nets[1].top], [HOP.nets[2].col, HOP.nets[2].top]],
    },
    // The ledge stands on piles, with a lamp: ground to land on.
    { kind: 'piles', col: HOP.nets[0].col, row: HOP.ledgeRow, tiles: HOP.quayFromCol - HOP.nets[0].col },
    { kind: 'lamp', col: 113, floorRow: HOP.ledgeRow, height: 34 },
    { kind: 'rope', col: 43, floorRow: GULL_DOCK_ROW },
    { kind: 'lamp', col: 66, floorRow: GULL_DOCK_ROW, height: 34 },
    { kind: 'bollard', col: 77, floorRow: GULL_DOCK_ROW },
    { kind: 'rope', col: 82, floorRow: BOT_DECK_ROW },
    { kind: 'rope', col: 110, floorRow: HOP.ledgeRow },
    // The ship shows before the ride: a line of pennants run out from her rigging, in the open air.
    { kind: 'flags', col: 143, floorRow: QUAY_ROW - 6, tiles: MOMENT.rigging.from - 143, height: 4 },
    { kind: 'rope', col: 126, floorRow: QUAY_ROW },
    { kind: 'bollard', col: 130, floorRow: QUAY_ROW },
    // On the ship.
    { kind: 'lamp', col: SHIP.fromCol, floorRow: SHIP_ROW, height: 30 },
    { kind: 'flags', col: 161, floorRow: SHIP_ROW, tiles: 3, height: 40 },
    { kind: 'wheelhouse', col: 164, floorRow: SHIP_ROW, tiles: 4, height: 44 },
    { kind: 'flagpole', col: 170, floorRow: SHIP_ROW, height: 58 },
  ],
}

/** Catalogue metadata: the level's id, the name the tile view draws and the set it is grouped under. */
export const LEVEL_META = {
  id: '2-3',
  name: 'HOOK AND SAIL',
  set: 'WORLD 2',
  role: 'develop',
  hero: LEVEL_2_3_HERO,
  sectionBounds: LEVEL_2_3_SECTION_BOUNDS,
  /** The hint stone's line, at the first net. */
  hint: 'HOLD {up} TO CLIMB,  {left} OR {right} AND JUMP TO LEAP OFF',
  echoMomentum: true,
  echoByRunKey: true,
  gullGuards: true,
  music: 'world-2',
  cargo: CARGO,
  artKit: ART_KIT,
} as const
