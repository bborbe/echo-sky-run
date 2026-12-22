// Test room "RIGGING DECK" — the rope-net rigging's own room in the Brasswater Harbour look, loaded
// from `?level=test-rigging`.
//
// Three lessons in a line: a low net up onto a low deck (press up to grab, climb, step off at the
// top), a tall net up to the airship deck, then a jump from that deck onto a second net across the
// water gap (hold up in the air to grab it) and up onto the final deck where the goal stands. Falling
// into the water is a pit death, so a missed jump costs the short retry from the spawn.
//
// One character per tile: '.' empty, '#' solid, 'R' rope-net rigging, 'S' spawn, 'F' goal. Docks
// stand at row 19, the low deck at row 16, the airship deck at row 10, the final deck at row 9. The nine
// rows over that one are open sky, so that the view shows them above Pip when he stands there.
import type { ArtKit } from '../art-kit.ts'

/** The rows the test-room loader reads. */
export const LEVEL_ROWS: readonly string[] = [
  '................................................',
  '................................................',
  '................................................',
  '................................................',
  '................................................',
  '................................................',
  '................................................',
  '................................................',
  '................................................',
  '..........................R#################F###',
  '.............R######......R.....................',
  '.............R............R.....................',
  '.............R............R.....................',
  '.............R............R.....................',
  '.............R............R.....................',
  '.............R............R.....................',
  '......R####..R............R.....................',
  '......R......R............R.....................',
  '..S...R......R............R.....................',
  '#######################........#################',
  '................................................',
  '................................................',
]

const ART_KIT: ArtKit = {
  name: 'brasswater-harbour',
  decor: [
    { kind: 'piles', col: 0, row: 19, tiles: 23 },
    { kind: 'piles', col: 31, row: 19, tiles: 17 },

    { kind: 'rope', col: 3.4, floorRow: 19 },
    { kind: 'bollard', col: 5.2, floorRow: 19 },
    { kind: 'lamp', col: 11.4, floorRow: 19, height: 34 },
    { kind: 'flagpole', col: 17, floorRow: 10, height: 26 },
    { kind: 'rope', col: 30, floorRow: 9 },
    { kind: 'lamp', col: 34, floorRow: 9, height: 34 },
    { kind: 'flagpole', col: 38, floorRow: 9, height: 28 },
    { kind: 'flags', col: 40, floorRow: 9, tiles: 4, height: 30 },
  ],
}

/** The room's id and name, and the kit it exists to show. */
export const LEVEL_META = { id: 'test-rigging', name: 'RIGGING DECK', artKit: ART_KIT, music: 'world-2' } as const
