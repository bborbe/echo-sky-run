// Test room "OLD 1-1" — the retired Meadow Ledge layout, loaded from `?level=test-old-1-1`.
//
// It is the layout the learned policy in `src/agent/model-level1-1.ts` was trained on, kept as a
// debug-only room so `?agent=1&level=test-old-1-1` and the agent tests still play the level the
// model knows. It is not a shipped level and never enters the catalogue or the map.
import { OLD_LEVEL_1_1_ROWS } from '../fixtures/old-level1-1.ts'

export const LEVEL_META = { id: 'test-old-1-1', name: 'OLD 1-1' } as const

export const LEVEL_ROWS = OLD_LEVEL_1_1_ROWS
