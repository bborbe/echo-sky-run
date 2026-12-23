// Level 4-1's room in the first of two looks for World 4, "Storm Break": the works outside, by day, as the storm
// breaks up. Loaded from `?level=test-4-1-storm`. The map is `test-4-1`'s own; only the picture differs.
//
// Temporary: the operator chooses between this and `test-4-1-night`. The other one then goes, with its kit.
import type { TempestKit } from '../art-kit.ts'
import { LIGHT, PANES, SIGNALS, WHEELS } from './test-4-1-machines.ts'
import { FAN_GROUND, FAR_BANK, GROUND, LEVEL_ROWS as ROWS, RIGHT_LEDGE, SHAFT_FOOT, SHAFT_TOP } from './test-4-1.level.ts'

const ART_KIT: TempestKit = {
  name: 'tempest-storm',
  horizon: { sink: 0.12 },
  halls: [
    // The towers' open iron frames: the first tower, the hall, the shelter over the pit, and the last shaft.
    { fromCol: 42, toCol: 54, fromRow: 6, toRow: GROUND - 1, posts: [42.3, 48, 54.6] },
    { fromCol: 67, toCol: 81, fromRow: 16, toRow: GROUND - 1, posts: [67.3, 72, 77, 81.7] },
    { fromCol: 91, toCol: 103, fromRow: 20, toRow: 33, posts: [97.6, 103.7] },
    {
      fromCol: 130, toCol: 141, fromRow: SHAFT_TOP - 1, toRow: SHAFT_FOOT - 1, posts: [134.2, 137.8],
      windows: [{ col: 131.3, row: SHAFT_TOP + 0.3, tiles: 2.4, height: 2.7 }, { col: 134.7, row: SHAFT_TOP, tiles: 2.6, height: 2.5 }, { col: 134.7, row: SHAFT_TOP + 3.2, tiles: 2.6, height: 2.5 }],
    },
  ],
  panes: PANES,
  wheels: WHEELS,
  signals: SIGNALS,
  light: LIGHT,
  decor: [
    { kind: 'pipe', points: [[1, 32.6], [3.6, 32.6], [3.6, GROUND]] },
    { kind: 'lamp', col: 21, floorRow: GROUND, height: 24 },
    { kind: 'gauge', col: 25.6, floorRow: GROUND, height: 22 },
    { kind: 'pipe', points: [[31.4, GROUND], [31.4, 31.4], [36, 31.4], [36, GROUND]], leaks: [34] },
    { kind: 'lamp', col: 50.6, floorRow: RIGHT_LEDGE, height: 26 },
    { kind: 'gauge', col: 56.4, floorRow: RIGHT_LEDGE + 4, height: 22 },
    { kind: 'lamp', col: 62.4, floorRow: RIGHT_LEDGE + 12, height: 22 },
    { kind: 'pipe', points: [[67, 32.4], [71, 32.4], [71, GROUND]], leaks: [69] },
    { kind: 'gauge', col: 73, floorRow: GROUND, height: 26 },
    { kind: 'gauge', col: 93.6, floorRow: FAN_GROUND, height: 26 },
    { kind: 'lamp', col: 96, floorRow: FAN_GROUND, height: 20 },
    { kind: 'lamp', col: 105.4, floorRow: FAR_BANK, height: 26 },
    { kind: 'gauge', col: 113, floorRow: FAR_BANK, height: 24 },
    { kind: 'pipe', points: [[112, 10.6], [125.9, 10.6]], leaks: [118.4] },
    { kind: 'gauge', col: 122.7, floorRow: SHAFT_FOOT, height: 24 },
    { kind: 'lamp', col: 140.8, floorRow: SHAFT_TOP, height: 26 },
    { kind: 'gauge', col: 149.4, floorRow: SHAFT_TOP, height: 26 },
  ],
}

export const LEVEL_ROWS = ROWS
export const LEVEL_META = { id: 'test-4-1-storm', name: 'UPDRAFT: STORM BREAK', artKit: ART_KIT } as const
