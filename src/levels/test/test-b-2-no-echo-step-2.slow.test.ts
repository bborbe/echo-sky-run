// B-2 step 2 without an Echo: from the step's start (the map's own spawn for step 1, its flag for the
// others), the Echo key never pressed, on the populated map, small and Super, a search over sampled inputs and rounded
// states (src/toolkit/no-echo-ways.ts; inputs of 6 frames, the sprint meter kept full — the fine search of 1, 2 and 6
// frames is the by-hand command, stored in test-b-2-no-echo-fine.ts) empties
// its frontier without reaching the next flag (the bell in step 7). A found way or an unfinished search fails the test. Controls and the
// seed assertion live in test-b-2-no-echo.slow.test.ts.

import { describe, expect, it } from 'vitest'
import { expectSeedsClear, stepSearch, world } from './test-b-2-no-echo-shared.ts'

const ROOM = 1
const LABEL = 'step 2'

describe(`B-2 ${LABEL} without an Echo: a search over sampled inputs and rounded states`, () => {
  it('every seed stands clear of solid ground on his floor, small and Super', () => {
    expectSeedsClear(world, ROOM, LABEL)
  })

  it.each([
    { big: false, size: 'small' },
    { big: true, size: 'Super' },
  ])('$size: the frontier empties without reaching the next flag', ({ big, size }) => {
    const r = stepSearch(world, ROOM, big)
    const line = `B-2 ${LABEL} ${size}: found ${r.found} exhausted ${r.exhausted} unfinished ${r.unfinished} | states ${r.states} | moves ${r.frames} | ${r.seconds.toFixed(1)} s`
    process.stdout.write(`${line}\n`)
    expect(r.found, `${line}: a way was found without the Echo key`).toBe(false)
    expect(r.unfinished, `${line}: unfinished (${r.unfinished})`).toBeNull()
    expect(r.exhausted, `${line}: the frontier did not empty`).toBe(true)
  }, 20 * 60_000)
})
