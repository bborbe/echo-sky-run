// The no-ghost search for the seven rooms of `test-5-1`: random keys, never the Echo key, cannot leave any of
// them. 800 runs of 900 frames per room, half of them grown, with a fixed seed so the search is the same every
// time. The control plays the same keys with the Echo key as well. It leaves rooms 1, 4, 5 and 7; rooms 2, 3 and 6
// ask for more than random keys give, so for those three the search alone says little, and their walls, gates and
// pit are measured in `test-5-1.slow.test.ts` and `test-5-1-long.test.ts`.

import { describe, expect, it } from 'vitest'
import { stepSim } from '../../game/sim.ts'
import { key, startRoom } from './test-5-1-long.runs.ts'

/** A small deterministic PRNG (mulberry32). */
function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const RUNS = 800
const FRAMES = 900

/** How many random-key runs leave `room`, with or without the Echo key; stops at the first when `firstOnly`. */
function runsThatLeave(room: number, echoKey: boolean, firstOnly = false): number {
  let left = 0
  for (let run = 0; run < RUNS; run++) {
    const sim = startRoom(room, run % 2 === 1)
    const rand = rng(run * 7919 + room * 104729 + 7)
    let dir: -1 | 0 | 1 = 0
    let jumpLeft = 0
    let sprint = false
    for (let f = 0; f < FRAMES; f++) {
      if (rand() < 0.08) dir = rand() < 0.55 ? 1 : rand() < 0.5 ? -1 : 0
      if (rand() < 0.05) sprint = rand() < 0.5
      let pressed = false
      if (jumpLeft <= 0 && rand() < 0.06) {
        jumpLeft = 4 + Math.floor(rand() * 20)
        pressed = true
      }
      stepSim(sim, key(dir, jumpLeft > 0, pressed, sprint, echoKey && rand() < 0.04))
      jumpLeft--
      if (sim.echoRoom > room || sim.goalReached) {
        left++
        break
      }
    }
    if (firstOnly && left > 0) break
  }
  return left
}

describe('without a ghost no room can be left', () => {
  it.each([0, 1, 2, 3, 4, 5, 6])(`room %i of 0 to 6: 0 of ${RUNS} random-key runs leaves it`, (room) => {
    expect(runsThatLeave(room, false)).toBe(0)
  })

  it.each([0, 3, 4, 6])('control: with the Echo key the same keys do leave room %i', (room) => {
    expect(runsThatLeave(room, true, true)).toBeGreaterThan(0)
  })
})
