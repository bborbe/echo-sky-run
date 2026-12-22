// Test room "WINDMILL MEADOW" — the Windmill Meadows art kit on two playable screens, loaded from
// `?level=test-meadow`.
//
// It is a look, not a mechanic: the room exists so the kit can be judged where it will be used, with
// Pip, an enemy, a `?` block and an Echo in front of it. The first screen is the postcard — a fenced
// terrace, the great mill on the horizon, and the mill's broken staircase, whose missing steps are
// wider than a jump and exactly as wide as a jump off an Echo. Missing it costs nothing: the ground
// runs on below. The second screen shows a wide body of earth, a gap, and a hilltop goal.
//
// One character per tile: '.' empty, '#' solid, 'S' spawn, 'F' goal, '?' block, 'g' Gear-Goomba.
// Ground stands at row 11, terraces at 9, as the World 1 screen-composition rules ask.
import type { MeadowKit } from '../art-kit.ts'

/** The rows the test-room loader reads. */
export const LEVEL_ROWS: readonly string[] = [
  '..................................................',
  '..................................................',
  '..................................................',
  '......................###########.................',
  '.......................########...................',
  '..................................................',
  '...............................................F..',
  '..............##........................?...######',
  '............####............................######',
  '.......#########.........................#########',
  '...S...#########............g............#########',
  '####################################...###########',
  '####################################...###########',
  '####################################...###########',
]

const ART_KIT: MeadowKit = {
  name: 'windmill-meadows',
  stone: [
    // The broken staircase: its foot on the terrace, its landing in the air.
    { fromCol: 12, toCol: 15, fromRow: 7, toRow: 8 },
    { fromCol: 22, toCol: 32, fromRow: 3, toRow: 4 },
  ],
  decor: [
    { kind: 'arcade', col: 24, floorRow: 11, tiles: 6.6, height: 96 },
    { kind: 'poppies', col: 0.2, floorRow: 11, count: 4 },
    { kind: 'poppies', col: 5.4, floorRow: 11, count: 3 },
    { kind: 'buttercups', col: 5.2, floorRow: 11, count: 4 },
    { kind: 'fence', col: 8, floorRow: 9, tiles: 3.4 },
    { kind: 'pinwheel', col: 7.6, floorRow: 9, height: 24 },
    { kind: 'poppies', col: 17, floorRow: 11, count: 7 },
    { kind: 'buttercups', col: 20.5, floorRow: 11, count: 3 },
    { kind: 'poppies', col: 32.5, floorRow: 11, count: 4 },
    { kind: 'fence', col: 41.3, floorRow: 9, tiles: 2.4 },
    { kind: 'buttercups', col: 39.3, floorRow: 11, count: 2 },
    { kind: 'poppies', col: 44.4, floorRow: 7, count: 4 },
  ],
}

/** The room's id and name, and the kit it exists to show. */
export const LEVEL_META = { id: 'test-meadow', name: 'WINDMILL MEADOW', artKit: ART_KIT } as const
