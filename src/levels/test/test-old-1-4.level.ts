// Test room "OLD 1-4" — the retired Piston Works layout, loaded from `?level=test-old-1-4`.
//
// The browser checks of the decoy rehearsal, a deck over a Chaser-Bot, were written on this layout. They play
// it here, now that 1-4 is The Red Mill, which has no bot. It is not a shipped level and never enters the
// catalogue or the map.
import { OLD_LEVEL_1_4_ROWS } from '../fixtures/old-level1-4.ts'

export const LEVEL_META = { id: 'test-old-1-4', name: 'OLD 1-4' } as const

export const LEVEL_ROWS = OLD_LEVEL_1_4_ROWS
