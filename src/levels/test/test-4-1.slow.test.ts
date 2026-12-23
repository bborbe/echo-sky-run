import { describe, expect, it } from 'vitest'
import { FAN_GROUND, FAR_BANK, GROUND, HALL_BANK, LEFT_LEDGE, RIGHT_LEDGE, SHAFT_FOOT, SHAFT_TOP, WINDOW_SILL } from './test-4-1.level.ts'
import { hunt, type Hunt } from './test-4-1-search.ts'

// What must not be possible in level 4-1's grey room, tried by a search over key presses with a full
// sprint. A search that finds nothing is no proof, so each shaft has its control: with an Echo in the
// wind the same search comes up.

const STEPS = 200_000
const SHAFTS: readonly (readonly [string, Omit<Hunt, 'steps'>])[] = [
  ['step 3, up to the left ledge', { from: [44, GROUND], cols: [42, 55], goal: [42, LEFT_LEDGE] }],
  ['step 3, up to the right ledge', { from: [45, LEFT_LEDGE], cols: [42, 55], goal: [48, RIGHT_LEDGE] }],
  ['step 7', { from: [124, SHAFT_FOOT], cols: [122, 145], goal: [138, SHAFT_TOP] }],
  ['step 7, into the window', { from: [139, SHAFT_FOOT - 1], cols: [122, 145], goal: [131, WINDOW_SILL] }],
]
const HALL = { from: [76, GROUND], cols: [64, 90], goal: [82, HALL_BANK] } as const
const GAP = { from: [97, FAN_GROUND], cols: [63, 110], goal: [102, FAR_BANK] } as const

describe('4-1 cannot be cheated', () => {
  it.each(SHAFTS)('%s: not by jumps, nor with Echoes as steps outside the wind, but on an Echo in it', (_, shaft) => {
    expect(hunt({ ...shaft, echoes: 0, steps: STEPS })).toBeNull()
    expect(hunt({ ...shaft, outsideWind: true, steps: STEPS })).toBeNull()
    expect(hunt({ ...shaft, steps: STEPS })).not.toBeNull()
  })

  // Two Echoes can, in both steps: one to climb back onto with a fresh charge, the second left in the far wind out of a
  // jump. A search of 20 million steps finds that way after 340 frames; with one Echo it finds none.
  it.each([['step 4', HALL], ['step 5', GAP]] as const)('%s: not without an Echo, and not without the fan on one Echo', (_, way) => {
    expect(hunt({ ...way, echoes: 0, steps: STEPS })).toBeNull()
    expect(hunt({ ...way, echoes: 1, noFan: true, steps: 2 * STEPS })).toBeNull()
  })
})
