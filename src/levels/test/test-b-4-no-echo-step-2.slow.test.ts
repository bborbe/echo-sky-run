// B-4 step 2 without an Echo: from the step's start (its flag), the Echo key never pressed, on the
// populated map:
//  - small only, a search over sampled inputs and rounded states (src/toolkit/no-echo-ways.ts; inputs
//    of 6 frames, the sprint meter kept full) empties its frontier without reaching the next flag.
//    Super's full search is too big for the nightly (679,066 states with 6-frame inputs, about 25
//    minutes on GitHub at 450 states a second; the fine 1, 2 and 6 frame search passes the 2,000,000
//    state cap): its stored 6-frame result is in test-b-4-no-echo-fine.ts, checked by the fast test
//    test-b-4-no-echo-fine.test.ts.
// A found way or an unfinished search fails the test. Controls and the seed assertion live in
// test-b-4-no-echo.slow.test.ts.

import { describe, expect, it } from 'vitest'
import { bladeFreeSearch, expectSeedsClear, stepSearch, world } from './test-b-4-no-echo-shared.ts'

const ROOM = 2
const LABEL = 'step 2'

describe(`B-4 ${LABEL} without an Echo: a search over sampled inputs and rounded states (small in the nightly; Super's full search is the stored one)`, () => {
  it('every seed stands clear of solid ground on his floor, small and Super', () => {
    expectSeedsClear(world, ROOM, LABEL)
  })

  it("small: the frontier empties without reaching the next flag (Super's full search is the stored one in test-b-4-no-echo-fine.ts)", () => {
    const r = stepSearch(world, ROOM, false)
    const line = `B-4 ${LABEL} small: found ${r.found} exhausted ${r.exhausted} unfinished ${r.unfinished} | states ${r.states} | moves ${r.frames} | ${r.seconds.toFixed(1)} s`
    process.stdout.write(`${line}\n`)
    expect(r.found, `${line}: a way was found without the Echo key`).toBe(false)
    expect(r.unfinished, `${line}: unfinished (${r.unfinished})`).toBeNull()
    expect(r.exhausted, `${line}: the frontier did not empty`).toBe(true)
  }, 20 * 60_000)

  it.each([
    { big: false, size: 'small' },
    { big: true, size: 'Super' },
  ])('$size with all blades removed: the frontier empties without reaching the next flag', ({ big, size }) => {
    const r = bladeFreeSearch(world, ROOM, big)
    const line = `B-4 ${LABEL} ${size} (no blades): found ${r.found} exhausted ${r.exhausted} unfinished ${r.unfinished} | states ${r.states} | moves ${r.frames} | ${r.seconds.toFixed(1)} s`
    process.stdout.write(`${line}\n`)
    expect(r.found, `${line}: a way was found without the Echo key`).toBe(false)
    expect(r.unfinished, `${line}: unfinished (${r.unfinished})`).toBeNull()
    expect(r.exhausted, `${line}: the frontier did not empty`).toBe(true)
  }, 20 * 60_000)
})
