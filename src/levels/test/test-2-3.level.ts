// Test room "HOOK AND SAIL" — the layout of level 2-3, plain, before any art is made for it. Loaded from
// `?level=test-2-3`.
//
// The way runs left to right and climbs from a low dock to an airship:
//
//   1. a low net onto a stack of goods too high for a jump.
//   2. a net up to a container that goes to and fro, and from it a second net. The dock below catches him.
//   3. a Hook-Gull hovers in the mouth of a hatch, where the net goes up through the deck overhead. A
//      gliding Echo lures it away, to the right.
//   4. a Chaser-Bot on a wide deck, and a lift at its end. An Echo sent back to the left draws the bot off.
//   5. open water: he rides a slow Echo, the gull locks on to it, and he leaves it for the net.
//   6. the moment: from the quay he sends an Echo over the water, the gull at the foot of the rigging
//      plunges through it into the sea, and he climbs the ship's rigging into the open sky. A ledge under
//      the gap catches a short grab.
//   7. the airship's deck, with the goal.
//
// The gull guards its place in this room (`gullGuards`): touching it hovering hurts and throws Pip down, and
// it cannot be stomped. Each guarded way is one column wide with the gull in it, so there is no side of the
// gull to pass on.
//
// One character per tile: '.' empty, '#' solid, 'R' rope net, 'S' spawn, 'F' goal, 'C' checkpoint, 'i' sign,
// '?' block, 'c' Relic Coin, 'r' Chaser-Bot, 'k' Hook-Gull, 'Y' Hook-Gull in front of a net (a net cell too), 'n' Nimbus.
import type { CargoSpec } from '../../game/cargo.ts'
import type { ArtKit } from '../art-kit.ts'

export const COLS = 174
export const ROWS = 76

/** The rows of the floors, from the lowest up. A floor's row is the row of its solid top. */
export const DOCK_ROW = 72
export const STACK_ROW = DOCK_ROW - 7
export const GULL_DOCK_ROW = 61
export const BOT_DECK_ROW = 50
export const RIDE_DECK_ROW = 39
export const QUAY_ROW = 33
export const LEDGE_ROW = 36
export const LOW_LEDGE_ROW = 41
export const BOOM_ROW = 22
export const SHIP_ROW = 10

/** Beat 3: the hatch, its net and the gull in its mouth. */
export const HATCH = { netFromCol: 58, col: 60, gullRow: GULL_DOCK_ROW - 9, fromCol: 50, toCol: 80 } as const
/** Beat 4: the bot, the lift at the deck's end and the net over it. */
export const BOT = { col: 80, liftCol: 86, netCol: 90 } as const
/** Beat 5: the take-off, the gull over the water and the far net. */
export const RIDE = { edgeCol: 103, gullCol: 113, gullRow: 30, netCol: 116 } as const
/** Beat 6: the quay's end, the net's foot with the gull in its hatch, and the wide rigging above the boom. */
export const MOMENT = { quayEnd: 133, netFromCol: 135, netCol: 137, gullRow: BOOM_ROW + 2, footRow: 38, rigging: { from: 133, to: 140 } } as const
export const SHIP = { fromCol: 141, goalCol: 167 } as const

export const CARGO_INDEX = { container: 0, lift: 1 } as const

/** The room's moving cargo, both on their own clock. */
export const CARGO: readonly CargoSpec[] = [
  { look: 'container', finish: 'teal', col: 25, row: STACK_ROW, cols: 4, rows: 2, path: { axis: 'x', tiles: 8, speed: 1, holdF: 60 } },
  { look: 'pallet', col: BOT.liftCol, row: BOT_DECK_ROW, cols: 4, rows: 1, path: { axis: 'y', tiles: -6, speed: 1, holdF: 60 } },
]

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
  // 3. The gull's dock, the deck over it and the wall that closes the space under it.
  fill(38, HATCH.toCol, GULL_DOCK_ROW, ROWS - 1)
  fill(HATCH.fromCol, HATCH.toCol, BOT_DECK_ROW, BOT_DECK_ROW + 1)
  fill(HATCH.toCol, HATCH.toCol, BOT_DECK_ROW, GULL_DOCK_ROW - 1)
  // 4. The deck runs on to the lift, and under the net.
  fill(HATCH.toCol + 1, BOT.netCol, BOT_DECK_ROW, ROWS - 1)
  // 5. The goods the lift leads up to, and the quay over the water.
  fill(BOT.netCol + 1, RIDE.edgeCol, RIDE_DECK_ROW, ROWS - 1)
  fill(RIDE.netCol + 1, MOMENT.quayEnd, QUAY_ROW, ROWS - 1)
  // 6. The catch ledge, the boom the rigging rises over, and the ship.
  fill(MOMENT.quayEnd + 1, MOMENT.netFromCol - 1, LEDGE_ROW)
  // Under the net's foot, deeper than the gull's dive goes: it catches a missed grab, and whoever walks into
  // the hatch from the boom.
  fill(MOMENT.netFromCol, MOMENT.netCol + 1, LOW_LEDGE_ROW)
  fill(128, MOMENT.rigging.to, BOOM_ROW, BOOM_ROW + 1)
  fill(SHIP.fromCol, COLS - 2, SHIP_ROW, SHIP_ROW + 2)

  // The nets.
  fill(11, 11, STACK_ROW, DOCK_ROW - 1, 'R')
  fill(24, 24, STACK_ROW, DOCK_ROW - 1, 'R')
  fill(37, 37, GULL_DOCK_ROW, STACK_ROW + 2, 'R')
  fill(HATCH.netFromCol, HATCH.col - 1, HATCH.gullRow, GULL_DOCK_ROW - 1, 'R')
  fill(HATCH.col, HATCH.col, BOT_DECK_ROW, HATCH.gullRow - 1, 'R')
  fill(BOT.netCol, BOT.netCol, RIDE_DECK_ROW, RIDE_DECK_ROW + 4, 'R')
  fill(RIDE.netCol, RIDE.netCol, QUAY_ROW, RIDE_DECK_ROW - 1, 'R')
  fill(MOMENT.netFromCol, MOMENT.netCol - 1, MOMENT.gullRow, MOMENT.footRow, 'R')
  fill(MOMENT.netCol, MOMENT.netCol, BOOM_ROW, MOMENT.gullRow - 1, 'R')
  fill(MOMENT.rigging.from, MOMENT.rigging.to, SHIP_ROW, BOOM_ROW - 1, 'R')

  put('S', 3, DOCK_ROW - 1)
  put('i', 7, DOCK_ROW - 1)
  put('C', 16, STACK_ROW - 1)
  put('c', 31, STACK_ROW - 4)
  put('?', 41, GULL_DOCK_ROW - 4)
  put('C', 45, GULL_DOCK_ROW - 1)
  put('Y', HATCH.col, HATCH.gullRow)
  put('C', 63, BOT_DECK_ROW - 1)
  put('r', BOT.col, BOT_DECK_ROW - 1)
  put('C', 94, RIDE_DECK_ROW - 1)
  put('c', 53, BOT_DECK_ROW - 1)
  put('k', RIDE.gullCol, RIDE.gullRow)
  put('C', 123, QUAY_ROW - 1)
  put('Y', MOMENT.netCol, MOMENT.gullRow)
  put('c', 130, 13)
  put('n', 156, SHIP_ROW - 1)
  put('F', SHIP.goalCol, SHIP_ROW - 1)
  return grid.map((row) => row.join(''))
}

/** The rows the test-room loader reads. */
export const LEVEL_ROWS = buildRows()

const ART_KIT: ArtKit = {
  name: 'brasswater-harbour',
  cargo: [
    { fromCol: 12, toCol: 15, fromRow: STACK_ROW, toRow: DOCK_ROW - 1, finish: 'timber' },
    { fromCol: 16, toCol: 19, fromRow: STACK_ROW, toRow: DOCK_ROW - 1, finish: 'teal' },
    { fromCol: HATCH.toCol, toCol: HATCH.toCol, fromRow: BOT_DECK_ROW + 2, toRow: GULL_DOCK_ROW - 1, finish: 'navy' },
  ],
  hulls: [{ fromCol: SHIP.fromCol, toCol: COLS - 2, fromRow: SHIP_ROW, toRow: SHIP_ROW + 2 }],
  decor: [
    { kind: 'piles', col: 1, row: DOCK_ROW, tiles: 37 },
    { kind: 'lamp', col: 5, floorRow: DOCK_ROW, height: 34 },
    { kind: 'rope', col: 9, floorRow: DOCK_ROW },
    { kind: 'bollard', col: 21, floorRow: DOCK_ROW },
    { kind: 'rope', col: 48, floorRow: GULL_DOCK_ROW },
    { kind: 'lamp', col: 66, floorRow: GULL_DOCK_ROW, height: 34 },
    { kind: 'bollard', col: 77, floorRow: GULL_DOCK_ROW },
    { kind: 'rope', col: 82, floorRow: BOT_DECK_ROW },
    { kind: 'lamp', col: 101, floorRow: RIDE_DECK_ROW, height: 30 },
    { kind: 'flagpole', col: 119, floorRow: QUAY_ROW, height: 30 },
    { kind: 'rope', col: 126, floorRow: QUAY_ROW },
    // On the ship: her mast and flags.
    { kind: 'lamp', col: SHIP.fromCol, floorRow: SHIP_ROW, height: 30 },
    { kind: 'mast', col: 149, floorRow: SHIP_ROW, height: 130 },
    { kind: 'flags', col: 150, floorRow: SHIP_ROW, tiles: 5, height: 40 },
    { kind: 'wheelhouse', col: 159, floorRow: SHIP_ROW, tiles: 4, height: 44 },
    { kind: 'flagpole', col: 170, floorRow: SHIP_ROW, height: 58 },
  ],
}

/** The room's id and name, World 2's Echo and music, its cargo and the harbour look. */
export const LEVEL_META = {
  id: 'test-2-3',
  name: 'HOOK AND SAIL',
  echoMomentum: true,
  echoByRunKey: true,
  gullGuards: true,
  music: 'world-2',
  cargo: CARGO,
  artKit: ART_KIT,
} as const
