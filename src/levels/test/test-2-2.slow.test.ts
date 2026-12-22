import { describe, expect, it } from 'vitest'
import { sprintsThrough } from './test-2-2-player.ts'

// Every sprinting launch at the moment of `test-2-2`: each frame around the lift, each press of the Echo that
// leaves one, every other frame to leave it on, whether it moves or stands at the stack. The fast tier samples
// the same space.

const range = (from: number, to: number, step = 1): number[] => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step)

describe.each(['lift', 'dock'] as const)('an Echo left at a full sprint, run up on the %s', (from) => {
  it('never crosses, on any frame around the lift', () => {
    const { through, tried } = sprintsThrough({ from, launches: range(0, 69), presses: range(1, 52), every: 2 })
    expect(tried).toBeGreaterThan(1500)
    expect(through).toEqual([])
  })

  it('never crosses in the rest of the round', () => {
    const { through, tried } = sprintsThrough({ from, launches: range(70, 279, 3), presses: range(1, 52, 3), every: 4 })
    expect(tried).toBeGreaterThan(400)
    expect(through).toEqual([])
  })
})
