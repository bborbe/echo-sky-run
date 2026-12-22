// Test room "PRISM HOLLOW B" — inside the geode: the bright, crowded candidate for World 3's look, loaded
// from `?level=test-prism-b`. The room itself is `prism-room.ts`, shared with look A.
//
// Crystal grows from the floor and the roof alike; glowcaps are the small things between.
import type { ArtKit } from '../art-kit.ts'
import { PRISM_ROOM_ROWS } from './prism-room.ts'

/** The rows the test-room loader reads. */
export const LEVEL_ROWS: readonly string[] = PRISM_ROOM_ROWS

const ART_KIT: ArtKit = {
  name: 'prism-hollow-b',
  decor: [
    { kind: 'hanging-crystals', col: 1.4, row: 1, height: 26, tint: 'rose' },
    { kind: 'hanging-crystals', col: 4.6, row: 0, height: 18, tint: 'violet' },
    { kind: 'crystals', col: 1.2, floorRow: 8, height: 30, tint: 'violet' },
    { kind: 'crystals', col: 6.4, floorRow: 8, height: 15, tint: 'rose' },
    { kind: 'crystals', col: 11.4, floorRow: 10, height: 24, tint: 'cyan' },
    { kind: 'glowcaps', col: 9.4, floorRow: 10, count: 3, height: 9 },
    { kind: 'crystals', col: 18.6, floorRow: 12, height: 34, tint: 'rose' },
    { kind: 'crystals', col: 26.8, floorRow: 12, height: 28, tint: 'violet' },

    { kind: 'hanging-crystals', col: 28.2, row: 0, height: 22, tint: 'rose' },
    { kind: 'hanging-crystals', col: 30.8, row: 1, height: 32, tint: 'violet' },
    { kind: 'hanging-crystals', col: 33.4, row: 0, height: 16, tint: 'cyan' },
    { kind: 'crystals', col: 30.6, floorRow: 10, height: 26, tint: 'rose' },
    { kind: 'sling', col: 36, row: 6, tiles: 4 },
    { kind: 'crystals', col: 42.2, floorRow: 9, height: 32, tint: 'violet' },
    { kind: 'glowcaps', col: 44.6, floorRow: 9, count: 4, height: 10 },
    { kind: 'crystals', col: 47.4, floorRow: 9, height: 20, tint: 'rose' },
    { kind: 'sling', col: 49, row: 7, tiles: 3 },

    { kind: 'hanging-crystals', col: 54.4, row: 0, height: 18, tint: 'violet' },
    { kind: 'hanging-crystals', col: 58.2, row: 1, height: 30, tint: 'rose' },
    { kind: 'chain', col: 62.4, row: 0, length: 40, lamp: 'cyan' },
    { kind: 'crystals', col: 53.8, floorRow: 11, height: 26, tint: 'rose' },
    { kind: 'crystals', col: 59.8, floorRow: 11, height: 18, tint: 'cyan' },
    { kind: 'crystals', col: 63.6, floorRow: 9, height: 30, tint: 'violet' },
    { kind: 'crystals', col: 70, floorRow: 7, height: 22, tint: 'rose' },
    { kind: 'glowcaps', col: 74.6, floorRow: 7, count: 3, height: 11 },
  ],
}

/** The room's id and name, and the kit it exists to show. */
export const LEVEL_META = { id: 'test-prism-b', name: 'PRISM HOLLOW B', artKit: ART_KIT, music: 'world-3-b' } as const
