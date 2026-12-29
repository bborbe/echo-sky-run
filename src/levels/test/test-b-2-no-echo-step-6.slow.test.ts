// B-2 step 6 without an Echo: from the step's start (its flag, 147), the Echo key never pressed, on the
// populated map (the Dream-Eater alive on the deck):
//  - small only, a search over sampled inputs and rounded states (inputs of 6 frames, the sprint meter
//    kept full, every door's open bit in the state key) empties its frontier without reaching the next
//    flag. Super's full search is too big for the nightly (535,751 states with 6-frame inputs, about 20
//    minutes on GitHub; 1,908,784 fine): its stored result is in test-b-2-no-echo-fine.ts, checked by
//    the fast test test-b-2-no-echo-fine.test.ts;
//  - a second, seeded test: thousands of runs that wait, stomp the eater and jump, never across, small
//    and Super.
// A found way or an unfinished search fails the test. Controls and the seed assertion live in
// test-b-2-no-echo.slow.test.ts.

import { describe, expect, it } from 'vitest'
import { stepSim } from '../../game/sim.ts'
import { TILE } from '../../physics/constants.ts'
import { mk } from './test-b-2-route.ts'
import { expectSeedsClear, stepSearch, world } from './test-b-2-no-echo-shared.ts'

const ROOM = 5
const LABEL = 'step 6'
const FLAG = 178
const RUNS = 1500
const FRAMES = 900

/** A small deterministic PRNG (LCG) so a run is reproducible. */
function rng(seed: number): () => number {
  let s = (seed >>> 0) || 1
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

describe(`B-2 ${LABEL} without an Echo: a search over sampled inputs and rounded states (small in the nightly; Super's full search is the stored one)`, () => {
  it('every seed stands clear of solid ground on his floor, small and Super', () => {
    expectSeedsClear(world, ROOM, LABEL)
  })

  it('small: the frontier empties without reaching the next flag (Super\'s full search is the stored one in test-b-2-no-echo-fine.ts)', () => {
    const r = stepSearch(world, ROOM, false)
    const line = `B-2 ${LABEL} small: found ${r.found} exhausted ${r.exhausted} unfinished ${r.unfinished} | states ${r.states} | moves ${r.frames} | ${r.seconds.toFixed(1)} s`
    process.stdout.write(`${line}\n`)
    expect(r.found, `${line}: a way was found without the Echo key`).toBe(false)
    expect(r.unfinished, `${line}: unfinished (${r.unfinished})`).toBeNull()
    expect(r.exhausted, `${line}: the frontier did not empty`).toBe(true)
  }, 20 * 60_000)

  it.each([
    { big: false, size: 'small' },
    { big: true, size: 'Super' },
  ])('$size: 1,500 seeded runs that wait, stomp the Dream-Eater and jump never cross without the Echo key', ({ big, size }) => {
    let across = 0
    let stomps = 0
    let waits = 0
    let maxCol = 0
    let firstAcross = ''
    for (let run = 0; run < RUNS; run++) {
      const s: any = mk(147, big)
      const rnd = rng(run * 2654435761 + (big ? 97 : 13) + 1)
      let dir: 1 | 0 | -1 = 0
      let jh = 0
      let sprint = false
      let mode: 0 | 1 | 2 = 0
      let modeT = 0
      let stomped = false
      let waited = false
      for (let f = 0; f < FRAMES; f++) {
        if (modeT <= 0) {
          mode = rnd() < 0.4 ? 0 : rnd() < 0.5 ? 1 : 2
          modeT = 20 + Math.floor(rnd() * 120)
        }
        modeT--
        const e = s.enemies.enemies.find((z: any) => z.kind === 'dream-eater')
        const p = s.player
        let pressed = false
        if (mode === 2 && e && !e.dead) {
          // Stomp: go for the eater and jump onto it.
          dir = e.x + e.w / 2 > p.x + 6 ? 1 : -1
          if (p.grounded && Math.abs(e.x - p.x) < 30 && jh === 0) {
            jh = 1 + Math.floor(rnd() * 20)
            pressed = true
          }
        } else {
          if (rnd() < 0.02) dir = rnd() < 0.65 ? 1 : rnd() < 0.5 ? -1 : 0
          if (jh === 0 && rnd() < 0.06) {
            jh = 1 + Math.floor(rnd() * 24)
            pressed = true
          }
          if (mode === 0 && dir === 0) waited = true
        }
        if (rnd() < 0.01) sprint = !sprint
        const jump = jh > 0
        if (jh > 0) jh--
        stepSim(s, { left: dir < 0, right: dir > 0, jump, jumpPressed: pressed, sprint, echoPressed: false })
        if (e && e.dead) stomped = true
        maxCol = Math.max(maxCol, s.player.x / TILE)
        if (s.respawn.x >= FLAG * TILE || s.goalReached) {
          across++
          if (firstAcross === '') firstAcross = `run ${run} frame ${f} col ${(s.player.x / TILE).toFixed(2)}`
          break
        }
      }
      if (stomped) stomps++
      if (waited) waits++
    }
    process.stdout.write(`B-2 ${LABEL} seeded (${size}): runs ${RUNS} across ${across} | stomps ${stomps} | waits ${waits} | furthest col ${maxCol.toFixed(1)}\n`)
    expect(across, `${size}: a run crossed without the Echo key (${firstAcross})`).toBe(0)
    expect(stomps, `${size}: some runs stomped the Dream-Eater`).toBeGreaterThan(0)
    expect(waits, `${size}: some runs waited`).toBeGreaterThan(0)
  }, 20 * 60_000)
})
