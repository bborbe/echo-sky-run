// Test room "OLD 1-2" — the retired Gear Garden layout, loaded from `?level=test-old-1-2`.
//
// The browser checks of the latching Echo door, the shell sound, the power-down sound and the death
// recorder were written on this layout's cells. They play it here, now that 1-2 is The Millrace, which has
// no pit and no latching door. It is not a shipped level and never enters the catalogue or the map.
import { OLD_LEVEL_1_2_ROWS } from '../fixtures/old-level1-2.ts'

export const LEVEL_META = { id: 'test-old-1-2', name: 'OLD 1-2' } as const

export const LEVEL_ROWS = OLD_LEVEL_1_2_ROWS
