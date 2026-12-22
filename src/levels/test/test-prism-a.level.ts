// Test room "PRISM HOLLOW A" — the drowned hall: the dark, sparse candidate for World 3's look, loaded
// from `?level=test-prism-a`. The room itself is `prism-room.ts`, shared with look B.
//
// Few lights, far apart, and each one matters: a family of glowcaps or a lamp on a chain marks every
// place the ground changes height.
import type { ArtKit } from '../art-kit.ts'
import { PRISM_ROOM_ROWS } from './prism-room.ts'

/** The rows the test-room loader reads. */
export const LEVEL_ROWS: readonly string[] = PRISM_ROOM_ROWS

const ART_KIT: ArtKit = {
  name: 'prism-hollow-a',
  decor: [
    { kind: 'chain', col: 4.4, row: 0, length: 26, lamp: 'cyan' },
    { kind: 'glowcaps', col: 1.4, floorRow: 8, count: 4, height: 22 },
    { kind: 'glowcaps', col: 11.4, floorRow: 10, count: 3, height: 15 },
    { kind: 'crystals', col: 18.6, floorRow: 12, height: 24, tint: 'cyan' },
    { kind: 'glowcaps', col: 27, floorRow: 12, count: 5, height: 26 },

    { kind: 'chain', col: 27.6, row: 0, length: 44 },
    { kind: 'chain', col: 30.6, row: 1, length: 30, lamp: 'rose' },
    { kind: 'chain', col: 33.8, row: 0, length: 22 },
    { kind: 'glowcaps', col: 30.2, floorRow: 10, count: 3, height: 16 },
    { kind: 'sling', col: 36, row: 6, tiles: 4 },
    { kind: 'glowcaps', col: 42.4, floorRow: 9, count: 4, height: 20 },
    { kind: 'crystals', col: 47.4, floorRow: 9, height: 16, tint: 'rose' },
    { kind: 'sling', col: 49, row: 7, tiles: 3 },

    { kind: 'chain', col: 54.4, row: 0, length: 36 },
    { kind: 'chain', col: 58.2, row: 1, length: 34, lamp: 'cyan' },
    { kind: 'glowcaps', col: 53.6, floorRow: 11, count: 3, height: 14 },
    { kind: 'glowcaps', col: 63.4, floorRow: 9, count: 5, height: 24 },
    { kind: 'crystals', col: 70, floorRow: 7, height: 18, tint: 'cyan' },
    { kind: 'glowcaps', col: 74.8, floorRow: 7, count: 2, height: 16 },
  ],
}

/** The room's id and name, and the kit it exists to show. */
export const LEVEL_META = { id: 'test-prism-a', name: 'PRISM HOLLOW A', artKit: ART_KIT, music: 'world-3-a' } as const
