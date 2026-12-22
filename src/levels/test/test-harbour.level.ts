// Test room "BRASSWATER HARBOUR" — the Brasswater Harbour art kit on three playable screens, loaded
// from `?level=test-harbour`.
//
// Like the meadow's room it is a look, not a mechanic: a place to judge the kit with Pip, enemies, a
// `?` block and an Echo in front of it. The first screen is the postcard — the great airship at its
// mooring, the lighthouse seen whole through the gap in the dock, a crane with a pallet on its hook.
// The second is the cargo quay, with crates to climb and a second pallet over open water. The third
// steps up the customs quay to the goal.
//
// The dock is one tile thick wherever it is not a quay, so the water under it is really there: rows 12
// and 13 are empty, and only the painted piles stand in them.
//
// One character per tile: '.' empty, '#' solid, '=' one-way pallet, 'S' spawn, 'F' goal, '?' block,
// 'g' Gear-Goomba. Docks stand at row 11, quays at 9, the upper route at 6.
import type { ArtKit } from '../art-kit.ts'

/** The rows the test-room loader reads. */
export const LEVEL_ROWS: readonly string[] = [
  '............................................................................',
  '............................................................................',
  '............................................................................',
  '............................................................................',
  '............................................................................',
  '............................................................................',
  '...................=====................=====............................F..',
  '.............##..............?......##..........##...................#######',
  '.............##.....................##..........##................g..#######',
  '........#######..........##.......######.......####...........##############',
  '...S....#######..........##....g..######.......####..g........##############',
  '###############....#####################...############...##################',
  '............................................................................',
  '............................................................................',
]

const ART_KIT: ArtKit = {
  name: 'brasswater-harbour',
  cargo: [
    { fromCol: 13, toCol: 14, fromRow: 7, toRow: 8, finish: 'timber' },
    { fromCol: 25, toCol: 26, fromRow: 9, toRow: 10, finish: 'teal' },
    { fromCol: 36, toCol: 37, fromRow: 7, toRow: 8, finish: 'navy' },
    { fromCol: 47, toCol: 48, fromRow: 9, toRow: 10, finish: 'navy' },
    { fromCol: 49, toCol: 50, fromRow: 9, toRow: 10, finish: 'timber' },
    { fromCol: 48, toCol: 49, fromRow: 7, toRow: 8, finish: 'teal' },
  ],
  decor: [
    { kind: 'piles', col: 0, row: 11, tiles: 15 },
    { kind: 'piles', col: 19, row: 11, tiles: 21 },
    { kind: 'piles', col: 43, row: 11, tiles: 12 },
    { kind: 'piles', col: 58, row: 11, tiles: 18 },
    { kind: 'hoist', col: 19, row: 6, tiles: 5 },
    { kind: 'hoist', col: 40, row: 6, tiles: 5 },

    { kind: 'rope', col: 0.6, floorRow: 11 },
    { kind: 'bollard', col: 5.2, floorRow: 11 },
    { kind: 'rope', col: 6.2, floorRow: 11 },
    { kind: 'flags', col: 8.3, floorRow: 9, tiles: 4.4, height: 36 },
    { kind: 'bollard', col: 19.4, floorRow: 11, tiles: 3 },
    { kind: 'lamp', col: 24, floorRow: 11, height: 34 },

    { kind: 'rope', col: 27.4, floorRow: 11 },
    { kind: 'flagpole', col: 31.8, floorRow: 11, height: 58 },
    { kind: 'bollard', col: 34.6, floorRow: 9 },
    { kind: 'rope', col: 38.2, floorRow: 9 },
    { kind: 'lamp', col: 43.6, floorRow: 11, height: 34 },
    { kind: 'bollard', col: 44.8, floorRow: 11 },
    { kind: 'rope', col: 51.4, floorRow: 11 },

    { kind: 'bollard', col: 53.6, floorRow: 11 },
    { kind: 'bollard', col: 58.3, floorRow: 11, tiles: 2.4 },
    { kind: 'flags', col: 62.6, floorRow: 9, tiles: 5, height: 40 },
    { kind: 'rope', col: 67.6, floorRow: 9 },
    { kind: 'lamp', col: 69.6, floorRow: 7, height: 34 },
    { kind: 'rope', col: 70.6, floorRow: 7 },
  ],
}

/** The room's id and name, and the kit it exists to show. */
export const LEVEL_META = { id: 'test-harbour', name: 'BRASSWATER HARBOUR', artKit: ART_KIT, music: 'world-2' } as const
