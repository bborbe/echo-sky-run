// B-4 step 3 without an Echo: from the step's start (flag 85), the Echo key never pressed, on the
// populated map, a search over sampled inputs and rounded states (src/toolkit/no-echo-ways.ts; inputs
// of 6 frames, the sprint meter kept full) empties its frontier without reaching the next flag.
// Flag 85 grants Super on frame 1, so the step has ONE search: Super (the review's point 7: a
// "small" search here would be Super after one step). The fine 1, 2 and 6 frame search is stored in
// test-b-4-no-echo-fine.ts.
//  - with the blades in: the frontier empties, nothing found;
//  - with all blades removed (the review's point 5): the frontier empties too, nothing found.
// A found way or an unfinished search fails the test. Controls and the seed assertion live in
// test-b-4-no-echo.slow.test.ts.

import { describe, expect, it } from 'vitest'
import { bladeFreeSearch, expectSeedsClear, stepSearch, world } from './test-b-4-no-echo-shared.ts'

const ROOM = 3
const LABEL = 'step 3'

describe(`B-4 ${LABEL} without an Echo: a search over sampled inputs and rounded states (Super from flag 85)`, () => {
  it('every seed stands clear of solid ground on his floor, small and Super', () => {
    expectSeedsClear(world, ROOM, LABEL)
  })

  it('Super: the frontier empties without reaching the next flag', () => {
    const r = stepSearch(world, ROOM, true)
    const line = `B-4 ${LABEL} Super: found ${r.found} exhausted ${r.exhausted} unfinished ${r.unfinished} | states ${r.states} | moves ${r.frames} | ${r.seconds.toFixed(1)} s`
    process.stdout.write(`${line}\n`)
    expect(r.found, `${line}: a way was found without the Echo key`).toBe(false)
    expect(r.unfinished, `${line}: unfinished (${r.unfinished})`).toBeNull()
    expect(r.exhausted, `${line}: the frontier did not empty`).toBe(true)
  }, 20 * 60_000)

  it('Super with all blades removed: the frontier empties without reaching the next flag', () => {
    const r = bladeFreeSearch(world, ROOM, true)
    const line = `B-4 ${LABEL} Super (no blades): found ${r.found} exhausted ${r.exhausted} unfinished ${r.unfinished} | states ${r.states} | moves ${r.frames} | ${r.seconds.toFixed(1)} s`
    process.stdout.write(`${line}\n`)
    expect(r.found, `${line}: a way was found without the Echo key`).toBe(false)
    expect(r.unfinished, `${line}: unfinished (${r.unfinished})`).toBeNull()
    expect(r.exhausted, `${line}: the frontier did not empty`).toBe(true)
  }, 20 * 60_000)
})
