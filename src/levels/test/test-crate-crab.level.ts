// Test room "CRATE-CRAB QUAY" — the Crate-Crab's own room in the Brasswater Harbour look, loaded
// from `?level=test-crate-crab`.
//
// A crab patrols the timber quay on the right, beside a teal cargo stack across a two-tile gap. The
// gap is the lesson: a rider on an Echo parked at quay height is inside the crab's reach when it
// winds up, and the way out is to leave the Echo for the stack — the snap comes after a long, visible
// wind-up, and it only reaches the platform the rider was on.
//
// One character per tile: '.' empty, '#' solid, '=' one-way pallet, 'S' spawn, 'F' goal, 'x'
// Crate-Crab. Docks stand at row 11, the quay and the stack at row 9.
import type { ArtKit } from '../art-kit.ts'

/** The rows the test-room loader reads. */
export const LEVEL_ROWS: readonly string[] = [
  '............................................',
  '............................................',
  '............................................',
  '............................................',
  '............................................',
  '............................................',
  '..............................=====.........',
  '............................................',
  '..............................x.............',
  '...................#####..#########.........',
  '...S...............#####..#########.....F...',
  '############################################',
  '............................................',
  '............................................',
]

const ART_KIT: ArtKit = {
  name: 'brasswater-harbour',
  cargo: [
    { fromCol: 19, toCol: 23, fromRow: 9, toRow: 11, finish: 'teal' },
    { fromCol: 26, toCol: 34, fromRow: 9, toRow: 11, finish: 'timber' },
  ],
  decor: [
    { kind: 'piles', col: 0, row: 11, tiles: 19 },
    { kind: 'piles', col: 23, row: 11, tiles: 3 },
    { kind: 'piles', col: 35, row: 11, tiles: 9 },

    { kind: 'rope', col: 1.4, floorRow: 11 },
    { kind: 'bollard', col: 5.2, floorRow: 11 },
    { kind: 'rope', col: 7.2, floorRow: 11 },
    { kind: 'flags', col: 9.4, floorRow: 11, tiles: 4, height: 36 },
    { kind: 'lamp', col: 14.2, floorRow: 11, height: 34 },
    { kind: 'hoist', col: 30, row: 6, tiles: 5 },
    { kind: 'rope', col: 36.4, floorRow: 11 },
    { kind: 'flags', col: 38.2, floorRow: 11, tiles: 3.4, height: 36 },
    { kind: 'lamp', col: 42.2, floorRow: 11, height: 34 },
  ],
}

/** The room's id and name, and the kit it exists to show. */
export const LEVEL_META = { id: 'test-crate-crab', name: 'CRATE-CRAB QUAY', artKit: ART_KIT, music: 'world-2' } as const
