// Level 4-1's room in the second of two looks for World 4, "Night Shift": the tiled hall inside the works, at night,
// with the storm in its tall windows. Loaded from `?level=test-4-1-night`. The map is `test-4-1`'s own; only the
// picture differs.
//
// Temporary: the operator chooses between this and `test-4-1-storm`. The other one then goes, with its kit.
import type { HallWindow, TempestKit } from '../art-kit.ts'
import { LIGHT, PANES, SIGNALS, WHEELS } from './test-4-1-machines.ts'
import { FAN_GROUND, FAR_BANK, GROUND, LEVEL_ROWS as ROWS, RIGHT_LEDGE, SHAFT_FOOT, SHAFT_TOP } from './test-4-1.level.ts'

/** Tall arched windows: their left edges, and the row, width and height they share. */
const arches = (cols: readonly number[], row: number, tiles: number, height: number): readonly HallWindow[] =>
  cols.map((col) => ({ col, row, tiles, height, arch: true }))

const ART_KIT: TempestKit = {
  name: 'tempest-night',
  horizon: { sink: 0.1 },
  halls: [
    {
      fromCol: 1, toCol: 150, fromRow: 0, toRow: 39,
      pit: { fromCol: 98, toCol: 103, fromRow: FAN_GROUND - 2, toRow: 39 },
      posts: [10.6, 20.6, 30.6, 48.4, 55.8, 63.6, 74.9, 111, 118.4],
      windows: [
        // The first hall, two rows of them: one from the floor, one from the slab and the tower's height.
        ...arches([2.6, 12.6, 22.6, 32.6], 27.4, 6, 7.4),
        ...arches([2.6, 12.6, 22.6, 32.6], 12.6, 6, 11.4),
        // The tower, and the steps down behind it.
        ...arches([43], 18.6, 4, 8.6),
        ...arches([43], 5, 4, 10.6),
        ...arches([49.6], 5.6, 5, 11.6),
        ...arches([57], 9.6, 5.4, 12.4),
        // The fan's hall: as tall as a church.
        ...arches([68, 76.1], 17.6, 5.6, 15.4),
        ...arches([83], 8.6, 5, 11.6),
        // Over the pit, and high above its roof.
        ...arches([96.6], 20.8, 6, 9.8),
        ...arches([91.8, 98.2], 3.6, 5.4, 11.4),
        ...arches([105, 112.6, 119.6], 3.6, 4.8, 11.2),
        // The last shaft: a window with the coin, one over the other beside the ride, and at the top a wall of glass.
        { col: 130.8, row: 17, tiles: 2.4, height: 2.6 },
        { col: 138.4, row: 17, tiles: 2.4, height: 2.6 },
        { col: 131.3, row: 10.3, tiles: 2.4, height: 2.7 },
        { col: 134.6, row: 12.9, tiles: 2.8, height: 2.6 },
        { col: 134.6, row: 9.6, tiles: 2.8, height: 2.6 },
        { col: 134.4, row: 0.4, tiles: 16, height: 8.6 },
      ],
    },
  ],
  panes: PANES,
  wheels: WHEELS,
  signals: SIGNALS,
  light: LIGHT,
  decor: [
    { kind: 'pipe', points: [[1, 25.6], [41, 25.6]], leaks: [21.4, 34] },
    { kind: 'walllamp', col: 10.6, row: 29.4 },
    { kind: 'walllamp', col: 20.6, row: 29.4 },
    { kind: 'walllamp', col: 30.6, row: 29.4 },
    { kind: 'gauge', col: 25.6, floorRow: GROUND, height: 22 },
    { kind: 'walllamp', col: 48.4, row: 15.6 },
    { kind: 'gauge', col: 56.4, floorRow: RIGHT_LEDGE + 4, height: 22 },
    { kind: 'walllamp', col: 63.6, row: 24.6 },
    { kind: 'pipe', points: [[67, 15.6], [81.9, 15.6]], leaks: [70] },
    { kind: 'walllamp', col: 74.9, row: 25 },
    { kind: 'gauge', col: 73, floorRow: GROUND, height: 26 },
    { kind: 'gauge', col: 93.6, floorRow: FAN_GROUND, height: 26 },
    { kind: 'walllamp', col: 95.4, row: 27.6 },
    { kind: 'walllamp', col: 118.4, row: 9.6 },
    { kind: 'gauge', col: 113.6, floorRow: FAR_BANK, height: 24 },
    { kind: 'gauge', col: 122.7, floorRow: SHAFT_FOOT, height: 24 },
    { kind: 'gauge', col: 149.4, floorRow: SHAFT_TOP, height: 26 },
  ],
}

export const LEVEL_ROWS = ROWS
export const LEVEL_META = { id: 'test-4-1-night', name: 'UPDRAFT: NIGHT SHIFT', artKit: ART_KIT } as const
