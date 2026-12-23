// Test room "TEMPEST ROOF" — the Tempest Works kit outside, for 4-2 and 4-4: the works' wet roofs by night, on three
// small screens. Loaded from `?level=test-tempest-roof`. The halls of the same kit are `?level=test-4-1`.
//
// It is a look, not a level: a place to judge Pip, the ghost, the air, a coin, a Steam-Turtle and a Gust-Wing in front
// of the open night. Every gap is a plain jump, and nothing needs the Echo but the first coin.
//
// One character per tile: '.' empty, '#' solid, 'S' spawn, 'F' goal, 'C' checkpoint, 'i' sign, 'c' Relic Coin,
// 't' Steam-Turtle, 'w' Gust-Wing, '^' updraft, 'E' fan that starts to the right.
import type { TempestKit } from '../art-kit.ts'

/** The rows the test-room loader reads. */
export const LEVEL_ROWS: readonly string[] = [
  '..............................................................................',
  '..............................................................................',
  '..............................................................................',
  '..............................................................................',
  '..............................................................................',
  '..............................................................................',
  '..............................................................................',
  '..............................................................................',
  '..............................................................................',
  '..............................................................................',
  '........................................................w.....................',
  '...........^^^................................................................',
  '...........^^^............................................................F...',
  '...........^^^....c...............................EEEEEEEEEEEE...#############',
  '...........^^^.#####..............................EEEEEEEEEEEE...#############',
  '...........^^^.#####.............................#############...#############',
  '...........^^^.............C.#.........t....#....#############...#############',
  '...........^^^...........#####################...#############...#############',
  '...S...i...^^^...........#####################...#############...#############',
  '######################...#####################...#############...#############',
  '######################...#####################...#############...#############',
  '######################...#####################...#############...#############',
  '######################...#####################...#############...#############',
]

const ART_KIT: TempestKit = {
  name: 'tempest-works',
  setting: 'roof',
  horizon: { sink: 0.06 },
  panes: [
    ...[1.6, 5, 16.4, 19].map((col) => ({ col, row: 21, tiles: 1.6, height: 3 })),
    ...[27, 30.4, 33.8, 37.2, 40.6, 43].map((col) => ({ col, row: 19.2, tiles: 1.6, height: 3 })),
    ...[50.6, 53.6, 56.6, 59.2].map((col) => ({ col, row: 17.2, tiles: 1.6, height: 3 })),
    ...[71, 74].map((col) => ({ col, row: 15.4, tiles: 1.6, height: 3 })),
  ],
  wheels: [{ col: 67.4, row: 18.1, reach: 26 }],
  signals: [{ col: 65.96, row: 14.5 }],
  decor: [
    { kind: 'pipe', points: [[0, 17.4], [1.8, 17.4], [1.8, 19]] },
    { kind: 'lamp', col: 9.8, floorRow: 19, height: 26 },
    { kind: 'gauge', col: 20.6, floorRow: 19, height: 24 },
    { kind: 'lamp', col: 15.6, floorRow: 14, height: 22 },
    { kind: 'collector', col: 33.4, floorRow: 17, height: 104 },
    { kind: 'lamp', col: 42.4, floorRow: 17, height: 26 },
    { kind: 'pipe', points: [[35.4, 17], [35.4, 14.6], [38.4, 14.6], [38.4, 17]], leaks: [37] },
    { kind: 'gauge', col: 49.8, floorRow: 15, height: 24 },
    { kind: 'lamp', col: 59.6, floorRow: 15, height: 26 },
    { kind: 'lamp', col: 65.8, floorRow: 13, height: 26 },
    { kind: 'collector', col: 70.4, floorRow: 13, height: 116 },
    { kind: 'gauge', col: 76.4, floorRow: 13, height: 24 },
  ],
}

export const LEVEL_META = { id: 'test-tempest-roof', name: 'TEMPEST ROOF', artKit: ART_KIT } as const
