// Test room "OLD 1-3" — the retired Windmill Rise layout, loaded from `?level=test-old-1-3`.
//
// The browser check that rides a windmill hands off was written on this layout. It plays it here, now that 1-3
// is Rooftop Ruse, which has no windmill. It is not a shipped level and never enters the catalogue or the map.
import { OLD_LEVEL_1_3_ROWS } from '../fixtures/old-level1-3.ts'

export const LEVEL_META = { id: 'test-old-1-3', name: 'OLD 1-3' } as const

export const LEVEL_ROWS = OLD_LEVEL_1_3_ROWS
