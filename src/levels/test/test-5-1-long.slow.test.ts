// The no-ghost search for the three new rooms of `test-5-1`: random keys, never the Echo key, cannot
// leave 3b "Make it big", 3c "Two jumps" or 3d "The shell" (the gate, the switch-started door and the
// two gates stay shut without an Echo to press or reach their switches). 800 runs of 600 frames per
// room, the page's count, with a fixed seed so the search is the same every time.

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
const FRAMES = 600

describe('without a ghost no new room can be left', () => {
  for (const [room, name] of [
    [3, '3b Make it big'],
    [4, '3c Two jumps'],
    [5, '3d The shell'],
  ] as const) {
    it(`${name}: 0 of ${RUNS} random-key runs leaves the room (no Echo key)`, () => {
      let left = 0
      let moved = 0
      for (let run = 0; run < RUNS; run++) {
        const sim = startRoom(room, false)
        const startX = sim.player.x
        const rand = rng(0x5eed + run * 7919 + room * 104729)
        let dir: -1 | 0 | 1 = 0
        let jumpLeft = 0
        let jumpHeld = false
        let sprint = false
        for (let f = 0; f < FRAMES; f++) {
          if (rand() < 0.08) dir = rand() < 0.5 ? 1 : rand() < 0.5 ? -1 : 0
          if (rand() < 0.05) sprint = rand() < 0.5
          if (jumpLeft <= 0 && rand() < 0.06) {
            jumpLeft = 4 + Math.floor(rand() * 20)
            jumpHeld = true
          }
          const pressed = jumpLeft > 0 && jumpHeld
          const input = key(dir, jumpLeft > 0, pressed, sprint, false)
          if (jumpLeft > 0) jumpLeft--
          stepSim(sim, input)
          if (Math.abs(sim.player.x - startX) > 3 * 16) moved++
          if (sim.echoRoom > room) {
            left++
            break
          }
        }
      }
      expect(left, `${name}: runs that left the room without an Echo`).toBe(0)
      expect(moved, 'the random keys moved Pip (the search was not idle)').toBeGreaterThan(0)
    })
  }
})

