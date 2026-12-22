import { describe, expect, it } from 'vitest'
import type { CargoSpec, HungCargo } from '../../game/cargo.ts'
import { stepSim } from '../../game/sim.ts'
import { TILE } from '../../physics/constants.ts'
import { CARGO, CARGO_INDEX, CLOCK } from './test-2-2.level.ts'
import {
  IDLE, PRACTICE, SLOW_RIDE, THE_MOMENT, jumpOffTime, launch, onRaisedLift, pressesThrough, sprintsThrough,
} from './test-2-2-player.ts'

// The heavy sweeps of `test-2-2`: every sprinting launch and every Echo press, every jump off the Echo,
// the whole slow Echo window, and the boundaries of the stack's `afterF`. The fast tier samples them.

const range = (from: number, to: number, step = 1): number[] => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step)

const withAfter = (afterF: number): CargoSpec[] =>
  CARGO.map((c, i) =>
    i === CARGO_INDEX.stack ? { ...(c as HungCargo), calls: { by: 'leaving' as const, cargo: CARGO_INDEX.lift, afterF } } : c,
  )

describe.each(['lift', 'dock'] as const)('an Echo left at a full sprint, run up on the %s', (from) => {
  it('never crosses, on any press of the Echo, waiting on the stopped Echo included', () => {
    const { through, tried } = sprintsThrough({ from, waits: [0], presses: range(1, 52), every: 2 })
    expect(tried).toBeGreaterThan(50)
    expect(through).toEqual([])
  })
})

describe('the moment’s calls, swept', () => {
  it.each([false, true])('lets a slow Echo through on exactly 13..28 frames after the jump (Super: %s)', (tall) => {
    const through = pressesThrough({ run: false, hopAt: SLOW_RIDE.hopAt }, { tall }, 0, 60)
    expect(through).toEqual(range(13, 28))
  })

  it('opens the stack at 45 and not at 40 for a full hop, and misses a late Echo at 46', () => {
    const hopOpens = (afterF: number): boolean => {
      const cargo = withAfter(afterF)
      const sim = onRaisedLift(CARGO_INDEX.lift, { cargo })
      const stack = sim.cargo.cargo[CARGO_INDEX.stack]
      let moved = false
      for (let t = 0; t < 300; t++) {
        stepSim(sim, { ...IDLE, jump: t < 20, jumpPressed: t === 0 })
        if (stack.y !== 14 * TILE) moved = true
      }
      return moved
    }
    expect(hopOpens(40)).toBe(true)
    expect(hopOpens(CLOCK.stackAfterF)).toBe(false)
    expect(launch(0, { ...SLOW_RIDE, echoAt: 28 }, { cargo: withAfter(46) })).toBeNull()
    expect(launch(0, { ...SLOW_RIDE, echoAt: 28 }, { cargo: withAfter(CLOCK.stackAfterF) })).not.toBeNull()
  })

  it('gives every jump off the Echo that lands time to land, and opens at least 75 frames before the Echo is gone', () => {
    const starts = [
      ...[-2, 8, 19].map((after) => Math.max(0, after)).flatMap((after) =>
        [0, 32].flatMap((short) => [16, 19, 22, 25, 28].map((echoAt) => ({ after, short, echoAt, runUp: 0 }))),
      ),
      ...[22, 25, 28].map((echoAt) => ({ after: 8, short: 0, echoAt, runUp: 0 })),
      { after: 18, short: 0, echoAt: 19, runUp: 16 },
    ]
    let landed = 0
    for (const [name, crossing, runs] of [['practice', PRACTICE, [false, true]], ['moment', THE_MOMENT, [false]]] as const) {
      for (const start of starts) {
        for (const run of runs) {
          for (const tall of [false, true]) {
            const { frames, beforeEnd, holes } = jumpOffTime(crossing, { ...start, run, tall })
            // The moment's late run-up starts too close to the stack to land; the rest must land.
            if (frames === 0 && name === 'moment' && start.runUp > 0) continue
            expect(frames, `${name} ${JSON.stringify({ ...start, run, tall })}`).toBeGreaterThanOrEqual(75)
            expect(beforeEnd, `${name} ${JSON.stringify({ ...start, run, tall })}`).toBeGreaterThanOrEqual(75)
            expect(holes, `${name} ${JSON.stringify({ ...start, run, tall })}`).toBe(0)
            landed += 1
          }
        }
      }
    }
    expect(landed).toBeGreaterThan(100)
  })
})
