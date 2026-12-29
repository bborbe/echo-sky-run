// B-3 step 1 without an Echo, small: from the step's start (the map's spawn for step 1, its flag for the
// others), the Echo key never pressed, on the rows with every saw removed (the kindest case; the search
// key has no beat), inputs of 6 frames, the sprint meter kept full, the Dream-Eater simulated but not in
// the state key: a search over sampled inputs and rounded states empties its frontier without reaching
// the next flag. Target: the respawn at the next flag (step 3's at-height flag by its height rule).
// A found way or an unfinished search fails the test. See test-b-3-no-echo-shared.ts; the fine search
// and the checksum are in test-b-3-no-echo-fine.ts.

import { describe, expect, it } from 'vitest'
import { expectSeedsClear, stepSearch, world } from './test-b-3-no-echo-shared.ts'

const ROOM = 0
const LABEL = 'step 1'

describe(`B-3 ${LABEL} without an Echo (small): a search over sampled inputs and rounded states`, () => {
  it('every seed stands clear of solid ground on his floor, small and Super', () => {
    expectSeedsClear(world, ROOM, LABEL)
  })

  it('small: the frontier empties without reaching the next flag', () => {
    const r = stepSearch(world, ROOM, false)
    const line = `B-3 ${LABEL} small: found ${r.found} exhausted ${r.exhausted} unfinished ${r.unfinished} | states ${r.states} | moves ${r.frames} | ${r.seconds.toFixed(1)} s`
    process.stdout.write(`${line}\n`)
    expect(r.found, `${line}: a way was found without the Echo key`).toBe(false)
    expect(r.unfinished, `${line}: unfinished (${r.unfinished})`).toBeNull()
    expect(r.exhausted, `${line}: the frontier did not empty`).toBe(true)
  }, 20 * 60_000)
})
